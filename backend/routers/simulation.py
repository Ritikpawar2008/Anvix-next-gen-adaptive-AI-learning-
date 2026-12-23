"""Engine 03: revisioned interactive scenarios and shared activity history."""

from typing import Literal, get_args
from uuid import UUID, uuid5, NAMESPACE_URL

from core.gemini import get_gemini_provider
from core.learning_profile import Level
from core.profile_settings import read, default_level, Education
from core.mentor_reliability import chat_in_flight
from core.mentor_store import store
from core.practice import Version, change, find, load, public, start
from core.scenarios import Category, suggest, Action, Scenario, build, evaluate, respond
from core.study import Fields
from core.study import create as create_resource
from fastapi import APIRouter, Depends, HTTPException, Response

router = APIRouter(prefix="/api/v1/simulation", tags=["engine-03-simulation"])


@router.get("/status")
def status():
    return {"engine": "scenario_simulation", "status": "ready"}


@router.get("/runs/{rid}")
async def resume(rid: UUID, response: Response, db=Depends(store)):
    response.headers["Cache-Control"] = "no-store"
    return public(await load(db, rid))


@router.get("/runs")
async def history(response: Response, db=Depends(store)):
    response.headers["Cache-Control"] = "no-store"
    params = {
        "select": "id,title,subject,scenario_type,status,started_at,completed_at,score,changed:scenario_data->>changed,level:scenario_data->config->>level,weak:result->weak",
        "scenario_data->>lab": "eq.1",
        "order": "started_at.desc,id",
        "limit": 200,
    }
    rows = []
    while True:
        batch = await db.rows("simulation_runs", params={**params, "offset": len(rows)})
        rows.extend(batch)
        if len(batch) < 200:
            return sorted(
                rows, key=lambda r: r.get("changed") or r["started_at"], reverse=True
            )


@router.post("/suggestions")
async def suggestions(
    body: Category, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, "suggestions")):
        return await suggest(db, body, provider)


@router.post("/scheduled")
async def scheduled(db=Depends(store), provider=Depends(get_gemini_provider)):
    """Create once per completed cycle, on first launch. Never spend model quota for idle users."""
    from core.planner import plan

    async with chat_in_flight.acquire((db.uid, "scheduled")):
        _, learning, settings = await read(db)
        domains = learning["domains"]
        if not domains:
            raise HTTPException(422, "Choose a learning domain in your profile first.")
        timeline = await plan(db)
        previous = await db.rows(
            "simulation_runs",
            params={
                "scenario_type": "eq.simulation",
                "scenario_data->>lab": "eq.1",
                "select": "id,status,title,completed_at",
                "order": "completed_at.desc.nullslast",
                "limit": 50,
            },
        )
        finished = [r for r in previous if r["status"] == "completed"]
        anchor = finished[0]["id"] if finished else "first"
        key = uuid5(NAMESPACE_URL, f"anvix/scheduled/{db.uid}/{anchor}")
        existing = await find(db, key, "simulation")
        if existing:
            return public(existing)
        if timeline["simulation"] > timeline["day"]:
            raise HTTPException(409, "Your next scheduled activity is not due yet.")
        domain = domains[len(finished) % len(domains)]
        level = default_level(learning, settings, domain)
        targets = [
            t for t in timeline["weak"] if t["subject"].casefold() == domain.casefold()
        ]
        topic = targets[0]["topic"] if targets else domain
        setup = Scenario(
            domain=domain, topic=topic[:180], level=level, request_id=key, rounds=3
        )
        return public(
            await build(db, setup, provider, avoid=[r["title"] for r in finished[:6]])
        )


@router.post("/runs")
async def new(body: Scenario, db=Depends(store), provider=Depends(get_gemini_provider)):
    async with chat_in_flight.acquire((db.uid, str(body.request_id))):
        return public(
            await find(db, body.request_id, "simulation")
            or await build(db, body, provider)
        )


@router.post("/runs/{rid}/act")
async def act(
    rid: UUID, body: Action, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, str(rid))):
        return await respond(
            db, await load(db, rid, body, "simulation"), body, provider
        )


@router.post("/runs/{rid}/evaluate")
async def debrief(
    rid: UUID, body: Version, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, str(rid))):
        return await evaluate(db, await load(db, rid, body, "simulation"), provider)


class Switch(Version):
    action: Literal["pause", "resume", "restart"]
    request_id: UUID


@router.post("/runs/{rid}/control")
async def control(rid: UUID, body: Switch, db=Depends(store)):
    row = await load(db, rid, kind="simulation")
    data = row["scenario_data"]
    if body.action == "restart":
        previous = await find(db, body.request_id, "simulation")
        if previous:
            return public(previous)
        setup = Scenario(**data["config"], request_id=body.request_id)
        return public(
            await start(
                db,
                setup,
                "simulation",
                row["title"],
                data["private"]["initial"],
                [],
                data["private"],
            )
        )
    if data["rev"] != body.revision or row["status"] != (
        "paused" if body.action == "resume" else "in_progress"
    ):
        raise HTTPException(409, "This state has changed. Reopen from History.")
    return public(
        await change(
            db, row, status="paused" if body.action == "pause" else "in_progress"
        )
    )


@router.post("/runs/{rid}/note")
async def save_review(rid: UUID, db=Depends(store)):
    row = await load(db, rid)
    if row["status"] != "completed":
        raise HTTPException(409, "Finish first.")
    old = await db.rows("smart_notes", params={"id": "eq." + str(rid), "select": "id"})
    if old:
        return old[0]
    result = row["result"]
    sections = [row["title"], "Next practice: " + result["next"]]
    for review in result["reviews"]:
        sections.extend(
            [
                review["concept"],
                review["question"],
                review.get("understood"),
                review.get("missing"),
                review.get("misconception"),
                review["improvement"],
                review["model_answer"],
                *review.get("solution", []),
            ]
        )
    note = await create_resource(
        db,
        "manual",
        Fields(
            title=("Review · " + row["title"])[:150],
            subject=row["subject"][:80],
            folder="Practice Lab",
        ),
        "note_created",
        id=str(rid),
        content="\n\n".join(s for s in sections if s),
        metadata={"practice_run": str(rid)},
    )
    return {"id": note["id"]}


@router.get("/recommendations")
async def recommend(response: Response, db=Depends(store)):
    response.headers["Cache-Control"] = "no-store"
    _, preferences, settings = await read(db)
    states = await db.rows(
        "twin_concept_states",
        params={
            "select": "subject,topic,mastery_score,next_revision_at,questions_correct,questions_attempted",
            "questions_attempted": "gt.0",
            "order": "mastery_score.asc,next_revision_at.asc.nullslast",
            "limit": 6,
        },
    )
    recent = await db.rows(
        "simulation_runs",
        params={
            "select": "subject,title,score,scenario_type,level:scenario_data->config->>level,topic:scenario_data->config->>topic,weak:result->weak",
            "scenario_data->>lab": "eq.1",
            "status": "eq.completed",
            "limit": 10,
            "order": "completed_at.desc",
        },
    )
    level = default_level(preferences, settings, "")
    levels = get_args(Level)
    suggestions = []
    # Prioritize assessed concepts in the learner's chosen domains without
    # changing the evidence or assigning mastery from a stated skill level.
    interests = {s.casefold() for s in preferences["domains"]}
    for item in sorted(
        states, key=lambda s: (s["subject"] or "").casefold() not in interests
    ):
        if float(item.get("mastery_score") or 0) < 0.6:
            suggestions.append(
                dict(
                    tab="assessment",
                    domain=item["subject"],
                    topic=item["topic"],
                    level=default_level(preferences, settings, item["subject"]),
                    reason=(
                        "Review a weak concept"
                        if (item.get("questions_correct") or 0)
                        < item["questions_attempted"]
                        else "Reinforce a new concept"
                    ),
                )
            )
        if len(suggestions) == 2:
            break
    from core.academic import outlines

    for record in (await outlines(db))[:2]:
        outline = record["outline"]
        domain = outline["subjects"].strip()[:90]
        lines = [l.strip() for l in outline["units"].splitlines() if l.strip()]
        if not domain or not lines:
            continue
        weak = [
            s["topic"].casefold()
            for s in states
            if s.get("topic") and float(s.get("mastery_score") or 0) < 0.6
        ]
        topic = next(
            (l for l in lines if any(w in l.casefold() for w in weak)), lines[0]
        )
        suggestions.append(
            dict(
                tab="assessment",
                domain=domain,
                topic=topic[:180],
                level=default_level(preferences, settings, domain),
                reason="Syllabus revision · " + outline["semester"],
            )
        )
    for domain in preferences["domains"][:3]:
        study = settings.education.get(domain, Education())
        focus = (
            study.exam
            or study.skills
            or study.subjects
            or study.specialization
            or study.course
            or preferences["details"].get(domain)
        ) or next(iter(preferences["goals"]), "Apply a key concept")
        suggestions.append(
            dict(
                tab="simulation",
                domain=domain,
                topic=(focus + " in a realistic " + domain + " situation")[:180],
                level=default_level(preferences, settings, domain),
                reason="From your learning profile",
            )
        )
    last = next((r for r in recent if r["scenario_type"] == "challenge"), None)
    if last:
        n = (
            levels.index(last["level"])
            if last["level"] in levels
            else levels.index(level)
        )
        step = 1 if last["score"] >= 85 else -1 if last["score"] < 50 else 0
        suggestions.insert(
            0,
            dict(
                tab="challenge",
                domain=last["subject"],
                topic=next(iter(last["weak"] or []), last["topic"]),
                level=levels[max(0, min(n + step, len(levels) - 1))]
                if settings.teaching.difficulty == "Adaptive"
                else level,
                reason="Next challenge",
            ),
        )
    elif recent:
        r = recent[0]
        suggestions.append(
            dict(
                tab="challenge",
                domain=r["subject"],
                topic=next(iter(r["weak"] or []), r["topic"]),
                level=default_level(preferences, settings, r["subject"]),
                reason="Apply your recent learning",
            )
        )
    return suggestions

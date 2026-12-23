"""Deterministic date-local planning. Self-report never writes to the mastery ledger."""

import asyncio
import re
from datetime import date, datetime, timedelta
from uuid import uuid5, NAMESPACE_URL
from zoneinfo import ZoneInfo
from fastapi import HTTPException
from core.academic import outlines
from core.profile_settings import read, write
from core.weekly import schedule


def day_for(settings):
    return datetime.now(ZoneInfo(settings.notifications.timezone)).date()


def deadline(raw):
    try:
        return date.fromisoformat(raw)
    except (TypeError, ValueError):
        return None


def matched(topic, labels):
    return any(x.strip().casefold() in labels for x in re.split(r"[:,;·]", topic))


def curriculum(docs, settings, states, today):
    tasks = []
    for doc in docs:
        data = doc["outline"]
        subject = data["subjects"].strip()[:90]
        if not subject:
            continue
        exam = deadline(data.get("exam_date"))
        if not exam:
            exam = min(
                (
                    ed.target
                    for domain, ed in settings.education.items()
                    if ed.target
                    and (
                        domain.casefold() in subject.casefold()
                        or subject.casefold() in ed.subjects.casefold()
                    )
                ),
                default=None,
            )
        lines = list(
            dict.fromkeys(x.strip() for x in data["units"].splitlines() if x.strip())
        )
        prereqs = {}
        for pair in data.get("prerequisites", "").splitlines():
            parts = re.split("→|->", pair, maxsplit=1)
            if len(parts) == 2:
                prereqs[parts[0].strip().casefold()] = parts[1].strip().casefold()
        diff = {
            k.strip().casefold(): v.strip().lower()
            for k, _, v in (
                s.partition("|") for s in data.get("difficulty", "").splitlines()
            )
        }
        # Only reorder existing confirmed lines. Cycles keep source order.
        ordered = []
        remaining = lines.copy()
        while remaining:
            names = {x.casefold() for x in remaining}
            line = next(
                (x for x in remaining if prereqs.get(x.casefold()) not in names),
                remaining[0],
            )
            ordered.append(line)
            remaining.remove(line)
        for i, line in enumerate(ordered):
            key = uuid5(NAMESPACE_URL, f"{doc['id']}/{line.casefold()}").hex
            item = next(
                (s for s in states if matched(line, {s["topic"].casefold()})), None
            )
            difficult = diff.get(line.casefold(), "medium")
            weak = bool(
                item
                and item["questions_attempted"]
                and (item.get("mastery_score") or 0) < 0.6
            )
            tasks.append(
                dict(
                    id=key,
                    name=line[:180],
                    subject=subject,
                    kind="Learn",
                    minutes={"easy": 15, "hard": 35}.get(difficult, 25)
                    + (5 if weak else 0),
                    exam=exam.isoformat() if exam else "",
                    order=i,
                )
            )
    return sorted(
        tasks,
        key=lambda t: (
            t["exam"] if t["exam"] >= today.isoformat() else "9999",
            t["order"],
        ),
    )


def compose(settings, docs, states, runs, weeks, today):
    local = ZoneInfo(settings.notifications.timezone)
    key = today.isoformat()
    ledger = settings.agenda
    finished = ledger.get("done", {})
    topics = curriculum(docs, settings, states, today)
    # Only exact topic titles count toward inferred coverage.
    taught = {t.casefold() for week in weeks for t in week["topics"]}
    pending = [
        t
        for t in topics
        if t["id"] not in finished and t["name"].casefold() not in taught
    ]
    done = [t for t in finished.values() if t["day"] == key]
    due = []
    for s in states:
        stamp = s.get("next_revision_at")
        if not stamp or not s["questions_attempted"]:
            continue
        when = datetime.fromisoformat(stamp).astimezone(local).date()
        if when <= today:
            ident = uuid5(NAMESPACE_URL, s["subject"] + s["topic"] + stamp).hex
            if ident not in finished:
                due.append(
                    dict(
                        id=ident,
                        name=s["topic"],
                        subject=s["subject"],
                        kind="Revise",
                        minutes=10,
                    )
                )
    limit = settings.teaching.daily_minutes
    remaining = limit - sum(t["minutes"] for t in done)
    next_tasks = []
    for task in [*due[:1], *pending, *due[1:]]:
        if remaining < 10 or len(next_tasks) + len(done) >= 8:
            break
        duration = min(task["minutes"], limit)
        if remaining < duration:
            break
        next_tasks.append({**task, "minutes": duration})
        remaining -= duration
        if len(next_tasks) + len(done) >= 8:
            break
    if (
        remaining >= 10
        and (next_tasks or done)
        and len(next_tasks) + len(done) < 8
        and not any(x["kind"] == "Practice" for x in done)
    ):
        source = (next_tasks or done)[0]
        if source["kind"] != "Practice" and "p" + source["id"] not in finished:
            next_tasks.append(
                {**source, "id": "p" + source["id"], "kind": "Practice", "minutes": 10}
            )
    # Remaining work is projected anew after each completion and each day rollover.
    forecast = []
    future = today + timedelta(days=1)
    rest = limit
    for task in pending:
        if any(x["id"] == task["id"] for x in next_tasks):
            continue
        duration = min(task["minutes"], limit)
        if duration > rest:
            future += timedelta(days=1)
            rest = limit
        forecast.append({**task, "day": future.isoformat(), "minutes": duration})
        rest -= duration
    results = [
        r for r in runs if r["status"] == "completed" and r.get("score") is not None
    ]
    dates = {t["day"] for t in finished.values()}
    for r in results:
        if r.get("completed_at"):
            dates.add(
                datetime.fromisoformat(r["completed_at"])
                .astimezone(local)
                .date()
                .isoformat()
            )
    last = today if key in dates else today - timedelta(days=1)
    streak = 0
    while last.isoformat() in dates:
        streak += 1
        last -= timedelta(days=1)
    last_sim = next((r for r in results if r["scenario_type"] == "simulation"), None)
    sim_date = (
        (
            datetime.fromisoformat(last_sim["completed_at"]).astimezone(local).date()
            + timedelta(days=settings.teaching.simulation_days)
        )
        if last_sim
        else today
    )
    outstanding = [r for r in runs if r["status"] in ("paused", "in_progress")]
    scores = [r["score"] for r in results if r["scenario_type"] == "assessment"]
    evidence = [
        dict(
            topic=s["topic"],
            subject=s["subject"],
            attempts=s["questions_attempted"],
            correct=s.get("questions_correct") or 0,
            score=s.get("mastery_score"),
            quality="Repeated evidence"
            if s["questions_attempted"] >= 3
            else "Early evidence",
        )
        for s in states
        if s["questions_attempted"]
    ]
    return dict(
        day=key,
        tasks=next_tasks,
        done=done,
        limit=limit,
        forecast=forecast,
        coverage=len(topics) - len(pending),
        total=len(topics),
        streak=streak,
        weak=[e for e in evidence if (e["score"] or 0) < 0.6][:5],
        evidence=evidence,
        assessments=len(scores),
        average=round(sum(scores) / len(scores)) if scores else None,
        pending=outstanding[:8],
        results=results[:5],
        simulation=sim_date.isoformat(),
        weeks=weeks,
    )


async def inputs(db):
    return await asyncio.gather(
        outlines(db),
        db.rows(
            "twin_concept_states",
            params={
                "select": "topic,subject,questions_attempted,questions_correct,mastery_score,next_revision_at",
                "order": "next_revision_at.asc.nullslast",
            },
        ),
        db.rows(
            "simulation_runs",
            params={
                "scenario_data->>lab": "eq.1",
                "select": "id,scenario_type,title,score,status,completed_at",
                "order": "completed_at.desc.nullsfirst,started_at.desc",
                "limit": 500,
            },
        ),
        schedule(db),
    )


async def plan(db, task=None):
    (row, learning, settings), data = await asyncio.gather(read(db), inputs(db))
    today = day_for(settings)
    result = compose(settings, *data, today)
    if task:
        if row.get("updated_at") != task.version or result["day"] != task.day:
            raise HTTPException(409, "Plan changed. Reopen today's schedule.")
        found = next((x for x in result["tasks"] if x["id"] == task.id), None)
        if not found:
            raise HTTPException(409, "This task has changed. Refresh your plan.")
        ledger = settings.agenda
        ledger.setdefault("done", {})[task.id] = {**found, "day": task.day}
        result = compose(settings, *data, today)
        ledger["schedule"] = {
            "day": task.day,
            "remaining": [x["id"] for x in result["tasks"]],
            "forecast": [[x["id"], x["day"]] for x in result["forecast"][:200]],
        }
        result["settings"] = await write(db, row, learning, settings, {})
    return result

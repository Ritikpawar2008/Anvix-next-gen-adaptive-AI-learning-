"""Monday-to-Sunday IST. A closed teaching week is due the following Sunday."""

from datetime import date, datetime, timedelta, timezone
from uuid import uuid5, NAMESPACE_URL
from pydantic import Field
from fastapi import HTTPException
from core.academic import scope
from core.assessment import Assessment, StoredQuestion
from core.practice import Strict, Short, Text, ask, start, public, find
from core.profile_settings import read, guidance

IST = timezone(timedelta(hours=5, minutes=30))


def monday(stamp):
    day = stamp.astimezone(IST).date()
    return day - timedelta(days=day.weekday())


def run_id(uid, week):
    return uuid5(NAMESPACE_URL, f"anvix/weekly/{uid}/{week}")


async def completed(db):
    # Ignore failed CAS writes and ordinary exchanges. A stored lesson recap must
    # have been published in the session's revisioned turn list.
    rows = []
    while True:
        batch = await db.rows(
            "mentor_messages",
            params={
                "role": "eq.assistant",
                "metadata->>completed": "eq.true",
                "select": "session_id,created_at,content,turn:metadata->>turn_id,topic:metadata->>topic,subject:metadata->>subject",
                "order": "created_at.desc,id",
                "limit": 100,
                "offset": len(rows),
            },
        )
        rows.extend(batch)
        if len(batch) < 100:
            break
    ids = list(dict.fromkeys(r["session_id"] for r in rows))
    turns = {}
    for i in range(0, len(ids), 50):
        snapshots = await db.rows(
            "mentor_canvas_states",
            params={
                "session_id": "in.(" + ",".join(ids[i : i + 50]) + ")",
                "select": "session_id,turns:canvas_json->turns",
            },
        )
        for r in snapshots:
            turns[r["session_id"]] = set(r["turns"] or [])
    weeks = {}
    for r in rows:
        if (
            r["turn"] not in turns.get(r["session_id"], set())
            or not r["content"].strip()
        ):
            continue
        week = monday(datetime.fromisoformat(r["created_at"])).isoformat()
        weeks.setdefault(week, []).append(
            {
                "topic": r["topic"] or "Lesson recap",
                "subject": r["subject"],
                "text": r["content"][:2400],
            }
        )
    return weeks


async def schedule(db):
    weeks = await completed(db)
    now = datetime.now(IST)
    runs = await db.rows(
        "simulation_runs",
        params={
            "scenario_data->environment->>week": "not.is.null",
            "scenario_data->>lab": "eq.1",
            "select": "id,status,score,week:scenario_data->environment->>week",
        },
    )
    saved = {
        r["week"]: r
        for r in runs
        if r.get("week") and r["id"] == str(run_id(db.uid, r["week"]))
    }
    result = []
    for week in sorted(set(weeks) | set(saved), reverse=True):
        day = date.fromisoformat(week)
        due = day + timedelta(days=13)
        row = saved.get(week, {})
        state = (
            "completed"
            if row.get("status") == "completed"
            else "collecting"
            if day == monday(now)
            else "overdue"
            if now.date() > due
            else "in progress"
            if row
            else "required"
        )
        result.append(
            {
                "week": week,
                "due": due,
                "state": state,
                "id": row.get("id"),
                "score": row.get("score"),
                "topics": list(dict.fromkeys(x["topic"] for x in weeks.get(week, []))),
            }
        )
    return result


class Task(Strict):
    concept: Short
    prompt: Text
    explanation: Text
    source_index: int = Field(ge=0)


class Option(Strict):
    answer: Short
    correct: bool


class Objective(Task):
    options: list[Option] = Field(min_length=3, max_length=5)


class Application(Task):
    numeric_value: float | None = Field(default=None, allow_inf_nan=False)
    tolerance: float = Field(default=0, ge=0, allow_inf_nan=False)


class Item(StoredQuestion):
    source_index: int


class Test(Strict):
    single_choice: Objective
    objective: Objective
    short_answer: Task
    applied_reasoning: Application

    @property
    def questions(self):
        items = []
        for task in (
            self.single_choice,
            self.objective,
            self.short_answer,
            self.applied_reasoning,
        ):
            options = getattr(task, "options", [])
            keys = [i for i, x in enumerate(options) if x.correct]
            if options and (
                not keys
                or len(keys) == len(options)
                or len({x.answer.casefold() for x in options}) != len(options)
            ):
                raise HTTPException(502, "Invalid objective choices. Please retry.")
            items.append(
                Item(
                    **task.model_dump(exclude={"options"}),
                    options=[x.answer for x in options],
                    correct_index=keys[0] if keys else -1,
                    correct_indices=keys if len(keys) > 1 else [],
                )
            )
        return items


class Audit(Strict):
    supported: bool
    reason: Short


def validate(test, lessons):
    seen = set()
    for q in test.questions:
        prompt = " ".join(q.prompt.casefold().split())
        if q.source_index >= len(lessons) or prompt in seen:
            raise HTTPException(
                502, "A question lacks a unique teaching source. Retry generation."
            )
        if q.correct_indices and (
            len(set(q.correct_indices)) != len(q.correct_indices)
            or not 2 <= len(q.correct_indices) < len(q.options)
            or not all(0 <= i < len(q.options) for i in q.correct_indices)
        ):
            raise HTTPException(
                502, "Invalid multiple-select answer key. Please retry."
            )
        if q.numeric_value is not None and q.tolerance > max(
            0.000001, abs(q.numeric_value) * 0.02
        ):
            raise HTTPException(
                502, "Review the numerical tolerance. Retry generation."
            )
        seen.add(prompt)
    if not any(q.options for q in test.questions) or all(
        q.options for q in test.questions
    ):
        raise HTTPException(
            502, "The weekly test needs a mix of questions. Please retry."
        )


async def create(db, week, provider):
    if week >= monday(datetime.now(IST)) or week.weekday() != 0:
        raise HTTPException(422, "Select a closed teaching week.")
    key = week.isoformat()
    rid = run_id(db.uid, key)
    existing = await find(db, rid, "assessment")
    if existing:
        if existing["scenario_data"]["environment"].get("week") != key:
            raise HTTPException(409, "Attempt conflict.")
        return public(existing)
    lessons = (await completed(db)).get(key, [])[:24]
    if not lessons:
        raise HTTPException(409, "No completed lessons for this week.")
    _, profile, settings = await read(db)
    syllabus = await scope(db, " ".join(l["topic"] for l in lessons))
    level = profile["level"]
    payload = {
        "lessons": [{"source_index": i, **l} for i, l in enumerate(lessons)],
        "level": level,
        "syllabus": syllabus,
        "teaching_defaults": guidance(settings.teaching),
        "evidence": [
            {
                "topic": item["topic"],
                "attempts": item["questions_attempted"],
                "correct": item["questions_correct"],
            }
            for item in await db.rows(
                "twin_concept_states",
                params={
                    "select": "topic,questions_attempted,questions_correct",
                    "questions_attempted": "gt.0",
                    "order": "last_studied_at.desc",
                    "limit": 100,
                },
            )
            if any(item.get("topic") == lesson["topic"] for lesson in lessons)
        ],
    }
    test = await ask(
        provider,
        Test,
        """Use prior answer evidence for difficulty and emphasis only. Create a required weekly test of four different tasks answerable ONLY from supplied completed lessons, within reviewed syllabus if supplied.
        Copy the source_index of the specific lesson supporting each question. Use zero for a single lesson.
        single_choice and objective MUST have four options each. short_answer and applied_reasoning MUST have empty options arrays. Mix recall, short explanation, reasoning or application as context permits.
        single_choice must have exactly one true choice. For objective use two true and two false options when appropriate. Set each option's correct boolean.
        When the lessons support calculation, make applied_reasoning a numerical problem. Specify units and requested precision in prompt. Set numeric_value to the private answer in those units, tolerance to the allowed absolute rounding error (at most two percent). Otherwise omit both fields and request a descriptive scenario solution.
        Each task needs a private explanation and marking criteria. Never include solutions in prompts.""",
        payload,
    )
    validate(test, lessons)
    audit = await ask(
        provider,
        Audit,
        "Review independently. Set supported true ONLY if every task and answer follows from the cited teaching, is factually sound, is unique and within syllabus if provided. Decline uncertain tasks.",
        {**payload, "test": test.model_dump()},
    )
    if not audit.supported:
        raise HTTPException(
            422,
            "Insufficient verified coverage. Review your syllabus and completed lessons.",
        )
    questions = [
        {
            "concept": q.concept,
            "prompt": q.prompt,
            "options": q.options,
            "multiple": bool(q.correct_indices),
            "numeric": q.numeric_value is not None,
            "tolerance": q.tolerance,
        }
        for q in test.questions
    ]
    private = {
        "questions": [q.model_dump(exclude={"source_index"}) for q in test.questions],
        "citations": [lessons[q.source_index]["text"] for q in test.questions],
    }
    config = Assessment(
        request_id=rid,
        domain="Weekly review",
        topic="Week of " + key,
        level=level,
        count=len(questions),
        format="Mixed",
        minutes=0,
    )
    return public(
        await start(
            db,
            config,
            "assessment",
            "Weekly test · " + key,
            {"questions": questions, "week": key},
            [""] * len(questions),
            private,
        )
    )

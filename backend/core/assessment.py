import json
from datetime import datetime, timezone
from typing import Literal

from fastapi import HTTPException
from pydantic import Field, model_validator
from core.profile_settings import teaching_guidance

from core.practice import (
    Answer,
    Feedback,
    Setup,
    Short,
    Strict,
    Text,
    Version,
    ask,
    change,
    context,
    finish,
    public,
    report_for,
    start,
)


class Assessment(Setup):
    format: Literal["Mixed", "Multiple choice", "Descriptive", "Scenario"]
    count: int = Field(ge=1, le=10)
    minutes: int = Field(ge=0, le=120)


class Question(Strict):
    concept: Short
    prompt: Text
    options: list[Short] = Field(max_length=5)
    correct_index: int
    explanation: Text

    @model_validator(mode="after")
    def valid(self):
        if self.options and (
            len(set(self.options)) != len(self.options)
            or len(self.options) < 2
            or not 0 <= self.correct_index < len(self.options)
        ):
            raise ValueError("Invalid options")
        return self


class StoredQuestion(Question):
    numeric_value: float | None = Field(default=None, allow_inf_nan=False)
    tolerance: float = Field(default=0, ge=0, allow_inf_nan=False)
    correct_indices: list[int] = Field(default_factory=list, max_length=5)


class Paper(Strict):
    questions: list[Question] = Field(min_length=1, max_length=10)


class Marks(Strict):
    reviews: list[Feedback] = Field(min_length=1, max_length=10)
    next_step: Short


class Draft(Version):
    answers: list[Answer] = Field(min_length=1, max_length=10)


async def paper(db, body, provider):
    formats = [
        ["Multiple choice", "Descriptive", "Scenario"][i % 3]
        if body.format == "Mixed"
        else body.format
        for i in range(body.count)
    ]
    result = await ask(
        provider,
        Paper,
        """Create exactly one question per requested format in order.
    For Multiple choice provide four different options, a zero-based correct_index and reason.
    For Descriptive require a reasoned answer. For Scenario give a realistic situation and ask for a decision.
    For both open formats provide empty options and correct_index=-1. Explanation is a private model answer
    and marking criteria. No answers or hints in question text. Use distinct tasks.""",
        {**await context(db, body), "formats": formats},
    )
    if len(result.questions) != len(formats) or any(
        bool(q.options) != (f == "Multiple choice")
        for q, f in zip(result.questions, formats)
    ):
        raise HTTPException(502, "Question formats did not match. Please retry.")
    questions = [
        {"format": f, **q.model_dump(include={"prompt", "concept", "options"})}
        for q, f in zip(result.questions, formats)
    ]
    return await start(
        db,
        body,
        "assessment",
        body.topic,
        {"questions": questions},
        [""] * len(questions),
        result.model_dump(),
    )


def expired(row):
    end = row["scenario_data"].get("deadline")
    return bool(end and datetime.now(timezone.utc) >= datetime.fromisoformat(end))


def valid_answer(q, a):
    if not q["options"] or not a:
        return True
    if not q.get("multiple"):
        return a in q["options"]
    try:
        selected = json.loads(a)
        return (
            isinstance(selected, list)
            and bool(selected)
            and all(isinstance(v, str) and v in q["options"] for v in selected)
            and len(selected) == len(set(selected))
        )
    except (ValueError, RecursionError):
        return False


async def draft(db, row, body):
    if expired(row):
        raise HTTPException(409, "Time is up. Submit the saved answers.")
    questions = row["scenario_data"]["environment"]["questions"]
    if len(questions) != len(body.answers) or any(
        not valid_answer(q, a) for q, a in zip(questions, body.answers)
    ):
        raise HTTPException(422, "Check answer count and choices.")
    return public(await change(db, row, responses=body.answers))


def numeric_match(answer, value, tolerance):
    import re
    from decimal import Decimal

    a = answer.strip()
    if not re.fullmatch(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d{1,3})?", a):
        return False
    return abs(Decimal(a) - Decimal(str(value))) <= Decimal(str(tolerance))


async def grade(db, row, provider):
    data = row["scenario_data"]
    questions = [StoredQuestion.model_validate(q) for q in data["private"]["questions"]]
    answers = row["user_responses"]
    if (
        len(data["environment"]["questions"]) != len(questions)
        or len(answers) != len(questions)
        or not any(a.strip() for a in answers)
        or any(
            not valid_answer(q, a)
            for q, a in zip(data["environment"]["questions"], answers)
        )
    ):
        raise HTTPException(422, "Save at least one valid answer before submitting.")
    open_items = [
        {"question": q.prompt, "rubric": q.explanation, "response": a}
        for q, a in zip(questions, answers)
        if not q.options and q.numeric_value is None and a.strip()
    ]
    next_step = "Revisit the explanations and retest missed concepts."
    reviews = []
    if open_items:
        marks = await ask(
            provider,
            Marks,
            """Assess each supplied answer once in order. Give specific corrections, what was understood, missing reasoning, an example model answer and one recommended exercise.
        Use correct for valid synonyms and alternate derivations. If the answer explains a correct relevant mechanism but omits the name, example or another requested part it MUST receive partial. Use incorrect only for no relevant understanding or fundamentally reversed reasoning. Do not penalize wording. Review code statically, never claim execution.""",
            {
                "tasks": open_items,
                "mission": data["environment"].get("brief", ""),
                "teaching_defaults": await teaching_guidance(db),
            },
        )
        if len(marks.reviews) != len(open_items):
            raise HTTPException(502, "One evaluation was missing. Retry submission.")
        reviews = list(marks.reviews)
        next_step = marks.next_step
    out = []
    for q, a in zip(questions, answers):
        if not a.strip() or q.options or q.numeric_value is not None:
            correct = q.options[q.correct_index] if q.options else ""
            matched = a == correct
            if q.numeric_value is not None:
                correct = f"{q.numeric_value:g} ± {q.tolerance:g}"
                matched = numeric_match(a, q.numeric_value, q.tolerance)
            if data["environment"].get("week") and q.correct_indices:
                choices = [q.options[i] for i in q.correct_indices]
                correct = ", ".join(choices)
                matched = bool(a) and set(json.loads(a)) == set(choices)
                if a:
                    a = ", ".join(json.loads(a))
            feedback = {
                "verdict": "unanswered"
                if not a.strip()
                else "correct"
                if matched
                else "incorrect",
                "model_answer": correct,
                "improvement": q.explanation,
            }
        else:
            feedback = reviews.pop(0).model_dump()
        out.append(
            {"concept": q.concept, "question": q.prompt, "answer": a, **feedback}
        )
    if data["environment"].get("week"):
        for review, quote in zip(out, data["private"]["citations"]):
            review["improvement"] = (
                review.get("improvement", "")
                + " · From your lesson — "
                + quote[:320]
                + ("…" if len(quote) > 320 else "")
            )
    if row["scenario_type"] == "challenge":
        for review, solution in zip(out, data["private"]["solutions"]):
            review["solution"] = solution
    return await finish(db, row, report_for(out, next_step))


class Challenge(Setup):
    track: Literal[
        "Adaptive",
        "Logical reasoning",
        "Coding",
        "Critical thinking",
        "Problem solving",
        "Subject mission",
    ]


class Step(Strict):
    skill: Short
    task: Text
    hint: Text
    starter: str = Field(max_length=2500)
    solution: list[Text] = Field(min_length=2, max_length=6)


class Mission(Strict):
    name: Short
    brief: Text
    steps: list[Step] = Field(min_length=2, max_length=4)


async def mission(db, body, provider):
    result = await ask(
        provider,
        Mission,
        """Create a hands-on mission matching the chosen track, level and topic.
    Use a real-world constraint and exactly 3 increasingly hard linked steps. Require producing or critiquing something,
    not selecting options. Include all relevant data. Give a short nudge, and separately a PRIVATE worked solution
    broken into 2 to 4 distinct solution strings for EVERY task. Keep each skill name under 80 characters. Use an inert starter snippet only where coding is appropriate; otherwise empty.
    For Adaptive choose a suitable track based on goals.""",
        {**await context(db, body), "track": body.track},
    )
    questions = [
        {
            "concept": s.skill,
            "prompt": s.task,
            "hint": s.hint,
            "starter": s.starter,
            "options": [],
        }
        for s in result.steps
    ]
    rubrics = [
        {
            "concept": s.skill,
            "prompt": s.task,
            "options": [],
            "correct_index": -1,
            "explanation": "\n".join(s.solution)[:1600],
        }
        for s in result.steps
    ]
    return await start(
        db,
        body,
        "challenge",
        result.name,
        {"questions": questions, "brief": result.brief},
        [""] * len(questions),
        {"questions": rubrics, "solutions": [s.solution for s in result.steps]},
    )

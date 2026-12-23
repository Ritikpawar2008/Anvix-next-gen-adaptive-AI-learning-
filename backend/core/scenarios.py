"""State machine for fictional role-play, parameter trials and decision environments."""

from typing import Literal

from fastapi import HTTPException
from pydantic import Field, FiniteFloat, create_model, model_validator

from core.mentor_store import now
from core.learning_profile import Level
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

Layout = Literal[
    "Courtroom", "Consultation", "Business", "Experiment", "Code", "Meeting", "Field"
]
ACTIONS = {
    "Courtroom": [
        "Question",
        "Present evidence",
        "Argue",
        "Object",
        "Respond to objection",
        "Rule",
    ],
    "Consultation": [
        "Take history",
        "Request investigation",
        "Interpret results",
        "Escalate",
        "Plan next step",
    ],
    "Business": [
        "Ask stakeholder",
        "Set a budget",
        "Change strategy",
        "Negotiate",
        "Decide",
    ],
    "Experiment": [
        "Predict",
        "Run trial",
        "Compare results",
        "Adjust design",
        "Explain",
    ],
    "Code": ["Inspect", "Trace", "Propose patch", "Test design", "Explain trade-offs"],
    "Meeting": ["Ask", "Answer", "Negotiate", "Propose", "Resolve"],
    "Field": ["Inspect", "Ask", "Act", "Decide", "Reassess"],
}


class Scenario(Setup):
    layout: Layout | Literal["Auto"] = "Auto"
    role: str = Field(default="", max_length=100)
    rounds: int = Field(default=5, ge=2, le=12)


class Category(Strict):
    domain: Short
    level: Level


class Pitch(Strict):
    title: Short
    role: str = Field(min_length=1, max_length=100)
    situation: Short
    layout: Layout


class Catalogue(Strict):
    first: Pitch
    second: Pitch
    third: Pitch

    @property
    def choices(self):
        return [self.first, self.second, self.third]


async def suggest(db, category, provider):
    from uuid import uuid4

    setup = Setup(
        request_id=uuid4(),
        domain=category.domain,
        topic=category.domain,
        level=category.level,
    )
    recent = await db.rows(
        "simulation_runs",
        params={
            "scenario_type": "eq.simulation",
            "select": "title,topic:scenario_data->config->>topic",
            "order": "started_at.desc",
            "limit": 12,
        },
    )
    result = await ask(
        provider,
        Catalogue,
        "Design three distinct fictional scenario choices for this learner's education, goals, level and relevant syllabus. Avoid recent situations. Give each a unique title (under 60 characters), appropriate layout, short student role (under 60 characters) and a concrete one-sentence situation under 140 characters with a constraint and a decision. Only use Code for programming, Experiment for variable trials, Courtroom for legal proceedings, Consultation for fictional patients, Meeting for dialogue and Field for other investigations. Avoid risky materials. No solution or hints. Use the domain as the subject.",
        {**await context(db, setup), "avoid": recent},
    )
    if len({p.situation.casefold() for p in result.choices}) != 3:
        raise HTTPException(502, "Not enough distinct choices. Please refresh.")
    return {"choices": result.choices}


class Actor(Strict):
    name: Short
    role: Short


class Resource(Strict):
    label: Short
    detail: Text


class Gauge(Strict):
    label: Short
    unit: str = Field(max_length=50)
    low: float = Field(ge=-1e10, le=1e10, allow_inf_nan=False)
    high: float = Field(ge=-1e10, le=1e10, allow_inf_nan=False)
    value: float = Field(ge=-1e10, le=1e10, allow_inf_nan=False)

    @model_validator(mode="after")
    def limits(self):
        if not self.low <= self.value <= self.high or self.high <= self.low:
            raise ValueError("Invalid range")
        return self


class World(Strict):
    name: Short
    layout: Layout
    objectives: list[Short] = Field(min_length=1, max_length=4)
    background: Text
    student_role: Short
    actors: list[Actor] = Field(min_length=1, max_length=5)
    resources: list[Resource] = Field(min_length=1, max_length=6)
    rules: list[Short] = Field(min_length=1, max_length=5)
    criteria: list[Short] = Field(min_length=2, max_length=5)
    situation: Text
    decision: Short
    controls: list[Gauge] = Field(max_length=4)
    indicators: list[Gauge] = Field(max_length=5)
    code: str = Field(max_length=3000)
    developments: list[Text] = Field(min_length=1, max_length=5)


class Action(Version):
    verb: Short
    actor: int = Field(ge=0, le=4)
    evidence: list[int] = Field(default_factory=list, max_length=30)
    settings: list[FiniteFloat] = Field(default_factory=list, max_length=4)
    code: Answer = ""
    reasoning: Text


class Dialogue(Strict):
    reply: Text
    consequence: Text
    next_decision: Short
    discoveries: list[Resource] = Field(max_length=2)
    code: str = Field(max_length=3000)


class Reaction(Dialogue):
    readings: list[FiniteFloat] = Field(max_length=5)


async def build(db, body, provider, *, avoid=None):
    config = {
        **await context(db, body),
        "avoid_recent_scenarios":avoid or [],
        "preferred_layout": body.layout,
        "requested_role": body.role,
        "rounds": body.rounds,
    }
    world = await ask(
        provider,
        World,
        """Design an immersive fictional training scenario, playable for the specified number of decisions.
    If Auto, choose the layout best suited to the task. Otherwise use the preferred layout. Honour requested roles.
    Actors are OTHER participants only, never include the student or their own role. Name participants and their roles. Give concrete, readable resources, real constraints and an opening decision.
    Developments are PRIVATE possible events or facts to reveal based on the learner's decisions. No spoilers elsewhere.
    Courtroom: fictional brief, parties, exhibits, a role explicitly called Witness, judge and opposing counsel unless played by the student, objections and advocacy.
    Consultation: simulated history, safety and escalation, supervised reasoning only, never real treatment.
    Business: concrete budget/market, numeric decision controls and consequence indicators.
    Experiment: safe virtual investigation, numeric input controls and measurable outputs, units and physically
    defensible relationships. Code: inert short sample or system trace, troubleshooting or defensive awareness only.
    Meeting: participants with competing goals. Field: custom resources appropriate for the subject.
    Controls are inputs and indicators are outputs. Use numbers within low and high, high > low. Empty arrays
    if irrelevant. Empty code outside Code. Criteria must be assessable skills, not expected answers.""",
        config,
    )
    if (
        (body.layout != "Auto" and world.layout != body.layout)
        or (
            world.layout in ("Business", "Experiment")
            and not (world.controls and world.indicators)
        )
        or (world.layout == "Code" and not world.code.strip())
    ):
        raise HTTPException(
            502, "The generated workspace lacked required controls. Please retry."
        )
    env = world.model_dump(exclude={"developments"})
    if world.layout in {"Courtroom", "Meeting", "Consultation"}:
        env.update(controls=[], indicators=[])
    env["verbs"] = ACTIONS[world.layout]
    if world.layout == "Courtroom" and not any(
        v in world.student_role.lower() for v in ("judge", "magistrate", "justice")
    ):
        env["verbs"] = [v for v in env["verbs"] if v != "Rule"]
    return await start(
        db,
        body,
        "simulation",
        world.name,
        env,
        [],
        {"developments": world.developments, "initial": env},
    )


def snapshot(row):
    data = row["scenario_data"]
    return {
        "setup": data["config"],
        "current": data["environment"],
        "history": row["user_responses"],
        "possible_developments": data["private"]["developments"],
    }


async def respond(db, row, body, provider):
    data = row["scenario_data"]
    env = data["environment"]
    if len(row["user_responses"]) >= data["config"]["rounds"]:
        raise HTTPException(409, "All turns played. Request your report.")
    if (
        body.verb not in ACTIONS[env["layout"]]
        or body.verb not in env["verbs"]
        or body.actor >= len(env["actors"])
        or any(i < 0 or i >= len(env["resources"]) for i in body.evidence)
        or len(body.settings) != len(env["controls"])
        or any(
            not c["low"] <= v <= c["high"]
            for c, v in zip(env["controls"], body.settings)
        )
        or (body.code and env["layout"] != "Code")
    ):
        raise HTTPException(
            422,
            "Choose available actions, evidence and values within the displayed ranges.",
        )
    action = {
        "verb": body.verb,
        "actor": env["actors"][body.actor],
        "evidence": [
            env["resources"][i]["label"] for i in dict.fromkeys(body.evidence)
        ],
        "settings": body.settings,
        "code": body.code,
        "reasoning": body.reasoning,
    }
    result = await ask(
        provider,
        Reaction if env["indicators"] else Dialogue,
        """React to one student action, role-playing the selected actor. Reply in character with continuity.
    The learner has ALREADY spoken. Reply as the ADDRESSEE specified by student_action.actor, never rephrase
    the learner's question as your own or act on the student's behalf. A witness answers as a witness.
    Do not accept a claim as evidence without support. Preserve prior rulings, decisions and facts. Model a plausible consequence.
    Use selected exhibits and any settings. Explain numeric consequences with brief calculations and units.
    For investigation, questioning or inspection reveal relevant evidence as discoveries. Do not repeat existing resources.
    For Code, reason about the trace without executing anything; code may contain a revised snippet if necessary, otherwise empty.
    Keep next_decision under 140 characters. Limit discoveries to 0-2 and keep resource labels under 100 characters. Return readings for indicators only, never controls. Return the complete new numeric indicator values in EXACT displayed order, each in range, keeping unchanged
    values if not affected. Empty readings if no indicators. If stuck or requesting help, give a small reasoning hint without revealing the solution. Ask a new decision question. Do not grade or end the exercise.""",
        {
            **snapshot(row),
            "required_readings":[dict(position=i,minimum=v["low"],maximum=v["high"],current=v["value"]) for i,v in enumerate(env["indicators"])],
            "student_action": action,
            "teaching_defaults": await teaching_guidance(db),
        },
    )
    if not env["indicators"]:
        result = Reaction(**result.model_dump(), readings=[])
    if len(result.readings) != len(env["indicators"]) or any(
        not m["low"] <= v <= m["high"]
        for m, v in zip(env["indicators"], result.readings)
    ):
        raise HTTPException(
            502,
            "The readings were inconsistent. The previous turn is intact. Try again.",
        )
    new = {
        **env,
        "decision": result.next_decision,
        "situation": result.consequence,
        "controls": [dict(c, value=v) for c, v in zip(env["controls"], body.settings)],
        "indicators": [
            dict(c, value=v) for c, v in zip(env["indicators"], result.readings)
        ],
        "resources": env["resources"]
        + [
            d.model_dump()
            for d in result.discoveries
            if d.label not in {r["label"] for r in env["resources"]}
        ],
    }
    if env["layout"] == "Code":
        new["code"] = result.code or body.code or env["code"]
    turn = {**action, **result.model_dump(exclude={"code"}), "at": now()}
    return public(
        await change(db, row, responses=[*row["user_responses"], turn], environment=new)
    )


async def evaluate(db, row, provider):
    if not row["user_responses"]:
        raise HTTPException(422, "Make a decision before requesting feedback.")
    criteria = row["scenario_data"]["environment"]["criteria"]
    keys = {f"skill_{i + 1}": criterion for i, criterion in enumerate(criteria)}
    schema = create_model(
        "Debrief",
        __base__=Strict,
        next_step=(Short, ...),
        **{key: (Feedback, ...) for key in keys},
    )
    result = await ask(
        provider,
        schema,
        """Evaluate the learner's observed decisions separately for each of the numbered skills.
    Keep next_step under 140 characters. Limit each feedback field to a single concise sentence under 320 characters. Cite specific choices and consequences, missing evidence and a better alternative. Use partial for some valid reasoning.
    Only history entries' reasoning, verb, selected evidence, settings and code are student actions.
    Never attribute actor replies, consequences, model suggestions or possible developments to the learner.
    Do not award credit for unperformed steps. Provide a concrete next exercise.""",
        {
            **snapshot(row),
            "skills": keys,
            "teaching_defaults": await teaching_guidance(db),
        },
    )
    out = [
        {
            "concept": label,
            "question": label,
            "answer": "See decision timeline",
            **getattr(result, key).model_dump(),
        }
        for key, label in keys.items()
    ]
    return await finish(db, row, report_for(out, result.next_step))

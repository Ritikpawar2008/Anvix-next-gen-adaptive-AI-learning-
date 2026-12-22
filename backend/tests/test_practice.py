import asyncio
from uuid import uuid4

import pytest
from core.assessment import Draft, Question, draft
from core.learning_profile import Profile
from core.practice import public, report_for
from core.scenarios import Action, Gauge, respond
from fastapi import HTTPException
from fastapi import Response
from fastapi.testclient import TestClient
from main import app
from pydantic import ValidationError
from routers.simulation import recommend


def test_first_correct_answer_is_not_a_weakness():
    class Store:
        async def rows(self, table, params):
            if table == "profiles":
                return [{"learning_goal": ""}]
            if table == "twin_concept_states":
                return [
                    dict(subject="Math", topic="Ratio", mastery_score=0.5,
                         questions_attempted=1, questions_correct=1),
                    dict(subject="Math", topic="Sets", mastery_score=0.3,
                         questions_attempted=2, questions_correct=1),
                ]
            return []

    items = asyncio.run(recommend(Response(), Store()))
    assert [item["reason"] for item in items] == [
        "Reinforce a new concept", "Review a weak concept"
    ]


def test_requires_identity():
    with TestClient(app) as client:
        for path in [
            "auth/learning-profile",
            "simulation/runs",
            "simulation/runs/" + str(uuid4()),
        ]:
            assert client.get("/api/v1/" + path).status_code == 401
        for path in [
            "evaluator/assessment",
            "simulation/runs",
            "simulation/runs/" + str(uuid4()) + "/act",
        ]:
            assert client.post("/api/v1/" + path, json={}).status_code == 401


def test_profile_validation():
    assert Profile(
        domains=["Research", "Music"],
        goals=["Learn"],
        details={"Music": "Ear training"},
    )
    for data in [
        dict(domains=["Math", "math"], goals=["Learn"]),
        dict(user_id=str(uuid4()), deferred=True),
        dict(domains=[], goals=[]),
    ]:
        with pytest.raises(ValidationError):
            Profile(**data)


def test_assessment_bounds_and_timer():
    with pytest.raises(ValidationError):
        Question(
            prompt="Choose",
            options=["a", "b"],
            correct_index=2,
            concept="q",
            explanation="a",
        )
    with pytest.raises(HTTPException) as e:
        asyncio.run(
            draft(
                None,
                {"scenario_data": {"deadline": "2001-01-01T00:00:00+00:00"}},
                Draft(revision=0, answers=["Late"]),
            )
        )
    assert e.value.status_code == 409


def test_private_material_is_not_returned():
    row = dict(
        id="test",
        title="Title",
        scenario_type="assessment",
        status="in_progress",
        user_responses=[],
        result=None,
        score=None,
        started_at="now",
        completed_at=None,
        scenario_data=dict(
            config={}, environment={}, rev=1, private={"solution": "secret"}
        ),
    )
    assert "secret" not in str(public(row))
    reviews = [
        dict(verdict=v, concept=v)
        for v in ["correct", "partial", "incorrect", "unanswered"]
    ]
    assert report_for(reviews, "retry")["weak"] == [
        "partial",
        "incorrect",
        "unanswered",
    ]


def test_scenario_bounds_and_unknown_actions():
    with pytest.raises(ValidationError):
        Gauge(label="Force", unit="N", value=11, low=0, high=10)
    with pytest.raises(ValidationError):
        Action(
            verb="Act", actor=0, settings=[float("nan")], revision=0, reasoning="Test"
        )
    action = Action(
        verb="Declare victory", actor=0, settings=[], revision=1, reasoning="Test"
    )
    row = {
        "scenario_data": {
            "environment": {"layout": "Meeting"},
            "config": {"rounds": 3},
        },
        "user_responses": [],
    }
    with pytest.raises(HTTPException) as e:
        asyncio.run(respond(None, row, action, None))
    assert e.value.status_code == 422

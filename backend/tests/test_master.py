"""Deterministic release checks. No provider credentials or network."""

from datetime import date, datetime, timezone
import asyncio
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from core.assessment import numeric_match
from core.planner import compose
from core.profile_settings import Settings, Notices
from routers.reminders import Device, due, digest
from core.teaching import Comparison, checked_comparison
from main import app


def test_schedule_and_device_auth():
    c = TestClient(app)
    for method, path in [
        ("GET", "twin/plan"),
        ("POST", "twin/plan/complete"),
        ("POST", "simulation/scheduled"),
        ("GET", "reminders"),
        ("POST", "reminders/subscribe"),
        ("POST", "reminders/unsubscribe"),
        ("POST", "reminders/dispatch"),
    ]:
        assert c.request(method, "/api/v1/" + path).status_code == 401


def test_timezone_quiet_hours_and_pending():
    prefs = Notices(timezone="Asia/Kolkata", at="06:00", pending=True, assessments=True)
    assert not due(prefs, datetime(2026, 9, 21, 1, tzinfo=timezone.utc))
    assert due(prefs, datetime(2026, 9, 21, 2, tzinfo=timezone.utc))
    assert not due(prefs, datetime(2026, 9, 21, 18, tzinfo=timezone.utc))
    assert (
        len(digest(dict(weeks=[{"state": "required"}], pending=[{"id": "abc"}]), prefs))
        == 2
    )
    with pytest.raises(ValidationError):
        Notices(timezone="../invalid")


@pytest.mark.parametrize(
    "endpoint",
    [
        "http://localhost/test",
        "https://fcm.googleapis.com.invalid/p",
        "https://fcm.googleapis.com@localhost/f",
        "https://127.0.0.1/",
        "https://fcm.googleapis.com:1234/test",
    ],
)
def test_push_destinations(endpoint):
    with pytest.raises(ValidationError):
        Device(endpoint=endpoint, keys={"auth": "a" * 22, "p256dh": "a" * 87})


def test_learning_budget_and_competence():
    settings = Settings()
    settings.teaching.daily_minutes = 35
    doc = dict(
        id="document",
        outline=dict(
            subjects="Science",
            units="Energy\nForce",
            prerequisites="Energy -> Force",
            difficulty="Force | hard",
        ),
    )
    day = date(2026, 10, 6)
    result = compose(settings, [doc], [], [], [], day)
    assert len(result["tasks"]) == 1
    task = result["tasks"][0]
    assert task["name"] == "Force" and task["minutes"] == 35
    assert result["forecast"][0]["name"] == "Energy"
    settings.agenda = {"done": {task["id"]: {**task, "day": day.isoformat()}}}
    after = compose(settings, [doc], [], [], [], day)
    assert not after["tasks"] and after["coverage"] == 1 and not after["evidence"]
    assert after["streak"] == 1
    assert (
        compose(settings, [doc], [], [], [], date(2026, 10, 7))["tasks"][0]["name"]
        == "Energy"
    )


def test_revision_due_and_simulation_interval():
    settings = Settings()
    settings.teaching.simulation_days = 14
    state = dict(
        subject="Math",
        topic="Counting",
        next_revision_at="2026-09-02T00:00:00+00:00",
        questions_attempted=2,
        mastery_score=0.2,
    )
    row = dict(
        status="completed",
        completed_at="2026-09-04T10:00:00+00:00",
        scenario_type="simulation",
        score=60,
    )
    p = compose(settings, [], [state], [row], [], date(2026, 9, 5))
    assert p["tasks"][0]["kind"] == "Revise"
    assert p["weak"][0]["quality"] == "Early evidence"
    assert p["simulation"] == "2026-09-18" and p["average"] is None


def test_numerical_tolerance():
    assert numeric_match("2.01", 2, 0.01)
    assert numeric_match("2e-3", 0.002, 0)
    for s in ["2.0101", "NaN", "Infinity", "2+0", "2 kg"]:
        assert not numeric_match(s, 2, 0.01)


def test_grounded_comparison():
    review = Comparison(
        outcome="correction",
        reference=1,
        quote="length times width",
        difference="Area uses a product.",
    )
    assert (
        checked_comparison(
            review, [{"source": "Notes", "text": "length times\nwidth."}]
        )["source"]
        == "Notes"
    )
    assert (
        checked_comparison(review, [{"source": "Notes", "text": "a different claim"}])[
            "outcome"
        ]
        == "uncertain"
    )
    assert "source" not in checked_comparison(None, [])


def test_partial_submission_no_blank_evidence(monkeypatch):
    from core import assessment

    async def done(db, row, report):
        return report

    monkeypatch.setattr(assessment, "finish", done)
    private = [
        dict(
            concept="Test",
            prompt="Calculate",
            explanation="Product",
            options=[],
            correct_index=-1,
            numeric_value=2,
            tolerance=0.01,
        )
    ] * 2
    row = dict(
        scenario_type="assessment",
        scenario_data={
            "private": {"questions": private, "citations": ["Evidence"] * 2},
            "environment": {
                "week": "w",
                "questions": [{"options": []}, {"options": []}],
            },
        },
        user_responses=["2.01", ""],
    )
    report = asyncio.run(assessment.grade(None, row, None))
    assert report["score"] == 50 and [r["verdict"] for r in report["reviews"]] == [
        "correct",
        "unanswered",
    ]

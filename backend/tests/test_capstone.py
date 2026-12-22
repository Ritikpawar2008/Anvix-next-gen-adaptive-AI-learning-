"""Cross-module regression cases requiring neither credentials nor service quota."""

import asyncio
from datetime import datetime, date, timezone
from fastapi.testclient import TestClient
from uuid import uuid4
import pytest
from fastapi import HTTPException
from core import weekly, assessment
from core.academic import Outline, scope
from core.teaching import provider_schema
from core.scenarios import Catalogue
from core.visual_engine.math_plot import explicit_plot, _compute_dataset
from core.profile_settings import Teaching, guidance
from routers.mentor import LessonSpeech


def test_new_routes_require_identity():
    from main import app

    client = TestClient(app)
    for method, path in [
        ("get", "notes/academic/progress"),
        ("get", "notes/academic/syllabi"),
        ("post", f"notes/{uuid4()}/syllabus"),
        ("put", f"notes/{uuid4()}/syllabus"),
        ("post", "simulation/suggestions"),
        ("get", "evaluator/weekly"),
        ("post", "evaluator/weekly/2026-01-05"),
    ]:
        assert client.request(method, "/api/v1/" + path).status_code == 401


def test_card_review_route_changes_actual_evidence(monkeypatch):
    from routers import smart_notes
    from core.study_cards import CardText, make_card, Review

    card = make_card(CardText(question="Speed?", answer="Distance per unit time"))

    async def one(*args):
        return {
            "source_type": "deck",
            "metadata": {"cards": [card]},
            "updated_at": "then",
        }

    async def update(db, row, expected, changes):
        return {**row, **changes}

    monkeypatch.setattr(smart_notes, "one", one)
    monkeypatch.setattr(smart_notes, "update", update)
    reviewed = asyncio.run(
        smart_notes.review_card(
            uuid4(), card["id"], Review(known=True, version="then"), None
        )
    )
    assert reviewed["metadata"]["cards"][0]["streak"] == 1


def test_refused_graph_stays_suppressed_after_commit_preparation():
    from tests.test_continuous import turn,valid_lesson_json
    from routers.mentor import _apply_hybrid_visual
    from core.teaching import Lesson
    plan=Lesson.model_validate_json(valid_lesson_json())
    plan.visual=None
    asyncio.run(_apply_hybrid_visual(plan,None,"Plot y = x^2 + sin(x)"))
    turn(plan)
    assert plan.diagram=="unavailable" and plan.transcript()["commands"]==[]

def test_regular_paper_never_requests_multi_select_keys():
    assert (
        "correct_indices"
        not in provider_schema(assessment.Paper)["$defs"]["Question"]["properties"]
    )


def test_title_schema_preserved():
    pitch = provider_schema(Catalogue)["$defs"]["Pitch"]
    assert (
        "title" in pitch["properties"]
        and set(pitch["required"]) <= pitch["properties"].keys()
    )


def test_voice_locale():
    assert "Latin script" in guidance(Teaching(language="Hinglish"))
    assert (
        LessonSpeech(language="Hindi", segments=[{"text": "नमस्ते"}]).language == "Hindi"
    )
    with pytest.raises(ValueError):
        LessonSpeech(language="Marathi", segments=[{"text": "test"}])


def test_ist_sunday_and_user_scope():
    assert weekly.monday(datetime(2026, 12, 20, 18, 29, tzinfo=timezone.utc)) == date(
        2026, 12, 14
    )
    assert weekly.monday(datetime(2026, 12, 20, 18, 30, tzinfo=timezone.utc)) == date(
        2026, 12, 21
    )
    assert weekly.run_id("a", "2026-12-14") != weekly.run_id("b", "2026-12-14")


def test_only_committed_completion_counts():
    class DB:
        async def rows(self, table, params):
            if table == "mentor_messages":
                assert (
                    params["metadata->>completed"] == "eq.true"
                    and params["role"] == "eq.assistant"
                )
                return [
                    dict(
                        session_id="one",
                        created_at="2026-12-15T00:00:00Z",
                        content=t,
                        topic="Mechanics",
                        subject="Science",
                        turn=t,
                    )
                    for t in ["good", "failed"]
                ]
            assert table == "mentor_canvas_states"
            return [{"session_id": "one", "turns": ["good"]}]

    weeks = asyncio.run(weekly.completed(DB()))
    assert [l["text"] for l in weeks["2026-12-14"]] == ["good"]


def test_confirmed_scope_only():
    class DB:
        async def rows(self, table, params):
            assert params["metadata->syllabus"] == "not.is.null"
            return [
                {"outline": None},
                {
                    "id": "doc",
                    "title": "original",
                    "outline": Outline(
                        institution="private",
                        course="Science",
                        semester="3",
                        subjects="Motion",
                        units="Velocity\nInertia",
                        outcomes="",
                        uncertainty="",
                    ).model_dump(),
                },
            ]

    context = asyncio.run(scope(DB(), "Inertia"))
    assert (
        len(context) == 1
        and context[0]["topics"].startswith("Inertia")
        and "private" not in str(context)
    )


@pytest.mark.parametrize("v", ["[]", '["1","1"]', '["3"]', "1", "{}", "invalid"])
def test_invalid_selection(v):
    assert not assessment.valid_answer({"multiple": True, "options": ["1", "2"]}, v)


def test_no_blank_weekly_submission():
    row = {
        "scenario_data": {
            "private": {
                "questions": [
                    dict(
                        concept="X",
                        prompt="A",
                        options=[],
                        correct_index=-1,
                        explanation="Y",
                    )
                ]
            },
            "environment": {"week": "w", "questions": [{"options": []}]},
        },
        "user_responses": [" "],
    }
    with pytest.raises(HTTPException) as e:
        asyncio.run(assessment.grade(None, row, None))
    assert e.value.status_code == 422


def test_multi_select_grading(monkeypatch):
    async def capture(db, row, report):
        return report

    monkeypatch.setattr(assessment, "finish", capture)
    q = dict(
        concept="X",
        prompt="Select",
        options=["A", "B", "C"],
        correct_index=0,
        correct_indices=[0, 2],
        explanation="Y",
    )
    row = {
        "scenario_type": "assessment",
        "scenario_data": {
            "private": {"questions": [q], "citations": ["recap"]},
            "environment": {
                "week": "w",
                "questions": [{"options": q["options"], "multiple": True}],
            },
        },
    }
    for a, score in [('["C","A"]', 100), ('["A"]', 0)]:
        row["user_responses"] = [a]
        assert asyncio.run(assessment.grade(None, row, None))["score"] == score


def test_unsupported_expression_never_plots_prefix():
    for eq in ["y=x^3", "y=x^2 + sin(x)", "y=x/2", "y=x+1 and y=x-2"]:
        assert explicit_plot(eq) is None
    spec = explicit_plot("Plot y = 2x² − 3x + 1")
    assert spec.params == {"a": 2, "b": -3, "c": 1}
    dataset = _compute_dataset(spec)
    assert all(
        abs(y - (2 * x * x - 3 * x + 1)) < 1e-6
        for x, y in dataset["curves"][0]["points"]
    )

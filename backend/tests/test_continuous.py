"""Continuous section, assessment, memory and lifecycle invariants."""
import pytest
from pydantic import ValidationError
from core.conversation import prepare_context, prepare_lesson, memory, section_for
from types import SimpleNamespace
from core.teaching import Command, Board, Lesson, apply_plan, _sanitize_command_dict
from tests.test_mentor_reliability import valid_lesson_json


def turn(plan, messages=None, finish=False, check="What and why?"):
    row={"messages":messages or [],"canvas":[]}
    context={"question":"Why?", "finish_requested":finish,"interruption":True,
             "outstanding_check":check,"active_topic":plan.topic,"active_subject":plan.subject}
    return prepare_lesson(row,plan,context)


@pytest.mark.parametrize("results,expected", [
    (["demonstrated","demonstrated"], "correct"),
    (["demonstrated","missing"], "partial"),
    (["misconception","missing"], "incorrect"),
])
def test_required_parts_and_closure(results,expected):
    plan=Lesson.model_validate_json(valid_lesson_json())
    plan=Lesson.model_validate({**plan.model_dump(), "intent":"answer", "recap":"Summary",
        "findings":[{"requirement":str(i),"result":v} for i,v in enumerate(results)]})
    response=turn(plan)
    assert plan.evaluation==expected
    assert response["completed"]==(expected=="correct")
    assert plan.feedback
    if response["completed"]:
        assert plan.segments[-1].narration.startswith("Lesson complete.")
        assert response["summary"]["understanding"]==expected
    else:
        assert plan.check and plan.weakness


def test_unassessed_recap_and_clarification_never_give_credit():
    plan=Lesson.model_validate_json(valid_lesson_json())
    plan.intent="clarify"
    plan.check=""
    plan.evaluation="correct"
    response=turn(plan)
    assert response["pending_check"]=="What and why?"
    assert not response["completed"] and plan.evaluation=="none"
    response=turn(plan,finish=True)
    assert response["completed"] and response["summary"]["understanding"]=="unassessed"


def test_correct_evidence_is_retained_when_the_response_also_recaps():
    plan=Lesson.model_validate_json(valid_lesson_json())
    plan=Lesson.model_validate({**plan.model_dump(),"intent":"recap","recap":"Review",
        "findings":[{"requirement":"Explain the idea","result":"demonstrated"}]})
    response=turn(plan)
    assert response["completed"] and plan.evaluation=="correct"


def test_assessment_contract_precedes_the_explanation():
    from core.teaching import provider_schema
    schema=provider_schema(Lesson)
    assert list(schema["properties"])[:5]==["intent","findings","evaluation","feedback","text"]
    assert {"findings","evaluation","feedback","intent"}<=set(schema["required"])


def test_legacy_student_content_and_unfinished_sections_are_reserved():
    a=Lesson.model_validate_json(valid_lesson_json())
    first=turn(a)
    earlier=[{**a.transcript(),**first,"role":"teacher"}]
    b=Lesson.model_validate_json(valid_lesson_json())
    second=turn(b,earlier)
    assert second["section"]["top"]==1200 and second["section"]["title"]=="Why?"
    assert a.commands[0].id!=b.commands[0].id
    later=apply_plan(Board(canvas=[]),b,second["section"])
    all_items=apply_plan(Board(canvas=later),a,first["section"])
    assert all_items[:len(later)]==later
    assert min(i["y"] for i in later)>max(i["y"]+i["h"] for i in all_items[len(later):])
    assert section_for({"messages":[],"canvas":all_items},"Next")["top"]==2400


def test_memory_retains_early_assessment_and_recent_narration():
    messages=[{"role":"teacher","text":"Proof","evaluation":"partial","weakness":"Missing units",
               "segments":[{"narration":"Spoken proof"}]}]*24
    history=memory(messages)
    assert len(history)==24
    assert history[0]["weakness"]=="Missing units"
    assert history[-1]["spoken"]==["Spoken proof"]


def test_old_extension_cannot_grade_a_follow_up_after_completion():
    context={"board":[]}
    previous={"check":"An optional question?", "completed":True, "text":"A recap", "role":"teacher"}
    row=dict(messages=[previous],topic="Maths",subject="Algebra",canvas=[])
    prepare_context(context,row,SimpleNamespace(current=None),SimpleNamespace(finish=False),previous)
    assert context["outstanding_check"]==""
    plan=Lesson.model_validate_json(valid_lesson_json())
    plan.intent="answer"
    plan.evaluation="incorrect"
    prepare_lesson(row,plan,context)
    assert plan.evaluation=="none" and not plan.feedback


def test_normalise_only_pixel_points_inside_the_declared_box():
    path=dict(op="add_path",id="line",x=20,y=50,w=40,h=30,points=[[20,50],[60,80]])
    assert Command.model_validate(_sanitize_command_dict(path)).points==[[0,0],[1,1]]
    path["points"][0]=[0,15]
    with pytest.raises(ValidationError):
        Command.model_validate(_sanitize_command_dict(path))

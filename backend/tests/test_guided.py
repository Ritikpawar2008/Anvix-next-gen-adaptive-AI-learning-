from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest

from main import app
from core.teaching import Command, Playback, Board, Lesson, Segment, apply_plan

LINE=dict(op="add_arrow",x=15,y=15,w=10,h=0,id="a")


def test_axis_aligned_strokes_keep_direction():
    horizontal=Command(**LINE)
    assert horizontal.h==1 and horizontal.points==[[0,0],[1,0]]
    vertical=Command(**dict(LINE,w=0,h=10,points=[[1,1],[1,0]]))
    assert vertical.w==1 and vertical.points==[[0,1],[0,0]]
    for fields in [dict(w=0),dict(op="add_rectangle"),dict(points=[[0,4],[1,0]]),
                   dict(points=[[False,0],[1,1]]),dict(h=-1),dict(y=1000)]:
        with pytest.raises(ValidationError):
            Command(**dict(LINE,**fields))


def test_segment_bounds_and_checkpoints():
    first=Segment(narration="First.",actions=[LINE])
    second=Segment(narration="Second.",actions=[dict(LINE,id="b")])
    lesson=Lesson(text="Notes",lesson_title="Title",topic="Topic",subject="Subject",
        difficulty="advanced",level="beginner",objective="Objective",diagram="arrows",segments=[first,second])
    messages=[{},dict(lesson.transcript(),role="teacher")]
    assert messages[1]["segments"][1]["start"]==1
    assert messages[1]["segments"][0]["subtitle"]==first.narration
    assert len(apply_plan(Board(canvas=[]),lesson))==2
    frame=dict(message=1,segment=0,fraction=.75,revealed=1)
    playback=Playback(current=frame)
    assert playback.interrupted(messages)
    assert playback.context(messages)[0]["keep_ids"]==["b"]
    assert not Playback(current=dict(frame,segment=1,fraction=1)).interrupted(messages)
    for bad in (dict(message=0),dict(message=3),dict(segment=4),dict(fraction=2),dict(revealed=3)):
        with pytest.raises(ValueError):
            Playback(current={**frame,**bad}).context(messages)
    with pytest.raises(ValidationError):
        Segment(narration=" ",actions=[])
    with pytest.raises(ValidationError):
        Segment(narration="One",actions=[LINE]*25)


def test_voice_requires_authentication():
    with TestClient(app) as client:
        for endpoint in ("speak","transcribe"):
            assert client.post("/api/v1/mentor/voice/"+endpoint,json={"text":"Hi"}).status_code==401

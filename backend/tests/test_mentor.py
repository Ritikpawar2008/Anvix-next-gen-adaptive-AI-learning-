"""Offline API integration with an in-memory PostgREST transport and Gemini test double."""
from types import SimpleNamespace
from uuid import uuid4
import json
import httpx
import pytest
from fastapi.testclient import TestClient
from main import app
from core.auth import get_current_user, AuthenticatedUser
from core.gemini import get_gemini_provider
from core.teaching import Command, Plan, Board, apply_plan
from core import mentor_store
from core.config import Settings

ROOT = "/api/v1/mentor"
SID = str(uuid4())
UID = str(uuid4())
RECT = dict(id="transport", op="add_rectangle", x=20,y=40,w=100,h=100)


@pytest.fixture
def api(monkeypatch):
    tables = {}
    seen = []
    def handle(req):
        params = req.url.params
        assert req.headers["authorization"] == "Bearer test"
        table=req.url.path.split("/")[-1]
        rows=tables.setdefault(table,[])
        if req.method=="POST":
            inserted=[]
            for body in json.loads(req.content):
                assert body["user_id"] == UID
                inserted.append(dict(body,id=SID if table=="mentor_sessions" else str(uuid4()),created_at="2026-01-01T00:00:00Z",updated_at="2026-01-01T00:00:00Z"))
            rows.extend(inserted)
            return httpx.Response(201,json=inserted)
        assert params["id" if table=="profiles" else "user_id"]=="eq."+UID
        def matches(row):
            for name,val in params.items():
                if not val.startswith("eq."):continue
                value=row["canvas_json"]["revision"] if name=="canvas_json->>revision" else row.get(name)
                if str(value)!=val[3:]:return False
            return True
        found=[r for r in rows if matches(r)]
        if req.method=="PATCH":
            for row in found: row.update(json.loads(req.content))
        if req.method=="DELETE":
            for row in found: rows.remove(row)
        return httpx.Response(200,json=found)
    async def generate(**kwargs):
        context=json.loads(kwargs["contents"])
        seen.append(context)
        cmd=RECT if len(seen)==1 else dict(RECT,op="highlight")
        return SimpleNamespace(text=json.dumps(dict(text="**Transport**",diagram="layers",commands=[cmd],
            check="What does TCP do?",evaluation="correct",references=[1,999])))
    async def stream(**kwargs):
        async def chunks():
            text=(await generate(**kwargs)).text
            for i in range(0,len(text),4):yield SimpleNamespace(text=text[i:i+4])
        return chunks()
    model=SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=generate,generate_content_stream=stream)))
    provider=SimpleNamespace(is_configured=True,default_model="test",get_client=lambda:model)
    app.dependency_overrides[get_current_user]=lambda:AuthenticatedUser(id=UID)
    app.dependency_overrides[get_gemini_provider]=lambda:provider
    monkeypatch.setattr(mentor_store,"get_settings",lambda:Settings(_env_file=None,supabase_url="https://example.invalid",supabase_anon_key="public"))
    original=httpx.AsyncClient
    monkeypatch.setattr(mentor_store.httpx,"AsyncClient",lambda **kwargs:original(transport=httpx.MockTransport(handle),**kwargs))
    try:
        with TestClient(app,headers={"Authorization":"Bearer test"}) as client:
            yield client,seen,provider
    finally:
        app.dependency_overrides.clear()


def test_auth_required():
    with TestClient(app) as client:
        assert client.get(ROOT+"/sessions").status_code==401
        assert client.post(ROOT+"/chat",json={}).status_code==401


def test_lesson_roundtrip(api):
    c,seen,provider=api
    base=ROOT+"/sessions"
    path=base+"/"+SID
    body=dict(topic="OSI",mode="Learn",canvas=[])
    assert c.post(base,json=dict(body,user_id=UID)).status_code==422
    assert c.post(base,json=body).status_code==201
    assert c.get(base+"/"+str(uuid4())).status_code==404
    assert c.patch(path,json={"title":"Networking"}).json()["title"]=="Networking"
    assert c.post(path+"/documents",data={"revision":0},files={"file":("bad.pdf",b"invalid","application/pdf")}).status_code==415
    doc=c.post(path+"/documents",data={"revision":0},files={"file":("lesson.txt",b"TCP supports reliable delivery","text/plain")})
    assert doc.json()["revision"]==1
    payload=dict(session_id=SID,question="Explain TCP",mode="Learn",revision=1)
    first=c.post(ROOT+"/chat",json=payload).json()
    assert first["canvas"][0]["id"]=="transport"
    assert first["messages"][-1]["evaluation"]=="none"
    assert first["messages"][-1]["sources"]==["lesson.txt · section 1"]
    assert c.post(ROOT+"/chat",json=payload).status_code==409
    second=c.post(ROOT+"/chat",json=dict(payload,mode="Practice",question="Reliable delivery",revision=2)).json()
    assert second["canvas"][0]["marked"]
    assert seen[-1]["outstanding_check"] and len(seen[-1]["history"])==2
    assert c.get(path+"/events").json()[-1]["evaluation"]=="correct"
    assert c.get(path).json()["canvas"]==second["canvas"]
    canvas=second["canvas"]+[dict(RECT,id="student",owner="student")]
    assert c.put(path+"/canvas",json=dict(revision=3,canvas=canvas)).json()["revision"]==4
    assert len(c.get(path+"/canvas").json()["canvas"])==2
    provider.is_configured=False
    assert c.post(ROOT+"/chat",json=dict(payload,revision=4)).status_code==503
    assert c.delete(path).status_code==200
    assert c.get(path).status_code==404


def test_model_commands_fail_closed():
    for extra in [dict(op="script"),dict(url="bad"),dict(x=1601),dict(op="add_path",points=[[2,3]])]:
        with pytest.raises(ValueError): Command(**{**RECT,**extra})
    board=Board(canvas=[dict(RECT,owner="student")])
    with pytest.raises(ValueError):
        apply_plan(board,Plan(text="test",diagram="test",commands=[dict(RECT,op="clear_selected")]))

def test_streamed_lesson(api):
    client,seen,_=api
    client.post(ROOT+"/sessions",json=dict(topic="Layers",canvas=[],mode="Quick Doubt"))
    res=client.post(ROOT+"/chat",json=dict(question="Transport?",mode="Quick Doubt",revision=0,stream=True,session_id=SID))
    chunks=[json.loads(line) for line in res.text.splitlines()]
    assert "".join(p.get("delta","") for p in chunks)=="**Transport**"
    assert chunks[-1]["lesson"]["canvas"][0]["id"]=="transport"
    assert seen[0]["mode"]=="Quick Doubt"


def test_overload_fallback_before_first_chunk(api):
    client,seen,provider=api
    models=provider.get_client().aio.models
    original=models.generate_content_stream
    provider.fallback_model="backup"
    verified_models=[]
    async def verify_model(name):
        verified_models.append(name)
        return name=="backup"
    provider.verify_model=verify_model
    calls=[]
    async def busy(**kwargs):
        calls.append(kwargs["model"])
        if kwargs["model"]=="test":
            error=RuntimeError()
            error.code=503
            raise error
        return await original(**kwargs)
    models.generate_content_stream=busy
    client.post(ROOT+"/sessions",json=dict(topic="Networks",canvas=[],mode="Revision"))
    res=client.post(ROOT+"/chat",json=dict(question="Transport?",mode="Revision",revision=0,stream=True,session_id=SID))
    packets=[json.loads(line) for line in res.text.splitlines()]
    assert calls==["test","test","backup"]
    assert verified_models==["backup"]
    assert [p["status"] for p in packets if "status" in p]==["preparing","retrying","switching","generating","whiteboard","ready"]
    assert packets[-1]["lesson"]["revision"]==1
    assert seen[0]["mode"]=="Revision"

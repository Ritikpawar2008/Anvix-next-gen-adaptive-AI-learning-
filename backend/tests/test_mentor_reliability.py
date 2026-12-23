"""Controlled reliability tests for AI Mentor retry, verification, fallback, continuity, and logging."""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json
import logging
from types import SimpleNamespace
from uuid import uuid4

from fastapi.testclient import TestClient
from google.genai.errors import ClientError, ServerError
import httpx
import pytest

from core import mentor_reliability as reliability
from core import mentor_store
from core.auth import AuthenticatedUser, get_current_user
from core.config import Settings
from core.gemini import GeminiClientProvider, get_gemini_provider, reset_model_cache
from core.teaching import teach
from main import app

ROOT = "/api/v1/mentor"
SID = str(uuid4())
UID = str(uuid4())
SECRET_KEY = "AIzaSY-CANARY-DO-NOT-LOG-SECRET-987654"
STUDENT_QUESTION = "CANARY_STUDENT_QUESTION_PHOTOSYNTHESIS_42"


def valid_lesson_json(title="Photosynthesis Basics", text="Plants turn light into chemical energy.", prefix=""):
    return json.dumps({
        "text": text,
        "lesson_title": title,
        "subject": "Biology",
        "topic": "Photosynthesis",
        "difficulty": "beginner",
        "level": "beginner",
        "objective": "Understand how plants capture light energy.",
        "diagram": "flow",
        "segments": [
            {
                "narration": "Plants absorb sunlight using chlorophyll in their leaves.",
                "actions": [
                    {"op": "add_rectangle", "id": f"{prefix}leaf", "x": 120, "y": 140, "w": 240, "h": 120, "color": "ink"}
                ],
            },
            {
                "narration": "They turn water and carbon dioxide into glucose and oxygen.",
                "actions": [
                    {"op": "add_text", "id": f"{prefix}glucose", "x": 420, "y": 170, "w": 260, "h": 60, "color": "sky", "text": "Glucose + O2"}
                ],
            },
        ],
        "check": "Which pigment absorbs sunlight in leaves?",
        "evaluation": "none",
        "weakness": "",
        "references": [],
        "model": "",
    })


def valid_plan_json(text="TCP ensures reliable ordered delivery."):
    return json.dumps({
        "text": text,
        "topic": "TCP",
        "subject": "Networking",
        "diagram": "box",
        "commands": [{"op": "add_rectangle", "id": "tcp_box", "x": 40, "y": 40, "w": 160, "h": 80}],
        "model": "",
        "check": "",
        "evaluation": "none",
        "weakness": "",
        "references": [],
    })


def make_api_error(code: int, message: str, status: str, details: list[dict] | None = None, headers: dict | None = None):
    body = {"error": {"code": code, "message": message, "status": status, "details": details or []}}
    response = httpx.Response(code, headers=headers or {}, json=body)
    cls = ClientError if 400 <= code < 500 else ServerError
    return cls(code, body, response)


def make_stream(text: str, chunk_size: int = 40):
    async def chunks():
        for i in range(0, len(text), chunk_size):
            yield SimpleNamespace(text=text[i:i + chunk_size])
    return chunks()


@pytest.fixture(autouse=True)
def clean_state():
    reliability.reset_runtime_state()
    reset_model_cache()
    yield
    reliability.reset_runtime_state()
    reset_model_cache()


@pytest.fixture
def mentor_env(monkeypatch):
    tables: dict[str, list[dict]] = {}

    def handle(req: httpx.Request):
        params = req.url.params
        table = req.url.path.split("/")[-1]
        rows = tables.setdefault(table, [])
        if req.method == "POST":
            inserted = []
            for body in json.loads(req.content):
                inserted.append(dict(
                    body,
                    id=SID if table == "mentor_sessions" else str(uuid4()),
                    created_at="2026-12-20T09:00:00Z",
                    updated_at="2026-12-20T09:00:00Z",
                ))
            rows.extend(inserted)
            return httpx.Response(201, json=inserted)
        found = [
            r for r in rows
            if all(
                (str(r["canvas_json"]["revision"] if k == "canvas_json->>revision" else r.get(k)) == v[3:])
                for k, v in params.items() if v.startswith("eq.")
            )
        ]
        if req.method == "PATCH":
            for row in found:
                row.update(json.loads(req.content))
        if req.method == "DELETE":
            for row in found:
                rows.remove(row)
        return httpx.Response(200, json=found)

    monkeypatch.setattr(
        mentor_store,
        "get_settings",
        lambda: Settings(_env_file=None, supabase_url="https://example.invalid", supabase_anon_key="public"),
    )
    orig_client = httpx.AsyncClient
    monkeypatch.setattr(
        mentor_store.httpx,
        "AsyncClient",
        lambda **kwargs: orig_client(transport=httpx.MockTransport(handle), **kwargs),
    )

    def make_client(provider):
        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=UID)
        app.dependency_overrides[get_gemini_provider] = lambda: provider
        return TestClient(app, headers={"Authorization": "Bearer test"})

    try:
        yield make_client, tables
    finally:
        app.dependency_overrides.clear()


def make_provider(
    *,
    stream_fn=None,
    generate_fn=None,
    verify_fn=None,
    default_model="primary-model",
    fallback_model="fallback-model",
    max_retries=3,
    total_seconds=30.0,
    first_chunk_timeout=5.0,
    backoff_base=0.01,
    backoff_max=0.05,
    verify_timeout=2.0,
    provider_name="gemini",
):
    models = SimpleNamespace(
        generate_content=generate_fn,
        generate_content_stream=stream_fn,
    )
    client = SimpleNamespace(aio=SimpleNamespace(models=models))
    prov = SimpleNamespace(
        provider_name=provider_name,
        cache_scope=f"{provider_name}:test-scope",
        is_configured=True,
        default_model=default_model,
        fallback_model=fallback_model,
        reliability_settings={
            "max_retries": max_retries,
            "total_seconds": total_seconds,
            "first_chunk_timeout": first_chunk_timeout,
            "backoff_base": backoff_base,
            "backoff_max": backoff_max,
            "verify_timeout": verify_timeout,
        },
        get_client=lambda: client,
    )
    if verify_fn is not None:
        prov.verify_model = verify_fn
    return prov


def parse_ndjson(text: str) -> list[dict]:
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def seed_lesson(client, canvas=None):
    res = client.post(ROOT + "/sessions", json={
        "topic": "Photosynthesis",
        "mode": "Learn",
        "canvas": canvas or [],
    })
    assert res.status_code == 201
    return res.json()


def test_primary_model_success_streams_statuses(mentor_env):
    make_client, _ = mentor_env
    calls = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        return make_stream(valid_lesson_json())

    provider = make_provider(stream_fn=stream_fn)
    with make_client(provider) as client:
        seed_lesson(client)
        res = client.post(ROOT + "/chat", json={
            "session_id": SID,
            "revision": 0,
            "question": "Explain photosynthesis",
            "mode": "Learn",
            "guided": True,
            "stream": True,
        })
        assert res.status_code == 200
        packets = parse_ndjson(res.text)
        statuses = [p["status"] for p in packets if "status" in p]
        assert statuses == ["preparing", "generating", "whiteboard", "ready"]
        assert calls == ["primary-model"]
        assert packets[-1]["lesson"]["revision"] == 1
        assert len(packets[-1]["lesson"]["messages"]) == 2


def test_lost_chat_response_replays_one_turn(mentor_env):
    make_client, tables = mentor_env
    calls = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        return make_stream(valid_lesson_json())

    with make_client(make_provider(stream_fn=stream_fn)) as client:
        seed_lesson(client)
        body = dict(session_id=SID, revision=0, question="Explain light absorption",
                    mode="Learn", stream=True, guided=True, request_id=str(uuid4()))
        original = parse_ndjson(client.post(ROOT + "/chat", json=body).text)[-1]["lesson"]
        replay = client.post(ROOT + "/chat", json=body).json()
        assert replay["revision"] == original["revision"] == 1
        assert len(replay["messages"]) == 2
        assert calls == ["primary-model"]
        assert len(tables["mentor_session_events"]) == 1
        assert client.post(ROOT + "/chat", json={**body, "question":"Another?"}).status_code == 409


def test_exhausted_fallback_is_also_skipped_on_next_sentence():
    provider = make_provider()
    registry = reliability.CooldownRegistry()
    for name in ("first", "second"):
        registry.record(provider.cache_scope, name, 64000)
    candidates = [reliability.ModelCandidate(provider, name, role, requires_verification=False)
                  for name, role in [("first","primary"),("second","fallback"),("third","fallback_2")]]

    async def attempt(candidate, _timeout):
        return candidate.model

    result = asyncio.run(reliability.recover_candidates(
        candidates, attempt, None, lambda:False, cooldowns=registry))
    assert result == "third"


def test_rate_limit_429_exponential_backoff_and_retry_after(monkeypatch):
    sleeps = []
    statuses = []
    calls = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(reliability.asyncio, "sleep", fake_sleep)

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        if len(calls) == 1:
            raise make_api_error(
                429,
                "Rate limit exceeded per minute.",
                "RESOURCE_EXHAUSTED",
                details=[{"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "2s"}],
                headers={"RETRY-AFTER": "3"},
            )
        return make_stream(valid_lesson_json())

    async def verify_fn(name):
        return True

    async def emit(_):
        pass

    async def on_status(stage):
        statuses.append(stage)

    provider = make_provider(stream_fn=stream_fn, verify_fn=verify_fn, backoff_base=1.0, backoff_max=8.0)
    context = {"mode": "Learn", "guided": True, "question": "Explain", "history": [], "board": [], "sources": []}
    plan = asyncio.run(teach(provider, context, emit=emit, status=on_status))

    assert plan.lesson_title == "Photosynthesis Basics"
    assert calls == ["primary-model", "primary-model"]
    assert statuses == ["retrying", "generating", "whiteboard"]
    assert len(sleeps) == 1
    assert sleeps[0] >= 3.0  # Honors HTTP Retry-After header floor with jitter.


def test_retry_after_http_date_parsing():
    future = (datetime.now(timezone.utc) + timedelta(seconds=5)).strftime("%a, %d %b %Y %H:%M:%S GMT")
    parsed = reliability.retry_after(future)
    assert 1.0 <= parsed <= 7.0
    assert reliability.retry_after("not-a-date") == 0.0
    assert reliability.retry_after("12s") == 12.0


def test_final_model_has_a_reserved_attempt(monkeypatch):
    provider = make_provider()
    calls = []
    async def skip_sleep(delay):
        pass
    monkeypatch.setattr(reliability.asyncio,"sleep",skip_sleep)
    async def attempt(candidate,timeout):
        calls.append(candidate.model)
        if candidate.model != "third":
            raise make_api_error(503,"Overloaded","UNAVAILABLE")
        return candidate.model
    chain=[reliability.ModelCandidate(provider,name,role,requires_verification=False)
           for name,role in [("first","primary"),("second","fallback"),("third","fallback_2")]]
    result=asyncio.run(reliability.recover_candidates(chain,attempt,None,lambda:False,
        cooldowns=reliability.CooldownRegistry(),policy=reliability.RetryPolicy(max_retries=3)))
    assert result=="third" and calls==["first","first","second","third"]


def test_overload_503_retries_then_succeeds(monkeypatch):
    sleeps = []
    statuses = []
    calls = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(reliability.asyncio, "sleep", fake_sleep)

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        if len(calls) == 1:
            raise make_api_error(503, "High demand spike.", "UNAVAILABLE")
        return make_stream(valid_lesson_json())

    provider = make_provider(stream_fn=stream_fn, backoff_base=0.5, backoff_max=4.0)
    context = {"mode": "Learn", "guided": True, "question": "Explain", "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    async def on_status(stage):
        statuses.append(stage)

    plan = asyncio.run(teach(provider, context, emit=emit, status=on_status))
    assert plan.topic == "Photosynthesis"
    assert calls == ["primary-model", "primary-model"]
    assert statuses == ["retrying", "generating", "whiteboard"]
    assert 0.5 <= sleeps[0] <= 1.0


def test_per_model_daily_quota_429_switches_immediately_and_sets_cooldown(monkeypatch, caplog):
    """Mirrors the exact live Gemini error returned by gemini-helium."""
    sleeps = []
    calls = []
    verified = []
    statuses = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(reliability.asyncio, "sleep", fake_sleep)

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        if kwargs["model"] == "gemini-helium":
            raise make_api_error(
                429,
                "Generate content requests per day limit exceeded on Free Tier. model: gemini-helium",
                "RESOURCE_EXHAUSTED",
                details=[
                    {
                        "@type": "type.googleapis.com/google.rpc.QuotaFailure",
                        "violations": [{
                            "quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
                            "quotaDimensions": {"model": "gemini-helium", "location": "global"},
                            "quotaValue": "20",
                        }],
                    },
                    {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": "78927s"},
                ],
            )
        return make_stream(valid_lesson_json())

    async def verify_fn(name):
        verified.append(name)
        return name == "gemini-3.5-flash-lite"

    provider = make_provider(
        stream_fn=stream_fn,
        verify_fn=verify_fn,
        default_model="gemini-helium",
        fallback_model="gemini-3.5-flash-lite",
    )
    context = {"mode": "Learn", "guided": True, "question": STUDENT_QUESTION, "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    async def on_status(stage):
        statuses.append(stage)

    with caplog.at_level(logging.INFO, logger="anvix.mentor.recovery"):
        first = asyncio.run(teach(provider, context, emit=emit, status=on_status))
        second_statuses = []

        async def on_status_2(stage):
            second_statuses.append(stage)

        second = asyncio.run(teach(provider, context, emit=emit, status=on_status_2))

    assert first.lesson_title == "Photosynthesis Basics"
    assert second.lesson_title == "Photosynthesis Basics"
    assert calls == ["gemini-helium", "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]
    assert verified == ["gemini-3.5-flash-lite", "gemini-3.5-flash-lite"]
    assert sleeps == []  # Must NOT sleep 78927s or waste retries on exhausted primary!
    assert statuses == ["switching", "generating", "whiteboard"]
    assert second_statuses == ["switching", "generating", "whiteboard"]
    assert STUDENT_QUESTION not in caplog.text


def test_never_switches_to_unverified_fallback():
    calls = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        raise make_api_error(503, "Temporary overload", "UNAVAILABLE")

    async def verify_false(name):
        return False

    provider = make_provider(stream_fn=stream_fn, generate_fn=stream_fn, verify_fn=verify_false, max_retries=1)
    context = {"mode": "Learn", "guided": True, "question": "Test", "history": [], "board": [], "sources": []}

    with pytest.raises(Exception) as exc_info:
        asyncio.run(teach(provider, context))
    assert getattr(exc_info.value, "status_code", None) == 503
    assert getattr(exc_info.value, "detail", "") == reliability.UNAVAILABLE
    assert calls == ["primary-model", "primary-model"]


def test_fallback_schema_validation_rejects_invalid_output():
    calls = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        if kwargs["model"] == "primary-model":
            raise make_api_error(503, "Overloaded", "UNAVAILABLE")
        return make_stream(json.dumps({"text": "Missing required Lesson fields"}))

    async def verify_fn(name):
        return True

    provider = make_provider(stream_fn=stream_fn, verify_fn=verify_fn, max_retries=2)
    context = {"mode": "Learn", "guided": True, "question": "Test", "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    with pytest.raises(Exception) as exc_info:
        asyncio.run(teach(provider, context, emit=emit))
    assert calls == ["primary-model", "primary-model", "fallback-model"]
    assert getattr(exc_info.value, "status_code", None) == 502
    assert getattr(exc_info.value, "detail", "") == reliability.UNAVAILABLE


def test_both_models_unavailable_preserves_lesson_and_board(mentor_env):
    make_client, _ = mentor_env
    calls = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        raise make_api_error(503, "Model overloaded", "UNAVAILABLE")

    async def verify_fn(name):
        return True

    student_box = {"id": "student_note", "op": "add_rectangle", "x": 10, "y": 20, "w": 120, "h": 80, "owner": "student"}
    provider = make_provider(stream_fn=stream_fn, verify_fn=verify_fn, max_retries=3)
    with make_client(provider) as client:
        seed_lesson(client, canvas=[student_box])
        res = client.post(ROOT + "/chat", json={
            "session_id": SID,
            "revision": 0,
            "question": "Explain gravity",
            "mode": "Learn",
            "guided": True,
            "stream": True,
        })
        packets = parse_ndjson(res.text)
        assert packets[-1]["status"] == 503
        assert packets[-1]["error"] == reliability.UNAVAILABLE
        assert "gemini" not in packets[-1]["error"].lower()
        assert calls == ["primary-model", "primary-model", "fallback-model", "fallback-model"]

        # Verify board, revision, and messages are completely intact.
        loaded = client.get(ROOT + "/sessions/" + SID).json()
        assert loaded["revision"] == 0
        assert loaded["messages"] == []
        assert loaded["canvas"][0]["id"] == "student_note"


@pytest.mark.parametrize("code,status,details,message", [
    (400, "INVALID_ARGUMENT", [{"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "API_KEY_INVALID"}], f"API key not valid: {SECRET_KEY}"),
    (401, "UNAUTHENTICATED", [], f"Unauthorized {SECRET_KEY}"),
    (403, "PERMISSION_DENIED", [], f"Forbidden {SECRET_KEY}"),
    (404, "NOT_FOUND", [], "models/bad-model is not found"),
])
def test_permanent_errors_never_retry_never_fallback_and_never_leak_secrets(code, status, details, message, caplog):
    calls = []
    verified = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        raise make_api_error(code, message, status, details=details)

    async def verify_fn(name):
        verified.append(name)
        return True

    provider = make_provider(stream_fn=stream_fn, verify_fn=verify_fn, max_retries=3)
    context = {"mode": "Learn", "guided": True, "question": STUDENT_QUESTION, "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    with caplog.at_level(logging.INFO, logger="anvix.mentor.recovery"):
        with pytest.raises(Exception) as exc_info:
            asyncio.run(teach(provider, context, emit=emit))

    assert calls == ["primary-model"]
    assert verified == []
    assert getattr(exc_info.value, "status_code", None) == 503
    assert getattr(exc_info.value, "detail", "") == reliability.SETUP
    assert SECRET_KEY not in caplog.text
    assert SECRET_KEY not in getattr(exc_info.value, "detail", "")
    assert STUDENT_QUESTION not in caplog.text


def test_duplicate_concurrent_submission_blocked_by_in_flight_guard():
    async def exercise():
        key = (UID, SID)
        entered = asyncio.Event()
        release = asyncio.Event()

        async def first():
            async with reliability.chat_in_flight.acquire(key):
                entered.set()
                await release.wait()
                return "ok"

        task = asyncio.create_task(first())
        await entered.wait()
        with pytest.raises(Exception) as exc_info:
            async with reliability.chat_in_flight.acquire(key):
                pass
        assert getattr(exc_info.value, "status_code", None) == 409
        release.set()
        assert await task == "ok"
        # Lock releases cleanly after completion.
        async with reliability.chat_in_flight.acquire(key):
            pass

    asyncio.run(exercise())


def test_recovery_after_failure_preserves_context_and_segment_without_duplicates(mentor_env):
    make_client, _ = mentor_env
    attempt = {"n": 0}
    seen_contexts = []

    async def stream_fn(**kwargs):
        attempt["n"] += 1
        seen_contexts.append(json.loads(kwargs["contents"]))
        if attempt["n"] == 2:
            raise make_api_error(503, "Temporary outage", "UNAVAILABLE")
        if attempt["n"] == 3:
            raise make_api_error(503, "Temporary outage", "UNAVAILABLE")
        return make_stream(valid_lesson_json(title=f"Step {attempt['n']}", prefix=f"s{attempt['n']}_"))

    async def verify_fn(name):
        return False

    provider = make_provider(stream_fn=stream_fn, verify_fn=verify_fn, max_retries=1)
    with make_client(provider) as client:
        seed_lesson(client)
        # First lesson succeeds.
        r1 = client.post(ROOT + "/chat", json={
            "session_id": SID, "revision": 0, "question": "Start lesson", "mode": "Learn", "guided": True, "stream": True
        })
        saved1 = parse_ndjson(r1.text)[-1]["lesson"]
        assert saved1["revision"] == 1
        # Checkpoint student mid-lesson with drawn board object.
        drawn = [{"id": "leaf", "op": "add_rectangle", "x": 120, "y": 140, "w": 240, "h": 120, "color": "ink", "owner": "ai"}]
        cursor = {"current": {"message": 1, "segment": 1, "revealed": 0, "fraction": 0.35}, "suspended": []}
        put = client.put(ROOT + f"/sessions/{SID}/canvas", json={"revision": 1, "canvas": drawn, "playback": cursor})
        assert put.status_code == 200
        assert put.json()["revision"] == 2
        before_fail = client.get(ROOT + f"/sessions/{SID}").json()

        # Next question fails completely (2 attempts fail).
        r2 = client.post(ROOT + "/chat", json={
            "session_id": SID, "revision": 2, "question": "Simplify this", "mode": "Learn", "guided": True, "stream": True
        })
        assert parse_ndjson(r2.text)[-1]["status"] == 503
        after_fail = client.get(ROOT + f"/sessions/{SID}").json()
        assert after_fail["revision"] == 2
        assert len(after_fail["messages"]) == 2
        assert after_fail["canvas"] == before_fail["canvas"]
        assert after_fail["canvas"][0]["id"] == "leaf"
        assert after_fail["playback"] == cursor

        # Manual retry succeeds with intact context and zero duplicate messages.
        r3 = client.post(ROOT + "/chat", json={
            "session_id": SID, "revision": 2, "question": "Simplify this", "mode": "Learn", "guided": True, "stream": True
        })
        saved3 = parse_ndjson(r3.text)[-1]["lesson"]
        assert saved3["revision"] == 3
        assert len(saved3["messages"]) == 4
        assert saved3["messages"][2]["text"] == "Simplify this"
        assert saved3["playback"]["suspended"] == [cursor["current"]]
        assert seen_contexts[-1]["interruption"] is True
        assert seen_contexts[-1]["lesson_context"][0]["step"] == 2


def test_partial_output_never_retries_or_mixes_models():
    calls = []

    async def partial_crash(**kwargs):
        calls.append(kwargs["model"])
        async def gen():
            yield SimpleNamespace(text='{"text":"Hello student')
            raise make_api_error(503, "Dropped mid-stream", "UNAVAILABLE")
        return gen()

    async def verify_fn(name):
        return True

    provider = make_provider(stream_fn=partial_crash, verify_fn=verify_fn, max_retries=3)
    emitted = []

    async def emit(delta):
        emitted.append(delta)

    context = {"mode": "Learn", "guided": True, "question": "Test", "history": [], "board": [], "sources": []}
    with pytest.raises(Exception) as exc_info:
        asyncio.run(teach(provider, context, emit=emit))

    assert "".join(emitted) == "Hello student"
    assert calls == ["primary-model"]
    assert getattr(exc_info.value, "status_code", None) == 503


def test_extensible_multi_provider_candidate_chain():
    calls = []

    async def primary_stream(**kwargs):
        calls.append(("gemini", kwargs["model"]))
        raise make_api_error(503, "Busy", "UNAVAILABLE")

    async def secondary_stream(**kwargs):
        calls.append(("alt-provider", kwargs["model"]))
        return make_stream(valid_plan_json())

    async def verify_alt(name):
        return name == "alt-fast"

    primary = make_provider(stream_fn=primary_stream, fallback_model="", max_retries=2)
    secondary = make_provider(
        stream_fn=secondary_stream,
        verify_fn=verify_alt,
        default_model="alt-fast",
        fallback_model="",
        provider_name="alt-provider",
    )
    extra = [reliability.ModelCandidate(provider=secondary, model="alt-fast", role="secondary", requires_verification=True)]
    context = {"mode": "Quick Doubt", "guided": False, "question": "TCP?", "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    plan = asyncio.run(teach(primary, context, emit=emit, extra_candidates=extra))
    assert plan.topic == "TCP"
    assert calls == [("gemini", "primary-model"), ("gemini", "primary-model"), ("alt-provider", "alt-fast")]


def test_overall_timeout_stops_retrying(monkeypatch):
    calls = []

    async def slow_stream(**kwargs):
        calls.append(kwargs["model"])
        await asyncio.sleep(2.0)

    provider = make_provider(
        stream_fn=slow_stream,
        fallback_model="",
        max_retries=3,
        total_seconds=0.15,
        first_chunk_timeout=0.1,
    )
    context = {"mode": "Learn", "guided": True, "question": "Test", "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    with pytest.raises(Exception) as exc_info:
        asyncio.run(teach(provider, context, emit=emit))
    assert getattr(exc_info.value, "status_code", None) == 504
    assert getattr(exc_info.value, "detail", "") == reliability.UNAVAILABLE


def test_gemini_client_provider_verifies_models_and_disables_hidden_sdk_retries():
    cfg = Settings(
        _env_file=None,
        gemini_api_key=SECRET_KEY,
        gemini_default_model="primary-a",
        gemini_fallback_model="fallback-b",
    )
    provider = GeminiClientProvider(cfg)
    assert provider.status_summary()["fallback_configured"] is True

    get_calls = []

    async def fake_get(*, model):
        get_calls.append(model)
        if model == "models/fallback-b":
            return SimpleNamespace(name=model, supported_actions=["generateContent"])
        raise make_api_error(404, "Missing", "NOT_FOUND")

    provider._client = SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(get=fake_get)))

    assert asyncio.run(provider.verify_fallback()) is True
    assert asyncio.run(provider.verify_fallback()) is True  # Cached.
    assert get_calls == ["models/fallback-b"]
    assert asyncio.run(provider.verify_model("missing-model")) is False
    assert SECRET_KEY not in provider.cache_scope


def test_missing_verifier_blocks_silent_fallback():
    calls = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        raise make_api_error(503, "Overloaded", "UNAVAILABLE")

    provider = make_provider(stream_fn=stream_fn, verify_fn=None, max_retries=1)
    context = {"mode": "Learn", "guided": True, "question": "Test", "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    with pytest.raises(Exception) as exc_info:
        asyncio.run(teach(provider, context, emit=emit))
    assert getattr(exc_info.value, "status_code", None) == 503
    assert calls == ["primary-model", "primary-model"]


def test_retry_after_exceeding_deadline_switches_without_sleeping(monkeypatch):
    sleeps = []
    calls = []

    async def fake_sleep(seconds):
        sleeps.append(seconds)

    monkeypatch.setattr(reliability.asyncio, "sleep", fake_sleep)

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        if kwargs["model"] == "primary-model":
            raise make_api_error(429, "Temporary burst limit", "RESOURCE_EXHAUSTED", headers={"Retry-After": "120"})
        return make_stream(valid_lesson_json())

    async def verify_fn(name):
        return name == "fallback-model"

    provider = make_provider(stream_fn=stream_fn, verify_fn=verify_fn, total_seconds=10.0, max_retries=2)
    context = {"mode": "Learn", "guided": True, "question": "Test", "history": [], "board": [], "sources": []}

    async def emit(_):
        pass

    plan = asyncio.run(teach(provider, context, emit=emit))
    assert plan.lesson_title == "Photosynthesis Basics"
    assert calls == ["primary-model", "fallback-model"]
    assert sleeps == []


def test_invalid_output_logs_safe_fields_and_switches_with_reset(caplog):
    calls = []
    resets = []

    async def stream_fn(**kwargs):
        calls.append(kwargs["model"])
        if kwargs["model"] == "primary-model":
            return make_stream(json.dumps({"text": "Draft before failure", "segments": []}))
        return make_stream(valid_lesson_json(title="Recovered"))

    async def verify_fn(name):
        return name == "fallback-model"

    async def emit(_):
        pass

    async def on_reset():
        resets.append(True)

    provider = make_provider(stream_fn=stream_fn, verify_fn=verify_fn, max_retries=2)
    context = {"mode": "Learn", "guided": True, "question": STUDENT_QUESTION, "history": [], "board": [], "sources": []}
    with caplog.at_level(logging.INFO, logger="anvix.mentor.recovery"):
        plan = asyncio.run(teach(provider, context, emit=emit, reset=on_reset))

    assert plan.lesson_title == "Recovered"
    assert calls == ["primary-model", "fallback-model"]
    assert resets == [True]
    assert "reason=invalid_output" in caplog.text
    assert "fields=" in caplog.text
    assert STUDENT_QUESTION not in caplog.text
    assert "Draft before failure" not in caplog.text


def test_plan_normalizer_clamps_harmless_drift_but_blocks_unsafe_commands():
    from core.teaching import Lesson, _validate_plan_json

    raw = json.loads(valid_lesson_json())
    raw["segments"][0]["actions"][0].update(id="force arrow!", x=1500, y=950, w=200, h=100)
    lesson = _validate_plan_json(Lesson, json.dumps(raw))
    act = lesson.segments[0].actions[0]
    assert act.id == "force_arrow"
    assert act.x + act.w <= 1600
    assert act.y + act.h <= 1000

    bad = json.loads(valid_lesson_json())
    bad["segments"][0]["actions"][0]["op"] = "eval"
    with pytest.raises(Exception):
        _validate_plan_json(Lesson, json.dumps(bad))

    bad_extra = json.loads(valid_lesson_json())
    bad_extra["segments"][0]["actions"][0]["url"] = "https://evil.invalid"
    with pytest.raises(Exception):
        _validate_plan_json(Lesson, json.dumps(bad_extra))


def test_speech_falls_back_on_per_model_tts_quota(monkeypatch):
    import io
    import wave
    from core import speech

    speech.reset_speech_cache()
    wav_buf = io.BytesIO()
    with wave.open(wav_buf, "wb") as w:
        w.setparams((1, 2, 24000, 0, "NONE", "NONE"))
        w.writeframes(b"\x00\x00" * 1200)
    sample_wav = wav_buf.getvalue()

    calls = []

    class FakeModels:
        async def get(self, *, model):
            return SimpleNamespace(name=model, supported_actions=["generateContent"])

        async def generate_content(self, *, model, contents, config):
            calls.append(model)
            if model == "gemini-3.8-flash-tts":
                raise make_api_error(
                    429,
                    "Generate content requests per day limit exceeded on Free Tier. model: gemini-3.8-flash-tts",
                    "RESOURCE_EXHAUSTED",
                    details=[{
                        "@type": "type.googleapis.com/google.rpc.QuotaFailure",
                        "violations": [{
                            "quotaId": "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
                            "quotaDimensions": {"model": "gemini-3.8-flash-tts"},
                            "quotaValue": "10",
                        }],
                    }],
                )
            return SimpleNamespace(
                candidates=[SimpleNamespace(content=SimpleNamespace(parts=[
                    SimpleNamespace(inline_data=SimpleNamespace(data=sample_wav, mime_type="audio/wav"))
                ]))]
            )

    class FakeClient:
        def __init__(self, **kwargs):
            self.aio = self
            self.models = FakeModels()

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return None

    monkeypatch.setattr(speech.genai, "Client", FakeClient)
    cfg = Settings(
        _env_file=None,
        gemini_api_key=SECRET_KEY,
        mentor_tts_model="gemini-3.8-flash-tts",
        mentor_tts_fallback_model="gemini-3.8-flash-lite-tts",
    )
    audio = asyncio.run(speech.GeminiSpeech(cfg).synthesize("Hello."))
    assert audio.startswith(b"RIFF")
    assert calls == ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"]


def test_illustration_compiler_guards_terrain_motion_and_eight_cue_heart():
    from core.illustrations import Cue, Visual, compile_visual
    from core.teaching import Command, Lesson, Segment

    segs = [Segment(narration=f"Step {i} explains part {i}.", actions=[]) for i in range(1, 9)]
    # 1. Water cycle wrongly tagged as stack with base=terrain must promote to annotated!
    wc = Lesson(
        text="Water cycle", lesson_title="Water Cycle", subject="Geography", topic="Water cycle",
        difficulty="beginner", level="beginner", objective="Explain water cycle", diagram="stack",
        segments=segs[:4],
        visual=Visual(layout="stack", base="terrain", cues=[
            Cue(step=1, label="Lake", detail="Water collects", anchor=[0.18, 0.78]),
            Cue(step=2, label="Evaporation", detail="Rises as vapor", anchor=[0.16, 0.52]),
            Cue(step=3, label="Cloud", detail="Condenses", anchor=[0.42, 0.22]),
            Cue(step=4, label="Rain", detail="Falls down", anchor=[0.68, 0.39]),
        ]),
    )
    compile_visual(wc, Command)
    assert wc.diagram == "annotated"
    assert wc.commands[0].op == "add_figure" and wc.commands[0].text == "terrain"

    # 2. Newton motion wrongly picking sun/book must substitute physics force/cart/rocket assets!
    nl = Lesson(
        text="Newton laws", lesson_title="Newton's Laws", subject="Physics", topic="Newton's laws",
        difficulty="beginner", level="beginner", objective="Explain 3 laws", diagram="motion",
        segments=segs[:3],
        visual=Visual(layout="motion", base="cart", cues=[
            Cue(step=1, label="Inertia", detail="First law", symbol="sun"),
            Cue(step=2, label="F = ma", detail="Second law", symbol="cart"),
            Cue(step=3, label="Action-Reaction", detail="Third law", symbol="book"),
        ]),
    )
    compile_visual(nl, Command)
    figs = [c.text for c in nl.commands if c.op == "add_figure"]
    assert "sun" not in figs and "book" not in figs
    assert figs == ["force_block", "cart", "rocket"]

    # 3. Eight-cue heart cutaway fits cleanly inside 1600x1000 without overflow!
    heart = Lesson(
        text="Heart", lesson_title="Human Heart", subject="Biology", topic="Heart",
        difficulty="beginner", level="beginner", objective="Explain 4 chambers and vessels", diagram="annotated",
        segments=segs,
        visual=Visual(layout="annotated", base="heart", cues=[
            Cue(step=1, label="Heart", detail="Muscular pump"),
            Cue(step=2, label="Vena Cava", detail="Returns blood", anchor=[0.29, 0.22]),
            Cue(step=3, label="Right Atrium", detail="Upper right", anchor=[0.32, 0.40]),
            Cue(step=4, label="Right Ventricle", detail="Lower right", anchor=[0.40, 0.67]),
            Cue(step=5, label="Pulmonary Artery", detail="To lungs", anchor=[0.48, 0.24]),
            Cue(step=6, label="Pulmonary Veins", detail="From lungs", anchor=[0.82, 0.35]),
            Cue(step=7, label="Left Atrium", detail="Upper left", anchor=[0.69, 0.39]),
            Cue(step=8, label="Left Ventricle", detail="To aorta", anchor=[0.65, 0.69]),
        ]),
    )
    compile_visual(heart, Command)
    assert heart.commands[0].text == "heart"
    assert len(heart.commands) <= 48


def test_continuous_wav_join_builds_exact_timeline():
    import io
    import wave
    from core.indian_voice import _join_wav_clips

    def make_wav(samples):
        buf = io.BytesIO()
        with wave.open(buf, "wb") as w:
            w.setparams((1, 2, 16000, 0, "NONE", "NONE"))
            w.writeframes(b"\x00\x00" * samples)
        return buf.getvalue()

    joined, timeline = _join_wav_clips([make_wav(16000), make_wav(8000)], gap_seconds=0.2)
    with wave.open(io.BytesIO(joined), "rb") as wf:
        total = wf.getnframes() / wf.getframerate()
    assert abs(total - 1.7) < 0.01
    assert timeline == [{"start": 0.0, "end": 1.0}, {"start": 1.2, "end": 1.7}]


def test_speak_lesson_falls_back_to_continuous_indian_voice(monkeypatch):
    from routers import mentor as mentor_router
    from core.speech import speech_provider

    async def fake_fail(segments):
        from fastapi import HTTPException
        raise HTTPException(429, "Quota exhausted")

    async def fake_local(items):
        assert len(items) == 2
        return (b"RIFF\x24\x00\x00\x00WAVEfmt ", [{"start": 0.0, "end": 1.5}, {"start": 1.72, "end": 3.1}])

    monkeypatch.setattr(mentor_router, "local_lesson_clips", fake_local)
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=UID)
    app.dependency_overrides[speech_provider] = lambda: SimpleNamespace(synthesize_lesson=fake_fail)
    try:
        with TestClient(app, headers={"Authorization": "Bearer test"}) as client:
            resp = client.post(ROOT + "/voice/speak-lesson", json={
                "segments": [
                    {"text": "First sentence here.", "deliberate": False},
                    {"text": "Second sentence here.", "deliberate": True},
                ]
            })
            assert resp.status_code == 200
            assert resp.headers["x-mentor-voice"] == "windows-en-IN"
            timeline = json.loads(resp.headers["x-mentor-timeline"])
            assert timeline == [{"start": 0.0, "end": 1.5}, {"start": 1.72, "end": 3.1}]
    finally:
        app.dependency_overrides.clear()


def test_speak_lesson_reports_honest_error_when_no_local_voice_on_non_windows(monkeypatch):
    from routers import mentor as mentor_router
    from core.speech import speech_provider

    async def fake_fail(segments):
        from fastapi import HTTPException
        raise HTTPException(429, "Cloud narration is busy right now.")

    async def no_local(items):
        return None  # Simulates Linux hosting or missing en-IN Male voice.

    monkeypatch.setattr(mentor_router, "local_lesson_clips", no_local)
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=UID)
    app.dependency_overrides[speech_provider] = lambda: SimpleNamespace(synthesize_lesson=fake_fail)
    try:
        with TestClient(app, headers={"Authorization": "Bearer test"}) as client:
            resp = client.post(ROOT + "/voice/speak-lesson", json={
                "segments": [{"text": "Hello student.", "deliberate": False}]
            })
            assert resp.status_code == 429
            detail = resp.json()["detail"].lower()
            assert "no local indian english voice" in detail
            assert "windows" not in detail
    finally:
        app.dependency_overrides.clear()


def test_compile_visual_rebalances_dense_followups_and_four_column_flow():
    from core.illustrations import Cue, Visual, compile_visual
    from core.teaching import Command, Lesson, Segment

    heart_cues = [
        Cue(step=1, label="Heart", detail="Muscular pump"),
        Cue(step=1, label="Vena Cava", detail="Returns blood", anchor=[0.29, 0.22]),
        Cue(step=1, label="Right Atrium", detail="Upper right", anchor=[0.32, 0.40]),
        Cue(step=1, label="Right Ventricle", detail="Lower right", anchor=[0.40, 0.67]),
        Cue(step=1, label="Pulmonary Artery", detail="To lungs", anchor=[0.48, 0.24]),
        Cue(step=1, label="Pulmonary Veins", detail="From lungs", anchor=[0.82, 0.35]),
        Cue(step=1, label="Left Atrium", detail="Upper left", anchor=[0.69, 0.39]),
        Cue(step=1, label="Left Ventricle", detail="To aorta", anchor=[0.65, 0.69]),
    ]
    # 1. Two-segment follow-up with all 8 cues on step 1 spills in order (max 24/stage, all 32 kept).
    two_seg = Lesson(
        text="Follow-up", lesson_title="Ventricle Wall", subject="Biology", topic="Heart",
        difficulty="beginner", level="beginner", objective="Compare ventricle walls", diagram="annotated",
        segments=[
            Segment(narration="Left ventricle pumps to the whole body.", actions=[]),
            Segment(narration="Right ventricle only pumps to the nearby lungs.", actions=[]),
        ],
        visual=Visual(layout="annotated", base="heart", cues=heart_cues),
    )
    compile_visual(two_seg, Command)
    assert [len(s.actions) for s in two_seg.segments] == [24, 8]
    assert two_seg.commands[0].text == "heart"
    assert len(two_seg.commands) == 32

    # 2. Trailing overflow (all 8 cues on step 2) packs backward cleanly without reordering.
    tail_seg = Lesson(
        text="Follow-up", lesson_title="Ventricle Wall", subject="Biology", topic="Heart",
        difficulty="beginner", level="beginner", objective="Compare ventricle walls", diagram="annotated",
        segments=[
            Segment(narration="Notice the two lower chambers.", actions=[]),
            Segment(narration="The left wall is thicker for systemic pressure.", actions=[]),
        ],
        visual=Visual(layout="annotated", base="heart", cues=[c.model_copy(update={"step": 2}) for c in heart_cues]),
    )
    compile_visual(tail_seg, Command)
    assert all(len(s.actions) <= 24 for s in tail_seg.segments)
    assert tail_seg.commands[0].text == "heart"
    assert len(tail_seg.commands) == 32

    # 3. Single-segment reply trims excess cues instead of crashing with HTTP 502.
    one_seg = Lesson(
        text="Quick answer", lesson_title="Heart Pump", subject="Biology", topic="Heart",
        difficulty="beginner", level="beginner", objective="Short heart answer", diagram="annotated",
        segments=[Segment(narration="The left ventricle pushes blood farther.", actions=[])],
        visual=Visual(layout="annotated", base="heart", cues=heart_cues),
    )
    compile_visual(one_seg, Command)
    assert len(one_seg.segments[0].actions) <= 24
    assert one_seg.commands[0].text == "heart"

    # 4. Non-ring flow layout with 8 cues stays strictly within 1600x1000.
    eight_segs = [Segment(narration=f"Stage {i} runs now.", actions=[]) for i in range(1, 9)]
    flow8 = Lesson(
        text="Flow", lesson_title="Pipeline", subject="CS", topic="Pipeline",
        difficulty="beginner", level="beginner", objective="Eight stages", diagram="flow",
        segments=eight_segs,
        visual=Visual(layout="flow", base="none", cues=[
            Cue(step=i, label=f"Stage {i}", detail=f"Step {i}") for i in range(1, 9)
        ]),
    )
    compile_visual(flow8, Command)
    assert len(flow8.commands) <= 48
    assert all(c.x + c.w <= 1600 and c.y + c.h <= 1000 for c in flow8.commands)


def test_visual_error_classifies_as_invalid_output_and_provider_error_logs_exc_type(caplog):
    err = ValueError("Illustration too dense")
    setattr(err, "mentor_reason", "invalid_output")
    classified = reliability.classify(err)
    assert classified.reason == "invalid_output"
    assert classified.fallback_eligible is True

    class WeirdUpstreamError(RuntimeError):
        pass

    async def broken(**kwargs):
        raise WeirdUpstreamError("secret payload should never be logged")

    provider = make_provider(stream_fn=broken, generate_fn=broken, fallback_model="", max_retries=0)
    context = {"mode": "Learn", "guided": True, "question": STUDENT_QUESTION, "history": [], "board": [], "sources": []}
    with caplog.at_level(logging.WARNING, logger="anvix.mentor.recovery"):
        with pytest.raises(Exception) as exc_info:
            asyncio.run(teach(provider, context))
    assert getattr(exc_info.value, "status_code", None) == 502
    assert "exc_type=WeirdUpstreamError" in caplog.text
    assert "secret payload" not in caplog.text


def test_heart_anchors_snap_to_svg_and_clarify_keeps_interruption():
    from core.conversation import prepare_lesson
    from core.illustrations import Cue, Visual, compile_visual
    from core.teaching import Command, Finding, Lesson, Segment

    segs = [Segment(narration=f"Step {i} describes a part.", actions=[]) for i in range(1, 5)]
    # Deliberately supply swapped coordinates (aorta coord on Right Atrium, right atrium on Aorta).
    lesson = Lesson(
        text="Heart", lesson_title="Heart Anatomy", subject="Biology", topic="Heart",
        difficulty="beginner", level="beginner", objective="Explain heart parts", diagram="annotated",
        segments=segs,
        visual=Visual(layout="annotated", base="heart", cues=[
            Cue(step=1, label="Right Atrium", detail="Upper right", anchor=[0.60, 0.11]),
            Cue(step=2, label="Left Ventricle", detail="Lower left", anchor=[0.31, 0.40]),
            Cue(step=3, label="Aorta", detail="Main artery", anchor=[0.40, 0.65]),
            Cue(step=4, label="Vena Cava", detail="Returns blood", anchor=[0.66, 0.66]),
        ]),
    )
    compile_visual(lesson, Command)
    label_cmds = sorted(
        (c for c in lesson.commands if c.op == "add_text" and c.text in ("Right Atrium", "Left Ventricle", "Aorta", "Vena Cava")),
        key=lambda c: c.y,
    )
    assert [c.text for c in label_cmds] == ["Aorta", "Vena Cava", "Right Atrium", "Left Ventricle"]
    aorta_circle = next(c for c in lesson.segments[2].actions if c.op == "add_circle")
    assert abs((aorta_circle.x + 23) - (72.5 + 0.64 * 760)) < 2
    assert abs((aorta_circle.y + 23) - (98 + 0.11 * 760)) < 2

    # Mid-lesson clarify with accidental findings must NOT erase interruption state.
    clarify = Lesson(
        text="Because systemic circulation is longer.", lesson_title="Thicker Wall", subject="Biology", topic="Heart",
        difficulty="beginner", level="beginner", objective="Explain wall thickness", diagram="none",
        intent="clarify",
        findings=[Finding(requirement="Upper chambers", result="missing")],
        segments=[Segment(narration="Left ventricle pumps farther to the body.", actions=[])],
        visual=Visual(layout="none", base="none", cues=[]),
    )
    ctx = {"outstanding_check": "What are the two upper chambers?", "finish_requested": False, "interruption": True,
           "active_topic": "Heart", "active_subject": "Biology", "question": "Why is the left ventricle wall thicker?"}
    prepare_lesson({"messages": [], "canvas": []}, clarify, ctx)
    assert clarify.evaluation == "none"
    assert clarify.findings == []
    assert ctx["interruption"] is True

    # prepare_context must suppress an unheard check during a mid-lesson interruption.
    from core.conversation import prepare_context
    int_ctx = {"board": [], "interruption": True}
    prev = {"check": "Unheard check?", "completed": False, "text": "Heart", "role": "teacher"}
    prepare_context(
        int_ctx,
        {"messages": [prev], "topic": "Heart", "subject": "Biology", "canvas": []},
        type("PB", (), {"current": None})(),
        type("B", (), {"finish": False})(),
        prev,
    )
    assert int_ctx["outstanding_check"] == ""


def test_female_voice_restored_and_pcm_normalization():
    from array import array
    from core import indian_voice, speech
    from core.config import Settings

    cfg = Settings(_env_file=None, gemini_api_key="test-key")
    assert cfg.mentor_voice == "Kore"
    assert "female" in speech.TEACHER_STYLE.lower()
    assert "male" not in speech.TEACHER_STYLE.lower().replace("female", "")
    assert "Female" in indian_voice._BATCH_SCRIPT
    assert "'Male'" not in indian_voice._BATCH_SCRIPT

    quiet = array("h", [0, 8000, -8000, 4000])
    lifted = array("h")
    lifted.frombytes(indian_voice._normalize_pcm16(quiet.tobytes()))
    assert max(abs(x) for x in lifted) > max(abs(x) for x in quiet)
    assert max(abs(x) for x in lifted) <= 32767


def test_universal_visual_assets_and_compositions_stay_in_bounds():
    import re
    from pathlib import Path
    from core.illustrations import Asset, Cue, Visual, compile_visual
    from core.teaching import Command, Lesson, Segment

    # Frontend scene.js assets must exactly mirror backend Asset (excluding 'none').
    scene_src = Path(__file__).resolve().parents[2].joinpath("src/pages/mentor/scene.js").read_text(encoding="utf-8")
    m = re.search(r"export const assets = \[(.*?)\];", scene_src, re.S)
    assert m
    fe_assets = set(re.findall(r"'([^']+)'", m.group(1)))
    be_assets = set(Asset.__args__) - {"none"}
    assert fe_assets == be_assets
    # Guard against unescaped '&' inside SVG markup (breaks HTMLImageElement decoding in browsers).
    svg_src = Path(__file__).resolve().parents[2].joinpath("src/pages/mentor/illustrations.js").read_text(encoding="utf-8")
    svg_body = svg_src.split("export function artwork")[0]
    svg_code = "\n".join(line for line in svg_body.splitlines() if not line.lstrip().startswith("//"))
    assert not re.search(r"&(?!amp;|lt;|gt;|quot;|apos;|#)", svg_code)

    def check(visual, n_segs=6):
        segs = [Segment(narration=f"Step {i} teaches a concept.", actions=[]) for i in range(1, n_segs + 1)]
        lesson = Lesson(
            text="Lesson", lesson_title="Universal Test", subject="General", topic="Test",
            difficulty="beginner", level="beginner", objective="Verify visual layout", diagram="none",
            segments=segs, visual=visual,
        )
        compile_visual(lesson, Command)
        assert 1 <= len(lesson.commands) <= 48
        assert all(len(s.actions) <= 24 for s in lesson.segments)
        assert all(c.x + c.w <= 1600 and c.y + c.h <= 1000 for c in lesson.commands)
        return lesson

    # 1. CPU cutaway auto-promotes from stack -> annotated and snaps ALU anchor accurately.
    cpu = check(Visual(layout="stack", base="cpu", cues=[
        Cue(step=1, label="Control Unit", detail="Decodes instructions"),
        Cue(step=2, label="ALU", detail="Arithmetic and logic"),
        Cue(step=3, label="Registers", detail="Fastest storage"),
        Cue(step=4, label="Cache", detail="L1/L2 memory"),
        Cue(step=5, label="System Bus", detail="Moves data"),
        Cue(step=6, label="RAM", detail="Main memory"),
    ]))
    assert cpu.diagram == "annotated"
    assert cpu.commands[0].text == "cpu"
    alu_circle = next(c for c in cpu.segments[1].actions if c.op == "add_circle")
    assert abs((alu_circle.x + 15) - (72.5 + 0.71 * 760)) < 2

    # 2. All new cutaway assets compile cleanly.
    for base_name in ("browser", "database", "brain", "lungs", "dna", "circuit", "memory"):
        built = check(Visual(layout="annotated", base=base_name, cues=[
            Cue(step=1, label=f"{base_name} top", detail="Main part"),
            Cue(step=2, label=f"{base_name} mid", detail="Secondary part"),
            Cue(step=3, label=f"{base_name} end", detail="Final part"),
        ]), n_segs=4)
        assert built.commands[0].text == base_name

    # 3. Architecture pipeline with 6 and 8 cues stays strictly within 48 marks.
    arch6 = check(Visual(layout="architecture", base="none", cues=[
        Cue(step=1, label="User", detail="Types URL", symbol="person"),
        Cue(step=2, label="Browser", detail="Looks up DNS", symbol="browser"),
        Cue(step=3, label="HTTPS Shield", detail="Encrypts TLS", symbol="shield"),
        Cue(step=4, label="Request Packet", detail="Sends HTTP GET", symbol="packet"),
        Cue(step=5, label="Server", detail="Runs API logic", symbol="server"),
        Cue(step=6, label="Database", detail="Returns rows", symbol="database"),
    ]))
    assert arch6.diagram == "architecture"
    assert any(c.text == "shield" for c in arch6.commands if c.op == "add_figure")

    check(Visual(layout="architecture", base="none", cues=[
        Cue(step=min(i, 6), label=f"Stage {i}", detail=f"Does {i}", symbol="laptop") for i in range(1, 9)
    ]))

    # 4. Code trace with and without memory cutaway.
    ct = check(Visual(layout="code_trace", base="memory", code="int *p = malloc(4);\n*p = 42;\nfree(p);", cues=[
        Cue(step=1, label="Stack ptr p", detail="Stores address on stack"),
        Cue(step=2, label="Heap block", detail="Holds integer 42"),
        Cue(step=3, label="Free memory", detail="Releases heap block"),
    ]), n_segs=4)
    assert ct.diagram == "code_trace"
    assert any(c.note == "Code snippet" for c in ct.commands)
    assert any(c.text == "memory" for c in ct.commands if c.op == "add_figure")

    # 5. Finance exact compound-interest math: 1000 at 10% for 5 years = 1,611.
    fin = check(Visual(layout="finance", base="none", coefficients=[1000, 10, 5], cues=[
        Cue(step=1, label="Principal", detail="Start with 1000"),
        Cue(step=2, label="Year 1-3", detail="Interest compounds"),
        Cue(step=3, label="Year 5", detail="Reaches 1610.51"),
    ]), n_segs=4)
    assert fin.diagram == "finance"
    assert any("1,611" in c.text for c in fin.commands if c.op == "add_equation")

    # 6. Map + timeline with route arrow between distinct pins.
    raj = check(Visual(layout="timeline", base="world", cues=[
        Cue(step=1, label="Rajgarh 1674", detail="Coronation fort", anchor=[73.44, 18.23]),
        Cue(step=2, label="Pune", detail="Strategic base", anchor=[73.85, 18.52]),
        Cue(step=3, label="Surat", detail="Trade port", anchor=[72.83, 21.17]),
    ]), n_segs=4)
    assert raj.diagram == "timeline"
    assert any(c.op == "add_arrow" for c in raj.commands)
    # Rajgarh and Pune are <1° apart on the 42°-wide locator crop, so the anti-overlap
    # guard keeps 2 clean pins (Rajgarh cluster + Surat) with a route arrow connecting them.
    assert sum(1 for c in raj.commands if c.text == "pin") == 2









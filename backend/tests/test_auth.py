"""Auth boundary tests using a mocked Supabase transport, not live JWT tests."""
from uuid import UUID
import httpx
import pytest
from fastapi.testclient import TestClient
from main import app
from core.config import Settings, get_settings
import core.auth as auth_module

USER_ID = "b9cd28a6-efdd-4c99-a34a-3e4d7e1f1234"


@pytest.fixture
def client():
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None)
    with TestClient(app) as value:
        yield value
    app.dependency_overrides.clear()


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setattr(auth_module, "get_settings", lambda: Settings(
        _env_file=None, supabase_url="https://project.supabase.co", supabase_anon_key="public-test-key"
    ))


def mock_auth(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(auth_module.httpx, "AsyncClient", lambda **kwargs: original(
        transport=httpx.MockTransport(handler), **kwargs
    ))


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Basic invalid"}, {"Authorization": "Bearer"}])
def test_missing_or_malformed_token(client, headers):
    response = client.get("/api/v1/auth/me", headers=headers)
    assert response.status_code == 401
    assert response.headers["www-authenticate"] == "Bearer"


def test_configuration_required(client, monkeypatch):
    monkeypatch.setattr(auth_module, "get_settings", lambda: Settings(_env_file=None))
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer test"}).status_code == 503


@pytest.mark.parametrize("status", [401, 403])
def test_invalid_expired_tokens_rejected(client, configured, monkeypatch, status):
    mock_auth(monkeypatch, lambda request: httpx.Response(status, json={"message": "invalid"}))
    response = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer invalid-test-token"})
    assert response.status_code == 401
    assert "invalid-test-token" not in response.text


def test_verified_identity_not_client_user_id(client, configured, monkeypatch):
    def upstream(request):
        assert str(request.url) == "https://project.supabase.co/auth/v1/user"
        assert request.headers["authorization"] == "Bearer test-token"
        assert request.headers["apikey"] == "public-test-key"
        return httpx.Response(200, json={"id": USER_ID, "email": "learner@example.com", "user_metadata": {"full_name": "Learner"}})
    mock_auth(monkeypatch, upstream)
    response = client.get("/api/v1/auth/me?user_id=attacker", headers={"Authorization": "Bearer test-token"})
    assert response.status_code == 200
    assert UUID(response.json()["id"]) == UUID(USER_ID)
    assert response.json()["full_name"] == "Learner"
    assert response.headers["cache-control"] == "no-store"


@pytest.mark.parametrize("status,payload,expected", [(500, {}, 503), (429, {}, 503), (302, {}, 503), (200, {}, 502), (200, {"id": "bad"}, 502)])
def test_upstream_errors_fail_closed(client, configured, monkeypatch, status, payload, expected):
    mock_auth(monkeypatch, lambda request: httpx.Response(status, json=payload))
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer test"}).status_code == expected


def test_network_failure(client, configured, monkeypatch):
    def unavailable(request):
        raise httpx.ConnectError("offline", request=request)
    mock_auth(monkeypatch, unavailable)
    assert client.get("/api/v1/auth/me", headers={"Authorization": "Bearer test"}).status_code == 503

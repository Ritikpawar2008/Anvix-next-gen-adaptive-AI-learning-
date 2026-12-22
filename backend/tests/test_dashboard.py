import httpx
from fastapi.testclient import TestClient
from main import app
from core.auth import AuthenticatedUser, get_current_user
from core.config import Settings
import routers.dashboard as module

USER = "b9cd28a6-efdd-4c99-a34a-3e4d7e1f1234"

def test_dashboard_requires_authentication():
    with TestClient(app) as client:
        assert client.get('/api/v1/dashboard').status_code == 401

def test_dashboard_isolates_identity_and_returns_empty(monkeypatch):
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=USER)
    monkeypatch.setattr(module, 'get_settings', lambda: Settings(_env_file=None, supabase_url='https://test.supabase.co', supabase_anon_key='public'))
    original = httpx.AsyncClient
    def handler(request):
        assert request.headers['authorization'] == 'Bearer test'
        assert request.url.params.get('id', request.url.params.get('user_id')) == f'eq.{USER}'
        return httpx.Response(200, json=[])
    monkeypatch.setattr(module.httpx, 'AsyncClient', lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs))
    try:
        with TestClient(app) as client:
            result = client.get('/api/v1/dashboard?user_id=someone-else', headers={'Authorization':'Bearer test'})
            assert result.status_code == 200
            assert result.json()['overview']['progress'] is None
            assert result.json()['activity'] == []
            assert result.headers['cache-control'] == 'no-store'
    finally:
        app.dependency_overrides.clear()

def test_missing_tables_are_not_empty_statistics(monkeypatch):
    app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=USER)
    monkeypatch.setattr(module, 'get_settings', lambda: Settings(_env_file=None, supabase_url='https://test.supabase.co', supabase_anon_key='public'))
    original = httpx.AsyncClient
    monkeypatch.setattr(module.httpx, 'AsyncClient', lambda **kwargs: original(transport=httpx.MockTransport(lambda request: httpx.Response(404)), **kwargs))
    try:
        with TestClient(app) as client:
            assert client.get('/api/v1/dashboard', headers={'Authorization':'Bearer test'}).status_code == 503
    finally:
        app.dependency_overrides.clear()

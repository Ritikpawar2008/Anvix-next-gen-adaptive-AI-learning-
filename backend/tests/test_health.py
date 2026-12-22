"""Smoke tests for ANVIX Phase 1 FastAPI foundation."""

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_health_endpoint() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "ok"
    assert len(payload["engines"]) == 5
    assert "gemini" in payload["integrations"]
    assert "supabase" in payload["integrations"]


def test_engine_scaffold_routes() -> None:
    paths = [
        "/api/v1/twin/status",
        "/api/v1/notes/status",
        "/api/v1/simulation/status",
        "/api/v1/visual-3d/status",
        "/api/v1/evaluator/status",
    ]
    for path in paths:
        response = client.get(path)
        assert response.status_code == 200
        assert response.json()["status"] == ("scaffold_ready" if path in ("/api/v1/twin/status","/api/v1/visual-3d/status") else "ready")

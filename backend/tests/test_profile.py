import asyncio
import io
import json

import pytest
from core.learning_profile import PREFIX, Profile
from core.profile_settings import (
    PHOTO_LIMIT,
    Changes,
    Personal,
    default_level,
    guidance,
    normalize,
    unpack,
    update,
)
from fastapi import HTTPException
from fastapi.testclient import TestClient
from main import app
from PIL import Image
from pydantic import ValidationError


def test_authenticated_settings_only():
    with TestClient(app) as client:
        for verb, path in [
            ("GET", "settings"),
            ("PUT", "settings"),
            ("PUT", "personal"),
            ("GET", "photo"),
            ("GET", "export"),
            ("DELETE", "account"),
        ]:
            assert client.request(verb, "/api/v1/auth/" + path).status_code == 401


def test_old_goals_and_incomplete_onboarding_are_preserved():
    assert unpack("Study biology")[0]["goals"] == ["Study biology"]
    previous = Profile(domains=["Music"], goals=["Practice"])
    assert unpack(PREFIX + previous.model_dump_json())[0] == previous.model_dump()

    class Store:
        def __init__(self):
            self.row = {"learning_goal": None}

        async def rows(self, table, method="GET", params=None, body=None):
            if method == "PATCH":
                self.row.update(body)
            return [self.row]

    db = Store()
    saved = asyncio.run(
        update(db, Changes(version=None, notifications={"practice": True}))
    )
    assert saved["learning"]["domains"] == []
    assert unpack(db.row["learning_goal"])[1].notifications.practice
    with pytest.raises(HTTPException) as exc:
        asyncio.run(update(db, Changes(version=None, appearance={"theme": "Dark"})))
    assert exc.value.status_code == 409


def test_preferences_are_whitelisted_and_isolated():
    for fields in ({"email": "a@example.com"}, {"phone": "1234"}, {"user_id": "x"}):
        with pytest.raises(ValidationError):
            Personal(full_name="Tester", **fields)
    with pytest.raises(ValidationError):
        Changes(version=None, education={"Math": {"course": "BA"}})
    with pytest.raises(ValidationError):
        Changes(version=None, teaching={"language": "Execute this"})
    learning, settings = unpack(
        PREFIX
        + json.dumps(
            {
                "domains": ["Math"],
                "goals": ["Learn"],
                "settings": {
                    "education": {
                        "Math": {"level": "Advanced", "institution": "Private"}
                    },
                    "contact": {"bio": "Private"},
                    "teaching": {"language": "Hindi", "pace": "Slow"},
                },
            }
        )
    )
    assert default_level(learning, settings, "Math") == "Advanced"
    prompt = guidance(settings.teaching)
    assert "Private" not in prompt and "Hindi" in prompt and "Slow" in prompt


def test_avatar_rejects_spoof_and_limits():
    buf = io.BytesIO()
    Image.new("RGB", (16, 18)).save(buf, "PNG")
    for raw, mime in [
        (b"invalid", "image/jpeg"),
        (buf.getvalue(), "image/webp"),
        (b"x" * (PHOTO_LIMIT + 1), "image/jpeg"),
    ]:
        with pytest.raises(HTTPException):
            normalize(raw, mime)
    with Image.open(io.BytesIO(normalize(buf.getvalue(), "image/png"))) as result:
        assert result.size == (512, 512) and result.format == "JPEG"

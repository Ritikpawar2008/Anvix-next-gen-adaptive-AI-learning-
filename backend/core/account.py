"""Authenticated exports and password-confirmed self-deletion only."""

import base64
import json
import time
from typing import Literal
from uuid import UUID

import httpx
from fastapi import HTTPException

from core.learning_profile import Strict
from core.profile_settings import admin_client, read, view


class Erase(Strict):
    confirmation: Literal["DELETE"]


def require_recent_password(user, verified_token):
    # FastAPI's get_current_user has already verified this exact bearer with
    # Supabase Auth. Require password AMR, not the time of a token refresh.
    try:
        part = verified_token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(part + "=" * (-len(part) % 4)))
        if claims["sub"] == str(user.id) and any(
            m["method"] == "password"
            and -10 <= time.time() - int(m["timestamp"]) <= 120
            for m in claims["amr"]
        ):
            return
    except (TypeError, ValueError, KeyError, IndexError, AttributeError, OverflowError):
        pass
    raise HTTPException(
        403, "Confirm your current password again before deleting your account."
    )


async def erase(user, token):
    require_recent_password(user, token)
    uid = str(UUID(str(user.id)))
    removed = False
    try:
        async with admin_client() as client:
            root = "storage/v1/object/"
            while True:
                listing = await client.post(
                    root + "list/anvix-study", json={"prefix": uid + "/", "limit": 100}
                )
                listing.raise_for_status()
                objects = listing.json()
                if not isinstance(objects, list):
                    raise TypeError
                if not objects:
                    break
                paths = []
                for obj in objects:
                    name = obj["name"]
                    # All ANVIX documents and avatars use flat server-generated keys.
                    if (
                        not isinstance(name, str)
                        or not name
                        or not all(
                            c.isascii() and (c.isalnum() or c in "-.") for c in name
                        )
                        or ".." in name
                    ):
                        raise ValueError
                    paths.append(uid + "/" + name)
                result = await client.request(
                    "DELETE", root + "anvix-study", json={"prefixes": paths}
                )
                result.raise_for_status()
                removed = True
                if len(result.json()) != len(paths):
                    raise ValueError
            # The deployed ownership FKs cascade from auth.users.
            response = await client.delete("auth/v1/admin/users/" + uid)
            response.raise_for_status()
            return {"deleted": True}
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        detail = "Removal could not be confirmed. Sign in again to check your account."
        if removed:
            detail += " Private files may already have been removed."
        raise HTTPException(503, detail) from None


EXPORT = {
    "Notes": (
        "smart_notes",
        "title,subject,content,extracted_text,summary,created_at,updated_at",
    ),
    "Lessons": (
        "mentor_sessions",
        "id,title,subject,topic,teaching_mode,created_at,updated_at",
    ),
    "Conversation": ("mentor_messages", "session_id,role,content,created_at"),
    "Whiteboards": ("mentor_canvas_states", "session_id,canvas_json,updated_at"),
    "Learning activity": (
        "mentor_session_events",
        "session_id,event_type,subject,topic,duration_seconds,created_at",
    ),
    "Concept progress": (
        "twin_concept_states",
        "subject,topic,mastery_score,questions_attempted,questions_correct,next_revision_at",
    ),
    "Practice": (
        "simulation_runs",
        "title,subject,status,user_responses,score,result,started_at,completed_at",
    ),
    "Evaluations": (
        "logic_evaluations",
        "question,submitted_answer,feedback,score,created_at",
    ),
}


async def export(db, user):
    settings = view(*await read(db))
    settings.pop("photo")
    result = {"Email": user.email, "Profile": settings}
    for label, (table, columns) in EXPORT.items():
        rows = []
        while True:
            batch = await db.rows(
                table,
                params={
                    "select": columns,
                    "order": "id.asc",
                    "offset": len(rows),
                    "limit": 50,
                },
            )
            rows.extend(batch)
            if len(batch) < 50:
                break
        result[label] = rows
    return result

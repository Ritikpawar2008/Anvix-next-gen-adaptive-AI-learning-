"""Explicit opt-in. Only operates on a fresh pair of disposable accounts."""

import asyncio
import io
import json
import logging
import secrets
import sys
from uuid import uuid4

import httpx
from core.config import get_settings
from core.profile_settings import admin_client, photo
from main import app
from PIL import Image
from tests.guided_live import main as using_other


async def exercise():
    logging.disable(logging.CRITICAL)
    cfg = get_settings()
    assert cfg.supabase_url.rstrip("/").endswith(".supabase.co")
    email = f"anvix-profile-{uuid4()}@example.com"

    def password():
        return secrets.token_urlsafe(30) + "aB2!"

    original = password()
    async with (
        admin_client() as admin,
        httpx.AsyncClient(
            base_url=cfg.supabase_url.rstrip("/") + "/auth/v1/",
            headers={"apikey": cfg.supabase_anon_key},
            timeout=25,
        ) as auth,
    ):
        created = await admin.post(
            "auth/v1/admin/users",
            json={"email": email, "password": original, "email_confirm": True},
        )
        assert created.is_success and created.json()["email"] == email
        uid = created.json()["id"]
        gone = False
        key = None
        try:

            async def login(secret):
                login = await auth.post(
                    "token?grant_type=password",
                    json={"email": email, "password": secret},
                )
                assert login.is_success and login.json()["user"]["id"] == uid
                return login.json()

            def bearer(session):
                return {"Authorization": "Bearer " + session["access_token"]}

            first = await login(original)
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver/api/v1/",
                headers=bearer(first),
            ) as c:

                async def get():
                    r = await c.get("auth/settings")
                    assert r.is_success, r.status_code
                    return r.json()

                v = await get()
                for color in ["blue", "orange", None, "green"]:
                    buf = io.BytesIO()
                    Image.new("RGB", (160, 110), color or "green").save(
                        buf, format="PNG"
                    )
                    r = await c.put(
                        "auth/personal",
                        data={
                            "version": v["version"] or "",
                            "payload": json.dumps(
                                {
                                    "full_name": "Profile Test",
                                    "education_level": "Graduate",
                                    "country": "India",
                                    "phone": "+91 0000000000",
                                    "bio": "Private",
                                }
                            ),
                            "remove": str(not color).lower(),
                        },
                        files={"image": ("test.png", buf.getvalue(), "image/png")}
                        if color
                        else None,
                    )
                    assert r.is_success, ("personal", r.status_code)
                    v = r.json()
                    previous = key
                    key = v["photo"]
                    if previous:
                        assert not (
                            await admin.get(
                                f"storage/v1/object/anvix-study/{uid}/{previous}"
                            )
                        ).is_success
                    image = await c.get("auth/photo")
                    if color:
                        assert image.is_success and Image.open(
                            io.BytesIO(image.content)
                        ).size == (512, 512)
                    else:
                        assert image.status_code == 404
                print("Private photo lifecycle OK", flush=True)
                changes = {
                    "version": v["version"],
                    "learning": {
                        "domains": ["Law", "Urban ecosystems"],
                        "goals": ["Analyse cases", "Fieldwork"],
                        "level": "Beginner",
                    },
                    "education": {
                        "Urban ecosystems": {
                            "course": "Ecology",
                            "subjects": "Water balance",
                            "level": "Advanced",
                            "target": "2028-01-01",
                        }
                    },
                    "teaching": {
                        "language": "Marathi",
                        "formats": ["Visuals"],
                        "voice": False,
                        "captions": False,
                        "autoplay": False,
                    },
                    "appearance": {
                        "theme": "Dark",
                        "large_text": True,
                        "reduced_motion": True,
                    },
                    "notifications": {"progress": True},
                }
                saved = await c.put("auth/settings", json=changes)
                assert saved.is_success, ("preferences", saved.status_code)
                assert (await c.put("auth/settings", json=changes)).status_code == 409
                assert (
                    await c.put("auth/settings", json={**changes, "user_id": uid})
                ).status_code == 422
                recommendations = (await c.get("simulation/recommendations")).json()
                assert any(
                    "Water balance" in x["topic"] and x["level"] == "Advanced"
                    for x in recommendations
                )
                assert (
                    await c.post("notes", json={"title": "Temporary note"})
                ).is_success
                assert (
                    await c.post(
                        "mentor/sessions",
                        json={"topic": "Ecology", "mode": "Learn", "canvas": []},
                    )
                ).is_success
                export = await c.get("auth/export")
                assert (
                    export.is_success
                    and export.json()["Notes"]
                    and export.json()["Lessons"]
                ), ("export", export.status_code)

                async def other(b):
                    b.base_url = c.base_url
                    headers = {
                        "apikey": cfg.supabase_anon_key,
                        "Authorization": b.headers["Authorization"],
                        "Prefer": "return=representation",
                    }
                    async with httpx.AsyncClient(
                        base_url=cfg.supabase_url, headers=headers, timeout=20
                    ) as cross:
                        patch = await cross.patch(
                            "/rest/v1/profiles",
                            params={"id": "eq." + uid},
                            json={"full_name": "Wrong user"},
                        )
                        assert patch.status_code in (401, 403) or (
                            patch.is_success and patch.json() == []
                        )
                        assert not (
                            await cross.get(
                                f"/storage/v1/object/anvix-study/{uid}/{key}"
                            )
                        ).is_success
                    assert (await b.get("/api/v1/auth/photo")).status_code == 404

                await using_other(other)
                print(
                    "Education, recommendations, export, conflicts and isolation OK",
                    flush=True,
                )
                updated = password()
                assert (
                    await auth.put(
                        "user",
                        headers=bearer(first),
                        json={"current_password": original, "password": updated},
                    )
                ).is_success
                a = await login(updated)
                b = await login(updated)
                assert (
                    await auth.post("logout?scope=local", headers=bearer(a))
                ).is_success

                async def refresh(session):
                    return await auth.post(
                        "token?grant_type=refresh_token",
                        json={"refresh_token": session["refresh_token"]},
                    )

                assert not (await refresh(a)).is_success
                valid = await refresh(b)
                assert valid.is_success
                c.headers.update(bearer(valid.json()))
                assert (await get()) == saved.json()
                another = await login(updated)
                assert (
                    await auth.post("logout?scope=global", headers=bearer(another))
                ).is_success
                assert not (await refresh(valid.json())).is_success
                print(
                    "Password change, fresh login persistence and both logout scopes OK",
                    flush=True,
                )
                link = await admin.post(
                    "auth/v1/admin/generate_link",
                    json={"type": "recovery", "email": email},
                )
                assert link.is_success, ("reset link", link.status_code)
                recovered = await auth.post(
                    "verify",
                    json={
                        "type": "recovery",
                        "token_hash": link.json()["hashed_token"],
                    },
                )
                assert recovered.is_success
                new = password()
                assert (
                    await auth.put(
                        "user", headers=bearer(recovered.json()), json={"password": new}
                    )
                ).is_success
                c.headers.update(bearer(recovered.json()))
                assert (
                    await c.request(
                        "DELETE", "auth/account", json={"confirmation": "DELETE"}
                    )
                ).status_code == 403
                c.headers.update(bearer(await login(new)))
                assert (
                    await c.request(
                        "DELETE", "auth/account", json={"confirmation": "wrong"}
                    )
                ).status_code == 422
                print(
                    "Recovery, fresh password requirement and confirmation OK",
                    flush=True,
                )
                r = await c.request(
                    "DELETE", "auth/account", json={"confirmation": "DELETE"}
                )
                assert r.is_success, ("deletion", r.status_code)
                gone = True
                for table in (
                    "profiles",
                    "mentor_sessions",
                    "mentor_canvas_states",
                    "smart_notes",
                    "mentor_session_events",
                ):
                    res = await admin.get(
                        "rest/v1/" + table,
                        params={
                            "id" if table == "profiles" else "user_id": "eq." + uid,
                            "select": "id",
                        },
                    )
                    assert res.is_success and not res.json(), table
                assert not (
                    await admin.get(f"storage/v1/object/anvix-study/{uid}/{key}")
                ).is_success
                assert not (
                    await auth.get(
                        "user", headers={"Authorization": c.headers["Authorization"]}
                    )
                ).is_success
                print(
                    "Deletion, storage cleanup, Auth and record cascades OK", flush=True
                )
        finally:
            if not gone:
                try:
                    if key:
                        await photo(uid, key, "DELETE")
                finally:
                    cleanup = await admin.delete("auth/v1/admin/users/" + uid)
                    print("Disposable cleanup", cleanup.status_code, flush=True)


if __name__ == "__main__" and sys.argv[1:] == ["--disposable-user"]:
    asyncio.run(exercise())

"""Opt-in check with one disposable account: python -m tests.study_live --disposable-user"""

import asyncio
import logging
import secrets
import sys
from uuid import uuid4

import httpx
from core.config import get_settings
from main import app


async def verify():
    logging.disable(logging.CRITICAL)
    cfg = get_settings()
    base = cfg.supabase_url.rstrip("/")
    assert base.startswith("https://") and base.endswith(".supabase.co")
    identity = {
        "email": f"anvix-study-{uuid4()}@example.com",
        "password": secrets.token_urlsafe(36) + "aA2!",
    }
    admin = {"apikey": cfg.supabase_service_role_key}
    key = {"apikey": cfg.supabase_anon_key}
    async with httpx.AsyncClient(base_url=base + "/auth/v1/", timeout=30) as auth:

        async def login():
            response = await auth.post(
                "token?grant_type=password", headers=key, json=identity
            )
            assert response.is_success
            return {"Authorization": "Bearer " + response.json()["access_token"]}

        created = await auth.post(
            "admin/users", headers=admin, json={**identity, "email_confirm": True}
        )
        assert created.is_success and created.json()["email"] == identity["email"]
        uid = created.json()["id"]
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://testserver/api/v1/notes/",
        ) as api:
            doc = None
            try:
                api.headers.update(await login())
                root = "http://testserver/api/v1/notes"
                note = (await api.post(root, json={"title": "Study"})).json()
                rich = {
                    "type": "doc",
                    "content": [
                        {
                            "type": "paragraph",
                            "content": [{"type": "text", "text": "Photosynthesis"}],
                        }
                    ],
                }
                saved = await api.put(
                    note["id"],
                    json={"version": note["version"], "title": "Cells", "editor": rich},
                )
                assert saved.is_success
                headers = {"X-File-Name": "source.txt", "X-Upload-Id": str(uuid4())}
                assert (
                    await api.post("upload", headers=headers, content=b"\x00bad")
                ).status_code == 415
                doc = (
                    await api.post("upload", headers=headers, content=b"Plant leaves")
                ).json()["id"]
                repeated = await api.post(
                    "upload", headers=headers, content=b"Plant leaves"
                )
                assert repeated.json()["id"] == doc
                assert (
                    await auth.post(
                        "logout",
                        headers={**key, "Authorization": api.headers["Authorization"]},
                    )
                ).is_success
                api.headers.update(await login())
                assert (await api.get(note["id"])).json()["metadata"]["editor"] == rich
                assert (await api.get(doc + "/file")).content == b"Plant leaves"
                assert (await api.get(root, params={"q": "photosynthesis"})).json()[0][
                    "title"
                ] == "Cells"
                print(
                    "Login, save, rejected upload, corrected upload, logout, re-login, reopen and search passed"
                )
            finally:
                try:
                    if doc:
                        current = (await api.get(doc)).json()
                        assert (
                            await api.request(
                                "DELETE", doc, json={"version": current["version"]}
                            )
                        ).is_success
                finally:
                    removed = await auth.delete("admin/users/" + uid, headers=admin)
                    print("Disposable account cleanup", removed.status_code)
                    assert removed.is_success


if __name__ == "__main__" and sys.argv[1:] == ["--disposable-user"]:
    asyncio.run(verify())

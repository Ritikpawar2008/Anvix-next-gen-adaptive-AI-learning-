"""Opt in using python -m tests.practice_live --disposable-user from backend."""

import asyncio
import logging
import secrets
import sys
from uuid import uuid4

import httpx
from core.config import get_settings
from main import app
from tests.guided_live import main as disposable


async def verify():
    logging.disable(logging.CRITICAL)
    cfg = get_settings()
    base = cfg.supabase_url.rstrip("/")
    assert base.startswith("https://") and base.endswith(".supabase.co")
    identity = {
        "email": f"anvix-practice-{uuid4()}@example.com",
        "password": secrets.token_urlsafe(32) + "aA2!",
    }
    admin = {"apikey": cfg.supabase_service_role_key}
    key = {"apikey": cfg.supabase_anon_key}
    async with httpx.AsyncClient(base_url=base + "/auth/v1/", timeout=25) as auth:

        async def login():
            r = await auth.post("token?grant_type=password", headers=key, json=identity)
            assert r.is_success
            return {"Authorization": "Bearer " + r.json()["access_token"]}

        created = await auth.post(
            "admin/users", headers=admin, json={**identity, "email_confirm": True}
        )
        assert created.is_success and created.json()["email"] == identity["email"]
        uid = created.json()["id"]
        try:
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app),
                base_url="http://testserver/api/v1/",
                headers=await login(),
            ) as api:
                url = "auth/learning-profile"
                assert not (await api.get(url)).json()["domains"]
                profile = dict(
                    domains=["Science"], goals=["Problem solving"], level="Beginner"
                )
                assert (await api.put(url, json=profile)).is_success
                profile["domains"].append("Law")
                assert (await api.put(url, json=profile)).is_success
                assert (
                    await auth.post(
                        "logout",
                        headers={**key, "Authorization": api.headers["Authorization"]},
                    )
                ).is_success
                api.headers.update(await login())
                assert (await api.get(url)).json()["domains"] == profile["domains"]
                print("Profile survives fresh login", flush=True)
                await suite(api)
        finally:
            removed = await auth.delete("admin/users/" + uid, headers=admin)
            print("Disposable cleanup", removed.status_code, flush=True)
            assert removed.is_success


async def suite(api):
    async def call(method, path, **body):
        r = await api.request(method, path, json=body if body else None)
        assert r.is_success, r.status_code
        return r.json()

    rid = str(uuid4())
    if "--storage-only" in sys.argv:
        from core.assessment import Assessment
        from core.auth import AuthenticatedUser
        from core.mentor_store import Store
        from core.practice import public, start

        cfg = get_settings()
        token = api.headers["Authorization"]
        async with httpx.AsyncClient() as auth:
            user = (
                await auth.get(
                    cfg.supabase_url + "/auth/v1/user",
                    headers={"apikey": cfg.supabase_anon_key, "Authorization": token},
                )
            ).json()
        setup = Assessment(
            domain="Science",
            topic="States of water",
            request_id=rid,
            level="Beginner",
            format="Multiple choice",
            minutes=0,
            count=1,
        )
        q = {
            "concept": "States of water",
            "prompt": "In which state is ice?",
            "options": ["Solid", "Liquid"],
        }
        async with Store(AuthenticatedUser(id=user["id"]), token[7:]) as db:
            r = public(
                await start(
                    db,
                    setup,
                    "assessment",
                    "Storage test",
                    {"questions": [q]},
                    [""],
                    {
                        "questions": [
                            dict(q, correct_index=0, explanation="Ice is solid water.")
                        ]
                    },
                )
            )
    else:
        r = await call(
            "POST",
            "evaluator/assessment",
            domain="Science",
            topic="States of water",
            request_id=rid,
            level="Beginner",
            format="Multiple choice",
            minutes=0,
            count=2,
        )
    assert not (await call("GET", "dashboard"))["overview"]["topics"]
    path = "evaluator/assessment/" + rid
    answers = [q["options"][0] for q in r["environment"]["questions"]]
    saved = await call("PUT", path, answers=answers, revision=0)
    assert (
        await api.put(path, json=dict(answers=answers, revision=0))
    ).status_code == 409
    finished = await call("POST", path + "/submit", revision=saved["revision"])
    print("Evaluated", finished["score"], finished.get("warning", ""), flush=True)
    assert not finished.get("warning")
    assert (await api.post(path + "/submit", json=dict(revision=1))).status_code == 409
    dashboard = await call("GET", "dashboard")
    assert dashboard["activity"][0]["practice"] and dashboard["overview"]["topics"] > 0
    assert await call("GET", "simulation/recommendations")
    note = await call("POST", "simulation/runs/" + rid + "/note")
    assert (await call("GET", "notes/" + note["id"]))["content"]
    print("CAS, Twin, Dashboard and Notes OK", flush=True)

    async def isolate(other):
        other.base_url = api.base_url
        assert (await other.get("simulation/runs/" + rid)).status_code == 404
        assert (
            await other.put(path, json=dict(answers=answers, revision=2))
        ).status_code == 404
        cfg = get_settings()
        async with httpx.AsyncClient(
            base_url=cfg.supabase_url,
            headers={
                "apikey": cfg.supabase_anon_key,
                "Authorization": other.headers["Authorization"],
            },
        ) as c:
            for table in ["simulation_runs", "logic_evaluations", "smart_notes"]:
                x = await c.get("/rest/v1/" + table, params={"id": "eq." + rid})
                assert x.is_success and x.json() == []
        print("Cross-account denial and RLS OK", flush=True)

    await disposable(isolate)


if __name__ == "__main__" and sys.argv[1:2] == ["--disposable-user"]:
    asyncio.run(verify())

"""Private device registry. Trigger POST /dispatch from a protected external scheduler."""

import asyncio
import hashlib
import json
import secrets
from datetime import datetime, timezone
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import httpx
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import Field
from core.config import get_settings
from core.learning_profile import Strict
from core.mentor_store import Store, store
from core.planner import plan
from core.profile_settings import admin_client, read

router = APIRouter(prefix="/api/v1/reminders", tags=["reminders"])
DEV = "rest/v1/push_devices"
LOG = "rest/v1/notification_deliveries"


class Keys(Strict):
    p256dh: str = Field(pattern=r"^[A-Za-z0-9_-]{87}$")
    auth: str = Field(pattern=r"^[A-Za-z0-9_-]{22}$")


class Device(Strict):
    endpoint: str = Field(
        max_length=2048,
        pattern=r"^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/[a-zA-Z0-9_.:~/%?&=+-]+$",
    )
    keys: Keys


def configured():
    c = get_settings()
    return bool(
        c.vapid_public_key
        and c.vapid_private_key
        and c.vapid_subject
        and len(c.cron_secret) >= 32
        and c.supabase_service_role_key
    )


def due(n, stamp):
    local = stamp.astimezone(ZoneInfo(n.timezone))
    clock = local.strftime("%H:%M")
    a, b = n.quiet_start, n.quiet_end
    quiet = a <= clock < b if a <= b else clock >= a or clock < b
    return not quiet and clock >= n.at


def digest(p, n):
    items = []

    def add(title, path="/dashboard"):
        items.append(dict(summary=title, path=path))

    if n.assessments and any(
        w["state"] not in ("collecting", "completed") for w in p["weeks"]
    ):
        add("Weekly assessment pending", "/practice?tab=assessment")
    if n.pending and p["pending"]:
        add("Resume unfinished practice", "/practice?run=" + p["pending"][0]["id"])
    if n.revision and any(t["kind"] == "Revise" for t in p["tasks"]):
        add("Revision due today")
    if n.study and p["tasks"]:
        add(f"Your daily plan has {len(p['tasks'])} remaining tasks")
    if n.simulations and p["simulation"] <= p["day"]:
        add("Your practical simulation is due", "/practice?tab=simulation")
    if n.practice and p["weak"]:
        add("Practise a weak concept")
    if n.progress and p["done"]:
        add(f"{len(p['done'])} study tasks finished today", "/profile?section=9")
    return items


async def request(client, method, table, **kwargs):
    try:
        res = await client.request(method, table, **kwargs)
        if res.status_code == 409:
            return None
        res.raise_for_status()
        return res.json() if res.content else []
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Private reminder storage is unavailable.") from None


@router.get("")
async def inbox(db=Depends(store)):
    (_, _, settings), p = await asyncio.gather(read(db), plan(db))
    history = []
    key = None
    if configured():
        try:
            async with admin_client() as c:
                history = await request(
                    c,
                    "GET",
                    LOG,
                    params={
                        "user_id": "eq." + db.uid,
                        "select": "local_day,summary,path,state",
                        "order": "created_at.desc",
                        "limit": 30,
                    },
                )
                key = get_settings().vapid_public_key
        except HTTPException:
            # Keep in-app reminders available even during private storage setup.
            key = None
    return dict(
        key=key,
        history=history,
        today=digest(p, settings.notifications),
        targets=p["tasks"],
    )


def destination(device):
    return hashlib.sha256(device.endpoint.encode()).hexdigest()


@router.post("/subscribe")
async def subscribe(device: Device, db=Depends(store)):
    if not configured():
        raise HTTPException(503, "Push is not configured.")
    async with admin_client() as c:
        params = {"user_id": "eq." + db.uid, "select": "destination", "limit": 10}
        active = await request(c, "GET", DEV, params=params)
        target = destination(device)
        if any(d["destination"] == target for d in active):
            return {"enabled": True}
        if len(active) >= 10:
            raise HTTPException(429, "Remove an old subscription first.")
        if (
            await request(
                c,
                "POST",
                DEV,
                json={
                    "user_id": db.uid,
                    "destination": target,
                    "subscription": device.model_dump(),
                },
            )
            is None
        ):
            raise HTTPException(
                409, "Reset site notification permissions and try again."
            )
    return {"enabled": True}


@router.post("/unsubscribe")
async def unsubscribe(device: Device, db=Depends(store)):
    async with admin_client() as c:
        await request(
            c,
            "DELETE",
            DEV,
            params={
                "user_id": "eq." + db.uid,
                "destination": "eq." + destination(device),
            },
        )
    return {"enabled": False}


def push(device, day, path):
    from pywebpush import webpush, WebPushException
    import requests

    cfg = get_settings()

    # Never follow redirects from even a permitted push host.
    class Direct(requests.Session):
        def request(self, *args, **kwargs):
            kwargs["allow_redirects"] = False
            return super().request(*args, **kwargs)

    with Direct() as session:
        try:
            response = webpush(
                subscription_info=Device.model_validate(device).model_dump(),
                data=json.dumps(
                    dict(
                        tag="anvix-" + day,
                        body="Open ANVIX to review your study reminders.",
                        path=path,
                    )
                ),
                vapid_private_key=cfg.vapid_private_key,
                vapid_claims={"sub": cfg.vapid_subject},
                requests_session=session,
                ttl=600,
                timeout=8,
            )
            return "accepted" if 200 <= response.status_code < 300 else "failed"
        except WebPushException as error:
            return (
                "expired"
                if getattr(error.response, "status_code", None) in (404, 410)
                else "failed"
            )


async def deliver(client, row, stamp):
    uid = row["user_id"]
    secret = get_settings().supabase_service_role_key
    scoped = Store(SimpleNamespace(id=uid), secret)
    scoped.options["headers"]["apikey"] = secret
    async with scoped as db:
        _, _, settings = await read(db)
        prefs = settings.notifications
        if not due(prefs, stamp):
            return "outside_window"
        day = stamp.astimezone(ZoneInfo(prefs.timezone)).date().isoformat()
        identity = {"user_id": uid, "device_id": row["id"], "local_day": day}
        where = {k: "eq." + v for k, v in identity.items()}
        if await request(client, "GET", LOG, params={**where, "select": "state"}):
            return "duplicate"
        items = digest(await plan(db), prefs)
    if not items:
        return "empty"
    summary = " · ".join(i["summary"] for i in items)
    path = "/profile?section=4"
    if (
        await request(
            client,
            "POST",
            LOG,
            json={**identity, "summary": summary, "path": items[0]["path"]},
        )
        is None
    ):
        return "duplicate"
    try:
        state = await asyncio.to_thread(push, row["subscription"], day, path)
    except Exception:
        state = "failed"
    await request(client, "PATCH", LOG, params=where, json={"state": state})
    if state == "expired":
        await request(
            client,
            "DELETE",
            DEV,
            params={"id": "eq." + row["id"], "user_id": "eq." + uid},
        )
    return state


@router.post("/dispatch")
async def dispatch(authorization: str = Header(default="")):
    cfg = get_settings()
    if not configured() or not secrets.compare_digest(
        authorization.encode(), ("Bearer " + cfg.cron_secret).encode()
    ):
        raise HTTPException(401, "Scheduler authentication required.")
    stamp = datetime.now(timezone.utc)
    counts = {}
    async with admin_client() as client:
        cursor = None
        while True:
            params = {"select": "id,user_id,subscription", "order": "id", "limit": 8}
            if cursor:
                params["id"] = "gt." + cursor
            batch = await request(client, "GET", DEV, params=params)
            results = await asyncio.gather(
                *(deliver(client, r, stamp) for r in batch), return_exceptions=True
            )
            for result in results:
                key = result if isinstance(result, str) else "error"
                counts[key] = counts.get(key, 0) + 1
            if len(batch) < 8:
                break
            cursor = batch[-1]["id"]
    return counts

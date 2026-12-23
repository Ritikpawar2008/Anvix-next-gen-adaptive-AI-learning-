"""Opt-in scheduled scenario idempotency and resume check."""

import asyncio, sys
from tests.guided_live import main, check


async def run(c):
    c.base_url = "http://testserver/api/v1/"
    profile = await c.put(
        "auth/learning-profile",
        json={
            "domains": ["Business", "Communication"],
            "goals": ["Practical skills"],
            "level": "Beginner",
        },
    )
    check(profile.is_success, "Profile rejected")
    first = await c.post("simulation/scheduled")
    check(first.is_success, "Scheduled launch HTTP " + str(first.status_code))
    saved = first.json()
    again = (await c.post("simulation/scheduled")).json()
    check(again["id"] == saved["id"], "Duplicate run")
    check(
        saved["config"]["domain"] == "Business"
        and saved["config"]["level"] == "Beginner",
        "Domain or level mismatch",
    )
    plan = (await c.get("twin/plan")).json()
    check(plan["pending"][0]["id"] == saved["id"], "Missing on dashboard")
    print(
        "Scheduled simulation created once, linked from plan",
        saved["environment"]["layout"],
        flush=True,
    )


if __name__ == "__main__" and sys.argv[1:] == ["--disposable-user"]:
    asyncio.run(main(run))

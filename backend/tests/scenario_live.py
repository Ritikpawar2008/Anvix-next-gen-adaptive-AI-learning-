"""Real scenario state transitions with owner-scoped data. Run with --disposable-user."""

import asyncio, sys
from uuid import uuid4
from tests.guided_live import main, check


async def run(c):
    # Only enable the app's sanitised status records in this disposable run.
    import logging

    logger = logging.getLogger("anvix.mentor.recovery")
    logger.handlers = [logging.StreamHandler()]
    logger.propagate = False
    logging.getLogger().setLevel(logging.CRITICAL)
    logging.disable(logging.NOTSET)
    c.base_url = "http://testserver/api/v1/simulation/"

    async def post(path, **payload):
        r = await c.post(path, json=payload)
        if not r.is_success and isinstance(r.json().get("detail"), str):
            print("Scenario issue", r.json()["detail"][:120], flush=True)
        check(
            r.is_success,
            f"{path.split('/')[-1] if '/' in path else path} {r.status_code}",
        )
        return r.json()

    config = dict(domain="Business", level="Intermediate")
    suggestions = await post("suggestions", **config)
    pitch = next(
        (p for p in suggestions["choices"] if p["layout"] == "Business"),
        suggestions["choices"][0],
    )
    row = await post(
        "runs",
        **config,
        topic=pitch["situation"],
        role=pitch["role"],
        layout="Business",
        rounds=2,
        request_id=str(uuid4()),
    )
    assert (
        row["environment"]["layout"] == "Business" and row["environment"]["indicators"]
    )
    path = "runs/" + row["id"]
    for action in ("pause", "resume"):
        row = await post(
            path + "/control",
            revision=row["revision"],
            action=action,
            request_id=str(uuid4()),
        )
        assert row["status"] == ("paused" if action == "pause" else "in_progress")
    for reasoning in [
        "I would first inspect the operating costs and compare them to our resources before allocating a budget.",
        "Prioritise the lowest-risk small trial and measure changes in costs and customer demand before expanding.",
    ]:
        env = row["environment"]
        row = await post(
            path + "/act",
            verb=env["verbs"][0],
            actor=0,
            reasoning=reasoning,
            settings=[x["value"] for x in env["controls"]],
            revision=row["revision"],
        )
        assert row["environment"] != env
        assert (await c.get(path)).json()["responses"] == row["responses"]
        print("Persisted", env["layout"], len(row["responses"]), flush=True)
    result = await post(path + "/evaluate", revision=row["revision"])
    assert (
        result["status"] == "completed"
        and result["report"]["reviews"]
        and not result.get("warning")
    )
    print("Evaluation saved", result["score"], flush=True)


if __name__ == "__main__" and sys.argv[1:] == ["--disposable-user"]:
    asyncio.run(main(run))

"""Real Mentor to weekly assessment. Change only the schedule clock in this process."""

import asyncio, sys, json
from datetime import datetime, timedelta
from unittest.mock import patch
from tests.guided_live import main, check


class NextWeek(datetime):
    @classmethod
    def now(cls, tz=None):
        return datetime.now(tz) + timedelta(days=7)


async def run(c):
    c.base_url = "http://testserver/api/v1/"

    async def call(method, path, **kwargs):
        r = await c.request(method, path, **kwargs)
        if not r.is_success and isinstance(r.json().get("detail"), str):
            print("API detail", r.json()["detail"][:120], flush=True)
        check(
            r.is_success, method + " " + path.split("/")[0] + " " + str(r.status_code)
        )
        return r.json()

    row = await call(
        "POST",
        "mentor/sessions",
        json=dict(topic="Newton's second law", mode="Learn", canvas=[]),
    )
    for finish, prompt in [
        (False, "Explain Newton's second law with units and two examples."),
        (
            True,
            "Finish with a detailed recap of force, mass and acceleration and the solved examples.",
        ),
    ]:
        row = await call(
            "POST",
            "mentor/chat",
            json=dict(
                question=prompt,
                session_id=row["id"],
                revision=row["revision"],
                mode="Learn",
                guided=True,
                stream=False,
                level="auto",
                finish=finish,
            ),
        )
        teacher = row["messages"][-1]
        assert all(s["subtitle"] == s["narration"] for s in teacher["segments"])
        print(
            "Opening",
            ascii(teacher["segments"][0]["narration"])[:100],
            "complete",
            teacher["completed"],
            flush=True,
        )
        if not finish:
            assert not await call("GET", "evaluator/weekly")
            pos = row["playback"]
            pos["current"].update(
                segment=len(teacher["segments"]) - 1,
                revealed=teacher["segments"][-1]["count"],
                fraction=1,
            )
            await call(
                "PUT",
                "mentor/sessions/" + row["id"] + "/canvas",
                json=dict(revision=row["revision"], canvas=[], playback=pos),
            )
            row = await call("GET", "mentor/sessions/" + row["id"])
    current = await call("GET", "evaluator/weekly")
    assert current[0]["state"] == "collecting"
    with patch("core.weekly.datetime", NextWeek):
        week = (await call("GET", "evaluator/weekly"))[0]
        assert week["state"] == "required"
        path = "evaluator/weekly/" + week["week"]
        paper = await call("POST", path)
        assert (await call("POST", path))["id"] == paper["id"]
        questions = paper["environment"]["questions"]
        print("Generated", len(questions), "questions", flush=True)
        url = "evaluator/assessment/" + paper["id"]
        assert (await c.post(url + "/submit", json={"revision": 0})).status_code == 422
        answers = [
            json.dumps(q["options"][:2])
            if q["multiple"]
            else q["options"][0]
            if q["options"]
            else "Net force is mass times acceleration, F=ma. For 2 kg at 3 m/s squared it is 6 N."
            for q in questions
        ]
        saved = await call("PUT", url, json=dict(revision=0, answers=answers))
        result = await call(
            "POST", url + "/submit", json=dict(revision=saved["revision"])
        )
        assert (
            result["status"] == "completed"
            and len(result["report"]["reviews"]) == len(questions)
            and not result.get("warning")
        )
        assert (await call("GET", "evaluator/weekly"))[0]["state"] == "completed"
        print("Weekly result and history", result["score"], flush=True)


if __name__ == "__main__" and sys.argv[1:] == ["--disposable-user"]:
    asyncio.run(main(run))

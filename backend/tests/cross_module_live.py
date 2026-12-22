"""Opt-in provider tests using only disposable learning content."""

import asyncio
import sys
from uuid import uuid4
from tests.guided_live import main, check


async def run(c):
    c.base_url = "http://testserver/api/v1/"

    async def call(method, path, **body):
        r = await c.request(method, path, json=body or None)
        if not r.is_success and isinstance(r.json().get("detail"), str):
            print(
                "API",
                path.split("/")[-1],
                r.status_code,
                r.json()["detail"][:130],
                flush=True,
            )
        check(
            r.is_success, method + " " + path.split("/")[0] + " " + str(r.status_code)
        )
        return r.json()

    async def language(lang):
        settings = await call("GET", "auth/settings")
        await call(
            "PUT",
            "auth/settings",
            version=settings["version"],
            teaching={"language": lang},
        )
        row = await call(
            "POST", "mentor/sessions", topic="Motion", mode="Quick Doubt", canvas=[]
        )
        response = await call(
            "POST",
            "mentor/chat",
            question="Briefly explain the difference between speed and velocity.",
            session_id=row["id"],
            revision=0,
            mode="Quick Doubt",
            guided=True,
            stream=False,
            level="auto",
        )
        answer = response["messages"][-1]
        print("Language metadata", answer["language"], flush=True)
        assert answer["language"] == lang
        words = " ".join(s["narration"] for s in answer["segments"])
        assert all(s["narration"] == s["subtitle"] for s in answer["segments"])
        print("Script check", ascii(words[:42]), flush=True)
        assert any("ऀ" <= ch <= "ॿ" for ch in words)
        if lang == "Hinglish":
            assert any(c.isascii() and c.isalpha() for c in words)
        print(
            lang,
            len(answer["segments"]),
            "caption matches",
            ascii(words)[:145],
            flush=True,
        )

    async def study():
        note = await call(
            "POST", "notes", title="Motion", folder="Science", tags=["motion"]
        )
        text = "Speed is distance travelled per unit time. Velocity is displacement per unit time with direction. A cyclist moving north at 5 m/s has a speed of 5 m/s. Changing direction changes velocity even if speed stays constant."
        root = "notes/" + note["id"]
        saved = await call(
            "PUT",
            root,
            title="Motion",
            version=note["version"],
            folder="Science",
            tags=["motion"],
            editor={
                "type": "doc",
                "content": [
                    {"type": "paragraph", "content": [{"type": "text", "text": text}]}
                ],
            },
        )
        for route, action in [
            ("assist", "Summarize"),
            ("guide", "Study guide"),
            ("deck", "Flashcards"),
        ]:
            result = await call(
                "POST", root + "/" + route, version=saved["version"], action=action
            )
            if route == "assist":
                assert any(s["sources"] for s in result["sections"])
            if route == "guide":
                assert result["content"]
            if route == "deck":
                card = result["metadata"]["cards"][0]
                updated = await call(
                    "POST",
                    "notes/" + result["id"] + "/cards/" + card["id"] + "/review",
                    version=result["version"],
                    known=True,
                )
                assert updated["version"] != result["version"]
                reviewed = updated["metadata"]["cards"][0]
                assert (
                    reviewed["streak"] == 1
                    and reviewed["reviews"][-1]["known"]
                    and reviewed["next"] > card["next"]
                )
            print("Study", route, "OK", flush=True)

    async def mission():
        row = await call(
            "POST",
            "evaluator/challenge",
            topic="Distance and speed",
            domain="Physics",
            level="Beginner",
            request_id=str(uuid4()),
            track="Problem solving",
        )
        path = "evaluator/challenge/" + row["id"]
        answers = [
            "Calculate the average speed by dividing total distance by elapsed time. Check the units are metres and seconds."
            for q in row["environment"]["questions"]
        ]
        saved = await call("PUT", path, revision=0, answers=answers)
        report = await call("POST", path + "/submit", revision=saved["revision"])
        assert report["report"]["reviews"][0]["solution"]
        print("Challenge completed", report["score"], flush=True)

    failed = []
    for task, fn in [
        ("study", study),
        ("challenge", mission),
        ("Hindi", lambda: language("Hindi")),
        ("Hinglish", lambda: language("Hinglish")),
    ]:
        if len(sys.argv) > 2 and task not in sys.argv[2:]:
            continue
        try:
            await fn()
        except Exception as e:
            failed.append(task)
            print(
                "Failed",
                task,
                str(e) if type(e) == RuntimeError else type(e).__name__,
                flush=True,
            )
    assert not failed, failed


if __name__ == "__main__" and sys.argv[1:2] == ["--disposable-user"]:
    asyncio.run(main(run))

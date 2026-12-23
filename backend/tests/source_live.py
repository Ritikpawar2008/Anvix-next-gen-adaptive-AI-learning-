"""Live OCR and comparison with a generated, non-private textbook excerpt."""

import sys, asyncio, io
from PIL import Image, ImageDraw, ImageFont
from tests.guided_live import main, check


async def run(c):
    async def post(path, **kwargs):
        r = await c.post(path, **kwargs)
        check(r.is_success, f"Request failed HTTP {r.status_code}")
        return r.json()

    row = await post(
        "sessions", json=dict(mode="Learn", topic="Area of rectangles", canvas=[])
    )
    sid = row["id"]
    path = "sessions/" + sid
    row = await post(
        "chat",
        json=dict(
            session_id=sid,
            revision=0,
            question="Explain how to calculate the area of a rectangle, briefly.",
            mode="Learn",
            guided=True,
        ),
    )
    img = Image.new("RGB", (1080, 220), "white")
    ImageDraw.Draw(img).multiline_text(
        (35, 30),
        "Geometry notes, page 1\nArea of a rectangle = length times width.\nThe area is measured in square units.",
        fill="black",
        font=ImageFont.load_default(size=36),
    )
    file = io.BytesIO()
    img.save(file, "PNG")
    row = await post(
        path + "/documents",
        data={"revision": str(row["revision"])},
        files={"file": ("geometry.png", file.getvalue(), "image/png")},
    )
    row = await post(
        "chat",
        json=dict(
            session_id=sid,
            revision=row["revision"],
            question="Check the earlier explanation against my notes. Compare the formula and units.",
            mode="Learn",
            guided=True,
            review_index=1,
        ),
    )
    check(
        row["messages"][-1].get("comparison", {}).get("source"),
        "No grounded source quote",
    )
    saved = (await c.get(path)).json()["messages"][-1]
    check(
        saved["comparison"] == row["messages"][-1]["comparison"],
        "Missing stored comparison",
    )
    print("OCR source check", saved["comparison"]["outcome"], "and restore PASS")


if __name__ == "__main__" and sys.argv[1:] == ["--disposable-user"]:
    asyncio.run(main(run))

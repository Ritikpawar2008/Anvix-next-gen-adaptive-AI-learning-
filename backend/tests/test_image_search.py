"""Offline unit & API tests for educational web image search, caching, SSRF checks, and hybrid fallback."""
import asyncio
import io
import json
from types import SimpleNamespace
from uuid import uuid4
import httpx
from fastapi.testclient import TestClient
from PIL import Image
import pytest

from main import app
from core import image_search
from core.auth import AuthenticatedUser, get_current_user
from core.config import Settings
from core.illustrations import (
    Cue,
    Visual,
    compile_retrieved_image,
    cutaway_matches_topic,
    has_mismatched_icons,
)
from core.teaching import Command, Lesson, Segment
from routers import mentor as mentor_router


def _make_png(width: int = 8, height: int = 8) -> bytes:
    buf = io.BytesIO()
    Image.new("RGBA", (width, height), (30, 120, 210, 255)).save(buf, format="PNG")
    return buf.getvalue()


_PNG_BYTES = _make_png()


def _cand(**overrides):
    base = dict(
        source_name="Wikimedia Commons",
        title="Computer motherboard diagram en",
        description="Labeled motherboard architecture diagram",
        download_url="https://upload.wikimedia.org/wikipedia/commons/motherboard.png",
        source_url="https://commons.wikimedia.org/wiki/File:Motherboard.png",
        license_name="CC BY-SA 4.0",
        license_url="https://creativecommons.org/licenses/by-sa/4.0/",
        author="Anvix Test",
        width=1200,
        height=800,
        mime_hint="image/svg+xml",
    )
    base.update(overrides)
    return image_search.ImageCandidate(**base)


def test_score_candidate_rewards_english_open_diagrams_and_penalizes_bad_hits():
    good = _cand()
    non_en = _cand(title="Computer motherboard diagram-ja")
    logo = _cand(title="Motherboard logo icon")
    restricted = _cand(license_name="All rights reserved")
    tiny = _cand(width=120, height=90)
    insecure = _cand(download_url="http://example.com/a.png")
    extreme = _cand(width=2000, height=300)

    s_good = image_search.score_candidate(good, "computer motherboard diagram")
    assert s_good > image_search.score_candidate(non_en, "computer motherboard diagram")
    assert s_good > image_search.score_candidate(_cand(title="Hydroelectric dam-ca"), "hydroelectric dam")
    assert s_good > image_search.score_candidate(_cand(title="Hydroelectric dam as"), "hydroelectric dam")
    assert s_good > image_search.score_candidate(_cand(title="Rajgad map, Marathi"), "Rajgad map")
    assert s_good > image_search.score_candidate(_cand(title="Hydroelectric dam diagram in Tamil"), "hydroelectric dam")
    assert image_search.score_candidate(_cand(title="Introduction to AI"), "introduction AI") > 10.0
    assert s_good > image_search.score_candidate(logo, "computer motherboard diagram")
    assert image_search.score_candidate(restricted, "computer motherboard diagram") < 0
    assert image_search.score_candidate(tiny, "computer motherboard diagram") < 0
    assert image_search.score_candidate(insecure, "computer motherboard diagram") < 0
    assert image_search.score_candidate(extreme, "computer motherboard diagram") < 0


def test_query_variants_strips_filler_words_for_wikimedia():
    variants = image_search._query_variants("computer motherboard labeled diagram architecture")
    assert variants[0] == "computer motherboard labeled diagram architecture"
    assert "computer motherboard diagram" in variants
    assert "computer motherboard" in variants


def test_detect_raster_mime_accepts_only_valid_rasters():
    assert image_search.detect_raster_mime(_PNG_BYTES) == "image/png"
    assert image_search.detect_raster_mime(b"\xff\xd8\xff\xe0" + b"\x00" * 40) == "image/jpeg"
    assert image_search.detect_raster_mime(b"RIFF" + b"\x00\x00\x00\x00" + b"WEBP" + b"\x00" * 40) == "image/webp"
    assert image_search.detect_raster_mime(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>") is None
    assert image_search.detect_raster_mime(b"<html><body>hi</body></html>" * 3) is None
    assert image_search.detect_raster_mime(b"short") is None


def test_host_is_public_blocks_loopback_private_and_metadata():
    async def run():
        assert await image_search._host_is_public("localhost") is False
        assert await image_search._host_is_public("127.0.0.1") is False
        assert await image_search._host_is_public("10.0.0.1") is False
        assert await image_search._host_is_public("169.254.169.254") is False
        assert await image_search._host_is_public("192.168.1.5") is False
        assert await image_search._host_is_public("93.184.216.34") is True
    asyncio.run(run())


def test_provider_status_reports_google_cse_honestly():
    settings = Settings(google_cse_api_key="", google_cse_cx="", mentor_image_search_enabled=True)
    status = image_search.provider_status(settings)
    assert status == {
        "enabled": True,
        "google_custom_search": False,
        "wikimedia_commons": True,
        "openverse": True,
    }
    cse_on = Settings(google_cse_api_key="k", google_cse_cx="cx", mentor_image_search_enabled=True)
    assert image_search.provider_status(cse_on)["google_custom_search"] is True


def test_find_educational_image_caches_verified_png_and_respects_verifier_rejection(monkeypatch, tmp_path):
    monkeypatch.setattr(image_search, "CACHE_DIR", tmp_path)

    async def always_public(_host):
        return True

    monkeypatch.setattr(image_search, "_host_is_public", always_public)

    def handler(req: httpx.Request) -> httpx.Response:
        if "commons.wikimedia.org" in req.url.host:
            return httpx.Response(200, json={
                "query": {
                    "pages": {
                        "1": {
                            "index": 1,
                            "title": "File:Hydroelectric_dam_en.svg",
                            "imageinfo": [{
                                "mime": "image/svg+xml",
                                "thumburl": "https://upload.wikimedia.org/thumb/hydro.png",
                                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Hydroelectric_dam_en.svg",
                                "thumbwidth": 1200,
                                "thumbheight": 760,
                                "extmetadata": {
                                    "ImageDescription": {"value": "Hydroelectric dam turbine diagram"},
                                    "LicenseShortName": {"value": "CC BY-SA 3.0"},
                                    "LicenseUrl": {"value": "https://creativecommons.org/licenses/by-sa/3.0/"},
                                    "Artist": {"value": "Wikimedia Author"},
                                },
                            }],
                        }
                    }
                }
            })
        if "api.openverse.org" in req.url.host:
            return httpx.Response(200, json={"results": []})
        if "upload.wikimedia.org" in req.url.host:
            return httpx.Response(200, content=_PNG_BYTES, headers={"content-type": "image/png"})
        return httpx.Response(404)

    settings = Settings(google_cse_api_key="", google_cse_cx="", mentor_image_search_enabled=True)

    async def run():
        cached = await image_search.find_educational_image(
            settings,
            "hydroelectric power plant diagram",
            topic="Hydroelectric power plant",
            transport=httpx.MockTransport(handler),
        )
        assert cached is not None
        assert cached.mime_type == "image/png"
        assert cached.source_name == "Wikimedia Commons"
        assert "CC BY-SA 3.0" in cached.attribution
        loaded = image_search.load_cached_image(cached.id)
        assert loaded is not None and loaded[0] == _PNG_BYTES

        async def reject_call(**_kw):
            return SimpleNamespace(text='{"idxs": []}')

        fake_provider = SimpleNamespace(
            is_configured=True,
            default_model="m1",
            fallback_models=["m2"],
            get_client=lambda: SimpleNamespace(
                aio=SimpleNamespace(models=SimpleNamespace(generate_content=reject_call))
            ),
        )
        rejected = await image_search.find_educational_image(
            settings,
            "Battle of Rajgarh historical map",
            topic="Battle of Rajgarh",
            provider=fake_provider,
            transport=httpx.MockTransport(handler),
        )
        assert rejected is None

    asyncio.run(run())


def test_image_endpoints_require_auth_and_reject_traversal(monkeypatch, tmp_path):
    monkeypatch.setattr(image_search, "CACHE_DIR", tmp_path)
    saved = image_search.save_image_bytes(
        _PNG_BYTES,
        title="Motherboard",
        source_name="Wikimedia Commons",
        source_url="https://commons.wikimedia.org/wiki/File:Motherboard.png",
        license_name="CC BY 4.0",
        author="Author",
    )
    assert saved is not None
    app.dependency_overrides.clear()
    try:
        client = TestClient(app)
        assert client.get("/api/v1/mentor/images/providers").status_code == 401
        assert client.get(f"/api/v1/mentor/images/{saved.id}").status_code == 401

        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=uuid4(), email="a@b.c")
        prov = client.get("/api/v1/mentor/images/providers")
        assert prov.status_code == 200
        assert prov.json()["wikimedia_commons"] is True

        ok = client.get(f"/api/v1/mentor/images/{saved.id}")
        assert ok.status_code == 200
        assert ok.headers["content-type"] == "image/png"
        assert ok.headers["x-content-type-options"] == "nosniff"
        assert ok.content == _PNG_BYTES

        assert client.get("/api/v1/mentor/images/not-a-valid-hex-id").status_code == 404
        assert client.get("/api/v1/mentor/images/../../secret").status_code == 404
    finally:
        app.dependency_overrides.clear()


def _lesson(visual: Visual, cues_count: int = 4) -> Lesson:
    return Lesson(
        text="Test lesson explanation.",
        diagram="none",
        lesson_title="Test Lesson",
        topic="Test Topic",
        subject="Engineering",
        difficulty="beginner",
        objective="Understand the test concept clearly.",
        level="beginner",
        visual=visual,
        segments=[
            Segment(
                narration=f"Segment {i + 1} explanation.",
                actions=[],
            )
            for i in range(max(2, cues_count))
        ],
    )


def test_compile_retrieved_image_stays_within_board_and_segment_limits(monkeypatch, tmp_path):
    monkeypatch.setattr(image_search, "CACHE_DIR", tmp_path)
    saved = image_search.save_image_bytes(
        _PNG_BYTES,
        title="Hydroelectric Plant",
        source_name="Wikimedia Commons",
        source_url="https://commons.wikimedia.org/wiki/File:Hydro.png",
        license_name="CC BY-SA 4.0",
        author="Author",
    )
    cues = [Cue(step=min(i + 1, 8), label=f"Part {i + 1}", detail=f"Role of part {i + 1}") for i in range(8)]
    plan = _lesson(Visual(layout="flow", base="none", cues=cues, image_query="hydroelectric dam"), cues_count=8)
    compile_retrieved_image(plan, Command, saved)
    all_cmds = [a for s in plan.segments for a in s.actions]
    assert plan.diagram == "retrieved_image"
    assert len(all_cmds) <= 48
    assert all(len(s.actions) <= 24 for s in plan.segments)
    assert all_cmds[0].op == "add_image"
    assert all_cmds[0].asset_id == saved.id
    assert all(0 <= c.x and c.x + c.w <= 1600 and 0 <= c.y and c.y + c.h <= 1000 for c in all_cmds)


def test_hybrid_visual_priority_order(monkeypatch, tmp_path):
    monkeypatch.setattr(image_search, "CACHE_DIR", tmp_path)
    saved = image_search.save_image_bytes(
        _PNG_BYTES,
        title="Motherboard",
        source_name="Wikimedia Commons",
        source_url="https://commons.wikimedia.org/wiki/File:Mb.png",
        license_name="CC0",
        author="Author",
        verified_pixels=True,
    )
    calls = []

    async def web_hit(*_a, **_kw):
        calls.append("web")
        return saved

    async def ai_none(*_a, **_kw):
        calls.append("ai")
        return None

    async def web_none(*_a, **_kw):
        calls.append("web_none")
        return None

    async def ai_hit(*_a, **_kw):
        calls.append("ai_hit")
        return SimpleNamespace(data=_PNG_BYTES, model="mock-image-model")

    async def run():
        monkeypatch.setattr(mentor_router, "find_educational_image", web_hit)
        monkeypatch.setattr(mentor_router, "generate_educational_image", ai_none)

        cpu_plan = _lesson(
            Visual(
                layout="annotated",
                base="cpu",
                cues=[Cue(step=1, label="ALU", detail="Does math")],
                image_query="CPU architecture diagram",
                prefer_web_image=True,
            )
        )
        cpu_plan.topic = "CPU architecture"
        cpu_plan.subject = "Computer Science"
        await mentor_router._apply_hybrid_visual(cpu_plan, provider=None)
        assert calls == []
        assert cpu_plan.diagram == "annotated"
        assert cpu_plan.commands[0].text == "cpu"

        mb_plan = _lesson(
            Visual(
                layout="annotated",
                base="none",
                cues=[Cue(step=1, label="CPU Socket", detail="Holds the processor")],
                image_query="computer motherboard labeled diagram",
                prefer_web_image=True,
            )
        )
        await mentor_router._apply_hybrid_visual(mb_plan, provider=None)
        assert calls == ["web"]
        assert mb_plan.diagram == "retrieved_image"

        monkeypatch.setattr(mentor_router, "find_educational_image", web_none)
        monkeypatch.setattr(mentor_router, "generate_educational_image", ai_hit)
        calls.clear()
        ai_plan = _lesson(
            Visual(layout="annotated", base="none", cues=[Cue(step=1, label="Valve", detail="Controls flow")], image_query="steam valve")
        )
        await mentor_router._apply_hybrid_visual(ai_plan, provider=None)
        assert calls == ["web_none", "ai_hit"]
        assert ai_plan.diagram == "unavailable" and not ai_plan.commands

        monkeypatch.setattr(mentor_router, "generate_educational_image", ai_none)
        calls.clear()
        fallback_plan = _lesson(
            Visual(layout="flow", base="none", cues=[Cue(step=1, label="Step 1", detail="Input")], image_query="rare custom topic")
        )
        await mentor_router._apply_hybrid_visual(fallback_plan, provider=None)
        assert calls == ["web_none", "ai"]
        assert fallback_plan.diagram == "unavailable"
        assert not fallback_plan.commands

    asyncio.run(run())


def test_blank_hydroelectric_lesson_rescued_with_all_nine_components():
    from core.illustrations import match_local_cutaway

    assert match_local_cutaway("Pre-Modern Heart Surgery History", "heart", "") is None
    assert match_local_cutaway("Anatomy of a Rabbit Heart", "heart", "") is None
    assert match_local_cutaway("Artificial Neural Networks", "none", "explain neural networks") == "neural_network"
    assert match_local_cutaway("Hydroelectric Power Plant", "hydroelectric power plant", "") == "hydroelectric"

    # Reproduces the exact stored blank-whiteboard failure (ca44cc97-8c7b-4287-a89c-6b3bfdd613ae).
    narrations = [
        "Imagine tons of water stored high up in a reservoir behind a giant wall.",
        "The strong concrete dam holds all that stored water back safely.",
        "When we open the intake gate, water rushes inside.",
        "Gravity pulls it fast through a sloping pipe called the penstock.",
        "That high-speed stream spins the turbine blades hard.",
        "The turbine turns the connected generator to make electricity.",
        "A step-up transformer raises the voltage for travel.",
        "High-voltage transmission lines carry power across cities.",
        "Finally, water exits smoothly through the water outlet into the river.",
    ]
    hydro = Lesson(
        text="Hydroelectric power explanation.",
        diagram="hydroelectric power plant",
        lesson_title="Hydroelectric Power Plant",
        topic="explain the hydroelectric power plant",
        subject="Physics",
        difficulty="beginner",
        objective="Understand how a hydroelectric plant turns stored water into electricity.",
        level="beginner",
        visual=Visual(layout="none", base="none", cues=[]),
        segments=[Segment(narration=n, actions=[]) for n in narrations],
    )
    assert len(hydro.commands) == 0
    asyncio.run(mentor_router._apply_hybrid_visual(hydro, provider=None, question="explain the hydroelectric power plant"))
    assert hydro.diagram == "annotated"
    assert hydro.commands[0].op == "add_figure"
    assert hydro.commands[0].text == "hydroelectric"
    labels = {c.text.lower() for c in hydro.commands if c.op == "add_text"}
    for part in ("reservoir", "dam", "intake", "penstock", "turbine", "generator", "transformer", "transmission", "outlet"):
        assert any(part in lbl for lbl in labels), f"Missing component label: {part}"
    assert len(hydro.commands) <= 48
    assert all(len(s.actions) <= 24 for s in hydro.segments)


def test_diagram_ranking_rejects_non_english_and_prefers_svg_schematics():
    svg_en = _cand(
        title="Hydroelectric dam",
        description="English labeled cutaway diagram of a hydroelectric dam",
        mime_hint="image/svg+xml",
    )
    photo = _cand(
        title="Ohau C hydroelectric Power station New Zealand",
        description="Exterior photo of station",
        mime_hint="image/jpeg",
    )
    assert image_search.score_candidate(svg_en, "hydroelectric dam diagram") > image_search.score_candidate(
        photo, "hydroelectric dam diagram"
    )


def test_p0_validation_compatibility_solar_penalty_and_pixel_rejection(monkeypatch, tmp_path):
    # Corrupt PNG bytes and SVG bytes must be rejected by Pillow validator.
    assert image_search.validate_raster_bytes(_PNG_BYTES) == ("image/png", 8, 8)
    assert image_search.validate_raster_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64) is None
    assert image_search.validate_raster_bytes(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>") is None

    # Topic compatibility rejects wrong cutaways and mismatched icons.
    assert cutaway_matches_topic("circuit", "Four-stroke internal combustion engine", "explain the piston") is False
    assert cutaway_matches_topic("circuit", "DC electric circuit", "resistor and battery") is True
    bad_digestive = _lesson(Visual(layout="flow", base="none", cues=[
        Cue(step=1, label="Mouth", detail="Starts digestion", symbol="bulb"),
        Cue(step=2, label="Stomach", detail="Breaks down food", symbol="server"),
    ]))
    bad_digestive.topic = "Human digestive system"
    bad_digestive.subject = "Biology"
    assert has_mismatched_icons(bad_digestive, "Human digestive system", "explain digestion") is True

    # Moons-only / numbered solar chart must be penalized behind a labeled planets diagram.
    moons = _cand(title="Moons of solar system numbered", description="Numbered moons comparison", mime_hint="image/png")
    planets = _cand(title="Planets of the Solar System", description="Sun and eight planets in order diagram", mime_hint="image/svg+xml")
    assert image_search.score_candidate(planets, "solar system planets order diagram") > image_search.score_candidate(
        moons, "solar system planets order diagram"
    )

    # Command license_url accepts https:// and rejects http:// / javascript:.
    ok_cmd = Command(
        id="v1", op="add_image", x=0, y=0, w=100, h=100,
        asset_id="a" * 32,
        license_url="https://creativecommons.org/licenses/by/4.0/",
    )
    assert ok_cmd.license_url == "https://creativecommons.org/licenses/by/4.0/"
    with pytest.raises(ValueError):
        Command(id="v2", op="add_image", x=0, y=0, w=100, h=100, asset_id="a" * 32, license_url="http://example.com/license")
    with pytest.raises(ValueError):
        Command(id="v3", op="add_image", x=0, y=0, w=100, h=100, asset_id="a" * 32, license_url="javascript:alert(1)")

    # Pixel verifier rejection on candidate #1 tries candidate #2; if all rejected, returns None (never blind [0]).
    monkeypatch.setattr(image_search, "CACHE_DIR", tmp_path)

    async def always_public(_host):
        return True

    monkeypatch.setattr(image_search, "_host_is_public", always_public)
    png1 = _make_png(10, 10)
    png2 = _make_png(12, 12)

    def handler(req: httpx.Request) -> httpx.Response:
        if "commons.wikimedia.org" in req.url.host:
            return httpx.Response(200, json={
                "query": {
                    "pages": {
                        "1": {
                            "index": 1,
                            "title": "File:Planets_bad_en.svg",
                            "imageinfo": [{
                                "mime": "image/svg+xml",
                                "thumburl": "https://upload.wikimedia.org/thumb/bad.png",
                                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Planets_bad_en.svg",
                                "thumbwidth": 1200,
                                "thumbheight": 800,
                                "extmetadata": {"LicenseShortName": {"value": "CC BY 4.0"}, "ImageDescription": {"value": "Solar system planets order diagram"}},
                            }],
                        },
                        "2": {
                            "index": 2,
                            "title": "File:Planets_good_en.svg",
                            "imageinfo": [{
                                "mime": "image/svg+xml",
                                "thumburl": "https://upload.wikimedia.org/thumb/good.png",
                                "descriptionurl": "https://commons.wikimedia.org/wiki/File:Planets_good_en.svg",
                                "thumbwidth": 1200,
                                "thumbheight": 800,
                                "extmetadata": {"LicenseShortName": {"value": "CC BY 4.0"}, "ImageDescription": {"value": "Solar system planets order diagram"}},
                            }],
                        },
                    }
                }
            })
        if "api.openverse.org" in req.url.host:
            return httpx.Response(200, json={"results": []})
        if "bad.png" in req.url.path:
            return httpx.Response(200, content=png1, headers={"content-type": "image/png"})
        if "good.png" in req.url.path:
            return httpx.Response(200, content=png2, headers={"content-type": "image/png"})
        return httpx.Response(404)

    vision_calls = []

    async def fake_generate(**kw):
        contents = kw["contents"]
        if isinstance(contents, str):
            return SimpleNamespace(text='{"idxs": [0, 1]}')
        meta = json.loads(contents[1])
        vision_calls.append(meta["title"])
        if "bad" in meta["title"].lower():
            return SimpleNamespace(text=json.dumps({
                "accept": False, "accuracy_score": 2, "shows_requested_concept": False,
                "readable_english": True, "reason": "Moons only chart", "legend_notes": [], "detected_regions": [],
            }))
        return SimpleNamespace(text=json.dumps({
            "accept": True, "accuracy_score": 5, "shows_requested_concept": True,
            "readable_english": True, "reason": "Shows Sun and 8 planets", "legend_notes": [],
            "detected_regions": [{"label": "Sun", "x": 0.12, "y": 0.5, "detail": "Center star"}],
        }))

    fake_provider = SimpleNamespace(
        is_configured=True,
        default_model="m1",
        fallback_models=["m2"],
        cache_scope="test_p0",
        get_client=lambda: SimpleNamespace(
            aio=SimpleNamespace(models=SimpleNamespace(generate_content=fake_generate))
        ),
    )
    settings = Settings(google_cse_api_key="", google_cse_cx="", mentor_image_search_enabled=True)

    async def run_test():
        res = await image_search.find_educational_image(
            settings, "solar system planets order diagram", topic="Solar system",
            provider=fake_provider, require_vision=True, transport=httpx.MockTransport(handler),
        )
        assert res is not None
        assert "good" in res.title.lower()
        assert res.verified_pixels is True
        assert len(res.detected_regions) == 1
        assert len(vision_calls) == 2

        # All rejected -> must return None rather than falling back to [0].
        async def reject_all(**kw):
            contents = kw["contents"]
            if isinstance(contents, str):
                return SimpleNamespace(text='{"idxs": [0, 1]}')
            return SimpleNamespace(text=json.dumps({
                "accept": False, "accuracy_score": 1, "shows_requested_concept": False,
                "readable_english": False, "reason": "Wrong diagram", "legend_notes": [], "detected_regions": [],
            }))

        reject_prov = SimpleNamespace(
            is_configured=True, default_model="m1", fallback_models=[], cache_scope="test_p0_rej",
            get_client=lambda: SimpleNamespace(aio=SimpleNamespace(models=SimpleNamespace(generate_content=reject_all))),
        )
        none_res = await image_search.find_educational_image(
            settings, "solar system planets order diagram", topic="Solar system",
            provider=reject_prov, require_vision=True, transport=httpx.MockTransport(handler),
        )
        assert none_res is None

    asyncio.run(run_test())
    for bad_title in (
        "Hydroelectric dam as",
        "Hydroelectric dam-mr",
        "Pumped Storage Hydroelectric Power Plant 02-ja",
        "Hydroelectric dam diagram in Tamil",
        "Hydroelectric dam-sv",
    ):
        assert image_search.score_candidate(_cand(title=bad_title), "hydroelectric dam diagram") < 0

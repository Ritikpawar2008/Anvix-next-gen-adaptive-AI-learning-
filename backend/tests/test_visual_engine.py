"""Automated tests for ANVIX Universal Educational Visual & Diagram Engine."""
from __future__ import annotations

import asyncio
import io
import math
from pathlib import Path
import re
from uuid import uuid4

from fastapi.testclient import TestClient
from PIL import Image
import pytest

from core import image_search
from core.auth import AuthenticatedUser, get_current_user
from core.illustrations import Cue, Visual, compile_retrieved_image, compile_visual
from core.teaching import Command, Lesson, Segment
from core.visual_engine import (
    ALL_ASSET_NAMES,
    COVERAGE_REGISTRY,
    PLOT_KINDS,
    TEMPLATE_REGISTRY,
    MathPlotSpec,
    build_visual_plan,
    compile_math_plot,
    coverage_summary,
    detect_math_plot_spec,
    match_interactive_spec,
    match_model_3d,
    match_template,
    validate_visual,
)
from main import app
from routers import mentor as mentor_router


def _make_lesson(topic: str, subject: str = "Science", n_segs: int = 6, visual: Visual | None = None) -> Lesson:
    return Lesson(
        text="Educational lesson explanation.",
        diagram="none",
        lesson_title=topic[:80],
        topic=topic[:95],
        subject=subject[:70],
        difficulty="beginner",
        level="beginner",
        objective=f"Understand {topic}.",
        visual=visual,
        segments=[Segment(narration=f"Step {i + 1} explaining {topic}.", actions=[]) for i in range(n_segs)],
    )


def _make_png(w: int = 1280, h: int = 720) -> bytes:
    buf = io.BytesIO()
    Image.new("RGBA", (w, h), (40, 120, 200, 255)).save(buf, format="PNG")
    return buf.getvalue()


def test_template_registry_integrity_and_frontend_parity():
    assert len(TEMPLATE_REGISTRY) == 32
    assert len({t.id for t in TEMPLATE_REGISTRY.values()}) == len(TEMPLATE_REGISTRY)
    assert len({t.asset for t in TEMPLATE_REGISTRY.values()}) == len(TEMPLATE_REGISTRY)
    for t in TEMPLATE_REGISTRY.values():
        assert len(t.required_components) >= 3
        for a in t.anchors:
            assert 0.0 <= a.anchor[0] <= 1.0
            assert 0.0 <= a.anchor[1] <= 1.0

    # Verify every backend template asset exists in frontend scene.js assets array.
    scene_js = Path(__file__).resolve().parents[2] / "src" / "pages" / "mentor" / "scene.js"
    text = scene_js.read_text(encoding="utf-8")
    m = re.search(r"export const assets = \[([\s\S]*?)\];", text)
    assert m is not None
    fe_assets = set(re.findall(r"'([a-z0-9_]+)'", m.group(1)))
    missing = ALL_ASSET_NAMES - fe_assets
    assert not missing, f"Templates missing in scene.js: {missing}"


def test_all_32_templates_compile_and_validate_cleanly():
    for tpl in TEMPLATE_REGISTRY.values():
        cues = [
            Cue(step=min(6, i + 1), label=req.title()[:40], detail=f"Role of {req} in {tpl.concept}.")
            for i, req in enumerate(tpl.required_components[:9])
        ]
        plan = _make_lesson(tpl.concept, tpl.subject, n_segs=6, visual=Visual(layout="annotated", base=tpl.asset, cues=cues))
        compile_visual(plan, Command)
        assert plan.commands, f"Empty commands for {tpl.id}"
        assert plan.commands[0].op == "add_figure"
        assert plan.commands[0].text == tpl.asset
        vplan = build_visual_plan(
            subject=tpl.subject, topic=tpl.concept, level="beginner", objective=plan.objective,
            diagram=plan.diagram, template_id=tpl.id, cues=cues, accuracy_basis="validated_template",
        )
        rep = validate_visual(plan, topic=tpl.concept, visual_plan=vplan, accuracy_basis="validated_template")
        assert rep.valid, f"Validation failed for {tpl.id}: {rep.issues}"


def test_all_20_deterministic_math_plots():
    assert len(PLOT_KINDS) == 20
    for kind in sorted(PLOT_KINDS):
        plan = _make_lesson(f"{kind} graph", "Mathematics", n_segs=5)
        spec = MathPlotSpec(kind=kind, title=f"Test {kind}")
        data = compile_math_plot(plan, Command, spec)
        assert plan.diagram == f"math_{kind}"
        assert len(plan.commands) <= 48
        assert all(len(s.actions) <= 24 for s in plan.segments)
        assert data["equation"]
        rep = validate_visual(plan, topic=kind, accuracy_basis="deterministic_math")
        assert rep.valid, f"Math plot {kind} failed validation: {rep.issues}"
        assert rep.math_ok

    # Check exact analytical math for quadratic, supply_demand, and projectile.
    q_spec = detect_math_plot_spec("Plot y = 2x^2 - 4x - 6")
    assert q_spec is not None and q_spec.kind == "quadratic"
    assert q_spec.params == {"a": 2.0, "b": -4.0, "c": -6.0}
    q_data = compile_math_plot(_make_lesson("Quadratic"), Command, q_spec)
    assert "(1, -8)" in q_data["domain_range"]

    sd_spec = detect_math_plot_spec("Supply and demand market equilibrium")
    assert sd_spec is not None and sd_spec.kind == "supply_demand"
    sd_data = compile_math_plot(_make_lesson("Supply and demand"), Command, sd_spec)
    # d: 100 - Q = s: 10 + 0.8Q => 1.8Q = 90 => Q* = 50, P* = 50
    assert "50.0" in sd_data["equation"]

    pr_spec = detect_math_plot_spec("Projectile motion 20 m/s at 45°")
    assert pr_spec is not None and pr_spec.kind == "projectile"
    assert math.isclose(pr_spec.params["v0"], 20.0)
    assert math.isclose(pr_spec.params["angle_deg"], 45.0)
    pr_data = compile_math_plot(_make_lesson("Projectile"), Command, pr_spec)
    expected_range = (20.0 ** 2) / 9.81
    assert f"{expected_range:.1f}" in pr_data["equation"]


def test_routing_interactive_3d_and_new_command_ops(monkeypatch, tmp_path):
    # Routing matches new templates across subjects without IT-icon mistakes.
    assert match_template("Human digestive system").asset == "digestive"
    assert match_template("Four-stroke internal combustion engine").asset == "engine_4stroke"
    assert match_template("Solar system and order of planets").asset == "solar_system"
    assert match_template("Database ER diagram").asset == "er_diagram"
    assert match_template("Court hierarchy").asset == "court_hierarchy"
    assert match_template("Battle of Rajgarh historical map") is None

    # Interactive & 3D matching.
    assert match_interactive_spec("Ohm's law DC circuit").id == "dc_circuit"
    assert match_interactive_spec("Gear ratio train").id == "gear_system"
    assert match_interactive_spec("Hydraulic press Pascal's law").id == "hydraulic"
    assert match_model_3d("Water molecule H2O bent geometry") == "water_molecule"
    assert match_model_3d("DNA double helix") == "dna_helix"
    assert match_model_3d("Solar system") == "solar_3d"

    # Engine follow-up attempting circuit must snap to valid engine_4stroke or web search, NEVER circuit.
    async def run_routing():
        bad_followup = _make_lesson(
            "Highlight the piston", "Engineering", n_segs=3,
            visual=Visual(layout="annotated", base="circuit", cues=[Cue(step=1, label="Piston", detail="Moves up and down")]),
        )
        vplan, vrep, _ = await mentor_router._apply_hybrid_visual(
            bad_followup, provider=None, question="Highlight the piston in that diagram",
            previous_visual={"base": "engine_4stroke", "asset_id": ""},
            session_topic="Four-stroke internal combustion engine",
        )
        assert bad_followup.commands[0].text == "engine_4stroke"
        assert vplan.template_id == "engineering.four_stroke_engine"
        assert vrep.valid

    asyncio.run(run_routing())

    # New Fabric.js command primitives + style support.
    for op, extra in [
        ("add_double_arrow", {"points": [[0, 0.5], [1, 0.5]], "style": "dashed"}),
        ("add_curved_arrow", {"points": [[0, 1], [0.5, 0], [1, 0.8]], "style": "dotted"}),
        ("add_polygon", {"points": [[0.5, 0], [1, 1], [0, 1]]}),
        ("add_callout", {"text": "Key Insight"}),
    ]:
        cmd = Command(id=f"c_{op}", op=op, x=100, y=100, w=200, h=100, **extra)
        assert cmd.op == op

    # Spatial annotations on retrieved images (both vertical Digestive and horizontal Solar strip).
    monkeypatch.setattr(image_search, "CACHE_DIR", tmp_path)
    saved_vert = image_search.save_image_bytes(
        _make_png(800, 1100), title="Digestive system", source_name="Wikimedia Commons",
        source_url="https://commons.wikimedia.org/wiki/File:Dig.png",
        license_name="Public domain", license_url="https://creativecommons.org/publicdomain/zero/1.0/",
        verified_pixels=True,
        legend_notes=["A: Oral cavity", "B: Esophagus"],
        detected_regions=[
            {"label": "Mouth", "x": 0.5, "y": 0.14, "detail": "Starts chewing"},
            {"label": "Stomach", "x": 0.58, "y": 0.45, "detail": "Acid breakdown"},
            {"label": "Small Intestine", "x": 0.5, "y": 0.68, "detail": "Nutrient absorption"},
            {"label": "Large Intestine", "x": 0.35, "y": 0.72, "detail": "Water absorption"},
        ],
    )
    p_vert = _make_lesson("Human digestive system", "Biology", n_segs=4)
    compile_retrieved_image(p_vert, Command, saved_vert)
    assert p_vert.commands[0].license_url == "https://creativecommons.org/publicdomain/zero/1.0/"
    assert sum(1 for c in p_vert.commands if c.op == "add_circle") == 4
    assert sum(1 for c in p_vert.commands if c.op == "add_arrow") == 4
    assert any("Key:" in c.text for c in p_vert.commands if c.op == "add_text")
    assert validate_visual(p_vert, topic="Human digestive system", accuracy_basis="pixel_verified_ref").valid

    saved_horiz = image_search.save_image_bytes(
        _make_png(1280, 720), title="Solar System size to scale", source_name="Wikimedia Commons",
        source_url="https://commons.wikimedia.org/wiki/File:Solar.svg",
        license_name="CC BY 4.0", license_url="https://creativecommons.org/licenses/by/4.0",
        verified_pixels=True,
        detected_regions=[
            {"label": "Sun", "x": 0.08, "y": 0.50, "detail": "Center star"},
            {"label": "Mercury", "x": 0.19, "y": 0.42, "detail": "1st planet"},
            {"label": "Venus", "x": 0.24, "y": 0.42, "detail": "2nd planet"},
            {"label": "Earth", "x": 0.29, "y": 0.42, "detail": "3rd planet"},
            {"label": "Jupiter", "x": 0.42, "y": 0.42, "detail": "5th planet"},
        ],
    )
    p_horiz = _make_lesson("Solar system", "Astronomy", n_segs=5)
    compile_retrieved_image(p_horiz, Command, saved_horiz)
    assert sum(1 for c in p_horiz.commands if c.op == "add_circle") == 5
    assert all(c.x + c.w <= 1600 and c.y + c.h <= 1000 for c in p_horiz.commands)
    assert validate_visual(p_horiz, topic="Solar system", accuracy_basis="pixel_verified_ref").valid


def test_visual_metadata_endpoints_require_auth_and_report_honestly():
    app.dependency_overrides.clear()
    try:
        client = TestClient(app)
        assert client.get("/api/v1/mentor/visuals/templates").status_code == 401
        assert client.get("/api/v1/mentor/visuals/coverage").status_code == 401

        app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(id=uuid4(), email="test@anvix.local")
        rt = client.get("/api/v1/mentor/visuals/templates")
        assert rt.status_code == 200
        assert rt.json()["count"] == 32

        rc = client.get("/api/v1/mentor/visuals/coverage")
        assert rc.status_code == 200
        body = rc.json()
        assert body["summary"]["total_entries"] == len(COVERAGE_REGISTRY)
        assert body["summary"]["by_status"].get("not_implemented", 0) >= 1
    finally:
        app.dependency_overrides.clear()
    assert coverage_summary()["total_entries"] == len(COVERAGE_REGISTRY)

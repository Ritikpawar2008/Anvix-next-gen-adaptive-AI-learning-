"""Multi-level structural, semantic, mathematical, and visual validator."""
from __future__ import annotations

import math
from core.visual_engine.schema import AccuracyBasis, ValidationReport, VisualPlan
from core.visual_engine.templates import TEMPLATE_COMPAT_RE, get_template


def validate_visual(
    plan,
    *,
    topic: str = "",
    question: str = "",
    visual_plan: VisualPlan | None = None,
    accuracy_basis: AccuracyBasis = "structured_fallback",
) -> ValidationReport:
    """Run structural, semantic, mathematical, and basic visual-overlap validation."""
    cmds = list(getattr(plan, "commands", ()) or ())
    segs = list(getattr(plan, "segments", ()) or ())
    issues: list[str] = []
    warnings: list[str] = []
    checks = ["structural", "semantic", "visual_bounds"]

    # 1. Structural checks
    structural_ok = True
    seen_ids: set[str] = set()
    if len(cmds) > 48:
        structural_ok = False
        issues.append(f"Command count {len(cmds)} exceeds lesson limit 48.")
    for s_idx, seg in enumerate(segs, 1):
        if len(getattr(seg, "actions", ()) or ()) > 24:
            structural_ok = False
            issues.append(f"Segment {s_idx} has > 24 actions.")
    for c in cmds:
        cid = getattr(c, "id", "")
        if getattr(c,"op","") in ("highlight","update_object","clear_selected","focus_region"):
            continue
        if cid in seen_ids:
            structural_ok = False
            issues.append(f"Duplicate command id: {cid}")
        seen_ids.add(cid)
        x, y, w, h = getattr(c, "x", 0), getattr(c, "y", 0), getattr(c, "w", 0), getattr(c, "h", 0)
        if not all(isinstance(v, (int, float)) and math.isfinite(v) for v in (x, y, w, h)):
            structural_ok = False
            issues.append(f"Non-finite geometry on {cid}.")
            continue
        if x < 0 or y < 0 or w <= 0 or h <= 0 or x + w > 1600.01 or y + h > 1000.01:
            structural_ok = False
            issues.append(f"Out-of-bounds object {cid}: ({x},{y},{w},{h}).")
        if getattr(c, "op", "") in ("add_text", "add_equation") and not str(getattr(c, "text", "")).strip():
            structural_ok = False
            issues.append(f"Empty label text on {cid}.")

    # 2. Semantic checks
    semantic_ok = True
    combined = " ".join(p for p in (topic, getattr(plan, "topic", ""), question, getattr(plan, "subject", "")) if p).strip()
    is_full_cutaway = getattr(plan, "diagram", "") == "annotated"
    for c in cmds:
        if getattr(c, "op", "") == "add_figure":
            asset = getattr(c, "text", "")
            if is_full_cutaway:
                pat = TEMPLATE_COMPAT_RE.get(asset)
                if pat and combined and not pat.search(combined):
                    semantic_ok = False
                    issues.append(f"Template '{asset}' does not match topic '{topic or getattr(plan, 'topic', '')}'.")
            if asset == "circuit" and any(w in combined.lower() for w in ("engine", "piston", "crankshaft", "digestive")):
                semantic_ok = False
                issues.append("Rejected electric circuit template on non-circuit mechanical/biology topic.")
    if visual_plan and visual_plan.template_id:
        spec = get_template(visual_plan.template_id)
        if spec and spec.required_components:
            labels_text = " ".join(str(getattr(c, "text", "")).lower() for c in cmds if getattr(c, "op", "") in ("add_text", "add_equation"))
            missing = [req for req in spec.required_components if req.split()[0] not in labels_text]
            if missing and len(missing) > max(2, len(spec.required_components) // 2):
                warnings.append(f"Template missing labels for: {', '.join(missing[:4])}.")

    # 3. Mathematical checks (for deterministic math plots)
    math_ok = True
    if str(getattr(plan, "diagram", "")).startswith("math_"):
        checks.append("math_determinism")
        has_eq = any(getattr(c, "op", "") == "add_equation" for c in cmds)
        has_axes = sum(1 for c in cmds if getattr(c, "op", "") == "add_arrow") >= 2
        if not has_axes:
            math_ok = False
            issues.append("Mathematical plot is missing coordinate axes.")
        if not has_eq:
            warnings.append("Mathematical plot has no explicit equation/summary label.")

    # 4. Visual checks (clipping & severe label overlap on right rail)
    visual_ok = True
    rail_labels = [
        c for c in cmds
        if getattr(c, "op", "") == "add_text" and getattr(c, "x", 0) >= 1000 and getattr(c, "w", 0) >= 200
    ]
    for c in rail_labels:
        if c.x + c.w > 1585:
            warnings.append(f"Right-rail text '{c.id}' sits close to right edge ({c.x + c.w:.0f}/1600).")
    for i in range(len(rail_labels)):
        for j in range(i + 1, len(rail_labels)):
            a, b = rail_labels[i], rail_labels[j]
            # Only flag major vertical overlap between two primary labels (ignore subtitle under its own header)
            if abs(a.x - b.x) < 20 and abs(a.y - b.y) < 24 and a.color == b.color:
                visual_ok = False
                warnings.append(f"Potential label overlap between {a.id} and {b.id}.")

    valid = structural_ok and semantic_ok and math_ok and visual_ok
    return ValidationReport(
        valid=valid,
        structural_ok=structural_ok,
        semantic_ok=semantic_ok,
        math_ok=math_ok,
        visual_ok=visual_ok,
        checks_run=checks,
        issues=issues[:10],
        warnings=warnings[:10],
        accuracy_basis=accuracy_basis,
    )

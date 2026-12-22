"""Compile a small, subject-independent storyboard into bounded local board marks.

The model chooses concepts, labels, examples and timing. Coordinates for common
layouts, assets, graphs and text gutters are computed locally. No SVG input.
"""
from math import ceil, cos, sin, pi
import re
from typing import Literal, Annotated
from pydantic import BaseModel, ConfigDict, Field, model_validator

from core.visual_engine.templates import (
    ALL_ASSET_NAMES,
    TEMPLATE_ANCHORS,
    TEMPLATE_COMPAT_RE,
    match_template,
)

Asset = Literal[
    "heart", "digestive", "cell", "plant_cell", "terrain", "earth_layers", "plate_tectonics",
    "solar_system", "atom", "atom_bohr", "galvanic_cell", "cart", "force_block", "rocket",
    "fbd_incline", "ray_optics", "server", "person", "cloud", "sun", "book", "tile", "pin",
    "flag", "world", "bulb", "leaf", "cpu", "browser", "database", "er_diagram", "brain",
    "lungs", "dna", "circuit", "bank", "laptop", "packet", "shield", "memory",
    "hydroelectric", "neural_network", "engine_4stroke", "gear_system", "hydraulic_press",
    "electric_motor", "truss", "circle_geometry", "probability_tree", "court_hierarchy",
    "cash_flow", "none",
]
Layout = Literal[
    "none", "annotated", "timeline", "map", "flow", "cycle", "compare",
    "layers", "stack", "bond", "motion", "quadratic", "graph", "network",
    "architecture", "code_trace", "finance",
]
_ANNOTATED_BASES = ALL_ASSET_NAMES
_CUTAWAY_EXCLUSIONS_RE = re.compile(
    r"\b(?:history|historical|surgery|surgical|ancient|pre[- ]?modern|battle|war|treaty|century|"
    r"compare|comparison|versus|\bvs\b|rabbit|frog|bird|reptile|fish|insect|whale|disease|attack|failure|repair)\b",
    re.I,
)


def match_local_cutaway(topic: str, diagram: str = "", question: str = "") -> str | None:
    """Return a matching validated local SVG template asset ID only for unambiguous conceptual topics."""
    tpl = match_template(topic, diagram, question, exclude_re=_CUTAWAY_EXCLUSIONS_RE)
    return tpl.asset if tpl else None


_BASE_COMPAT_RE: dict[str, re.Pattern[str]] = dict(TEMPLATE_COMPAT_RE)
_REAL_DIAGRAM_SUBJECT_RE = re.compile(
    r"\b(?:digestive|digestion|stomach|intestin|esophagus|oesophagus|liver|pancreas|gallbladder|colon|rectum|"
    r"kidney|nephron|urinary|excretory|skeletal|skeleton|bone|skull|spine|joint|muscle|muscular|"
    r"human\s+eye|retina|cornea|human\s+ear|cochlea|skin\s+layers|tooth|teeth|endocrine|thyroid|reproductive|"
    r"plant\s+cell|flower\s+parts|photosynthesis|chloroplast|xylem|phloem|stomata|leaf\s+structure|mitosis|meiosis|"
    r"internal\s+combustion|four[- ]?stroke|two[- ]?stroke|diesel\s+engine|petrol\s+engine|car\s+engine|engine\s+components|"
    r"piston|crankshaft|camshaft|spark\s+plug|cylinder|valve|carburetor|jet\s+engine|turbofan|steam\s+engine|gearbox|clutch|brake|hydraulic|lathe|boiler|"
    r"motherboard|hard\s+drive|ssd|gpu|transistor|transformer|motor|induction\s+motor|generator|nuclear\s+power|thermal\s+power|wind\s+turbine|solar\s+panel|satellite|"
    r"solar\s+system|planets?|milky\s+way|lunar\s+eclipse|solar\s+eclipse|volcano|earth(?:'s)?\s+layers|plate\s+tectonics|rock\s+cycle|carbon\s+cycle|nitrogen\s+cycle|"
    r"microscope|telescope|suspension\s+bridge|arch\s+bridge|historical\s+map|battle\s+of|siege\s+of|treaty\s+of|empire\s+map)\b",
    re.I,
)
_IT_CONTEXT_RE = re.compile(
    r"\b(?:computer|software|web|api|http|network|internet|server|client|database|browser|cloud|dns|tcp|udp|ip|os|operating\s+system|"
    r"compiler|code|program|algorithm|data\s+structure|cpu|gpu|ram|memory|cache|auth|security|encrypt|packet|protocol|docker|kubernetes|git|microservice)\b",
    re.I,
)
_IT_ONLY_SYMBOLS = frozenset({"cpu", "server", "browser", "database", "packet", "laptop", "memory", "shield", "bank"})
_GENERIC_WRONG_PHYSICAL_SYMBOLS = frozenset({"bulb", "cloud", "leaf", "book", "sun", "person", "flag"})


def cutaway_matches_topic(base: str, topic: str, question: str = "", diagram: str = "", subject: str = "") -> bool:
    """Reject local SVG cutaways that do not match the lesson's actual subject/topic."""
    pattern = _BASE_COMPAT_RE.get(base)
    if not pattern:
        return False
    combined = " ".join(p for p in (topic, question, diagram, subject) if p).strip()
    if not combined:
        return False
    # Never place an electric circuit on a mechanical engine/piston topic or vice versa.
    if base == "circuit" and re.search(r"\b(?:engine|piston|crankshaft|combustion|cylinder|digestive|stomach)\b", combined, re.I) and not re.search(r"\b(?:circuit|battery|resistor|voltage|ohm|dc\s+circuit|ac\s+circuit|electric(?:al)?\s+circuit)\b", combined, re.I):
        return False
    return bool(pattern.search(combined))


def topic_needs_real_diagram(topic: str, question: str = "", diagram: str = "", subject: str = "") -> bool:
    """True when the concept calls for a real educational illustration/map rather than generic icons."""
    combined = " ".join(p for p in (topic, question, diagram, subject) if p).strip()
    if not combined or match_local_cutaway(topic, diagram, question):
        return False
    return bool(_REAL_DIAGRAM_SUBJECT_RE.search(combined))


def has_mismatched_icons(plan, topic: str, question: str = "") -> bool:
    """Detect icon layouts (flow/architecture/cycle/network/compare) using unrelated symbols for physical/bio/history topics."""
    v = getattr(plan, "visual", None)
    if not v or v.layout not in ("flow", "architecture", "cycle", "network", "compare", "layers", "stack"):
        return False
    combined = " ".join(p for p in (topic, question, getattr(plan, "diagram", ""), getattr(plan, "subject", "")) if p).strip()
    if not combined:
        return False
    is_it = bool(_IT_CONTEXT_RE.search(combined))
    symbols = {c.symbol for c in (v.cues or []) if c.symbol and c.symbol != "none"}
    if not is_it and (symbols & _IT_ONLY_SYMBOLS):
        return True
    if topic_needs_real_diagram(topic, question, getattr(plan, "diagram", ""), getattr(plan, "subject", "")):
        if symbols & (_IT_ONLY_SYMBOLS | _GENERIC_WRONG_PHYSICAL_SYMBOLS):
            return True
        # Real anatomical / mechanical / planetary / map topics should prefer a real diagram over abstract boxes.
        return True
    return False


Coord = Annotated[float, Field(ge=-1000000, le=1000000, strict=True)]
Pair = Annotated[list[Coord],Field(min_length=2,max_length=2)]


class Cue(BaseModel):
    model_config=ConfigDict(extra="forbid",str_strip_whitespace=True)
    step: int = Field(ge=1,le=14)
    label: str = Field(min_length=1,max_length=48)
    detail: str = Field(min_length=1,max_length=200)
    symbol: Asset = "none"
    anchor: list[Coord] = Field(default_factory=list,max_length=2)


class Visual(BaseModel):
    model_config=ConfigDict(extra="forbid")
    layout: Layout
    base: Asset = "none"
    cues: list[Cue] = Field(default_factory=list,max_length=10)
    coefficients: list[Coord] = Field(default_factory=list,max_length=3)
    series: list[Pair] = Field(default_factory=list,max_length=48)
    code: str = Field(default="", max_length=600)
    image_query: str = Field(default="", max_length=120)
    prefer_web_image: bool = False

    @model_validator(mode="after")
    def locations(self):
        for cue in self.cues:
            if cue.anchor and len(cue.anchor)!=2:
                raise ValueError("Incomplete anchor")
            if cue.anchor and self.layout in ("map","timeline"):
                lon,lat=cue.anchor
                if abs(lon)>180 or abs(lat)>90:
                    raise ValueError("Invalid geographic point")
        return self


def compile_visual(plan, command):
    v=plan.visual
    if v is None or v.layout=="none" or not v.cues:
        return
    cues=list(v.cues)
    # Split compound cutaway labels like "Intake and Penstock" when each part maps to its own anchor.
    if _ASSET_ANCHORS.get(v.base) and len(cues) < 10:
        expanded = []
        used_pts = set()
        for c in cues:
            parts = re.split(r"\s+(?:and|&|/)\s+", c.label.strip(), flags=re.I)
            if len(parts) == 2 and all(len(p.strip()) >= 3 for p in parts):
                a1 = _asset_anchor(v.base, parts[0], None)
                a2 = _asset_anchor(v.base, parts[1], None)
                if a1 and a2 and tuple(a1) != tuple(a2) and tuple(a1) not in used_pts and tuple(a2) not in used_pts and len(expanded) + 2 <= 10:
                    expanded.append(c.model_copy(update={"label": parts[0].strip().title()[:48], "anchor": a1}))
                    expanded.append(c.model_copy(update={"label": parts[1].strip().title()[:48], "anchor": a2}))
                    used_pts.add(tuple(a1))
                    used_pts.add(tuple(a2))
                    continue
            expanded.append(c)
            anc = _asset_anchor(v.base, c.label, None)
            if anc:
                used_pts.add(tuple(anc))
        cues = expanded[:10]
    # A short 1-sentence follow-up can only hold 24 actions per stage (Segment limit).
    # Trim excess cues only when the entire lesson has fewer total slots than marks.
    max_slots = min(48, 24 * len(plan.segments))
    while True:
        stages = _build_visual_stages(plan, v, cues, command)
        total = sum(len(s) for s in stages)
        if total <= max_slots or len(cues) <= 1:
            break
        cues = cues[:-1]
    if total > 48:
        raise ValueError("Illustration too dense")
    if any(len(s) > 24 for s in stages):
        if len(stages) * 24 < total:
            raise ValueError("Illustration too dense")
        # Preserve exact emission order (base figures before arrows/labels) while
        # packing every stage within Segment.actions <= 24.
        for idx in range(len(stages) - 1):
            while len(stages[idx]) > 24:
                stages[idx + 1].insert(0, stages[idx].pop())
        for idx in range(len(stages) - 1, 0, -1):
            while len(stages[idx]) > 24:
                stages[idx - 1].append(stages[idx].pop(0))
    for segment,actions in zip(plan.segments,stages):
        segment.actions=actions


def _region_tokens(text: str) -> set[str]:
    return {
        tok
        for tok in re.findall(r"[a-z0-9]{3,}", (text or "").lower())
        if tok not in {"the", "and", "for", "with", "from", "into", "part", "system", "layer"}
    }


def _match_cues_with_regions(plan, v, cached) -> list[dict]:
    """Combine lesson cues with pixel-verified normalized coordinates when available."""
    raw_cues = list(v.cues) if v and v.cues else []
    regions = [
        r for r in (getattr(cached, "detected_regions", None) or [])
        if isinstance(r, dict)
        and isinstance(r.get("x"), (int, float))
        and isinstance(r.get("y"), (int, float))
        and 0.04 <= float(r["x"]) <= 0.96
        and 0.04 <= float(r["y"]) <= 0.96
        and str(r.get("label") or "").strip()
    ]
    n_segs = max(1, len(plan.segments))

    # Try matching existing lesson cues onto verified region coordinates.
    used_regs: set[int] = set()
    matched_items: list[dict] = []
    matched_count = 0
    for c in raw_cues:
        c_low = c.label.lower().strip()
        c_toks = _region_tokens(c.label)
        best_idx = -1
        best_score = 0
        for ri, reg in enumerate(regions):
            if ri in used_regs:
                continue
            r_low = str(reg["label"]).lower().strip()
            r_toks = _region_tokens(r_low)
            if c_low == r_low:
                score = 10
            elif c_low in r_low or r_low in c_low:
                score = 6
            else:
                score = len(c_toks & r_toks)
            if score > best_score:
                best_score = score
                best_idx = ri
        if best_idx >= 0 and best_score >= 1:
            used_regs.add(best_idx)
            matched_count += 1
            reg = regions[best_idx]
            matched_items.append({
                "step": min(max(1, c.step), n_segs),
                "label": c.label[:44],
                "detail": c.detail[:180],
                "xy": (float(reg["x"]), float(reg["y"])),
            })
        else:
            matched_items.append({
                "step": min(max(1, c.step), n_segs),
                "label": c.label[:44],
                "detail": c.detail[:180],
                "xy": None,
            })

    # If the model gave generic or mismatched cues, prefer the actual pixel-verified regions.
    if len(regions) >= 2 and matched_count < 2:
        items: list[dict] = []
        reg_slice = regions[:8]
        for idx, reg in enumerate(reg_slice):
            lbl = str(reg["label"]).strip()[:44]
            det = str(reg.get("detail") or lbl).strip()[:180]
            toks = _region_tokens(lbl)
            seg_step = min(n_segs, max(1, round(1 + idx * (n_segs - 1) / max(1, len(reg_slice) - 1))))
            for s_i, seg in enumerate(plan.segments, 1):
                if toks and any(t in seg.narration.lower() for t in toks):
                    seg_step = s_i
                    break
            items.append({
                "step": seg_step,
                "label": lbl,
                "detail": det,
                "xy": (float(reg["x"]), float(reg["y"])),
            })
        return items

    if matched_items:
        return matched_items
    return [{"step": 1, "label": (plan.topic or "Key Diagram")[:44], "detail": plan.objective[:180], "xy": None}]


def compile_retrieved_image(plan, command, cached):
    """Compose a verified retrieved/generated raster image with spatial Fabric.js markers, legend, and attribution."""
    v = plan.visual
    items = _match_cues_with_regions(plan, v, cached)
    legend_notes = [str(x).strip() for x in (getattr(cached, "legend_notes", None) or []) if str(x).strip()][:10]
    lic_url = str(getattr(cached, "license_url", "") or "")
    if not lic_url.startswith("https://"):
        lic_url = ""
    src_url = str(getattr(cached, "source_url", "") or "")
    if not src_url.startswith("https://"):
        src_url = ""
    verified = bool(getattr(cached, "verified_pixels", False))
    ver_note = str(getattr(cached, "verification_note", "") or "").strip()

    plan.diagram = "retrieved_image"
    n_segs = len(plan.segments)
    max_slots = min(48, 24 * n_segs)

    anchored = [it for it in items if it["xy"] is not None]
    ys = [it["xy"][1] for it in anchored]
    is_horizontal = len(anchored) >= 4 and (max(ys) - min(ys)) < 0.16
    if is_horizontal:
        items = sorted(anchored, key=lambda it: (it["xy"][0], it["xy"][1])) + [it for it in items if it["xy"] is None]
    elif anchored:
        items = sorted(anchored, key=lambda it: (it["xy"][1], it["xy"][0])) + [it for it in items if it["xy"] is None]

    # Exact fitImageBox math matching board.js so spatial markers align 1:1 with rendered pixels.
    img_x, img_y, img_w = 45, 72 if legend_notes else 76, 820
    img_h = 716 if legend_notes else 770
    nw = max(1, int(getattr(cached, "width", 0) or img_w))
    nh = max(1, int(getattr(cached, "height", 0) or img_h))
    scale = min(img_w / nw, img_h / nh)
    render_left = img_x + (img_w - nw * scale) / 2.0
    render_top = img_y + (img_h - nh * scale) / 2.0
    render_w = nw * scale
    render_h = nh * scale

    def build_once(use_items, include_arrows, include_subtitles, include_legend):
        stages = [[] for _ in plan.segments]
        counter = 0

        def put(step, op, x, y, w, h, text="", color="ink", note="", points=None, marked=False, asset_id="", attribution="", source_url="", license_url=""):
            nonlocal counter
            counter += 1
            stages[min(max(step, 1), n_segs) - 1].append(command(
                id=f"v{counter}", op="add_" + op, x=x, y=y, w=w, h=h, text=text, color=color,
                points=points or [], note=note[:200], marked=marked, asset_id=asset_id,
                attribution=attribution[:240], source_url=source_url[:400], license_url=license_url[:400],
            ))

        def stroke(step, xy, arrow=True, color="sky", note=""):
            xs, ys_ = zip(*xy)
            x, y = min(xs), min(ys_)
            w, h = max(1.0, max(xs) - x), max(1.0, max(ys_) - y)
            put(step, "arrow" if arrow else "path", x, y, w, h, color=color, note=note,
                points=[[max(0.0, min(1.0, (a - x) / w)), max(0.0, min(1.0, (b - y) / h))] for a, b in xy])

        img_note = f"{cached.title} · {ver_note}" if ver_note else f"{cached.title} · {cached.attribution}"
        put(
            1, "image", img_x, img_y, img_w, img_h,
            text=cached.title[:120],
            note=img_note,
            asset_id=cached.id,
            attribution=cached.attribution,
            source_url=src_url,
            license_url=lic_url,
        )
        if include_legend and legend_notes:
            key_text = "Key: " + " · ".join(legend_notes)
            put(1, "text", 52, 800, 810, 92, key_text[:280], "ink", key_text[:200])
        verified_tag = " · Verified" if verified else ""
        src_y = 900 if (include_legend and legend_notes) else 868
        src_h = 84 if (include_legend and legend_notes) else 96
        put(
            1, "text", 52, src_y, 810, src_h,
            text=f"Source: {cached.attribution}{verified_tag}"[:140],
            color="grey",
            note=img_note,
            source_url=src_url,
            license_url=lic_url,
        )

        count = len(use_items)
        spacing = min(152, (815 if count >= 9 else 740) / max(count - 1, 1))
        placed_x: list[float] = []
        for i, it in enumerate(use_items):
            step = it["step"]
            label_text = it["label"]
            detail = it["detail"]
            y = (68 if count >= 9 else 95 if count >= 7 else 130) + i * spacing
            put(step, "text", 948, y, 62, 54 if count >= 9 else 60, str(i + 1), "sky", detail, marked=True)
            put(step, "text", 1025, y, 515, 58 if count >= 9 else 64 if count <= 5 else 82, label_text, note=detail)
            if include_subtitles and count <= 5:
                put(step, "text", 1025, y + 66, 505, 72, detail[:66] + ("…" if len(detail) > 66 else ""), "grey", detail)

            if it["xy"] is not None:
                rx, ry = it["xy"]
                rad = 14 if count >= 7 else 16
                px = max(img_x + rad + 2, min(865 - rad - 2, render_left + rx * render_w))
                py = max(img_y + rad + 2, min(img_y + img_h - rad - 2, render_top + ry * render_h))
                put(step, "circle", px - rad, py - rad, rad * 2, rad * 2, color="sky", note=f"{label_text}: {detail}")
                if include_arrows and not is_horizontal:
                    stroke(step, [(931, y + 28), (888, y + 28), (px + rad, py)], True, color="sky", note=detail)
        return stages

    use_items = list(items)
    for include_subtitles, include_arrows, include_legend in (
        (True, True, True),
        (False, True, True),
        (False, False, True),
        (False, False, False),
    ):
        stages = build_once(use_items, include_arrows, include_subtitles, include_legend)
        if sum(len(s) for s in stages) <= max_slots:
            break
    else:
        while len(use_items) > 1:
            use_items = use_items[:-1]
            stages = build_once(use_items, False, False, False)
            if sum(len(s) for s in stages) <= max_slots:
                break

    total = sum(len(s) for s in stages)
    if total > 48:
        raise ValueError("Illustration too dense")
    if any(len(s) > 24 for s in stages):
        for idx in range(len(stages) - 1):
            while len(stages[idx]) > 24:
                stages[idx + 1].insert(0, stages[idx].pop())
        for idx in range(len(stages) - 1, 0, -1):
            while len(stages[idx]) > 24:
                stages[idx - 1].append(stages[idx].pop(0))
    for segment, actions in zip(plan.segments, stages):
        segment.actions = actions


def compile_visual_fallback(plan, command):
    """Build an honest structured visual summary board when no cutaway or image is available.

    Never claims an external image was retrieved or generated; maps the lesson's actual
    spoken steps and objective into a clean numbered concept flow.
    """
    n_segs = len(plan.segments)
    if n_segs == 0:
        return
    plan.diagram = "structured_fallback"
    stages = [[] for _ in plan.segments]
    counter = 0

    def put(step, op, x, y, w, h, text="", color="ink", note="", points=None, marked=False):
        nonlocal counter
        counter += 1
        stages[min(max(step, 1), n_segs) - 1].append(command(
            id=f"f{counter}", op="add_" + op, x=x, y=y, w=w, h=h, text=text, color=color,
            points=points or [], note=note[:200], marked=marked,
        ))

    def stroke(step, xy, arrow=True, color="sky", note=""):
        xs, ys = zip(*xy)
        x, y = min(xs), min(ys)
        w, h = max(1, max(xs) - x), max(1, max(ys) - y)
        put(step, "arrow" if arrow else "path", x, y, w, h, color=color, note=note,
            points=[[(a - x) / w, (b - y) / h] for a, b in xy])

    # Derive up to 6 concise concept nodes from concepts or key segments.
    raw_items: list[tuple[int, str, str]] = []
    if plan.concepts:
        for i, concept in enumerate(plan.concepts[:6]):
            seg_idx = min(n_segs, max(1, round(1 + i * (n_segs - 1) / max(1, len(plan.concepts[:6]) - 1))))
            detail = plan.segments[seg_idx - 1].narration[:180]
            raw_items.append((seg_idx, concept[:44], detail))
    else:
        picked = list(range(n_segs))
        if len(picked) > 6:
            picked = [round(i * (n_segs - 1) / 5) for i in range(6)]
        for idx in dict.fromkeys(picked):
            nar = plan.segments[idx].narration
            words = nar.split()
            short_label = " ".join(words[:4]).rstrip(".,;:!?")[:42] or f"Step {idx + 1}"
            raw_items.append((idx + 1, short_label, nar[:180]))

    if not raw_items:
        raw_items = [(1, (plan.topic or "Key Idea")[:44], plan.objective[:180])]

    put(1, "text", 60, 42, 1480, 68, (plan.lesson_title or plan.topic or "Visual Guide")[:90], "ink", plan.objective[:200])
    put(1, "text", 60, 108, 1480, 46, "Structured concept guide (diagram image unavailable for this topic)", "grey", plan.objective[:200])

    count = len(raw_items)
    cols = 1 if count == 1 else (2 if count <= 4 else 3)
    rows = ceil(count / cols)
    pad_x, gap_x = 68, 56
    card_w = (1600 - pad_x * 2 - gap_x * (cols - 1)) / cols
    start_y = 210 if rows == 2 else 280
    gap_y = 70
    card_h = 250 if rows >= 2 else 300
    centers: list[tuple[float, float]] = []
    for i, (step, label_text, detail) in enumerate(raw_items):
        r = i // cols
        c_idx = i % cols if r % 2 == 0 else (cols - 1 - (i % cols))
        x = pad_x + c_idx * (card_w + gap_x)
        y = start_y + r * (card_h + gap_y)
        centers.append((x + card_w / 2, y + card_h / 2))
        if i > 0:
            px, py = centers[i - 1]
            cx, cy = centers[i]
            stroke(step, [(px + 0.36 * (cx - px), py + 0.36 * (cy - py)), (px + 0.64 * (cx - px), py + 0.64 * (cy - py))], True, "sky", detail)
        put(step, "rectangle", x, y, card_w, card_h, color="sky" if i == 0 else "ink", note=detail)
        put(step, "text", x + 22, y + 18, 58, 50, str(i + 1), "sky", detail, marked=True)
        put(step, "text", x + 88, y + 18, card_w - 110, 82, label_text, "ink", detail)
        snippet = detail[:110] + ("…" if len(detail) > 110 else "")
        put(step, "text", x + 24, y + 106, card_w - 48, card_h - 122, snippet, "grey", detail)

    if plan.objective.strip():
        put(n_segs, "text", 68, 868, 1464, 92, f"Core takeaway: {plan.objective.strip()[:140]}", "ink", plan.objective[:200])

    # Keep strictly within Segment (24) and Lesson (48) bounds.
    total = sum(len(s) for s in stages)
    if total > 48:
        stages = [s[:24] for s in stages]
    for idx in range(len(stages) - 1):
        while len(stages[idx]) > 24:
            stages[idx + 1].insert(0, stages[idx].pop())
    for segment, actions in zip(plan.segments, stages):
        segment.actions = actions


_ASSET_ANCHORS = TEMPLATE_ANCHORS


def _asset_anchor(base: str, label: str, fallback):
    """Map named structures on our local 100x100 SVG assets to exact asset coordinates."""
    table = _ASSET_ANCHORS.get(base)
    if table:
        low = label.lower()
        for key, pt in table:
            if key in low:
                return list(pt)
    return fallback


def _build_visual_stages(plan, v, cues, command):
    count=len(cues)
    layout = v.layout
    if layout in ("stack", "layers") and v.base in _ANNOTATED_BASES:
        layout = "annotated"
    elif layout in ("stack", "layers") and v.base == "world" and any(c.anchor for c in cues):
        layout = "map"
    if layout == "code_trace" and not v.code.strip() and v.base == "memory":
        layout = "annotated"
    if layout == "finance" and len(v.series) < 2 and (len(v.coefficients) != 3 or v.coefficients[0] <= 0 or v.coefficients[2] < 1):
        layout = "flow"
    if layout=="quadratic" and (len(v.coefficients)!=3 or not v.coefficients[0]):
        layout="flow"
    if layout=="graph" and len(v.series)<2:
        layout="flow"
    if layout=="annotated" and v.base=="none":
        layout="architecture" if any(c.symbol != "none" for c in cues) else "flow"
    if layout=="map" and not any(c.anchor for c in cues):
        layout="timeline"
    plan.diagram=layout
    stages=[[] for _ in plan.segments]
    counter=0

    def put(step,op,x,y,w,h,text="",color="ink",note="",points=None,marked=False):
        nonlocal counter
        counter+=1
        stages[min(step,len(stages))-1].append(command(
            id=f"v{counter}",op="add_"+op,x=x,y=y,w=w,h=h,text=text,color=color,
            points=points or [],note=note,marked=marked))

    def art(step,name,x,y,w,h,note="",color="ink"):
        if name!="none":
            put(step,"figure",x,y,w,h,name,color,note)

    def stroke(step,xy,arrow=False,color="sky",note=""):
        xs,ys=zip(*xy)
        x,y=min(xs),min(ys)
        w,h=max(1,max(xs)-x),max(1,max(ys)-y)
        put(step,"arrow" if arrow else "path",x,y,w,h,color=color,note=note,
            points=[[(a-x)/w,(b-y)/h] for a,b in xy])

    def label(c,x,y,w=515,h=105):
        put(c.step,"text",x,y,w,h,c.label,note=c.detail)

    def rail(i,c):
        spacing = min(152, (815 if count >= 9 else 740) / max(count - 1, 1))
        y = (68 if count >= 9 else 95 if count >= 7 else 130) + i * spacing
        put(c.step,"text",948,y,62,54 if count >= 9 else 60,str(i+1),"sky",c.detail,marked=True)
        label(c,1025,y,515,76 if count >= 9 else 92 if count >= 7 else 105)
        return y

    initial=min(c.step for c in cues)
    if layout in ("annotated","map","timeline"):
        geo=layout in ("timeline","map")
        has_map=geo and any(c.anchor for c in cues)
        if has_map:
            # Equirectangular crop from the same projection as the offline coastline.
            lons,lats=zip(*(c.anchor for c in cues if c.anchor))
            width=min(360,max(42,max(lons)-min(lons)+16,1.4*(max(lats)-min(lats)+12)))
            height=min(180,width/1.4)
            west=max(-180,min(180-width,(max(lons)+min(lons)-width)/2))
            north=min(90,max(height-90,(max(lats)+min(lats)+height)/2))
            bounds=[[(west+180)/360,(90-north)/180],[width/360,height/180]]
            put(1,"figure",25,105,880,628,"world",note="Natural Earth · approximate locations, modern coastline",points=bounds)
            put(1,"text",45,755,830,90,"Locator · approximate positions","grey")
        if not geo:
            art(1,v.base,45,98,815,760,plan.objective[:200])
            put(1,"text",65,889,805,90,"Simplified illustration · not to scale","grey")
        pinned=set()
        ordered_cues = list(cues)
        if not geo:
            resolved = [
                c.model_copy(update={"anchor": _asset_anchor(v.base, c.label, c.anchor)})
                for c in ordered_cues
            ]
            # Order right-rail labels by target height when pointing at a local cutaway SVG
            # so pointer lines stay clean and readable while each cue keeps its narration step.
            if v.base in _ASSET_ANCHORS and count >= 4:
                ordered_cues = sorted(
                    resolved,
                    key=lambda c: (c.anchor[1] if len(c.anchor) == 2 else 0.99, c.anchor[0] if len(c.anchor) == 2 else 0.0),
                )
            else:
                ordered_cues = resolved
        # Non-map SVGs render square (xMidYMid meet) inside 815x760 -> 760x760 centered.
        fig_size = min(815, 760)
        fig_x = 45 + (815 - fig_size) / 2
        fig_y = 98 + (760 - fig_size) / 2
        last_pin = None
        badge_pts = []
        for i,c in enumerate(ordered_cues):
            if layout=="timeline" and not has_map:
                y=60+i*min(157,790/max(1,count-1))
                if i:stroke(c.step,[(152,y-85),(152,y+18)],True)
                art(c.step,"flag",80,y+14,100,88,c.detail)
                label(c,220,y,525,118)
                put(c.step,"text",795,y,775,138,c.detail[:90] if len(c.detail)<=90 else c.detail[:87]+"…","grey",c.detail)
                continue
            y=rail(i,c)
            if geo and count<=6:
                put(c.step,"text",1025,y+52 if count==6 else y+61,505,68 if count==6 else 85,c.detail[:58]+("…" if len(c.detail)>58 else ""),"grey",c.detail)
            if not c.anchor:continue
            a,b=c.anchor
            if geo:
                if (a,b) in pinned:continue
                pinned.add((a,b))
                x=25+(a-west)*880/width
                py=105+(north-b)*628/height
                if last_pin is not None and count <= 6 and (abs(x - last_pin[0]) + abs(py - last_pin[1])) > 35:
                    stroke(c.step, [(last_pin[0], last_pin[1] - 12), (x, py - 12)], True, color="grey")
                last_pin = (x, py)
                near_badge = any(abs(x - bx) < 30 and abs(py - by) < 30 for bx, by in badge_pts)
                if not near_badge:
                    art(c.step,"pin",x-20,py-55,40,56,c.label+" · "+c.detail[:144])
                    put(c.step,"text",min(805,x+23),py-39,70,60,str(i+1),note=c.detail,marked=True)
                    badge_pts.append((x, py))
            elif 0<=a<=1 and 0<=b<=1:
                x,py=fig_x+a*fig_size,fig_y+b*fig_size
                rad = 14 if v.base in ("cpu", "browser", "database", "memory", "hydroelectric", "neural_network", "solar_system") else 23
                if v.base != "solar_system":
                    stroke(c.step,[(931,y+28),(888,y+28),(x+rad,py)],True,note=c.detail)
                put(c.step,"circle",x-rad,py-rad,rad*2,rad*2,color="sky",note=c.detail)
    elif layout == "architecture":
        # Left serpentine icon pipeline (x: 45..885) + right numbered explanation rail (x: 948..1590).
        rows = max(1, ceil(count / 2))
        row_span = min(220, 680 / max(1, rows - 1)) if rows > 1 else 0
        start_y = 390 if rows == 1 else max(95, 435 - ((rows - 1) * row_span) / 2)
        node_centers = []
        for i, c in enumerate(cues):
            r = i // 2
            col = i % 2 if r % 2 == 0 else 1 - (i % 2)
            cx = 465 if count == 1 else (250 if col == 0 else 670)
            cy = start_y + r * row_span
            node_centers.append((cx, cy))
        for i, (c, (cx, cy)) in enumerate(zip(cues, node_centers)):
            if i > 0:
                px, py = node_centers[i - 1]
                stroke(c.step, [(px + 0.30 * (cx - px), py + 0.30 * (cy - py)), (px + 0.70 * (cx - px), py + 0.70 * (cy - py))], True)
            if c.symbol != "none":
                art(c.step, c.symbol, cx - 78, cy - 68, 156, 132, c.detail)
            else:
                put(c.step, "circle", cx - 50, cy - 50, 100, 100, color="sky", note=c.detail)
                put(c.step, "text", cx - 16, cy - 26, 56, 58, str(i + 1), note=c.detail)
            if count <= 6:
                put(c.step, "text", max(10, cx - 126), cy - 26, 48, 48, str(i + 1), "sky", c.detail, marked=True)
            ry = rail(i, c)
            if count <= 5:
                put(c.step, "text", 1025, ry + 58, 505, 76, c.detail[:62] + ("…" if len(c.detail) > 62 else ""), "grey", c.detail)
    elif layout == "code_trace":
        # Left code card (x: 40..690) + right execution/memory trace (x: 758..1565).
        put(initial, "rectangle", 40, 88, 645, 730, color="grey", note="Source code / steps")
        put(initial, "text", 64, 24, 590, 56, "Code · Execution", "sky")
        snippet = "\n".join(
            f"{idx + 1}  {line}" for idx, line in enumerate((v.code.strip() or "// Step-by-step trace").splitlines()[:14])
        )[:480]
        put(initial, "text", 68, 114, 595, 675, snippet, "ink", "Code snippet")
        if v.base == "memory":
            art(initial, "memory", 748, 38, 430, 430, plan.objective[:200])
            step_y0 = 496
            avail = 460
            label_x, label_w = 758, 805
        else:
            step_y0 = 88
            avail = 820
            label_x, label_w = 758, 805
        gap = min(132, avail / max(1, count))
        for i, c in enumerate(cues):
            y = step_y0 + i * gap
            put(c.step, "text", label_x, y, 56, 54, str(i + 1), "sky", c.detail, marked=True)
            label(c, label_x + 70, y, label_w - 70, min(92, gap - 4))
            if count <= 5 and gap >= 110:
                put(c.step, "text", label_x + 70, y + 48, label_w - 70, 62, c.detail[:68] + ("…" if len(c.detail) > 68 else ""), "grey", c.detail)
    elif layout == "finance":
        if len(v.coefficients) == 3 and v.coefficients[0] > 0 and v.coefficients[2] >= 1:
            principal, rate_pct, periods_raw = v.coefficients
            periods = max(1, min(30, int(round(periods_raw))))
            rate = max(0.0, min(100.0, rate_pct))
            data = [(float(t), round(principal * ((1.0 + rate / 100.0) ** t), 2)) for t in range(periods + 1)]
            final_amt = data[-1][1]
            formula_note = f"A = {principal:g} × (1 + {rate:g}%)^t  →  {final_amt:,.0f}  ·  Hypothetical"
        else:
            data = v.series
            formula_note = "Trend curve  ·  Illustrative values"
        lo_x, hi_x = min(0, min(p[0] for p in data)), max(p[0] for p in data)
        lo_y, hi_y = 0, max(p[1] for p in data)
        mx, my = (hi_x - lo_x or 1) * 0.1, (hi_y - lo_y or 1) * 0.15
        left, right, bottom, top = lo_x - mx * 0.2, hi_x + mx, lo_y - my * 0.1, hi_y + my
        X = lambda xv: 92 + 745 * (xv - left) / (right - left)
        Y = lambda yv: 790 - 635 * (yv - bottom) / (top - bottom)
        stroke(initial, [(72, Y(0)), (876, Y(0))], True, "grey")
        stroke(initial, [(X(0), 818), (X(0), 115)], True, "grey")
        put(initial, "text", 872, Y(0) - 22, 60, 50, "t")
        put(initial, "text", X(0) + 12, 68, 90, 52, "Value")
        stroke(initial, [(X(px), Y(py)) for px, py in data], note=formula_note[:200])
        put(initial, "circle", X(data[0][0]) - 10, Y(data[0][1]) - 10, 20, 20, color="ink", note=f"Start: {data[0][1]:,.2f}")
        put(initial, "circle", X(data[-1][0]) - 12, Y(data[-1][1]) - 12, 24, 24, color="sky", note=f"End: {data[-1][1]:,.2f}")
        put(initial, "equation", 86, 854, 800, 96, formula_note[:120], "grey", formula_note[:200])
        for i, c in enumerate(cues):
            ry = rail(i, c)
            if count <= 5:
                put(c.step, "text", 1025, ry + 58, 505, 76, c.detail[:60] + ("…" if len(c.detail) > 60 else ""), "grey", c.detail)
    elif layout in ("quadratic","graph"):
        if layout=="quadratic":
            a,b,c=v.coefficients
            vertex=-b/(2*a)
            span=max(2,abs(vertex)*1.1, ((abs(b*b-4*a*c)**.5)/(2*abs(a)))*1.35)
            xs=[vertex+span*(i/50-1) for i in range(101)]
            data=[(x,(a*x+b)*x+c) for x in xs]
        else:data=v.series
        def extent(values):
            lo,hi=min(0,min(values)),max(0,max(values))
            margin=(hi-lo or 1)*.12
            return lo-margin,hi+margin
        left,right=extent([p[0] for p in data])
        bottom,top=extent([p[1] for p in data])
        X=lambda x: 88+750*(x-left)/(right-left)
        Y=lambda y: 815-650*(y-bottom)/(top-bottom)
        stroke(initial,[(60,Y(0)),(878,Y(0))],True,"grey")
        stroke(initial,[(X(0),840),(X(0),110)],True,"grey")
        put(initial,"text",880,Y(0)-15,50,60,"x")
        put(initial,"text",X(0)+12,69,55,60,"y")
        stroke(initial,[(X(x),Y(y)) for x,y in data],note=plan.objective[:200])
        if layout=="quadratic":
            point=data[50]
            turn=cues[min(1,count-1)].step
            solve=max(c.step for c in cues)
            put(turn,"circle",X(point[0])-9,Y(point[1])-9,18,18,color="ink",note="Vertex")
            leading="" if a==1 else "−" if a==-1 else f"{a:g}"
            formula=f"y = {leading}x²"+(f" {b:+g}x" if b else "")+(f" {c:+g}" if c else "")
            put(turn,"equation",88,868,820,100,formula,note=f"Vertex ({point[0]:.4g}, {point[1]:.4g})")
            disc=b*b-4*a*c
            if disc>=0:
                for x in sorted({(-b+sign*disc**.5)/(2*a) for sign in (1,-1)}):
                    put(solve,"circle",X(x)-11,Y(0)-11,22,22,color="sky",note=f"Root x = {x:.5g}")
                    put(solve,"text",X(x)-40,Y(0)+18,145,63,f"{x:.3g}")
        else:
            put(initial,"text",88,865,830,108,f"x [{min(x for x,y in data):g}, {max(x for x,y in data):g}]   y [{min(y for x,y in data):g}, {max(y for x,y in data):g}]","grey")
        for i,c in enumerate(cues):rail(i,c)
    elif layout in ("stack","layers"):
        # Entries are in bottom-to-top order. Label real entries, never invent a push.
        for i,c in enumerate(cues):
            y=760-i*min(126,630/max(count-1,1))
            art(c.step,"tile",98,y,620,121,c.detail,"sky" if i==count-1 else "grey")
            put(c.step,"text",210,y+11,422,74,c.label,note=c.detail)
            stroke(c.step,[(746,y+58),(858,y+58)],True)
            put(c.step,"text",899,y-10,662,125,c.detail if len(c.detail)<=76 else c.detail[:73]+"…",note=c.detail)
        if layout=="stack":
            put(cues[-1].step,"text",115,y-77,550,74,"TOP","sky")
    elif layout=="bond":
        art(1,"atom",66,236,465,465,cues[0].detail)
        art(1,"atom",381,236,465,465,cues[-1].detail,"sky")
        step=cues[min(1,count-1)].step
        for y in (433,486):
            put(step,"circle",437,y,34,34,color="ink",marked=True,note="Shared electron")
        put(step,"text",94,772,764,117,"One shared pair · schematic","grey")
        for i,c in enumerate(cues):rail(i,c)
    elif layout=="motion":
        motion_assets = ("cart", "force_block", "rocket", "person")
        fallback_cycle = ("force_block", "cart", "rocket")
        for i,c in enumerate(cues):
            y=70+i*(860/count)
            h=min(170,725/count)
            sym = c.symbol if c.symbol in motion_assets else fallback_cycle[i % len(fallback_cycle)]
            art(c.step,sym,120,y,260,h,c.detail)
            if c.anchor and max(map(abs,c.anchor))<=1 and any(c.anchor):
                dx,dy=c.anchor
                stroke(c.step,[(545,y+h/2),(545+148*dx,y+h/2-0.49*h*dy)],True,note=c.detail)
            label(c,758,y,775,120)
    else:
        ring=layout in ("cycle","network") and count>=3
        positions=[]
        for i,c in enumerate(cues):
            if ring:
                angle=2*pi*i/count-pi/2
                x,y=800+555*cos(angle),470+335*sin(angle)
            else:
                columns = 4 if count >= 7 else min(count, 3)
                row = i // columns
                col = i % columns if not row else columns - 1 - i % columns
                step_x = 370 if columns == 4 else 500
                x, y = 800 + (col - (columns - 1) / 2) * step_x, 465 if count <= 3 else 254 + row * 450
            positions.append((x,y))
        if layout=="network" and ring:
            art(initial,v.base if v.base!="none" else "server",689,384,222,185,plan.objective[:200])
        for i,(c,(x,y)) in enumerate(zip(cues,positions)):
            if (i and layout!="compare") or (ring and layout=="network"):
                px,py=(800,475) if layout=="network" and ring else positions[i-1]
                stroke(c.step,[(px+.32*(x-px),py+.32*(y-py)),(px+.68*(x-px),py+.68*(y-py))],True)
            if c.symbol!="none":
                art(c.step,c.symbol,x-102,y-102,204,158,c.detail)
            else:
                put(c.step,"circle",x-60,y-70,120,120,color="sky",note=c.detail)
                put(c.step,"text",x-17,y-42,60,68,str(i+1),note=c.detail)
            label_w = 340 if not ring and count >= 7 else 380
            label(c, x - label_w / 2, y + 69, label_w, 118)
        if layout=="cycle" and ring:
            x,y=positions[-1]
            u,w=positions[0]
            stroke(cues[-1].step,[(x+.3*(u-x),y+.3*(w-y)),(x+.69*(u-x),y+.69*(w-y))],True)
    return stages

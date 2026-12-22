"""Intelligent Visual Planner & Router for ANVIX Universal Visual Engine.

Selects the highest-accuracy rendering path for each student question:
1. Topic-compatible validated SVG template (32 templates across 9 domains)
2. Deterministic mathematical plot (20 computed curve/stat/physics/econ types)
3. Follow-up preservation on the previous visual (never switches to unrelated diagram)
4. Pixel-verified educational web reference (Wikimedia / Openverse / optional Google CSE)
5. Optional interactive parameter model & genuine 3D model attachment
6. Honest structured visual fallback (never blank, never fake)
"""
from __future__ import annotations

import re
from core.visual_engine.math_plot import detect_math_plot_spec
from core.visual_engine.schema import InteractiveParam, InteractiveSpec, Model3DName, VisualPlan
from core.visual_engine.templates import get_template, match_template

INTERACTIVE_SPECS: dict[str, InteractiveSpec] = {
    "dc_circuit": InteractiveSpec(
        id="dc_circuit",
        title="Ohm's Law Circuit Explorer",
        subject="Physics",
        description="Adjust voltage and resistance to see current (I = V/R) and power (P = V·I) update live.",
        disclaimer="Ideal DC circuit model (ignores internal battery/wire resistance).",
        params=[
            InteractiveParam(key="voltage", label="Voltage (V)", min=1, max=24, step=1, default=12, unit="V"),
            InteractiveParam(key="resistance", label="Resistance (R)", min=1, max=100, step=1, default=10, unit="Ω"),
        ],
    ),
    "projectile": InteractiveSpec(
        id="projectile",
        title="Projectile Motion Lab",
        subject="Physics",
        description="Change launch speed, angle, and gravity to calculate exact height, range, and flight time.",
        disclaimer="Ideal vacuum model (no air drag).",
        params=[
            InteractiveParam(key="v0", label="Launch Speed", min=5, max=50, step=1, default=25, unit="m/s"),
            InteractiveParam(key="angle", label="Launch Angle", min=10, max=85, step=1, default=45, unit="°"),
            InteractiveParam(key="g", label="Gravity (g)", min=1.6, max=24.8, step=0.01, default=9.81, unit="m/s²"),
        ],
    ),
    "quadratic": InteractiveSpec(
        id="quadratic",
        title="Quadratic Parabola Explorer",
        subject="Mathematics",
        description="Tune a, b, and c in y = ax² + bx + c to watch the vertex, discriminant, and roots move.",
        disclaimer="Exact analytical calculation.",
        params=[
            InteractiveParam(key="a", label="a (curvature)", min=-3, max=3, step=0.5, default=1, unit=""),
            InteractiveParam(key="b", label="b (shift)", min=-8, max=8, step=1, default=0, unit=""),
            InteractiveParam(key="c", label="c (y-intercept)", min=-10, max=10, step=1, default=-4, unit=""),
        ],
    ),
    "trig_wave": InteractiveSpec(
        id="trig_wave",
        title="Trigonometric Function Lab",
        subject="Mathematics",
        description="Explore amplitude, frequency, and phase shift on y = A sin(fx + φ).",
        disclaimer="Exact trigonometric evaluation (x in radians).",
        params=[
            InteractiveParam(key="amp", label="Amplitude (A)", min=0.5, max=4, step=0.5, default=1.5, unit=""),
            InteractiveParam(key="freq", label="Frequency (f)", min=0.5, max=3, step=0.5, default=1, unit=""),
            InteractiveParam(key="phase", label="Phase (φ)", min=-3.14, max=3.14, step=0.39, default=0, unit="rad"),
        ],
    ),
    "wave_propagation": InteractiveSpec(
        id="wave_propagation",
        title="Wave Speed & Wavelength",
        subject="Physics",
        description="Adjust amplitude, frequency, and wavelength to observe v = f · λ.",
        disclaimer="Ideal sinusoidal transverse wave.",
        params=[
            InteractiveParam(key="amp", label="Amplitude (A)", min=0.5, max=3, step=0.5, default=1.5, unit="m"),
            InteractiveParam(key="freq", label="Frequency (f)", min=0.5, max=5, step=0.5, default=2, unit="Hz"),
            InteractiveParam(key="wavelength", label="Wavelength (λ)", min=1, max=8, step=0.5, default=4, unit="m"),
        ],
    ),
    "supply_demand": InteractiveSpec(
        id="supply_demand",
        title="Supply & Demand Equilibrium",
        subject="Economics",
        description="Shift demand or supply curves to see the new equilibrium price (P*) and quantity (Q*).",
        disclaimer="Illustrative linear market model.",
        params=[
            InteractiveParam(key="demand_shift", label="Demand Shift", min=-30, max=30, step=5, default=0, unit=""),
            InteractiveParam(key="supply_shift", label="Supply Shift", min=-30, max=30, step=5, default=0, unit=""),
        ],
    ),
    "break_even": InteractiveSpec(
        id="break_even",
        title="Break-Even Calculator",
        subject="Business",
        description="Test fixed costs, variable cost, and selling price to find your exact break-even point.",
        disclaimer="Illustrative single-product linear model.",
        params=[
            InteractiveParam(key="fixed", label="Fixed Cost", min=1000, max=10000, step=500, default=4000, unit=""),
            InteractiveParam(key="variable", label="Variable Cost / Unit", min=5, max=60, step=5, default=20, unit=""),
            InteractiveParam(key="price", label="Selling Price / Unit", min=25, max=120, step=5, default=60, unit=""),
        ],
    ),
    "gear_system": InteractiveSpec(
        id="gear_system",
        title="Gear Ratio & Torque Lab",
        subject="Engineering",
        description="Change driver and driven gear teeth plus input RPM to compute output speed and torque.",
        disclaimer="Ideal lossless spur gear pair.",
        params=[
            InteractiveParam(key="z1", label="Driver Teeth (Z₁)", min=8, max=40, step=2, default=16, unit="T"),
            InteractiveParam(key="z2", label="Driven Teeth (Z₂)", min=8, max=48, step=2, default=32, unit="T"),
            InteractiveParam(key="rpm", label="Input Speed", min=30, max=600, step=30, default=120, unit="RPM"),
        ],
    ),
    "hydraulic": InteractiveSpec(
        id="hydraulic",
        title="Pascal's Law Hydraulic Lift",
        subject="Engineering",
        description="Modify input force and piston areas to see pressure transmission and force multiplication.",
        disclaimer="Ideal incompressible fluid (frictionless pistons).",
        params=[
            InteractiveParam(key="f1", label="Input Force (F₁)", min=10, max=500, step=10, default=100, unit="N"),
            InteractiveParam(key="a1", label="Small Area (A₁)", min=1, max=10, step=1, default=2, unit="cm²"),
            InteractiveParam(key="a2", label="Large Area (A₂)", min=4, max=40, step=2, default=20, unit="cm²"),
        ],
    ),
    "compound_interest": InteractiveSpec(
        id="compound_interest",
        title="Compound vs Simple Interest",
        subject="Finance",
        description="Compare compound growth A = P(1+r)^t against linear simple interest over time.",
        disclaimer="Hypothetical annual compounding; ignores taxes and inflation.",
        params=[
            InteractiveParam(key="principal", label="Principal (P)", min=1000, max=100000, step=1000, default=10000, unit=""),
            InteractiveParam(key="rate", label="Annual Rate", min=1, max=25, step=1, default=10, unit="%"),
            InteractiveParam(key="years", label="Years (t)", min=1, max=30, step=1, default=12, unit="yr"),
        ],
    ),
}

_MODEL_3D_RULES: tuple[tuple[Model3DName, re.Pattern[str]], ...] = (
    ("dna_helix", re.compile(r"\b(?:dna|double\s+helix)\b", re.I)),
    ("water_molecule", re.compile(r"\b(?:water\s+molecule|h2o\s+(?:molecule|geometry|bent)|bent\s+geometry)\b", re.I)),
    ("tetrahedral", re.compile(r"\b(?:tetrahedral|methane|ch4\s+geometry|vsepr)\b", re.I)),
    ("atom_bohr", re.compile(r"\b(?:atomic\s+structure|bohr\s+(?:model|atom)|electron\s+shells?)\b", re.I)),
    ("solar_3d", re.compile(r"\b(?:solar\s+system|planetary\s+orbits?)\b", re.I)),
    ("cylinder", re.compile(r"\b(?:cylinder\s+(?:geometry|volume|surface)|3d\s+cylinder)\b", re.I)),
    ("cone", re.compile(r"\b(?:cone\s+(?:geometry|volume|surface)|3d\s+cone)\b", re.I)),
    ("prism", re.compile(r"\b(?:triangular\s+prism|rectangular\s+prism|3d\s+prism)\b", re.I)),
    ("pyramid", re.compile(r"\b(?:square\s+pyramid|3d\s+pyramid|pyramid\s+(?:geometry|volume))\b", re.I)),
    ("cube", re.compile(r"\b(?:cube\s+(?:geometry|volume|surface)|3d\s+cube)\b", re.I)),
    ("sphere", re.compile(r"\b(?:sphere\s+(?:geometry|volume|surface)|3d\s+sphere)\b", re.I)),
    ("network", re.compile(r"\b(?:3d\s+network|neural\s+network\s+3d)\b", re.I)),
)


def match_interactive_spec(topic: str, question: str = "", *, template_id: str = "", plot_kind: str = "") -> InteractiveSpec | None:
    if plot_kind in INTERACTIVE_SPECS:
        return INTERACTIVE_SPECS[plot_kind]
    if plot_kind == "trigonometric":
        return INTERACTIVE_SPECS["trig_wave"]
    if plot_kind == "wave":
        return INTERACTIVE_SPECS["wave_propagation"]
    if template_id:
        tpl = get_template(template_id)
        if tpl and tpl.interactive_id in INTERACTIVE_SPECS:
            return INTERACTIVE_SPECS[tpl.interactive_id]
    combined = f"{topic} {question}".strip()
    if re.search(r"\b(?:ohm'?s?\s+law|dc\s+circuit|electric(?:al)?\s+circuit)\b", combined, re.I):
        return INTERACTIVE_SPECS["dc_circuit"]
    if re.search(r"\b(?:projectile|trajectory|launch\s+angle)\b", combined, re.I):
        return INTERACTIVE_SPECS["projectile"]
    if re.search(r"\b(?:gear\s+ratio|gear\s+system|gear\s+train)\b", combined, re.I):
        return INTERACTIVE_SPECS["gear_system"]
    if re.search(r"\b(?:hydraulic|pascal'?s\s+law)\b", combined, re.I):
        return INTERACTIVE_SPECS["hydraulic"]
    if re.search(r"\b(?:compound\s+interest)\b", combined, re.I):
        return INTERACTIVE_SPECS["compound_interest"]
    if re.search(r"\b(?:supply\s+and\s+demand|market\s+equilibrium)\b", combined, re.I):
        return INTERACTIVE_SPECS["supply_demand"]
    if re.search(r"\b(?:break[- ]?even)\b", combined, re.I):
        return INTERACTIVE_SPECS["break_even"]
    if re.search(r"\b(?:wave\s+propagation|wavelength)\b", combined, re.I):
        return INTERACTIVE_SPECS["wave_propagation"]
    if re.search(r"\b(?:quadratic\s+(?:graph|equation|parabola|function))\b", combined, re.I):
        return INTERACTIVE_SPECS["quadratic"]
    if re.search(r"\b(?:sine\s+(?:wave|graph)|cosine\s+(?:wave|graph)|trigonometric\s+graph)\b", combined, re.I):
        return INTERACTIVE_SPECS["trig_wave"]
    return None


def match_model_3d(topic: str, question: str = "", *, template_id: str = "") -> Model3DName:
    if template_id:
        tpl = get_template(template_id)
        if tpl and tpl.model_3d:
            return tpl.model_3d
    combined = f"{topic} {question}".strip()
    for model_name, pat in _MODEL_3D_RULES:
        if pat.search(combined):
            return model_name
    return ""


def build_visual_plan(
    *,
    subject: str,
    topic: str,
    level: str,
    objective: str,
    question: str = "",
    diagram: str = "",
    template_id: str = "",
    plot_kind: str = "",
    cues: list | None = None,
    reference_query: str = "",
    accuracy_basis: str = "structured_fallback",
    limitations: str = "",
) -> VisualPlan:
    """Create a structured VisualPlan summarizing the chosen visual strategy."""
    tpl = get_template(template_id) if template_id else None
    interactive = match_interactive_spec(topic, question, template_id=template_id, plot_kind=plot_kind)
    model_3d = match_model_3d(topic, question, template_id=template_id)

    if plot_kind:
        engine = "math_plot"
        basis = "deterministic_math"
    elif tpl:
        engine = "svg_template"
        basis = "validated_template"
    elif accuracy_basis == "pixel_verified_ref":
        engine = "web_reference"
        basis = "pixel_verified_ref"
    elif diagram in ("architecture", "flow", "cycle", "compare", "layers", "stack", "bond", "motion", "map", "timeline", "code_trace", "network"):
        engine = "fabric_diagram"
        basis = "illustrative_model"
    else:
        engine = "fallback"
        basis = "structured_fallback"

    labels = [c.label for c in (cues or [])[:12] if getattr(c, "label", "")]
    if tpl and not labels:
        labels = list(tpl.required_components[:12])
    relationships = [f"{cn.source} -> {cn.target} ({cn.relation})" for cn in (tpl.valid_connections if tpl else ())][:10]

    return VisualPlan(
        subject=subject[:80] or (tpl.subject if tpl else ""),
        topic=topic[:100],
        concept=(tpl.concept if tpl else topic)[:100],
        level=level if level in ("beginner", "intermediate", "advanced") else "beginner",
        objective=objective[:240],
        engine=engine,
        template_id=tpl.id if tpl else "",
        layout=diagram,
        components=(tpl.required_components if tpl else labels)[:14],
        relationships=relationships,
        labels=labels[:14],
        interactive_id=interactive.id if interactive else "",
        model_3d=model_3d,
        reference_query=reference_query[:120],
        accuracy_basis=basis,
        limitations=(limitations or (tpl.disclaimer if tpl else ""))[:240],
    )

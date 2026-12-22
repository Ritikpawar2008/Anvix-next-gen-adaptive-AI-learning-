"""Deterministic Mathematical Plotting Engine (zero eval(), pure Python math).

Generates mathematically accurate coordinates, axes, grids, ticks, key points,
legends, units, and Fabric.js Command primitives within the 1600x1000 board.
"""
from __future__ import annotations

import math
import re
from statistics import median
from typing import Any

from core.visual_engine.schema import MathPlotSpec

PLOT_KINDS = frozenset({
    "linear",
    "quadratic",
    "polynomial",
    "exponential",
    "logarithmic",
    "trigonometric",
    "parametric",
    "polar",
    "inequality",
    "vectors",
    "normal_distribution",
    "histogram",
    "scatter_regression",
    "box_plot",
    "supply_demand",
    "break_even",
    "projectile",
    "wave",
    "compound_interest",
    "titration",
})

_PLOT_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("projectile", re.compile(r"\b(?:projectile\s+motion|trajectory|launch\s+angle|range\s+of\s+a?\s*projectile)\b", re.I)),
    ("supply_demand", re.compile(r"\b(?:supply\s+and\s+demand|market\s+equilibrium|demand\s+curve|equilibrium\s+price)\b", re.I)),
    ("break_even", re.compile(r"\b(?:break[- ]?even\s+(?:chart|analysis|point|graph))\b", re.I)),
    ("titration", re.compile(r"\b(?:titration\s+curve|equivalence\s+point|acid[- ]?base\s+titration)\b", re.I)),
    ("normal_distribution", re.compile(r"\b(?:normal\s+distribution|bell\s+curve|gaussian\s+distribution|probability\s+distribution)\b", re.I)),
    ("box_plot", re.compile(r"\b(?:box\s*(?:and\s*whisker\s*)?plot|interquartile\s+range|quartiles?\s+plot)\b", re.I)),
    ("histogram", re.compile(r"\b(?:histogram|frequency\s+distribution\s+bar)\b", re.I)),
    ("scatter_regression", re.compile(r"\b(?:scatter\s+plot|linear\s+regression|line\s+of\s+best\s+fit|correlation\s+plot)\b", re.I)),
    ("wave", re.compile(r"\b(?:wave\s+propagation|transverse\s+wave|sound\s+wave|wavelength\s+and\s+amplitude|standing\s+wave)\b", re.I)),
    ("trigonometric", re.compile(r"\b(?:trigonometric\s+(?:graph|function|curve)|sine\s+(?:wave|graph|curve)|cosine\s+(?:graph|curve)|tangent\s+graph|\bsin\s*\(?\s*x|\bcos\s*\(?\s*x|\btan\s*\(?\s*x)\b", re.I)),
    ("polar", re.compile(r"\b(?:polar\s+(?:plot|graph|curve|coordinate)|cardioid|rose\s+curve)\b", re.I)),
    ("parametric", re.compile(r"\b(?:parametric\s+(?:curve|equation|plot|graph)|lissajous)\b", re.I)),
    ("exponential", re.compile(r"\b(?:exponential\s+(?:graph|curve|function|growth|decay))\b", re.I)),
    ("logarithmic", re.compile(r"\b(?:logarithmic\s+(?:graph|curve|function)|log\s+graph)\b", re.I)),
    ("polynomial", re.compile(r"\b(?:cubic\s+(?:graph|function|curve)|polynomial\s+(?:graph|function|curve))\b", re.I)),
    ("inequality", re.compile(r"\b(?:inequality\s+(?:region|graph)|linear\s+inequalit|half[- ]?plane)\b", re.I)),
    ("vectors", re.compile(r"\b(?:vector\s+(?:addition|diagram|components|resolution|resultant)|2d\s+vectors?)\b", re.I)),
    ("compound_interest", re.compile(r"\b(?:compound\s+interest|compound\s+growth|exponential\s+saving)\b", re.I)),
)


def _finite(val: float, fallback: float = 0.0) -> float:
    try:
        num = float(val)
        return num if math.isfinite(num) else fallback
    except (TypeError, ValueError):
        return fallback


def _extract_trig_fn(text: str) -> str:
    low = text.lower()
    if "cos" in low:
        return "cos"
    if "tan" in low and "tangent line" not in low:
        return "tan"
    return "sin"


def _extract_quadratic_coeffs(text: str) -> tuple[float, float, float] | None:
    m = re.search(
        r"y\s*=\s*([+-]?\s*\d*\.?\d*)?\s*x\s*(?:\^2|²)\s*(?:([+-]\s*\d*\.?\d*)\s*x)?\s*([+-]\s*\d+\.?\d*)?",
        text,
        re.I,
    )
    if not m:
        return None
    def parse_coeff(raw: str | None, default: float) -> float:
        if raw is None:
            return default
        s = re.sub(r"\s+", "", raw)
        if s in ("", "+"):
            return 1.0
        if s == "-":
            return -1.0
        return float(s)
    try:
        a = parse_coeff(m.group(1), 1.0)
        b = parse_coeff(m.group(2), 0.0) if m.group(2) else 0.0
        c = parse_coeff(m.group(3), 0.0) if m.group(3) else 0.0
        if abs(a) < 1e-9:
            return None
        return (a, b, c)
    except ValueError:
        return None


def _extract_linear_coeffs(text: str) -> tuple[float, float] | None:
    m = re.search(r"y\s*=\s*([+-]?\s*\d*\.?\d*)\s*x\s*([+-]\s*\d+\.?\d*)?", text, re.I)
    if not m or "^2" in text or "²" in text:
        return None
    def parse_coeff(raw: str | None, default: float) -> float:
        if raw is None:
            return default
        s = re.sub(r"\s+", "", raw)
        if s in ("", "+"):
            return 1.0
        if s == "-":
            return -1.0
        return float(s)
    try:
        return (parse_coeff(m.group(1), 1.0), parse_coeff(m.group(2), 0.0) if m.group(2) else 0.0)
    except ValueError:
        return None


def explicit_plot(question):
    """Never plot just a recognized prefix of a different student equation."""
    text = question.lower().replace("−","-").replace("²","^2")
    parts=re.split(r"\by\s*=",text)
    if len(parts)!=2:return None
    rhs=re.sub(r"\s+","",parts[1]).rstrip("?.!")
    if re.fullmatch(r"[+-]?(?:\d+(?:\.\d+)?)?x(?:\^2(?:[+-](?:\d+(?:\.\d+)?)?x)?)?(?:[+-]\d+(?:\.\d+)?)?",rhs):
        raw="y="+rhs
        values=_extract_quadratic_coeffs(raw) if "^2" in rhs else _extract_linear_coeffs(raw)
        if not values or not values[0] or any(not math.isfinite(n) or abs(n)>1e4 for n in values):return None
        return detect_math_plot_spec(raw)
    if re.fullmatch(r"(?:sin|cos)\(x\)",rhs):
        return detect_math_plot_spec("trigonometric graph","y="+rhs)
    return None

def detect_math_plot_spec(topic: str, question: str = "", visual: Any = None) -> MathPlotSpec | None:
    """Detect whether a topic/question calls for a deterministic mathematical plot."""
    combined = " ".join(p for p in (topic, question) if p).strip()
    if not combined:
        return None

    # Honor explicit quadratic/finance visual specs first.
    if visual is not None:
        v_layout = getattr(visual, "layout", "")
        coeffs = list(getattr(visual, "coefficients", ()) or ())
        if v_layout == "quadratic" and len(coeffs) == 3 and coeffs[0]:
            return MathPlotSpec(
                kind="quadratic",
                title=topic[:72] or "Quadratic Function",
                params={"a": _finite(coeffs[0], 1), "b": _finite(coeffs[1], 0), "c": _finite(coeffs[2], 0)},
                x_label="x",
                y_label="y",
            )
        if v_layout == "finance" and len(coeffs) == 3 and coeffs[0] > 0 and coeffs[2] >= 1:
            return MathPlotSpec(
                kind="compound_interest",
                title=topic[:72] or "Compound Interest Growth",
                params={"principal": _finite(coeffs[0], 10000), "rate": _finite(coeffs[1], 10), "years": min(30.0, max(1.0, _finite(coeffs[2], 10)))},
                x_label="t",
                y_label="Amount",
                x_unit="yr",
            )

    q_coeffs = _extract_quadratic_coeffs(combined)
    if q_coeffs:
        a, b, c = q_coeffs
        return MathPlotSpec(
            kind="quadratic",
            title="Quadratic function",
            params={"a": a, "b": b, "c": c},
            x_label="x",
            y_label="y",
        )

    for kind, pattern in _PLOT_PATTERNS:
        if pattern.search(combined):
            if kind == "trigonometric":
                fn = _extract_trig_fn(combined)
                return MathPlotSpec(
                    kind="trigonometric",
                    title=f"Trigonometric Graph: y = {fn}(x)",
                    trig_fn=fn,
                    params={"amp": 1.0, "freq": 1.0},
                    x_label="x (rad)",
                    y_label="y",
                )
            if kind == "projectile":
                m_v = re.search(r"(\d+(?:\.\d+)?)\s*m/s", combined, re.I)
                m_a = re.search(r"(\d+(?:\.\d+)?)\s*(?:°|deg)", combined, re.I)
                v0 = min(100.0, max(5.0, float(m_v.group(1)))) if m_v else 25.0
                angle = min(85.0, max(10.0, float(m_a.group(1)))) if m_a else 45.0
                return MathPlotSpec(
                    kind="projectile",
                    title="Projectile Motion Trajectory",
                    params={"v0": v0, "angle_deg": angle, "g": 9.81},
                    x_label="Distance (x)",
                    y_label="Height (y)",
                    x_unit="m",
                    y_unit="m",
                )
            if kind == "supply_demand":
                return MathPlotSpec(
                    kind="supply_demand",
                    title="Supply and Demand Equilibrium",
                    params={"d_int": 100.0, "d_slope": 1.0, "s_int": 10.0, "s_slope": 0.8},
                    x_label="Quantity (Q)",
                    y_label="Price (P)",
                )
            if kind == "break_even":
                return MathPlotSpec(
                    kind="break_even",
                    title="Break-Even Analysis Chart",
                    params={"fixed": 4000.0, "var": 20.0, "price": 60.0},
                    x_label="Units (Q)",
                    y_label="Cost / Rev",
                )
            if kind == "compound_interest":
                return MathPlotSpec(
                    kind="compound_interest",
                    title="Compound vs Simple Interest",
                    params={"principal": 10000.0, "rate": 10.0, "years": 12.0},
                    x_label="Years (t)",
                    y_label="Amount",
                    x_unit="yr",
                )
            if kind == "wave":
                return MathPlotSpec(
                    kind="wave",
                    title="Wave Propagation (y = A sin(2πx/λ))",
                    params={"amp": 2.0, "wavelength": 4.0, "freq": 2.0},
                    x_label="Position (x)",
                    y_label="Disp. (y)",
                    x_unit="m",
                    y_unit="m",
                )
            if kind == "normal_distribution":
                return MathPlotSpec(
                    kind="normal_distribution",
                    title="Normal Distribution (μ = 0, σ = 1)",
                    params={"mu": 0.0, "sigma": 1.0},
                    x_label="z-score",
                    y_label="Density",
                )
            if kind == "histogram":
                return MathPlotSpec(
                    kind="histogram",
                    title="Sample Histogram (Grouped Frequencies)",
                    values=[12, 15, 16, 19, 20, 22, 23, 24, 25, 25, 27, 28, 30, 31, 33, 36, 39, 44],
                    x_label="Score bins",
                    y_label="Frequency",
                )
            if kind == "box_plot":
                return MathPlotSpec(
                    kind="box_plot",
                    title="Box-and-Whisker Plot (Quartiles)",
                    values=[14, 18, 21, 22, 25, 26, 28, 30, 32, 34, 37, 42, 48],
                    x_label="Data value",
                    y_label="Spread",
                )
            if kind == "scatter_regression":
                return MathPlotSpec(
                    kind="scatter_regression",
                    title="Scatter Plot & Linear Regression",
                    series=[(1, 2.2), (2, 3.8), (3, 5.1), (4, 6.4), (5, 7.6), (6, 9.2), (7, 10.5), (8, 12.1)],
                    x_label="x",
                    y_label="y",
                )
            if kind == "titration":
                return MathPlotSpec(
                    kind="titration",
                    title="Strong Acid – Strong Base Titration",
                    params={"c_acid": 0.1, "v_acid": 25.0, "c_base": 0.1},
                    x_label="Base added (mL)",
                    y_label="pH",
                    x_unit="mL",
                )
            if kind == "polar":
                return MathPlotSpec(
                    kind="polar",
                    title="Polar Curve: r = 1 + cos(θ) (Cardioid)",
                    params={"a": 1.0, "b": 1.0},
                    x_label="x",
                    y_label="y",
                )
            if kind == "parametric":
                return MathPlotSpec(
                    kind="parametric",
                    title="Parametric Curve: Lissajous (2:3)",
                    params={"ax": 1.0, "ay": 1.0, "wx": 2.0, "wy": 3.0},
                    x_label="x(t)",
                    y_label="y(t)",
                )
            if kind == "exponential":
                return MathPlotSpec(
                    kind="exponential",
                    title="Exponential Function: y = e^(0.5x)",
                    params={"a": 1.0, "k": 0.5},
                    x_label="x",
                    y_label="y",
                )
            if kind == "logarithmic":
                return MathPlotSpec(
                    kind="logarithmic",
                    title="Logarithmic Function: y = ln(x)",
                    params={"a": 1.0},
                    x_label="x",
                    y_label="y",
                )
            if kind == "polynomial":
                return MathPlotSpec(
                    kind="polynomial",
                    title="Cubic Polynomial: y = x³ − 3x",
                    params={"a3": 1.0, "a2": 0.0, "a1": -3.0, "a0": 0.0},
                    x_label="x",
                    y_label="y",
                )
            if kind == "inequality":
                return MathPlotSpec(
                    kind="inequality",
                    title="Linear Inequality: y ≥ 0.5x + 1",
                    params={"m": 0.5, "b": 1.0},
                    x_label="x",
                    y_label="y",
                )
            if kind == "vectors":
                return MathPlotSpec(
                    kind="vectors",
                    title="2D Vector Addition: R = A + B",
                    params={"ax": 4.0, "ay": 2.0, "bx": 2.0, "by": 4.0},
                    x_label="x",
                    y_label="y",
                )

    l_coeffs = _extract_linear_coeffs(combined)
    if l_coeffs:
        m_val, b_val = l_coeffs
        return MathPlotSpec(
            kind="linear",
            title=f"Linear Graph: y = {m_val:g}x {b_val:+g}",
            params={"m": m_val, "b": b_val},
            x_label="x",
            y_label="y",
        )
    if re.search(r"\bquadratic\s+(?:graph|equation|parabola|function)\b", combined, re.I):
        return MathPlotSpec(
            kind="quadratic",
            title="Quadratic Function: y = x² − 4",
            params={"a": 1.0, "b": 0.0, "c": -4.0},
            x_label="x",
            y_label="y",
        )
    return None


def _compute_dataset(spec: MathPlotSpec) -> dict[str, Any]:
    """Compute exact real points, bounds, annotations, and metadata for a MathPlotSpec."""
    k = spec.kind
    p = spec.params
    curves: list[dict[str, Any]] = []
    markers: list[dict[str, Any]] = []
    bars: list[tuple[float, float, float]] = []
    vectors: list[dict[str, Any]] = []
    notes: list[tuple[str, str]] = []
    eq = spec.equation_label
    domain_range = ""
    disclaimer = "Calculated deterministically."

    if k == "linear":
        m = _finite(p.get("m", 1.0), 1.0)
        b = _finite(p.get("b", 0.0), 0.0)
        pts = [(x, m * x + b) for x in (-6.0, -3.0, 0.0, 3.0, 6.0)]
        curves.append({"points": pts, "color": "sky", "label": f"y = {m:g}x {b:+g}"})
        markers.append({"x": 0.0, "y": b, "color": "ink", "label": f"(0, {b:g})"})
        if abs(m) > 1e-9:
            rx = -b / m
            if -8 <= rx <= 8:
                markers.append({"x": rx, "y": 0.0, "color": "sky", "label": f"({rx:.2g}, 0)"})
        eq = eq or f"y = {m:g}x {b:+g}  ·  slope m = {m:g}"
        domain_range = "Domain: (−∞, ∞) · Range: (−∞, ∞)" if abs(m) > 1e-9 else f"Range: {{{b:g}}}"
        notes = [
            ("Slope (m)", f"Line rises by {m:g} unit(s) for each +1 step in x."),
            ("y-intercept", f"Crosses the y-axis at (0, {b:g})."),
        ]
        if abs(m) > 1e-9:
            notes.append(("x-intercept", f"Zero at x = {-b / m:.3g} where y = 0."))

    elif k == "quadratic":
        a = _finite(p.get("a", 1.0), 1.0) or 1.0
        b = _finite(p.get("b", 0.0), 0.0)
        c = _finite(p.get("c", -4.0), -4.0)
        vx = -b / (2.0 * a) if b else 0.0
        vy = a * vx * vx + b * vx + c
        disc = b * b - 4.0 * a * c
        span = max(4.0, abs(vx) + 3.0, (math.sqrt(abs(disc)) / (2.0 * abs(a))) * 1.4)
        xs = [vx + span * (i / 35.0 - 1.0) for i in range(71)]
        pts = [(x, a * x * x + b * x + c) for x in xs]
        curves.append({"points": pts, "color": "sky", "label": "Parabola"})
        markers.append({"x": vx, "y": vy, "color": "ink", "label": f"V({vx:.2g},{vy:.2g})"})
        if disc >= 0:
            s = math.sqrt(disc)
            for r in sorted({(-b - s) / (2.0 * a), (-b + s) / (2.0 * a)}):
                markers.append({"x": r, "y": 0.0, "color": "sky", "label": f"x={r:.2g}"})
        lead = "" if a == 1 else "−" if a == -1 else f"{a:g}"
        eq = eq or f"y = {lead}x²" + (f" {b:+g}x" if b else "") + (f" {c:+g}" if c else "")
        domain_range = f"Vertex ({vx:.3g}, {vy:.3g}) · Δ = {disc:.3g}"
        notes = [
            ("Vertex", f"Turning point at ({vx:.3g}, {vy:.3g}) via x = −b/(2a)."),
            ("Opening", "Opens upward (minimum)." if a > 0 else "Opens downward (maximum)."),
            ("Discriminant", f"Δ = b² − 4ac = {disc:.3g} → {'2 real roots' if disc > 0 else '1 repeated root' if disc == 0 else 'no real roots'}."),
            ("y-intercept", f"Crosses y-axis at (0, {c:g})."),
        ]

    elif k == "polynomial":
        a3 = _finite(p.get("a3", 1.0), 1.0)
        a2 = _finite(p.get("a2", 0.0), 0.0)
        a1 = _finite(p.get("a1", -3.0), -3.0)
        a0 = _finite(p.get("a0", 0.0), 0.0)
        xs = [-2.6 + 5.2 * i / 70.0 for i in range(71)]
        pts = [(x, ((a3 * x + a2) * x + a1) * x + a0) for x in xs]
        curves.append({"points": pts, "color": "sky", "label": "Cubic"})
        markers.append({"x": 0.0, "y": a0, "color": "ink", "label": f"(0,{a0:g})"})
        eq = eq or f"y = {a3:g}x³ {a2:+g}x² {a1:+g}x {a0:+g}"
        domain_range = "Domain: (−∞, ∞) · Degree 3"
        notes = [
            ("End behavior", "Opposite ends diverge to ±∞ for odd degree."),
            ("Turning points", "Up to 2 local extrema where dy/dx = 0."),
            ("y-intercept", f"Crosses y-axis at (0, {a0:g})."),
        ]

    elif k == "exponential":
        a = _finite(p.get("a", 1.0), 1.0)
        r = _finite(p.get("k", 0.5), 0.5)
        xs = [-4.0 + 8.0 * i / 60.0 for i in range(61)]
        pts = [(x, a * math.exp(r * x)) for x in xs]
        curves.append({"points": pts, "color": "sky", "label": "exp"})
        markers.append({"x": 0.0, "y": a, "color": "ink", "label": f"(0,{a:g})"})
        eq = eq or f"y = {a:g} · e^({r:g}x)"
        domain_range = "Domain: (−∞, ∞) · Range: (0, ∞)"
        notes = [
            ("Horizontal asymptote", "Approaches y = 0 without touching it."),
            ("Initial value", f"At x = 0, y = {a:g}."),
            ("Growth rate", "Exponential growth (r > 0)." if r > 0 else "Exponential decay (r < 0)."),
        ]

    elif k == "logarithmic":
        a = _finite(p.get("a", 1.0), 1.0)
        xs = [0.08 + 9.92 * i / 60.0 for i in range(61)]
        pts = [(x, a * math.log(x)) for x in xs]
        curves.append({"points": pts, "color": "sky", "label": "ln(x)"})
        markers.append({"x": 1.0, "y": 0.0, "color": "ink", "label": "(1,0)"})
        markers.append({"x": math.e, "y": a, "color": "sky", "label": f"(e,{a:g})"})
        eq = eq or f"y = {a:g} · ln(x)"
        domain_range = "Domain: (0, ∞) · Range: (−∞, ∞)"
        notes = [
            ("Vertical asymptote", "Undefined at x ≤ 0; dives to −∞ near x = 0⁺."),
            ("Key point", "Passes through (1, 0) because ln(1) = 0."),
            ("Inverse", "Mirror reflection of y = e^x across y = x."),
        ]

    elif k == "trigonometric":
        fn = spec.trig_fn
        amp = _finite(p.get("amp", 1.0), 1.0)
        freq = _finite(p.get("freq", 1.0), 1.0) or 1.0
        if fn == "tan":
            xs1 = [-1.3 + 2.6 * i / 28.0 for i in range(29)]
            xs2 = [math.pi - 1.3 + 2.6 * i / 28.0 for i in range(29)]
            curves.append({"points": [(x, max(-5.0, min(5.0, amp * math.tan(freq * x)))) for x in xs1], "color": "sky", "label": "tan"})
            curves.append({"points": [(x, max(-5.0, min(5.0, amp * math.tan(freq * x)))) for x in xs2], "color": "sky", "label": "tan"})
            eq = eq or f"y = {amp:g}·tan({freq:g}x)"
            domain_range = "Asymptotes at x = ±π/2, ±3π/2"
            notes = [
                ("Period", f"Repeats every π/{abs(freq):g} ≈ {math.pi / abs(freq):.2f} rad."),
                ("Asymptotes", "Vertical breaks where cos(x) = 0."),
                ("Zeros", "Crosses y = 0 at integer multiples of π."),
            ]
        else:
            f = math.cos if fn == "cos" else math.sin
            xs = [-2.0 * math.pi + 4.0 * math.pi * i / 80.0 for i in range(81)]
            pts = [(x, amp * f(freq * x)) for x in xs]
            curves.append({"points": pts, "color": "sky", "label": fn})
            markers.append({"x": 0.0, "y": amp * f(0.0), "color": "ink", "label": f"(0,{amp * f(0.0):g})"})
            eq = eq or f"y = {amp:g}·{fn}({freq:g}x)"
            domain_range = f"Period: 2π/{abs(freq):g} · Range: [{-abs(amp):g}, {abs(amp):g}]"
            notes = [
                ("Amplitude", f"Peak height from midline is {abs(amp):g}."),
                ("Period", f"One full cycle spans {2 * math.pi / abs(freq):.2f} radians (2π)."),
                ("Starting value", f"At x = 0, {fn}(0) = {f(0.0):g}."),
            ]

    elif k == "parametric":
        ax = _finite(p.get("ax", 1.0), 1.0)
        ay = _finite(p.get("ay", 1.0), 1.0)
        wx = _finite(p.get("wx", 2.0), 2.0)
        wy = _finite(p.get("wy", 3.0), 3.0)
        pts = [(ax * math.sin(wx * t), ay * math.sin(wy * t)) for t in (2 * math.pi * i / 120.0 for i in range(121))]
        curves.append({"points": pts, "color": "sky", "label": "Lissajous"})
        markers.append({"x": 0.0, "y": 0.0, "color": "ink", "label": "t=0"})
        eq = eq or f"x(t) = {ax:g}sin({wx:g}t),  y(t) = {ay:g}sin({wy:g}t)"
        domain_range = "t ∈ [0, 2π]"
        notes = [
            ("Parameter t", "Traces (x(t), y(t)) simultaneously as t runs from 0 to 2π."),
            ("Frequency ratio", f"{wx:g}:{wy:g} ratio sets the number of loops."),
            ("Closed curve", "Returns to origin because ωx/ωy is rational."),
        ]

    elif k == "polar":
        a = _finite(p.get("a", 1.0), 1.0)
        b = _finite(p.get("b", 1.0), 1.0)
        pts = [
            ((a + b * math.cos(th)) * math.cos(th), (a + b * math.cos(th)) * math.sin(th))
            for th in (2 * math.pi * i / 96.0 for i in range(97))
        ]
        curves.append({"points": pts, "color": "sky", "label": "Polar"})
        markers.append({"x": a + b, "y": 0.0, "color": "ink", "label": f"r={a + b:g}"})
        eq = eq or f"r(θ) = {a:g} + {b:g}cos(θ)"
        domain_range = f"Max r = {a + b:g} at θ = 0"
        notes = [
            ("Polar form", "Each point plots distance r from origin at angle θ."),
            ("Cusp", "Touches origin at θ = π when a = b."),
            ("Symmetry", "Symmetric across the polar axis (x-axis)."),
        ]

    elif k == "inequality":
        m = _finite(p.get("m", 0.5), 0.5)
        b = _finite(p.get("b", 1.0), 1.0)
        line = [(x, m * x + b) for x in (-6.0, 6.0)]
        curves.append({"points": line, "color": "ink", "label": "boundary"})
        # Visual hatching inside the solution region y >= mx + b
        for hx in (-4.5, -3.0, -1.5, 0.0, 1.5, 3.0, 4.5):
            y0 = m * hx + b
            curves.append({"points": [(hx, y0 + 0.15), (hx, y0 + 3.0)], "color": "sky", "dashed": True, "label": ""})
        eq = eq or f"y ≥ {m:g}x {b:+g}"
        domain_range = "Solid line = boundary included (≥)"
        notes = [
            ("Boundary line", f"Draw y = {m:g}x {b:+g} solid for ≥ or ≤."),
            ("Test point", "Check (0, 0): 0 ≥ 1 is false → shade above line."),
            ("Solution region", "Every point in the dashed upper half-plane satisfies y ≥ mx + b."),
        ]

    elif k == "vectors":
        ax, ay = _finite(p.get("ax", 4.0), 4.0), _finite(p.get("ay", 2.0), 2.0)
        bx, by = _finite(p.get("bx", 2.0), 2.0), _finite(p.get("by", 4.0), 4.0)
        rx, ry = ax + bx, ay + by
        vectors = [
            {"from": (0.0, 0.0), "to": (ax, ay), "color": "ink", "label": f"A({ax:g},{ay:g})"},
            {"from": (ax, ay), "to": (rx, ry), "color": "grey", "label": f"B({bx:g},{by:g})"},
            {"from": (0.0, 0.0), "to": (rx, ry), "color": "sky", "label": f"R({rx:g},{ry:g})"},
        ]
        mag = math.hypot(rx, ry)
        ang = math.degrees(math.atan2(ry, rx))
        eq = eq or f"R = A + B = ({rx:g}, {ry:g})  ·  |R| = {mag:.2f}"
        domain_range = f"Direction θ = {ang:.1f}° from +x axis"
        notes = [
            ("Vector A", f"Components ({ax:g}, {ay:g}), |A| = {math.hypot(ax, ay):.2f}."),
            ("Tip-to-tail B", f"Place tail of B({bx:g}, {by:g}) at tip of A."),
            ("Resultant R", f"R = ({rx:g}, {ry:g}), |R| = {mag:.2f} at {ang:.1f}°."),
        ]

    elif k == "normal_distribution":
        mu = _finite(p.get("mu", 0.0), 0.0)
        sigma = max(0.1, abs(_finite(p.get("sigma", 1.0), 1.0)))
        xs = [mu - 4 * sigma + 8 * sigma * i / 72.0 for i in range(73)]
        pts = [(x, (1.0 / (sigma * math.sqrt(2 * math.pi))) * math.exp(-0.5 * ((x - mu) / sigma) ** 2)) for x in xs]
        curves.append({"points": pts, "color": "sky", "label": "PDF"})
        for k_sd in (-1, 1):
            vx = mu + k_sd * sigma
            vy = (1.0 / (sigma * math.sqrt(2 * math.pi))) * math.exp(-0.5)
            curves.append({"points": [(vx, 0.0), (vx, vy)], "color": "grey", "dashed": True, "label": ""})
        markers.append({"x": mu, "y": 1.0 / (sigma * math.sqrt(2 * math.pi)), "color": "ink", "label": f"μ={mu:g}"})
        eq = eq or f"f(x) = (1/σ√2π) · e^(−(x−μ)² / 2σ²)"
        domain_range = "68% in μ±1σ · 95% in μ±2σ · 99.7% in μ±3σ"
        notes = [
            ("Mean (μ)", f"Symmetric center and peak at μ = {mu:g}."),
            ("Spread (σ)", f"About 68% of values lie within μ ± {sigma:g}."),
            ("Total area", "Area under the entire curve equals 1.0 (100%)."),
        ]

    elif k == "histogram":
        vals = sorted(_finite(v) for v in (spec.values or [12, 15, 19, 22, 24, 25, 27, 29, 31, 35, 39]))
        lo, hi = min(vals), max(vals)
        n_bins = 5
        step = max(1.0, (hi - lo) / n_bins)
        for i in range(n_bins):
            b0 = lo + i * step
            b1 = b0 + step
            cnt = sum(1 for v in vals if (b0 <= v < b1) or (i == n_bins - 1 and v == b1))
            bars.append((b0, b1, float(cnt)))
        eq = eq or f"n = {len(vals)} values · {n_bins} equal-width bins"
        domain_range = f"Range: [{lo:g}, {hi:g}]"
        notes = [
            ("Bins", "Adjacent bars touch — data is continuous/grouped."),
            ("Height", "Bar height shows frequency count inside each bin."),
            ("Mode bin", "Tallest bar holds the most observations."),
        ]

    elif k == "scatter_regression":
        data = spec.series or [(1, 2.2), (2, 3.8), (3, 5.1), (4, 6.4), (5, 7.6), (6, 9.2)]
        n = len(data)
        mx = sum(x for x, _ in data) / n
        my = sum(y for _, y in data) / n
        sxx = sum((x - mx) ** 2 for x, _ in data) or 1.0
        sxy = sum((x - mx) * (y - my) for x, y in data)
        slope = sxy / sxx
        intercept = my - slope * mx
        sst = sum((y - my) ** 2 for _, y in data) or 1.0
        sse = sum((y - (slope * x + intercept)) ** 2 for x, y in data)
        r2 = max(0.0, 1.0 - sse / sst)
        x_lo, x_hi = min(x for x, _ in data), max(x for x, _ in data)
        curves.append({"points": [(x_lo, slope * x_lo + intercept), (x_hi, slope * x_hi + intercept)], "color": "sky", "label": "OLS"})
        for x, y in data:
            markers.append({"x": x, "y": y, "color": "ink", "label": ""})
        eq = eq or f"ŷ = {slope:.2f}x {intercept:+.2f}  ·  R² = {r2:.3f}"
        domain_range = f"n = {n} sample points · Illustrative"
        disclaimer = "Illustrative sample dataset; OLS line calculated exactly."
        notes = [
            ("Scatter points", "Each dot is one observed (x, y) pair."),
            ("Best-fit line", f"Minimizes squared errors: ŷ = {slope:.2f}x {intercept:+.2f}."),
            ("R² fit", f"Explains {r2 * 100:.1f}% of variance in y."),
        ]

    elif k == "box_plot":
        vals = sorted(_finite(v) for v in (spec.values or [14, 18, 22, 25, 28, 30, 34, 38, 44]))
        n = len(vals)
        lo, hi = vals[0], vals[-1]
        q2 = median(vals)
        q1 = median(vals[: n // 2])
        q3 = median(vals[(n + 1) // 2 :])
        curves.append({"points": [(lo, 1.0), (q1, 1.0)], "color": "ink", "label": ""})
        curves.append({"points": [(q3, 1.0), (hi, 1.0)], "color": "ink", "label": ""})
        curves.append({"points": [(q1, 0.65), (q3, 0.65), (q3, 1.35), (q1, 1.35), (q1, 0.65)], "color": "sky", "label": "IQR"})
        curves.append({"points": [(q2, 0.65), (q2, 1.35)], "color": "ink", "label": "Q2"})
        curves.append({"points": [(lo, 0.8), (lo, 1.2)], "color": "ink", "label": ""})
        curves.append({"points": [(hi, 0.8), (hi, 1.2)], "color": "ink", "label": ""})
        markers.append({"x": q1, "y": 1.35, "color": "sky", "label": f"Q1={q1:g}"})
        markers.append({"x": q2, "y": 1.35, "color": "ink", "label": f"Med={q2:g}"})
        markers.append({"x": q3, "y": 1.35, "color": "sky", "label": f"Q3={q3:g}"})
        eq = eq or f"Min={lo:g} · Q1={q1:g} · Med={q2:g} · Q3={q3:g} · Max={hi:g}"
        domain_range = f"IQR = Q3 − Q1 = {q3 - q1:g}"
        notes = [
            ("Median (Q2)", f"Middle value splits data in half at {q2:g}."),
            ("Box (IQR)", f"Middle 50% spans Q1={q1:g} to Q3={q3:g} (IQR={q3 - q1:g})."),
            ("Whiskers", f"Show spread from min {lo:g} to max {hi:g}."),
        ]

    elif k == "supply_demand":
        d_int = _finite(p.get("d_int", 100.0), 100.0)
        d_sl = max(0.1, abs(_finite(p.get("d_slope", 1.0), 1.0)))
        s_int = _finite(p.get("s_int", 10.0), 10.0)
        s_sl = max(0.1, abs(_finite(p.get("s_slope", 0.8), 0.8)))
        q_eq = (d_int - s_int) / (d_sl + s_sl)
        p_eq = d_int - d_sl * q_eq
        q_max = max(20.0, d_int / d_sl)
        curves.append({"points": [(0.0, d_int), (q_max, max(0.0, d_int - d_sl * q_max))], "color": "sky", "label": "Demand (D)"})
        curves.append({"points": [(0.0, s_int), (q_max, s_int + s_sl * q_max)], "color": "ink", "label": "Supply (S)"})
        curves.append({"points": [(q_eq, 0.0), (q_eq, p_eq)], "color": "grey", "dashed": True, "label": ""})
        curves.append({"points": [(0.0, p_eq), (q_eq, p_eq)], "color": "grey", "dashed": True, "label": ""})
        markers.append({"x": q_eq, "y": p_eq, "color": "sky", "label": f"E({q_eq:.0f},{p_eq:.0f})"})
        eq = eq or f"Equilibrium: Q* = {q_eq:.1f}, P* = {p_eq:.1f}"
        domain_range = "Linear market model"
        disclaimer = "Illustrative values calculated deterministically."
        notes = [
            ("Demand (D)", "Downward sloping: lower price raises quantity demanded."),
            ("Supply (S)", "Upward sloping: higher price raises quantity supplied."),
            ("Equilibrium (E)", f"D = S at Q* = {q_eq:.1f}, P* = {p_eq:.1f} (no shortage/surplus)."),
        ]

    elif k == "break_even":
        fc = max(1.0, _finite(p.get("fixed", 4000.0), 4000.0))
        vc = max(0.0, _finite(p.get("var", 20.0), 20.0))
        price = max(vc + 1.0, _finite(p.get("price", 60.0), 60.0))
        q_be = fc / (price - vc)
        rev_be = price * q_be
        q_max = q_be * 1.8
        curves.append({"points": [(0.0, 0.0), (q_max, price * q_max)], "color": "sky", "label": "Revenue"})
        curves.append({"points": [(0.0, fc), (q_max, fc + vc * q_max)], "color": "ink", "label": "Total Cost"})
        curves.append({"points": [(0.0, fc), (q_max, fc)], "color": "grey", "dashed": True, "label": "Fixed Cost"})
        markers.append({"x": q_be, "y": rev_be, "color": "sky", "label": f"BE({q_be:.0f})"})
        eq = eq or f"Q_BE = FC / (P − VC) = {q_be:.0f} units · {rev_be:,.0f}"
        domain_range = f"Profit above {q_be:.0f} units · Hypothetical"
        disclaimer = "Illustrative business model calculated exactly."
        notes = [
            ("Fixed Cost", f"Constant cost line at {fc:,.0f} regardless of output."),
            ("Total Cost vs Revenue", "Profit zone starts where Revenue exceeds Total Cost."),
            ("Break-even point", f"Exact crossing at {q_be:.0f} units ({rev_be:,.0f})."),
        ]

    elif k == "projectile":
        v0 = max(1.0, _finite(p.get("v0", 25.0), 25.0))
        deg = min(85.0, max(5.0, _finite(p.get("angle_deg", 45.0), 45.0)))
        g = max(0.5, _finite(p.get("g", 9.81), 9.81))
        th = math.radians(deg)
        vx0, vy0 = v0 * math.cos(th), v0 * math.sin(th)
        t_flight = 2.0 * vy0 / g
        r_max = vx0 * t_flight
        h_max = (vy0 ** 2) / (2.0 * g)
        ts = [t_flight * i / 50.0 for i in range(51)]
        pts = [(vx0 * t, max(0.0, vy0 * t - 0.5 * g * t * t)) for t in ts]
        curves.append({"points": pts, "color": "sky", "label": "Trajectory"})
        markers.append({"x": r_max / 2.0, "y": h_max, "color": "ink", "label": f"H={h_max:.1f}m"})
        markers.append({"x": r_max, "y": 0.0, "color": "sky", "label": f"R={r_max:.1f}m"})
        eq = eq or f"v₀={v0:g} m/s, θ={deg:g}° → H={h_max:.1f}m, R={r_max:.1f}m"
        domain_range = f"Flight time T = {t_flight:.2f}s (no air drag)"
        notes = [
            ("Launch velocity", f"vx = {vx0:.1f} m/s constant, vy = {vy0:.1f} m/s initially."),
            ("Peak height (H)", f"At vy = 0, H = v₀²sin²θ / (2g) = {h_max:.1f} m."),
            ("Range (R)", f"Returns to ground at R = {r_max:.1f} m after {t_flight:.2f} s."),
        ]

    elif k == "wave":
        amp = max(0.1, _finite(p.get("amp", 2.0), 2.0))
        wl = max(0.5, _finite(p.get("wavelength", 4.0), 4.0))
        freq = max(0.1, _finite(p.get("freq", 2.0), 2.0))
        xs = [2.5 * wl * i / 80.0 for i in range(81)]
        pts = [(x, amp * math.sin(2.0 * math.pi * x / wl)) for x in xs]
        curves.append({"points": pts, "color": "sky", "label": "Wave"})
        curves.append({"points": [(0.25 * wl, amp), (1.25 * wl, amp)], "color": "ink", "dashed": True, "label": "λ"})
        markers.append({"x": 0.25 * wl, "y": amp, "color": "ink", "label": "Crest"})
        markers.append({"x": 0.75 * wl, "y": -amp, "color": "sky", "label": "Trough"})
        eq = eq or f"v = f·λ = {freq:g} × {wl:g} = {freq * wl:g} m/s"
        domain_range = f"A = {amp:g} m · λ = {wl:g} m"
        notes = [
            ("Amplitude (A)", f"Maximum displacement from equilibrium is {amp:g} m."),
            ("Wavelength (λ)", f"Distance crest-to-crest equals {wl:g} m."),
            ("Wave speed", f"v = f × λ = {freq * wl:g} m/s."),
        ]

    elif k == "compound_interest":
        principal = max(1.0, _finite(p.get("principal", 10000.0), 10000.0))
        rate = max(0.0, min(100.0, _finite(p.get("rate", 10.0), 10.0)))
        years = max(1, min(30, int(round(_finite(p.get("years", 12.0), 12.0)))))
        comp = [(float(t), principal * ((1.0 + rate / 100.0) ** t)) for t in range(years + 1)]
        simp = [(float(t), principal * (1.0 + (rate / 100.0) * t)) for t in range(years + 1)]
        curves.append({"points": comp, "color": "sky", "label": "Compound"})
        curves.append({"points": simp, "color": "grey", "dashed": True, "label": "Simple"})
        markers.append({"x": 0.0, "y": principal, "color": "ink", "label": f"P={principal:,.0f}"})
        markers.append({"x": float(years), "y": comp[-1][1], "color": "sky", "label": f"{comp[-1][1]:,.0f}"})
        eq = eq or f"A = {principal:,.0f}×(1+{rate:g}%)^{years} = {comp[-1][1]:,.0f}"
        domain_range = f"Gain over simple: {comp[-1][1] - simp[-1][1]:,.0f} · Hypothetical"
        disclaimer = "Hypothetical compound vs simple interest illustration."
        notes = [
            ("Principal (P)", f"Starts at {principal:,.0f} with {rate:g}% annual rate."),
            ("Simple vs Compound", "Dashed line grows linearly; compound earns interest on interest."),
            ("Ending value", f"Reaches {comp[-1][1]:,.0f} after {years} years."),
        ]

    elif k == "titration":
        ca = max(0.01, _finite(p.get("c_acid", 0.1), 0.1))
        va = max(1.0, _finite(p.get("v_acid", 25.0), 25.0))
        cb = max(0.01, _finite(p.get("c_base", 0.1), 0.1))
        veq = (ca * va) / cb
        pts = []
        for i in range(51):
            vb = veq * 2.0 * i / 50.0
            n_h = ca * va - cb * vb
            vt = va + vb
            if abs(n_h) < 1e-6:
                ph = 7.0
            elif n_h > 0:
                ph = -math.log10(max(1e-14, n_h / vt))
            else:
                poh = -math.log10(max(1e-14, (-n_h) / vt))
                ph = 14.0 - poh
            pts.append((vb, max(0.0, min(14.0, ph))))
        curves.append({"points": pts, "color": "sky", "label": "pH"})
        curves.append({"points": [(veq, 0.0), (veq, 14.0)], "color": "grey", "dashed": True, "label": ""})
        markers.append({"x": veq, "y": 7.0, "color": "ink", "label": f"Eq({veq:.0f},7)"})
        eq = eq or f"Strong acid/base · Eq. pt at {veq:.1f} mL (pH = 7.0)"
        domain_range = f"C_a={ca:g}M, V_a={va:g}mL, C_b={cb:g}M"
        notes = [
            ("Initial buffer region", "Starts strongly acidic with slow pH rise."),
            ("Equivalence point", f"Steep vertical jump through pH 7.0 at {veq:.1f} mL."),
            ("Excess base plateau", "Levels off in the basic region above pH 12."),
        ]

    return {
        "curves": curves,
        "markers": markers,
        "bars": bars,
        "vectors": vectors,
        "notes": notes,
        "equation": eq,
        "domain_range": domain_range,
        "disclaimer": disclaimer,
    }


def compile_math_plot(plan, command, spec: MathPlotSpec) -> dict[str, Any]:
    """Compile a MathPlotSpec into accurate Fabric.js Command primitives on the 1600x1000 board."""
    data = _compute_dataset(spec)
    all_x: list[float] = [0.0]
    all_y: list[float] = [0.0]
    for cv in data["curves"]:
        for x, y in cv["points"]:
            all_x.append(x)
            all_y.append(y)
    for m in data["markers"]:
        all_x.append(m["x"])
        all_y.append(m["y"])
    for b0, b1, cnt in data["bars"]:
        all_x.extend((b0, b1))
        all_y.append(cnt)
    for vec in data["vectors"]:
        all_x.extend((vec["from"][0], vec["to"][0]))
        all_y.extend((vec["from"][1], vec["to"][1]))

    def _extent(vals: list[float], pad_frac: float = 0.14) -> tuple[float, float]:
        lo, hi = min(vals), max(vals)
        span = hi - lo
        if span < 1e-6:
            lo -= 1.0
            hi += 1.0
            span = 2.0
        return lo - span * pad_frac, hi + span * pad_frac

    left, right = _extent(all_x, 0.08 if data["bars"] else 0.12)
    bottom, top = _extent(all_y, 0.14)

    plot_x0, plot_x1 = 96.0, 845.0
    plot_y0, plot_y1 = 152.0, 775.0
    px = lambda xv: plot_x0 + (plot_x1 - plot_x0) * (xv - left) / (right - left)
    py = lambda yv: plot_y1 - (plot_y1 - plot_y0) * (yv - bottom) / (top - bottom)

    plan.diagram = f"math_{spec.kind}"
    n_segs = max(1, len(plan.segments))
    stages: list[list[Any]] = [[] for _ in range(n_segs)]
    counter = 0

    def put(step: int, op: str, x: float, y: float, w: float, h: float, text="", color="ink", note="", points=None, marked=False):
        nonlocal counter
        counter += 1
        x = max(0.0, min(1599.0, float(x)))
        y = max(0.0, min(999.0, float(y)))
        w = max(1.0, min(1600.0 - x, float(w)))
        h = max(1.0, min(1000.0 - y, float(h)))
        stages[min(max(step, 1), n_segs) - 1].append(command(
            id=f"m{counter}", op="add_" + op, x=x, y=y, w=w, h=h, text=str(text)[:500],
            color=color, note=str(note)[:200], points=points or [], marked=marked,
        ))

    def stroke(step: int, xy: list[tuple[float, float]], arrow=False, color="sky", note=""):
        if len(xy) < 2:
            return
        clamped = [(max(2.0, min(1598.0, a)), max(2.0, min(998.0, b))) for a, b in xy]
        xs, ys = zip(*clamped)
        x, y = min(xs), min(ys)
        w, h = max(1.0, max(xs) - x), max(1.0, max(ys) - y)
        put(
            step, "arrow" if arrow else "path", x, y, w, h, color=color, note=note,
            points=[[max(0.0, min(1.0, (a - x) / w)), max(0.0, min(1.0, (b - y) / h))] for a, b in clamped],
        )

    # Title banner
    put(1, "text", 64, 34, 800, 62, (spec.title or plan.lesson_title)[:64], "ink", data["equation"])

    # Faint frame + 4x4 grid lines (stays strictly inside leftZone x < 870)
    put(1, "rectangle", plot_x0 - 8, plot_y0 - 8, (plot_x1 - plot_x0) + 16, (plot_y1 - plot_y0) + 16, color="grey", note="Coordinate plot area")
    for gi in range(1, 4):
        gx = plot_x0 + (plot_x1 - plot_x0) * gi / 4.0
        gy = plot_y0 + (plot_y1 - plot_y0) * gi / 4.0
        stroke(1, [(gx, plot_y0), (gx, plot_y1)], False, "grey")
        stroke(1, [(plot_x0, gy), (plot_x1, gy)], False, "grey")

    # Axes through (0, 0) if inside range, otherwise frame edge
    y_axis_y = max(plot_y0, min(plot_y1, py(0.0)))
    x_axis_x = max(plot_x0, min(plot_x1, px(0.0)))
    stroke(1, [(plot_x0, y_axis_y), (plot_x1 + 10, y_axis_y)], True, "ink", spec.x_label)
    stroke(1, [(x_axis_x, plot_y1), (x_axis_x, plot_y0 - 10)], True, "ink", spec.y_label)
    put(1, "text", plot_x1 - 120, y_axis_y + 8, 125, 44, spec.x_label[:16], "grey")
    put(1, "text", min(plot_x1 - 140, x_axis_x + 12), plot_y0 - 46, 150, 44, spec.y_label[:16], "grey")

    # Curves (skip excess decorative dashed lines if budget tight)
    for idx, cv in enumerate(data["curves"]):
        if len(cv["points"]) < 2:
            continue
        # Subsample large curves to stay compact & smooth
        pts = cv["points"]
        if len(pts) > 55:
            pts = [pts[round(i * (len(pts) - 1) / 54)] for i in range(55)]
        stroke(min(n_segs, 1 if idx == 0 else 2), [(px(x), py(y)) for x, y in pts], False, cv["color"], cv.get("label") or data["equation"])

    # Histogram bars
    for b0, b1, cnt in data["bars"]:
        bx0, bx1 = px(b0), px(b1)
        by0, by1 = py(cnt), py(0.0)
        put(1, "rectangle", bx0 + 2, min(by0, by1), max(4.0, bx1 - bx0 - 4), max(2.0, abs(by1 - by0)), color="sky", note=f"[{b0:.1f}, {b1:.1f}): {int(cnt)}")

    # Vector arrows
    for idx, vec in enumerate(data["vectors"]):
        stroke(
            min(n_segs, idx + 1),
            [(px(vec["from"][0]), py(vec["from"][1])), (px(vec["to"][0]), py(vec["to"][1]))],
            True,
            vec["color"],
            vec["label"],
        )
        if vec["label"]:
            mx_v = (px(vec["from"][0]) + px(vec["to"][0])) / 2.0
            my_v = (py(vec["from"][1]) + py(vec["to"][1])) / 2.0
            put(min(n_segs, idx + 1), "text", min(715, max(98, mx_v + 8)), max(154, min(725, my_v - 32)), 145, 42, vec["label"], vec["color"], vec["label"])

    # Markers (capped to keep strictly inside 48-command budget)
    placed=[]
    for m_idx, m in enumerate(data["markers"][:10]):
        cx, cy = px(m["x"]), py(m["y"])
        put(min(n_segs, 2 if m_idx == 0 else 3), "circle", cx - 9, cy - 9, 18, 18, color=m["color"], note=m["label"] or f"({m['x']:.2g}, {m['y']:.2g})")
        if m["label"] and len(data["markers"]) <= 4:
            lx = max(plot_x0 + 4, min(plot_x1 - 140, cx + 12))
            candidates = [cy-60,cy+14,cy-110,cy+64]
            ly = next((v for v in candidates if plot_y0+4<=v<=plot_y1-44 and
                not (v-4<=y_axis_y<=v+46) and not any(abs(x-lx)<140 and abs(y-v)<46 for x,y in placed)),None)
            if ly is None:continue  # the exact value remains on the clickable marker
            placed.append((lx,ly))
            put(min(n_segs, 2 if m_idx == 0 else 3), "text", lx, ly, 138, 42, m["label"][:18], m["color"], m["label"])

    # Equation + domain/range summary strip below plot
    if data["equation"]:
        put(1, "equation", 64, 822, 795, 68, data["equation"][:110], "ink", data["equation"])
    footer = f"{data['domain_range']} · {data['disclaimer']}" if data["domain_range"] else data["disclaimer"]
    put(1, "text", 64, 896, 800, 92, footer[:120], "grey", footer[:180])

    # Right explanation rail (mobile-safe w=515!)
    notes = data["notes"][:5]
    for i, (heading, detail) in enumerate(notes):
        step = min(n_segs, max(1, round(1 + i * (n_segs - 1) / max(1, len(notes) - 1))))
        # Prefer an actual mention over uniform spreading, keeping the
        # cue on its spoken segment when the teaching language matches.
        key = heading.casefold().strip()
        if len(key) >= 4:
            step = next((j for j, seg in enumerate(plan.segments, 1)
                         if key in getattr(seg, "narration", "").casefold()), step)
        ry = 128 + i * min(162, 680 / max(1, len(notes) - 1))
        put(step, "text", 948, ry, 62, 56, str(i + 1), "sky", detail, marked=True)
        put(step, "text", 1025, ry, 515, 58, heading[:42], "ink", detail)
        put(step, "text", 1025, ry + 56, 505, 96, detail[:68] + ("…" if len(detail) > 68 else ""), "grey", detail)

    # Hard cap to stay within 48/24 limits even for 1-segment follow-ups.
    max_total = min(48, 24 * n_segs)
    while sum(len(s) for s in stages) > max_total:
        longest = max(range(len(stages)), key=lambda i: len(stages[i]))
        if not stages[longest]:
            break
        stages[longest].pop()
    for idx in range(len(stages) - 1):
        while len(stages[idx]) > 24:
            stages[idx + 1].insert(0, stages[idx].pop())
    for idx in range(len(stages) - 1, 0, -1):
        while len(stages[idx]) > 24:
            stages[idx - 1].append(stages[idx].pop(0))
    for seg, actions in zip(plan.segments, stages):
        seg.actions = actions

    return data

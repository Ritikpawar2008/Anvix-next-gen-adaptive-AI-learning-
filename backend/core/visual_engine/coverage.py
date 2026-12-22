"""Honest subject-wise coverage registry for ANVIX Universal Visual Engine."""
from __future__ import annotations

from typing import Any

COVERAGE_REGISTRY: list[dict[str, str]] = [
    # Mathematics
    {"subject": "Mathematics", "concept": "Linear & quadratic graphs", "engine": "math_plot + interactive", "status": "verified"},
    {"subject": "Mathematics", "concept": "Polynomial, exponential & logarithmic graphs", "engine": "math_plot", "status": "tested"},
    {"subject": "Mathematics", "concept": "Trigonometric graphs (sin, cos, tan)", "engine": "math_plot + interactive", "status": "tested"},
    {"subject": "Mathematics", "concept": "Parametric (Lissajous) & polar (cardioid) plots", "engine": "math_plot", "status": "tested"},
    {"subject": "Mathematics", "concept": "Inequality half-planes & 2D vectors", "engine": "math_plot", "status": "tested"},
    {"subject": "Mathematics", "concept": "Normal distribution, histogram, box plot, scatter regression", "engine": "math_plot", "status": "tested"},
    {"subject": "Mathematics", "concept": "Circle geometry & probability tree", "engine": "svg_template", "status": "implemented"},
    {"subject": "Mathematics", "concept": "3D geometry (cube, sphere, cylinder, cone, prism, pyramid)", "engine": "model_3d", "status": "implemented"},
    {"subject": "Mathematics", "concept": "Differential equations, matrices & complex planes", "engine": "structured_fallback", "status": "not_implemented"},
    # Physics
    {"subject": "Physics", "concept": "DC electric circuit & Ohm's law", "engine": "svg_template + interactive", "status": "verified"},
    {"subject": "Physics", "concept": "Projectile motion trajectory", "engine": "math_plot + interactive", "status": "tested"},
    {"subject": "Physics", "concept": "Wave propagation (A, f, lambda)", "engine": "math_plot + interactive", "status": "tested"},
    {"subject": "Physics", "concept": "Free-body diagram (inclined plane)", "engine": "svg_template", "status": "implemented"},
    {"subject": "Physics", "concept": "Ray optics (convex lens)", "engine": "svg_template", "status": "implemented"},
    {"subject": "Physics", "concept": "Thermodynamics, nuclear, relativity", "engine": "web_reference", "status": "requires_external_ref"},
    # Chemistry
    {"subject": "Chemistry", "concept": "Atomic structure (Bohr shells)", "engine": "svg_template + model_3d", "status": "implemented"},
    {"subject": "Chemistry", "concept": "Covalent bonding schematic", "engine": "fabric_diagram", "status": "tested"},
    {"subject": "Chemistry", "concept": "3D molecular geometry (H2O bent, CH4 tetrahedral)", "engine": "model_3d", "status": "implemented"},
    {"subject": "Chemistry", "concept": "Galvanic electrochemical cell", "engine": "svg_template", "status": "implemented"},
    {"subject": "Chemistry", "concept": "Strong acid-base titration curve", "engine": "math_plot", "status": "tested"},
    {"subject": "Chemistry", "concept": "Organic mechanisms & VSEPR library expansion", "engine": "web_reference", "status": "requires_external_ref"},
    # Biology & Medical Education
    {"subject": "Biology", "concept": "Human heart & double circulation", "engine": "svg_template", "status": "verified"},
    {"subject": "Biology", "concept": "Human brain lobes", "engine": "svg_template", "status": "verified"},
    {"subject": "Biology", "concept": "Human digestive system", "engine": "svg_template + web_reference", "status": "implemented"},
    {"subject": "Biology", "concept": "Human respiratory system (lungs)", "engine": "svg_template", "status": "tested"},
    {"subject": "Biology", "concept": "DNA double helix (2D + 3D)", "engine": "svg_template + model_3d", "status": "tested"},
    {"subject": "Biology", "concept": "Animal & plant cell structures", "engine": "svg_template", "status": "implemented"},
    {"subject": "Biology / Medical", "concept": "Kidney, eye, ear, skeletal/muscular, clinical workflows", "engine": "web_reference", "status": "requires_external_ref"},
    # Computer Science & IT
    {"subject": "Computer Science", "concept": "CPU architecture (CU, ALU, Registers, Cache, Bus)", "engine": "svg_template", "status": "verified"},
    {"subject": "Computer Science", "concept": "Browser rendering pipeline", "engine": "svg_template", "status": "verified"},
    {"subject": "Computer Science", "concept": "Database engine architecture", "engine": "svg_template", "status": "verified"},
    {"subject": "Computer Science", "concept": "Process memory (stack & heap)", "engine": "svg_template", "status": "tested"},
    {"subject": "Computer Science", "concept": "Artificial neural networks (2D + 3D)", "engine": "svg_template + model_3d", "status": "verified"},
    {"subject": "Computer Science", "concept": "Database ER diagram", "engine": "svg_template", "status": "implemented"},
    {"subject": "Computer Science", "concept": "APIs, networking, OS scheduling, sorting/trees/graphs", "engine": "fabric_diagram", "status": "partial"},
    # Engineering
    {"subject": "Engineering", "concept": "Hydroelectric power plant (all 9 parts)", "engine": "svg_template", "status": "verified"},
    {"subject": "Engineering", "concept": "Four-stroke internal combustion engine", "engine": "svg_template + web_reference", "status": "implemented"},
    {"subject": "Engineering", "concept": "Gear systems & ratios", "engine": "svg_template + interactive", "status": "implemented"},
    {"subject": "Engineering", "concept": "Hydraulic press (Pascal's law)", "engine": "svg_template + interactive", "status": "implemented"},
    {"subject": "Engineering", "concept": "DC electric motor", "engine": "svg_template", "status": "implemented"},
    {"subject": "Engineering", "concept": "Structural truss", "engine": "svg_template", "status": "implemented"},
    {"subject": "Engineering", "concept": "Distillation columns, jet turbines, motherboard PCB", "engine": "web_reference", "status": "requires_external_ref"},
    # Geography, Earth Science & Astronomy
    {"subject": "Geography", "concept": "Water cycle", "engine": "svg_template", "status": "tested"},
    {"subject": "Geography", "concept": "Earth's internal layers", "engine": "svg_template", "status": "implemented"},
    {"subject": "Geography", "concept": "Plate tectonics boundaries", "engine": "svg_template", "status": "implemented"},
    {"subject": "Astronomy", "concept": "Solar system & planet order (2D + 3D + pixel-verified ref)", "engine": "svg_template + web_reference + model_3d", "status": "implemented"},
    # History & Civics
    {"subject": "History & Civics", "concept": "Offline world coastline locator map & timelines", "engine": "fabric_diagram + web_reference", "status": "partial"},
    # Business, Economics & Finance
    {"subject": "Business & Economics", "concept": "Supply & demand equilibrium", "engine": "math_plot + interactive", "status": "tested"},
    {"subject": "Business & Economics", "concept": "Break-even analysis chart", "engine": "math_plot + interactive", "status": "tested"},
    {"subject": "Business & Economics", "concept": "Compound vs simple interest growth", "engine": "math_plot + interactive", "status": "tested"},
    {"subject": "Business & Economics", "concept": "Cash flow statement flow", "engine": "svg_template", "status": "implemented"},
    # Law & Humanities
    {"subject": "Law", "concept": "Court hierarchy (general educational model)", "engine": "svg_template", "status": "implemented"},
    {"subject": "Languages & Design", "concept": "Grammar trees, UX wireframes, architectural elevations", "engine": "fabric_diagram", "status": "not_implemented"},
]


def coverage_summary() -> dict[str, Any]:
    counts: dict[str, int] = {}
    for entry in COVERAGE_REGISTRY:
        st = entry["status"]
        counts[st] = counts.get(st, 0) + 1
    return {
        "total_entries": len(COVERAGE_REGISTRY),
        "by_status": counts,
        "subjects": sorted({e["subject"] for e in COVERAGE_REGISTRY}),
    }

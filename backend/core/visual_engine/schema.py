"""Strict Pydantic schemas for the ANVIX Universal Visual Engine."""
from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field

VisualEngineType = Literal[
    "svg_template",
    "fabric_diagram",
    "math_plot",
    "interactive",
    "web_reference",
    "model_3d",
    "fallback",
]

AccuracyBasis = Literal[
    "deterministic_math",
    "validated_template",
    "pixel_verified_ref",
    "illustrative_model",
    "structured_fallback",
]

CoverageStatus = Literal[
    "verified",
    "tested",
    "implemented",
    "partial",
    "requires_external_ref",
    "not_implemented",
]

Model3DName = Literal[
    "",
    "cube",
    "sphere",
    "cylinder",
    "cone",
    "prism",
    "pyramid",
    "network",
    "water_molecule",
    "tetrahedral",
    "dna_helix",
    "atom_bohr",
    "solar_3d",
]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class ComponentSpec(_Strict):
    key: str = Field(min_length=1, max_length=48)
    label: str = Field(min_length=1, max_length=64)
    anchor: tuple[float, float] = (0.5, 0.5)
    required: bool = True


class ConnectionSpec(_Strict):
    source: str = Field(min_length=1, max_length=48)
    target: str = Field(min_length=1, max_length=48)
    relation: str = Field(default="connects", max_length=64)


class TemplateSpec(_Strict):
    id: str = Field(min_length=3, max_length=80)
    asset: str = Field(min_length=1, max_length=48)
    subject: str = Field(min_length=1, max_length=64)
    concept: str = Field(min_length=1, max_length=100)
    visual_type: str = Field(min_length=1, max_length=48)
    required_components: list[str] = Field(default_factory=list, max_length=14)
    optional_components: list[str] = Field(default_factory=list, max_length=14)
    anchors: list[ComponentSpec] = Field(default_factory=list, max_length=32)
    valid_connections: list[ConnectionSpec] = Field(default_factory=list, max_length=24)
    labels: list[str] = Field(default_factory=list, max_length=24)
    geometry_bounds: tuple[float, float, float, float] = (0.0, 0.0, 1.0, 1.0)
    educational_levels: list[Literal["beginner", "intermediate", "advanced"]] = Field(
        default_factory=lambda: ["beginner", "intermediate", "advanced"]
    )
    validation_rules: list[str] = Field(default_factory=list, max_length=12)
    supported_interactions: list[str] = Field(default_factory=list, max_length=8)
    interactive_id: str = ""
    model_3d: Model3DName = ""
    example_prompts: list[str] = Field(default_factory=list, max_length=6)
    disclaimer: str = ""
    coverage_status: CoverageStatus = "implemented"


class MathPlotSpec(_Strict):
    kind: Literal[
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
    ]
    title: str = Field(default="", max_length=80)
    params: dict[str, float] = Field(default_factory=dict)
    series: list[tuple[float, float]] = Field(default_factory=list, max_length=60)
    values: list[float] = Field(default_factory=list, max_length=60)
    x_label: str = Field(default="x", max_length=24)
    y_label: str = Field(default="y", max_length=24)
    x_unit: str = Field(default="", max_length=16)
    y_unit: str = Field(default="", max_length=16)
    equation_label: str = Field(default="", max_length=120)
    trig_fn: Literal["sin", "cos", "tan"] = "sin"


class InteractiveParam(_Strict):
    key: str = Field(min_length=1, max_length=32)
    label: str = Field(min_length=1, max_length=48)
    min: float
    max: float
    step: float = Field(gt=0)
    default: float
    unit: str = Field(default="", max_length=16)


class InteractiveSpec(_Strict):
    id: str = Field(min_length=1, max_length=48)
    title: str = Field(min_length=1, max_length=80)
    subject: str = Field(default="", max_length=48)
    description: str = Field(default="", max_length=200)
    disclaimer: str = Field(default="", max_length=160)
    params: list[InteractiveParam] = Field(default_factory=list, max_length=6)


class VisualPlan(_Strict):
    subject: str = Field(default="", max_length=80)
    topic: str = Field(default="", max_length=100)
    concept: str = Field(default="", max_length=100)
    level: Literal["beginner", "intermediate", "advanced"] = "beginner"
    objective: str = Field(default="", max_length=240)
    engine: VisualEngineType = "fallback"
    template_id: str = ""
    layout: str = ""
    components: list[str] = Field(default_factory=list, max_length=14)
    relationships: list[str] = Field(default_factory=list, max_length=14)
    labels: list[str] = Field(default_factory=list, max_length=14)
    equations: list[str] = Field(default_factory=list, max_length=8)
    interactive_id: str = ""
    model_3d: Model3DName = ""
    reference_query: str = ""
    accuracy_basis: AccuracyBasis = "structured_fallback"
    limitations: str = ""
    metadata: dict[str, Any] = Field(default_factory=dict)


class ValidationReport(_Strict):
    valid: bool = True
    structural_ok: bool = True
    semantic_ok: bool = True
    math_ok: bool = True
    visual_ok: bool = True
    checks_run: list[str] = Field(default_factory=list)
    issues: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    accuracy_basis: AccuracyBasis = "structured_fallback"

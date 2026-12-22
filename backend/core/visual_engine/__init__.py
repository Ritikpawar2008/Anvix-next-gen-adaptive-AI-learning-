"""ANVIX Universal Educational Visual & Diagram Generation Engine.

Modular visual planning, validated template registry, deterministic mathematical
plotting, multi-level accuracy validation, and honest coverage tracking.
"""
from core.visual_engine.coverage import COVERAGE_REGISTRY, coverage_summary
from core.visual_engine.math_plot import PLOT_KINDS, compile_math_plot, detect_math_plot_spec
from core.visual_engine.planner import build_visual_plan, match_interactive_spec, match_model_3d
from core.visual_engine.schema import (
    InteractiveParam,
    InteractiveSpec,
    MathPlotSpec,
    TemplateSpec,
    ValidationReport,
    VisualEngineType,
    VisualPlan,
)
from core.visual_engine.templates import (
    ALL_ASSET_NAMES,
    TEMPLATE_ANCHORS,
    TEMPLATE_COMPAT_RE,
    TEMPLATE_REGISTRY,
    get_template,
    match_template,
)
from core.visual_engine.validator import validate_visual

__all__ = [
    "ALL_ASSET_NAMES",
    "COVERAGE_REGISTRY",
    "InteractiveParam",
    "InteractiveSpec",
    "MathPlotSpec",
    "PLOT_KINDS",
    "TEMPLATE_ANCHORS",
    "TEMPLATE_COMPAT_RE",
    "TEMPLATE_REGISTRY",
    "TemplateSpec",
    "ValidationReport",
    "VisualEngineType",
    "VisualPlan",
    "build_visual_plan",
    "compile_math_plot",
    "coverage_summary",
    "detect_math_plot_spec",
    "get_template",
    "match_interactive_spec",
    "match_model_3d",
    "match_template",
    "validate_visual",
]

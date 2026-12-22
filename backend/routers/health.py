"""Health-check endpoints for ANVIX backend."""

from fastapi import APIRouter, Depends
from core.config import Settings, get_settings
from core.gemini import GeminiClientProvider, get_gemini_provider

router = APIRouter(tags=["health"])


@router.get("/health")
@router.get("/api/v1/health")
def health_check(
    settings: Settings = Depends(get_settings),
    gemini: GeminiClientProvider = Depends(get_gemini_provider),
) -> dict[str, object]:
    """Return service health and non-sensitive integration readiness."""
    return {
        "status": "ok",
        "service": settings.app_name,
        "environment": settings.app_env,
        "integrations": {
            "gemini": gemini.status_summary(),
            "supabase": {
                "configured": settings.supabase_configured,
            },
        },
        "engines": [
            "learning_twin",
            "smart_notes",
            "scenario_simulation",
            "visual_3d",
            "logic_evaluator",
        ],
    }

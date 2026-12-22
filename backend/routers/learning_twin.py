"""Engine 01: Learning Twin — Phase 1 modular router scaffold."""

from core.mentor_store import store
from fastapi import APIRouter, Depends, Response

router = APIRouter(prefix="/api/v1/twin", tags=["engine-01-learning-twin"])


@router.get("/study")
async def study_activity(response: Response, db=Depends(store)):
    """Separate self-reported study activity from assessed Mentor mastery."""
    response.headers["Cache-Control"] = "no-store"
    params = {
        "select": "id,title,subject,due:metadata->>due,events:metadata->events",
        "order": "updated_at.desc",
        "limit": 100,
    }
    return await db.rows("smart_notes", params=params)


@router.get("/status")
def get_twin_status() -> dict[str, str]:
    """Return Engine 01 scaffold readiness."""
    return {
        "engine": "learning_twin",
        "status": "scaffold_ready",
        "phase": "phase_1_foundation",
    }

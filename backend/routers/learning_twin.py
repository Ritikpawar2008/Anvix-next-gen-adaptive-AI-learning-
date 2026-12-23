from core.planner import plan
from core.practice import Strict
from pydantic import Field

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


class Completion(Strict):
    id: str = Field(pattern="^p?[a-f0-9]{32}$")
    day: str = Field(max_length=10)
    version: str = Field(max_length=64)


@router.get("/plan")
async def today(response: Response, db=Depends(store)):
    response.headers["Cache-Control"] = "private, no-store"
    return await plan(db)


@router.post("/plan/complete")
async def complete(body: Completion, db=Depends(store)):
    return await plan(db,body)


@router.get("/status")
def get_twin_status() -> dict[str, str]:
    """Return Engine 01 scaffold readiness."""
    return {
        "engine": "learning_twin",
        "status": "scaffold_ready",
        "phase": "phase_1_foundation",
    }

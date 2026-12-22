"""User-scoped dashboard reads through Supabase RLS."""
import asyncio
from datetime import datetime, timezone
import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from core.auth import AuthenticatedUser, bearer, get_current_user
from core.config import get_settings

router = APIRouter(prefix="/api/v1/dashboard", tags=["dashboard"])

@router.get("")
async def dashboard(response: Response, user: AuthenticatedUser = Depends(get_current_user), credentials=Depends(bearer)):
    settings = get_settings()
    response.headers["Cache-Control"] = "no-store"
    headers = {"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {credentials.credentials}"}
    async with httpx.AsyncClient(timeout=10, follow_redirects=False) as client:
        async def read(table, select, order=None):
            params = {"select": select, "id" if table == "profiles" else "user_id": f"eq.{user.id}", "limit": "1000"}
            if order: params["order"] = order
            try:
                result = await client.get(f"{settings.supabase_url.rstrip('/')}/rest/v1/{table}", params=params, headers=headers)
            except httpx.RequestError:
                raise HTTPException(503, "Learning data is temporarily unavailable.") from None
            if result.status_code in (401, 403): raise HTTPException(403, "Learning data access was denied.")
            if result.status_code == 404: raise HTTPException(503, "Dashboard tables are not configured. Review the Supabase migrations.")
            if result.status_code != 200: raise HTTPException(503, "Learning data is temporarily unavailable.")
            try:
                data = result.json()
                if not isinstance(data, list): raise ValueError()
                return data
            except ValueError: raise HTTPException(502, "Invalid learning data response.") from None
        async def recent_practice():
            try:
                rows=await read("simulation_runs","id,title,status,score,started_at,changed:scenario_data->>changed","started_at.desc")
                return [dict(r,practice=True,topic=r["title"],started_at=r["changed"]) for r in rows if r.get("changed")]
            except HTTPException:
                return []
        profile, sessions, concepts, practice = await asyncio.gather(
            read("profiles", "id,full_name,avatar_url"),
            read("mentor_sessions", "id,topic,title,started_at:created_at", "updated_at.desc"),
            read("twin_concept_states", "concept_title:topic,mastery_score,questions_attempted,next_review_at:next_revision_at", "next_revision_at.asc.nullslast"),
            recent_practice(),
        )
    sessions=sorted(sessions+practice,key=lambda s:s.get("started_at") or "",reverse=True)
    for item in sessions:
        item["topic"] = item.get("topic") or item["title"]
    assessed = [c["mastery_score"] for c in concepts if c.get("questions_attempted") and c["mastery_score"] is not None]
    revisions = [dict(item, concept_key=item["concept_title"], due=datetime.fromisoformat(item["next_review_at"].replace("Z", "+00:00")) <= datetime.now(timezone.utc)) for item in concepts if item.get("next_review_at")]
    return {"profile": profile[0] if profile else user.model_dump(mode="json"),
            "overview": {"progress": round(sum(assessed) / len(assessed) * 100) if assessed else None,
                         "topics": len(concepts), "attention": sum(score < 0.6 for score in assessed),
                         "upcoming": len(revisions), "exam_readiness": None},
            "activity": sessions[:4], "revisions": revisions[:4], "limited": len(concepts) == 1000 or len(sessions) == 1000}

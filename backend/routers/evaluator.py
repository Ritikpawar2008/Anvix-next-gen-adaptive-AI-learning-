"""Engine 05: application-controlled assessments and challenges."""

from datetime import date
from core import weekly
from typing import Literal
from uuid import UUID

from core.assessment import Assessment, Challenge, Draft, draft, grade, mission, paper
from core.gemini import get_gemini_provider
from core.mentor_reliability import chat_in_flight
from core.mentor_store import store
from core.practice import Version, find, load, public
from fastapi import APIRouter, Depends

router = APIRouter(prefix="/api/v1/evaluator", tags=["engine-05-logic-evaluator"])


@router.get("/status")
def status():
    return {"engine": "logic_evaluator", "status": "ready"}


@router.get("/weekly")
async def schedule(db=Depends(store)):
    return await weekly.schedule(db)


@router.post("/weekly/{week}")
async def assign(week: date, db=Depends(store), provider=Depends(get_gemini_provider)):
    async with chat_in_flight.acquire((db.uid, "week:" + str(week))):
        return await weekly.create(db, week, provider)


@router.post("/assessment")
async def new(
    body: Assessment, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, str(body.request_id))):
        return public(
            await find(db, body.request_id, "assessment")
            or await paper(db, body, provider)
        )


@router.post("/challenge")
async def new_challenge(
    body: Challenge, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, str(body.request_id))):
        return public(
            await find(db, body.request_id, "challenge")
            or await mission(db, body, provider)
        )


@router.put("/{kind}/{rid}")
async def save(
    kind: Literal["assessment", "challenge"], rid: UUID, body: Draft, db=Depends(store)
):
    return await draft(db, await load(db, rid, body, kind), body)


@router.post("/{kind}/{rid}/submit")
async def submit(
    kind: Literal["assessment", "challenge"],
    rid: UUID,
    body: Version,
    db=Depends(store),
    provider=Depends(get_gemini_provider),
):
    async with chat_in_flight.acquire((db.uid, str(rid))):
        return await grade(db, await load(db, rid, body, kind), provider)

"""Supabase storage under the verified user's JWT. No privileged client."""
import asyncio
from datetime import datetime, timedelta, timezone
from uuid import uuid4
import httpx
from fastapi import Depends, HTTPException
from core.auth import bearer, get_current_user
from core.config import get_settings
from core.teaching import Board

SESSION = "mentor_sessions"
CANVAS = "mentor_canvas_states"
MESSAGES = "mentor_messages"
EVENTS = "mentor_session_events"
TWIN = "twin_concept_states"
MODES = {"Learn":"learn","Quick Doubt":"quick_doubt","Practice":"practice","Revision":"revision"}
CONFLICT = "Lesson changed elsewhere. Reopen it from history."


def now():
    return datetime.now(timezone.utc).isoformat()


class Store:
    def __init__(self, user, token):
        cfg = get_settings()
        self.uid = str(user.id)
        self.options = dict(base_url=cfg.supabase_url.rstrip("/")+"/rest/v1/", timeout=12,
            follow_redirects=False, headers={"apikey":cfg.supabase_anon_key,
            "Authorization":"Bearer "+token, "Prefer":"return=representation"})

    async def __aenter__(self):
        self.client = httpx.AsyncClient(**self.options)
        return self

    async def __aexit__(self, *args):
        await self.client.aclose()

    async def rows(self, table, method="GET", params=None, body=None):
        params = dict(params or {})
        if method == "POST":
            payload = body if isinstance(body,list) else [body]
            body = [dict(row, user_id=self.uid) for row in payload]
        else:
            params["id" if table=="profiles" else "user_id"] = "eq."+self.uid
        try:
            r = await self.client.request(method, table, params=params, json=body)
            if r.status_code in (401,403):
                raise HTTPException(r.status_code,"Sign in again or check "+table+" permissions.")
            if r.status_code == 409:
                raise HTTPException(409,CONFLICT)
            if r.status_code in (400,404):
                raise HTTPException(503,"Check "+table+" schema and permissions.")
            r.raise_for_status()
            return r.json()
        except (httpx.HTTPError,ValueError):
            raise HTTPException(503,"Lesson storage is unavailable. Please retry.") from None

    async def session(self, sid, method="GET", body=None):
        rows=await self.rows(SESSION,method,{"id":"eq."+str(sid)},body)
        if not rows:
            raise HTTPException(404,"Mentor lesson not found.")
        return rows[0]

    async def create(self, body):
        topic=body.topic.strip()
        session=(await self.rows(SESSION,"POST",body={"topic":topic,"title":topic,
            "teaching_mode":MODES[body.mode],"subject":"General"}))[0]
        value={"revision":0,"canvas":body.model_dump()["canvas"],"documents":[],
               "turns":[],"infer_topic":body.infer_topic}
        try:
            await self.rows(CANVAS,"POST",body={"session_id":session["id"],"canvas_json":value})
        except HTTPException:
            await self.session(session["id"],"DELETE")
            raise
        return self.assemble(session,value,[],[])

    @staticmethod
    def assemble(session, data, raw_messages, raw_events):
        # The revisioned canvas also holds the ordered ids of committed turns.
        # Concurrent or interrupted writes never mix two answers in one lesson.
        turns=data.get("turns")
        positions={v:i for i,v in enumerate(turns or [])}
        def included(row):
            return turns is None or (row.get("metadata") or {}).get("turn_id") in positions
        def order(row):
            return (positions.get((row.get("metadata") or {}).get("turn_id"),0),
                    row["created_at"],row.get("role")=="assistant")
        messages=[]
        for m in sorted(filter(included,raw_messages),key=order):
            meta=m.get("metadata") or {}
            messages.append({**meta,"role":"student" if m["role"] in ("user","student") else "teacher",
                "text":m["content"],"created_at":m["created_at"],
                "commands":meta.get("commands",[]),"sources":meta.get("sources",[])})
        events=[{**(r.get("metadata") or {}),"kind":r["event_type"],"at":r["created_at"],
                 "elapsed_seconds":r["duration_seconds"]} for r in sorted(filter(included,raw_events),key=order)]
        mode=next((name for name,code in MODES.items() if code==session.get("teaching_mode")),"Learn")
        return {"id":session["id"],"title":session["title"],"topic":session.get("topic") or session["title"],
            "subject":session.get("subject") or "General","started_at":session["created_at"],"updated_at":session["updated_at"],
            "revision":data.get("revision",0),"mode":data.get("mode",mode),"messages":messages,
            "canvas":Board(canvas=data.get("canvas",[])).model_dump()["canvas"],
            "documents":data.get("documents",[]),"events":events,"_snapshot":data}

    async def one(self, sid):
        q={"session_id":"eq."+str(sid)}
        # All reads are scoped by the same verified owner. Fetch independent
        # records together, then publish only turns named by the snapshot.
        session,snapshots,messages,events=await asyncio.gather(
            self.session(sid),
            self.rows(CANVAS,params={**q,"select":"canvas_json","order":"updated_at.desc","limit":1}),
            self.rows(MESSAGES,params={**q,"order":"created_at.asc"}),
            self.rows(EVENTS,params={**q,"order":"created_at.asc"}))
        data=snapshots[0]["canvas_json"] if snapshots else {}
        if not isinstance(data,dict) or (data and "canvas" not in data):
            raise HTTPException(409,"Unsupported board format. Original data was preserved.")
        result=self.assemble(session,data,messages,events)
        result["_exists"]=bool(snapshots)
        return result

    async def update(self,row,revision,**changes):
        if revision!=row["revision"]:
            raise HTTPException(409,CONFLICT)
        data={**row["_snapshot"],**changes,"revision":revision+1}
        if row.get("_exists",True):
            q={"session_id":"eq."+row["id"],"canvas_json->>revision":
               "eq."+str(revision) if "revision" in row["_snapshot"] else "is.null","select":"id"}
            if not await self.rows(CANVAS,"PATCH",q,{"canvas_json":data,"updated_at":now()}):
                raise HTTPException(409,CONFLICT)
        else:
            await self.rows(CANVAS,"POST",body={"session_id":row["id"],"canvas_json":data})
        return {**row,**changes,"revision":revision+1,"_snapshot":data}

    async def commit_turn(self,row,turns,canvas,mode,event,topic,subject):
        sid=row["id"]
        tid=str(uuid4())
        records=[]
        for m in turns:
            records.append({"session_id":sid,"role":"user" if m["role"]=="student" else "assistant",
                "content":m["text"],"metadata":{"turn_id":tid,**{k:v for k,v in m.items() if k not in ("text","role","created_at")}}})
        await self.rows(MESSAGES,"POST",body=records)
        await self.rows(EVENTS,"POST",body={"session_id":sid,"event_type":event["kind"],"topic":topic,
            "subject":subject,"duration_seconds":event["elapsed_seconds"],"metadata":{**event,"turn_id":tid}})
        changes={"mode":mode,"canvas":canvas,"infer_topic":False}
        if turns[-1].get("segments"):
            previous=row["_snapshot"].get("playback") or {}
            parents=list(previous.get("suspended",[]))
            if event["interruption"]:
                parents.append(previous["current"])
            changes["playback"]={"current":{"message":len(row["messages"])+1,
                "segment":0,"revealed":0,"fraction":0},"suspended":parents}
        if "turns" in row["_snapshot"]:
            changes["turns"]=row["_snapshot"]["turns"]+[tid]
        updated=await self.update(row,row["revision"],**changes)
        meta={"updated_at":now(),"topic":topic,"subject":subject,"teaching_mode":MODES[mode]}
        if not row["messages"] and row["title"]==row["topic"]:
            meta["title"]=turns[-1].get("lesson_title",topic)
        try:
            session=await self.session(sid,"PATCH",meta)
            updated.update(title=session["title"],topic=topic,updated_at=session["updated_at"])
            await self.record_evidence(topic,subject,event)
        except HTTPException:
            updated["warning"]="Lesson saved. Progress sync failed. Check session and Learning Twin permissions."
        return {**updated,"messages":row["messages"]+turns}

    async def record_evidence(self,topic,subject,event):
        for _ in range(3):
            found=await self.rows(TWIN,params={"subject":"eq."+subject,"topic":"eq."+topic,"limit":1})
            old=found[0] if found else {}
            stamp=datetime.now(timezone.utc)
            fields={"last_studied_at":stamp.isoformat(),"updated_at":stamp.isoformat()}
            evidence={"correct":1,"partial":.5,"incorrect":0}.get(event["evaluation"])
            if evidence is not None:
                count=old.get("questions_attempted") or 0
                # One observation carries half the weight of a confirmed result.
                # Subsequent attempts retain the existing 70/30 moving average.
                score=.7*float(old.get("mastery_score") or 0)+.3*evidence if count else .5*evidence
                fields.update(mastery_score=round(score,4),questions_attempted=count+1,
                    questions_correct=(old.get("questions_correct") or 0)+int(evidence==1),
                    next_revision_at=(stamp+timedelta(days={1:7,.5:3,0:1}[evidence])).isoformat(),
                    metadata={**(old.get("metadata") or {}),"weakness":event["weakness"]})
            if event.get("practice_run") and "metadata" in fields:
                fields["metadata"]["last_practice_run"]=event["practice_run"]
            if old:
                q={"id":"eq."+old["id"],"updated_at":"eq."+old["updated_at"] if old.get("updated_at") else "is.null"}
                if await self.rows(TWIN,"PATCH",q,fields):
                    return
            else:
                try:
                    await self.rows(TWIN,"POST",body={**fields,"subject":subject,"topic":topic})
                    return
                except HTTPException as e:
                    if e.status_code!=409:raise
        raise HTTPException(409,CONFLICT)


async def store(user=Depends(get_current_user), credentials=Depends(bearer)):
    async with Store(user,credentials.credentials) as db:
        yield db

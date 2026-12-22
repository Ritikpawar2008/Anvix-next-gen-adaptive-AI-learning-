"""Opt-in real API checks from backend/: python -m tests.guided_live --disposable-user.
Creates a single temporary Supabase user and removes it, including its own sessions.
Only status and generated academic excerpts are printed. No credentials or recordings.
"""
import asyncio
import io
import json
import logging
import secrets
import sys
import wave
from uuid import uuid4

import httpx
from main import app
from core.config import get_settings
from core.teaching import Board, Plan, apply_plan


QUESTIONS = [
    "Explain integration from basics.",
    "Explain Newton's second law visually.",
    "Explain photosynthesis.",
    "Explain pointers in C.",
    "Explain the causes and consequences of the French Revolution.",
]


def check(value, label):
    if not value:
        raise RuntimeError(label)


async def exercise(client, index, question):
    async def call(method, path, **kwargs):
        response = await client.request(method, path, **kwargs)
        check(response.is_success, f"{method} {path.split('/')[0]} HTTP {response.status_code}")
        return response

    async def ask(row, text):
        result = await call("POST", "chat", json={
            "question": text, "session_id": row["id"], "revision": row["revision"],
            "mode": "Learn", "guided": True, "stream": True, "level": "auto"})
        parts = [json.loads(line) for line in result.text.splitlines()]
        check("lesson" in parts[-1], parts[-1].get("error", "No teaching plan"))
        saved = parts[-1]["lesson"]
        check(not saved.get("warning"), "Learning Twin sync failed")
        teacher = saved["messages"][-1]
        check("".join(p.get("delta","") for p in parts)==teacher["text"], "Stream mismatch")
        check(all(s["subtitle"]==s["narration"] for s in teacher["segments"]), "Caption mismatch")
        return saved

    row = (await call("POST","sessions",json={"topic":question,"infer_topic":True,
                                              "canvas":[],"mode":"Learn"})).json()
    path = "sessions/"+row["id"]
    async def checkpoint(row, canvas, playback):
        await call("PUT",path+"/canvas",json=dict(revision=row["revision"],canvas=canvas,playback=playback))
        fresh = (await call("GET",path)).json()
        check(fresh["canvas"]==canvas and fresh["playback"]==playback, "Restore mismatch")
        return fresh

    row = await ask(row, question)
    lesson = row["messages"][1]
    steps = lesson["segments"]
    check(len(steps)>1 and lesson["commands"] and not row["canvas"], "Missing guided visual")
    print(index, ascii(lesson["subject"]), lesson["level"], ascii(lesson["lesson_title"]),
          len(steps), "steps", len(lesson["commands"]), "actions", ascii(lesson["diagram"]), flush=True)
    first = steps[0]
    clip = None
    if "--no-speech" not in sys.argv:
        clip = await client.post("voice/speak",json={"text":first["narration"]})
        if clip.is_success:
            with wave.open(io.BytesIO(clip.content)) as wav:
                seconds=wav.getnframes()/wav.getframerate()
                check(0.3<seconds<60,"Invalid speech duration")
            print(index, "WAV", round(seconds,2), "s", ascii(first["narration"])[:135],flush=True)
        else:
            print(index, "Speech failed", clip.status_code, flush=True)
    if index==1 and clip and clip.is_success:
        transcript=(await call("POST","voice/transcribe",content=clip.content,
                              headers={"Content-Type":"audio/wav"})).json()["text"]
        print(index,"STT",ascii(transcript)[:150],flush=True)
    count=first["count"]
    def draw(canvas,commands,entry=lesson):
        return apply_plan(Board(canvas=canvas),Plan(text=lesson["text"], diagram="", commands=commands),entry.get("section"))
    scene=draw([],lesson["commands"][:count])
    cursor=dict(message=1,segment=1,revealed=0,fraction=0.12)
    row=await checkpoint(row,scene,dict(current=cursor,suspended=[]))
    row=await ask(row,"Please explain this step more simply in one sentence.")
    check(row["playback"]["suspended"]==[cursor] and row["canvas"]==scene,"Interruption lost")
    reply=row["messages"][-1]
    check(reply["evaluation"]=="none","Interruption incorrectly graded")
    print(index,"Follow-up",ascii(reply["segments"][0]["narration"])[:160],flush=True)
    scene=draw(scene,reply["commands"],reply)
    row=await checkpoint(row,scene,dict(current=cursor,suspended=[]))
    check(len(row["messages"])==4 and row["messages"][1]["text"]==lesson["text"],"Lost messages")
    scene=draw(scene,lesson["commands"][count:])
    cursor.update(segment=len(steps)-1, fraction=1, revealed=steps[-1]["count"])
    await checkpoint(row,scene,dict(current=cursor,suspended=[]))
    events=(await call("GET",path+"/events")).json()
    check(len(events)==2 and events[1]["interruption"],"Event mismatch")
    print(index,"PASS restored",len(scene),"objects and",len(events),"events",flush=True)
    check(clip is None or clip.is_success, "Speech unavailable")


async def main(suite=None):
    logging.disable(logging.CRITICAL)
    cfg=get_settings()
    origin=cfg.supabase_url.rstrip("/")
    check(origin.startswith("https://") and origin.endswith(".supabase.co"),"Check Supabase project")
    email=f"anvix-qa-{uuid4()}@example.com"
    password=secrets.token_urlsafe(36)+"aA1!"
    async with httpx.AsyncClient(base_url=origin+"/auth/v1/", timeout=25) as auth:
        admin={"apikey":cfg.supabase_service_role_key}
        created=await auth.post("admin/users",headers=admin,
                                json=dict(email=email,password=password,email_confirm=True))
        check(created.is_success and created.json()["email"]==email, f"Admin create {created.status_code}")
        uid=created.json()["id"]
        try:
            login=await auth.post("token?grant_type=password",headers={"apikey":cfg.supabase_anon_key},
                                  json=dict(email=email,password=password))
            check(login.is_success, "Login failed")
            token=login.json()["access_token"]
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                    base_url="http://testserver/api/v1/mentor/",headers={"Authorization":"Bearer "+token}) as client:
                if suite is not None:
                    return await suite(client)
                failures=[]
                for i,q in enumerate(QUESTIONS,1):
                    selected=[arg for arg in sys.argv[2:] if arg.isdigit()]
                    if selected and str(i) not in selected:
                        continue
                    try:
                        await exercise(client,i,q)
                    except Exception as e:
                        failures.append(i)
                        print(i,"FAIL",str(e) if type(e) is RuntimeError else type(e).__name__,flush=True)
                check(not failures,"Failed checks: "+str(failures))
        finally:
            deleted=await auth.delete("admin/users/"+uid,headers=admin)
            print("Disposable user cleanup HTTP",deleted.status_code,flush=True)
            check(deleted.is_success,"Test user cleanup failed")


if __name__=="__main__" and sys.argv[1:2]==["--disposable-user"]:
    try:
        asyncio.run(main())
    except Exception as exc:
        print(str(exc) if type(exc) is RuntimeError else type(exc).__name__)
        sys.exit(1)

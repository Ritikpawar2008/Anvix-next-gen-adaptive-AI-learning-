"""Opt-in real Gemini, TTS and RLS-scoped storage checks. Run from backend:
python -m tests.visual_live --disposable-user [topic numbers]
Optional --artifacts DIR writes generated board commands and sample audio only.
"""
import asyncio
import json
import sys
import time
from pathlib import Path
from uuid import uuid4

from core.teaching import Board, Plan, apply_plan
from core import mentor_reliability
from routers import mentor
from tests.guided_live import main, check

TOPICS = [
    "Explain how the human heart pumps blood.",
    "Explain the Battle of Panipat.",
    "Explain Newton's laws of motion.",
    "Explain quadratic equations.",
    "Explain covalent bonding.",
    "Explain how a stack works.",
    "Explain the water cycle.",
]


async def run(api):
    folder=Path(sys.argv[sys.argv.index("--artifacts")+1]) if "--artifacts" in sys.argv else None
    if folder:
        folder.mkdir(exist_ok=True)
    selected=[int(s) for s in sys.argv[2:] if s.isdigit()]
    failures=[]
    generate=mentor.teach
    classify=mentor_reliability.classify
    def diagnose(exc):
        failure=classify(exc)
        print("Provider",failure.code,failure.reason,failure.fields,round(failure.delay),flush=True)
        return failure
    mentor_reliability.classify=diagnose
    for i,question in enumerate(TOPICS,1):
        if selected and i not in selected:
            continue
        clocks={}
        audio=None
        async def measured(provider,context,emit,status,reset,prime):
            async def delta(d):
                clocks.setdefault('text',round(time.perf_counter()-start,2))
                await emit(d)
            async def ready(sentence):
                nonlocal audio
                clocks.setdefault('prime',round(time.perf_counter()-start,2))
                await prime(sentence)
                if audio is None:
                    audio=asyncio.create_task(api.post('voice/speak',json=dict(text=sentence)))
            return await generate(provider,context,delta,status,reset,prime=ready)
        try:
            mentor.teach=measured
            res=await api.post("sessions",json=dict(topic=question,mode="Learn",infer_topic=True,canvas=[]))
            check(res.status_code==201,"Session creation")
            sid=res.json()["id"]
            start=time.perf_counter()
            reply=await api.post("chat",json=dict(session_id=sid,question=question,mode="Learn",
                stream=True,guided=True,revision=0,request_id=str(uuid4())))
            clocks["saved"]=round(time.perf_counter()-start,2)
            last=json.loads(reply.text.splitlines()[-1])
            check("lesson" in last,"Generation failed "+str(last.get("status",reply.status_code)))
            row=last["lesson"]
            m=row["messages"][-1]
            steps=m["segments"]
            cmds=m["commands"]
            print(i,clocks,m["diagram"],len(cmds),ascii(m["text"])[:200],flush=True)
            print([(s["start"],s["count"],ascii(s["narration"])[:90]) for s in steps],flush=True)
            check(all(s["subtitle"]==s["narration"] for s in steps),"Wrong captions")
            check(sum(s['count'] for s in steps)==len(cmds),"Incomplete sequence")
            check(not row.get("warning"),"Evidence sync")
            path="sessions/"+sid
            scene=[]
            for idx,step in enumerate(steps):
                scene=apply_plan(Board(canvas=scene),Plan(text=m["text"],diagram=m["diagram"],
                    commands=cmds[step["start"]:step["start"]+step["count"]]),m["section"])
                if idx in (len(steps)//2,len(steps)-1):
                    pos=row["playback"]
                    pos["current"].update(segment=idx,fraction=1,revealed=step["count"])
                    saved=await api.put(path+"/canvas",json=dict(revision=row["revision"],canvas=scene,playback=pos))
                    check(saved.is_success,"Save failed")
                    row=(await api.get(path)).json()
                    check(row["canvas"]==scene and row["playback"]==pos,"Checkpoint restore")
                    scene=row["canvas"]
            check(any(o.get("note") for o in scene),"No interactive details")
            if folder:
                doc={k:m[k] for k in ("commands","segments","section","diagram","text")}
                (folder/f"visual-{i}.json").write_text(json.dumps(doc),encoding="utf8")
            clip=await audio if audio else None
            check(clip is not None and clip.is_success and clip.content[:4]==b"RIFF","Speech unavailable")
            if folder:
                (folder/f"voice-{i}.wav").write_bytes(clip.content)
            print(i,"PASS stored, restored, audio seconds",round((len(clip.content)-44)/48000,2),flush=True)
        except Exception as e:
            print(i,"FAIL",str(e) if type(e) is RuntimeError else type(e).__name__,flush=True)
            failures.append(i)
        finally:
            mentor.teach=generate
            if audio is not None:await asyncio.gather(audio,return_exceptions=True)
    mentor_reliability.classify=classify
    check(not failures,"Failed topics "+str(failures))


if __name__=="__main__" and sys.argv[1:2]==["--disposable-user"]:
    try:
        asyncio.run(main(run))
    except Exception as e:
        print(str(e) if type(e) is RuntimeError else type(e).__name__)
        sys.exit(1)

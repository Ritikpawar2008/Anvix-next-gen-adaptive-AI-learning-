"""Run from backend with python -m tests.continuous_live --disposable-user.
Uses real authenticated requests. Only generated examples and test results are printed.
"""
import asyncio
import json
import sys
from uuid import uuid4
from core.teaching import Board, Plan, apply_plan
from tests.guided_live import main, check


async def cases(api):
    async def call(method, path, **kwargs):
        r=await api.request(method,path,**kwargs)
        check(r.is_success, f"{method} {path.split('/')[0]} HTTP {r.status_code}")
        return r

    async def new():
        return (await call("POST","sessions",json={"topic":"New lesson","infer_topic":True,
                                                   "mode":"Learn","canvas":[]})).json()

    async def turn(row,text,finish=False,level="auto"):
        path="sessions/"+row["id"]
        old=row["canvas"]
        payload=dict(question=text,session_id=row["id"],revision=row["revision"],level=level,
                     request_id=str(uuid4()),mode="Learn",stream=True,guided=True,finish=finish)
        result=await call("POST","chat",json=payload)
        packets=[json.loads(line) for line in result.text.splitlines()]
        check("lesson" in packets[-1],packets[-1].get("error","No lesson"))
        saved=packets[-1]["lesson"]
        check(not saved.get("warning"),"Twin write failed")
        check(saved["canvas"]==old, "Changed earlier drawing")
        m=saved["messages"][-1]
        s=m["section"]
        check(all(c["y"]+c["h"]<=s["top"] for c in old), "Section collision")
        canvas=apply_plan(Board(canvas=old),Plan(text=m["text"],diagram="",commands=m["commands"]),s)
        check(canvas[:len(old)]==old and len(canvas)>len(old),"No new diagram")
        cursor=saved["playback"]["current"]
        cursor.update(segment=len(m["segments"])-1,revealed=m["segments"][-1]["count"],fraction=1)
        await call("PUT",path+"/canvas",json={"revision":saved["revision"],"playback":saved["playback"],"canvas":canvas})
        fresh=(await call("GET",path)).json()
        check(fresh["canvas"]==canvas and fresh["playback"]==saved["playback"],"Lost checkpoint")
        print("Section",s["index"],s["top"],m["level"],ascii(m["subject"]),m["evaluation"],
              "completed",m["completed"],ascii(m["segments"][0]["narration"])[:165],
              "check",ascii(m["check"])[:120],flush=True)
        return fresh

    failures=[]
    async def assess():
        row=await new()
        row=await turn(row,"Teach pointers in C and end by asking me both what a pointer stores and how to read the value at that address.")
        original=row
        for grade,answer in [
            ("partial","It contains a memory address. I do not know how to read the data there."),
            ("incorrect","I would use the plus sign to read the stored value, because pointers contain the data itself."),
            ("correct","A pointer holds a memory location. To obtain the object there I dereference a valid pointer p with *p. For instance, if int x = 42 and int *p = &x, then *p evaluates to 42.")]:
            row=await turn(row,answer)
            m=row["messages"][-1]
            print("Assessment",m.get("intent"),[f["result"] for f in m.get("findings",[])],flush=True)
            if m["evaluation"]!=grade or not m["feedback"]:
                failures.append(grade)
            print("Feedback",ascii(m["feedback"])[:150],flush=True)
        if not row["messages"][-1]["completed"]:
            row=await turn(row,"Finish this lesson with a short recap.",True)
        check(row["messages"][-1]["summary"]["recap"],"Missing recap")
        row=await turn(row,"What if I assign 9 through that pointer? Use our example.")
        check(row["messages"][-1]["evaluation"]=="none","Follow-up graded after completion")
        path="sessions/"+row["id"]
        events=(await call("GET",path+"/events")).json()
        check(any(e.get("lesson_completed") for e in events),"Completion event missing")
        check(len(row["messages"])==len(events)*2,"Lost turns")
        for e,m in zip(events,row["messages"][1::2]):
            check(e["evaluation"]==m["evaluation"] and e["feedback"]==m["feedback"],"Evidence mismatch")
            check(all(s["subtitle"]==s["narration"] for s in m["segments"]),"Caption mismatch")
        second=await new()
        check(second["canvas"]==[] and second["id"]!=row["id"],"Conversation isolation")
        await call("PATCH",path,json={"title":"Renamed example"})
        history=(await call("GET","sessions")).json()
        check(any(i["id"]==row["id"] and i["title"]=="Renamed example" for i in history),"Rename")
        loaded=(await call("GET",path)).json()
        check(loaded["canvas"][:len(original["canvas"])]==original["canvas"],"Restore after switch")
        await call("DELETE","sessions/"+second["id"])
        check((await api.get("sessions/"+second["id"])).status_code==404,"Delete")
        print("PASS history, deletion, reload, events and continuation",flush=True)
    if "--basics" not in sys.argv:
        try:
            await assess()
        except Exception as e:
            failures.append(str(e) if type(e) is RuntimeError else type(e).__name__)
    if "--assessment" not in sys.argv:
        for topic in ["integration","Newton's second law","photosynthesis","pointers in C"]:
            try:
                row=await turn(await new(),"Explain "+topic+".")
                check(row["messages"][-1]["level"]=="beginner",topic+" level")
            except Exception as e:
                failures.append(topic+": "+(str(e) if type(e) is RuntimeError else type(e).__name__))
    check(not failures,"Checks failed "+str(failures))


if __name__=="__main__" and "--disposable-user" in sys.argv:
    try:
        asyncio.run(main(cases))
    except Exception as exc:
        print(str(exc) if type(exc) is RuntimeError else type(exc).__name__)
        sys.exit(1)

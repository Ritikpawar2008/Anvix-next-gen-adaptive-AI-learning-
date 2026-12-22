"""Session-local teaching memory and section placement. No model-supplied world coordinates."""
from math import ceil
from fastapi import HTTPException
from core.teaching import SECTION_HEIGHT, MAX_HEIGHT, Segment, Command


def section_for(row, title):
    messages = row["messages"]
    sections = [m["section"] for m in messages if m.get("section")]
    bottom = max((o["y"] + o["h"] for o in row["canvas"]), default=0)
    reserved = max((s["top"] + SECTION_HEIGHT for s in sections), default=0)
    if not sections and any(m.get("commands") for m in messages):
        reserved = SECTION_HEIGHT
    top = max(reserved, ceil(bottom/SECTION_HEIGHT)*SECTION_HEIGHT)
    if top + SECTION_HEIGHT > MAX_HEIGHT:
        raise HTTPException(409,"The board is full. Start a new conversation.")
    return {"index": len(sections)+1, "top": top, "title":title}


def memory(messages):
    """Keep every turn, including older questions, examples, grades and misconceptions."""
    history=[]
    for i,m in enumerate(messages):
        item={k:m[k] for k in ("role","topic","subject","concepts","check","evaluation",
                               "weakness","feedback","recap","section","completed") if m.get(k)}
        if i >= len(messages)-6:
            item["text"]=m["text"][:2400]
            if m.get("segments") and i>=len(messages)-2:
                item["spoken"]=[s["narration"] for s in m["segments"]]
        else:
            item["text"]=m["text"][:280]
            item["labels"]=[c["text"][:55] for c in m.get("commands",[]) if c.get("text")][:5]
            item.pop("recap",None)
            item.pop("feedback",None)
        history.append(item)
    return history


def prepare_context(context,row,playback,body,previous):
    messages=row["messages"]
    if body.finish and not messages:
        raise HTTPException(422,"Begin a lesson before requesting a recap.")
    # A student may answer aloud before playback has reached the end event.
    # Provide the actual check and let the planner distinguish an answer from a question.
    # A suggested extension at the end of a recap is not an open assessment.
    pending = previous.get("check") or previous.get("pending_check", "")
    # Never hand an unheard end-of-lesson check to the planner during a mid-lesson
    # interruption; otherwise a follow-up question can be misgraded as an answer.
    context.update(history=memory(messages), finish_requested=body.finish,
                   outstanding_check="" if body.finish or previous.get("completed") or context.get("interruption") else pending,
                   active_section=previous.get("section"), active_topic=previous.get("topic",row["topic"]),
                   active_subject=previous.get("subject",row["subject"]))
    # Earlier section labels remain in memory. Send only the active board region
    # and recent edits, rather than resending thousands of immutable objects.
    start=(previous.get("section") or {}).get("top",0)
    context["previous_board"] = [o for o in context.pop("board")
                                 if start<=o["y"]<start+SECTION_HEIGHT][-60:]
    context["board"]=[]
    context["active_message"]=playback.current.message if playback.current else None


def prepare_lesson(row,plan,context):
    title=plan.lesson_title
    if any(m.get("section",{}).get("title")==title for m in row["messages"]):
        title=("Review · "+plan.topic if context["finish_requested"] else
               "Feedback · "+plan.topic if plan.intent=="answer" else
               " ".join(context["question"].split()))
        title=title if len(title)<=86 else title[:85]+"…"
    section=section_for(row,title)
    finishing=context["finish_requested"]
    # The response format (e.g. recap) must not veto assessment evidence.
    # New questions have no findings and no evaluation.
    if not context["outstanding_check"] or finishing:
        plan.evaluation="none"
        plan.findings=[]
        plan.feedback=""
    elif context.get("interruption") and plan.intent in ("clarify","teach"):
        # A mid-lesson question/clarification must stay an interruption even if
        # the model populates findings against the unheard check.
        plan.evaluation="none"
        plan.findings=[]
        plan.feedback=""
    elif plan.findings:
        correct=sum(f.result=="demonstrated" for f in plan.findings)
        plan.evaluation=("correct" if correct==len(plan.findings) else "partial" if correct else "incorrect")
    elif plan.intent in ("clarify","recap"):
        plan.evaluation="none"
        plan.feedback=""
    assessed=plan.evaluation!="none"
    if not assessed or plan.evaluation=="correct":
        plan.weakness=""
    if assessed:
        plan.intent="answer"
        plan.topic=context["active_topic"]
        plan.subject=context["active_subject"]
        if not plan.feedback:
            plan.feedback=plan.segments[0].narration
        if plan.evaluation in ("partial", "incorrect"):
            plan.check=plan.check or context["outstanding_check"]
            if not plan.weakness:
                plan.weakness=", ".join(f.requirement for f in plan.findings if f.result!="demonstrated")[:200]
    if finishing:
        plan.topic=context["active_topic"]
        plan.subject=context["active_subject"]
        plan.check=""
    # Only explicit wrap-up or supported success with a recap can close a lesson.
    complete=finishing or (plan.evaluation=="correct" and bool(plan.recap.strip()))
    if complete:
        plan.next_topic=plan.next_topic or plan.check[:100]
        plan.check=""
        if not plan.recap:
            plan.recap=plan.segments[-1].narration
        closing={"Hindi":"पाठ पूरा हुआ। ","Hinglish":"आज का lesson पूरा हुआ। ","Marathi":"धडा पूर्ण झाला. "}.get(context.get("narration_language"),"Lesson complete. ")+plan.recap
        if len(plan.segments)<14:
            plan.segments.append(Segment(narration=closing[:340],actions=[]))
        else:
            plan.segments[-1].narration=closing[:340]
    elif plan.check and plan.check.strip():
        last_nar = plan.segments[-1].narration.strip()
        check_text = plan.check.strip()
        def _toks(s):
            import re as _re
            return {w for w in _re.findall(r"[a-z0-9]{3,}", s.lower()) if w not in {"the","and","for","what","this","that","with","your","from","about","does","are","you","can","tell","part","main","role"}}
        check_low = check_text.lower().rstrip("?.! ")
        last_low = last_nar.lower().rstrip("?.! ")
        c_toks, l_toks = _toks(check_text), _toks(last_nar)
        already_asked = (
            check_low in last_low
            or (last_nar.endswith("?") and c_toks and len(c_toks & l_toks) / len(c_toks) >= 0.45)
        )
        if not already_asked and len(plan.segments) < 14:
            plan.segments.append(Segment(narration=check_text, actions=[]))
    # Discard out-of-scope edits before translating local identifiers. An invalid
    # highlight must not erase the explanation or mutate another section.
    local=set()
    for segment in plan.segments:
        safe=[]
        for command in segment.actions:
            if command.op.startswith("add_"):
                local.add(command.id)
            elif command.op!="focus_region" and command.id not in local:
                continue
            elif command.op=="clear_selected":
                local.discard(command.id)
            safe.append(command)
        segment.actions=safe
    # Never resurrect a visual rejected by the planner or illustration audit.
    if not local and plan.diagram not in ("", "none"):
        for segment in plan.segments:
            segment.actions=[]
        plan.diagram="unavailable"
    # Translate model-local references into identifiers unique to this response.
    # A follow-up cannot target another page even when Gemini reuses the same names.
    names={}
    for cmd in plan.commands:
        if cmd.op.startswith("add_"):
            if cmd.id in names:
                raise HTTPException(502,"The new diagram used duplicate labels. Please retry.")
            names[cmd.id]=f'sec{section["index"]}_{len(names)}'
        if cmd.op=="focus_region":
            continue
        if cmd.id not in names:
            raise HTTPException(502,"A drawing referred to an earlier section. Please retry.")
        cmd.id=names[cmd.id]
    if assessed or finishing:
        context["interruption"]=False
    concepts=plan.concepts or [plan.topic]
    evidence=[m for m in row["messages"] if m.get("topic")==plan.topic and
              m.get("evaluation") in ("partial","incorrect","correct")]
    if assessed:
        evidence.append({"evaluation":plan.evaluation,"weakness":plan.weakness})
    prior=[c for m in row["messages"] if m.get("topic")==plan.topic for c in m.get("concepts",[])]
    summary={"concepts":list(dict.fromkeys(prior+concepts))[-12:],
             "understanding":evidence[-1]["evaluation"] if evidence else "unassessed",
             "revise":list(dict.fromkeys(m["weakness"] for m in evidence if m.get("weakness")))[-4:],
             "next_topic":plan.next_topic, "recap":plan.recap}
    pending=context["outstanding_check"] if plan.intent=="clarify" and not plan.check and not complete else ""
    return {"section":section,"completed":complete, "summary":summary if complete else None,
            "pending_check":pending,
            "assessed_check":context["outstanding_check"] if assessed else ""}

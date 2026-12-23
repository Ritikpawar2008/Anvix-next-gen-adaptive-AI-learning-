"""Authenticated Notes & Study workspace."""

from hashlib import sha256
from urllib.parse import unquote
from uuid import UUID, uuid4

from core.gemini import get_gemini_provider
from core.mentor_reliability import chat_in_flight
from core.mentor_store import store
from core.study import (
    Fields,
    Revision,
    Write,
    check,
    create,
    event,
    fields,
    library,
    meta,
    now,
    one,
    plain,
    text_doc,
    update,
    version,
    view,
)
from core.study_ai import RequestAI, assist, combine
from core.profile_settings import teaching_guidance
from core.study_cards import (
    Cards,
    EditCard,
    Review,
    deck_fields,
    find,
    get_cards,
    make_card,
    review,
)
from core.study_extract import process
from core.study_files import LIMIT, MIME, storage, validate
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.concurrency import run_in_threadpool


def private(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


router = APIRouter(
    prefix="/api/v1/notes",
    tags=["engine-02-smart-notes"],
    dependencies=[Depends(private)],
)


@router.get("/status")
def status():
    return {"engine": "smart_notes", "status": "ready"}


@router.get("")
async def listing(q: str = Query("", max_length=120), db=Depends(store)):
    return await library(db, q)


@router.post("", status_code=201)
async def new_note(body: Fields, db=Depends(store)):
    return view(await create(db, "manual", body, "note_created"))


@router.get("/{rid}")
async def get_item(rid: UUID, db=Depends(store)):
    return view(await one(db, rid))


@router.post("/{rid}/open")
async def open_item(rid: UUID, db=Depends(store)):
    row = await one(db, rid)
    return view(await update(db, row, version(row), {}, opened=True))


@router.post("/{rid}/duplicate", status_code=201)
async def duplicate(rid: UUID, db=Depends(store)):
    row = await one(db, rid)
    data = meta(row)
    if row["source_type"] in ("document", "deck"):
        raise HTTPException(422, "Only notes and guides can be copied.")
    body = Fields(
        title=(row["title"][:140] + " (copy)"),
        subject=row.get("subject") or "",
        folder=data.get("folder", ""),
        tags=data.get("tags", []),
    )
    return view(
        await create(
            db,
            row["source_type"],
            body,
            "duplicated",
            content=row["content"],
            metadata={
                k: data[k]
                for k in (
                    "editor",
                    "source",
                    "references",
                    "source_map",
                    "source_name",
                    "source_version",
                    "action",
                )
                if k in data
            },
        )
    )


@router.put("/{rid}")
async def save_item(rid: UUID, body: Write, db=Depends(store)):
    row = await one(db, rid)
    check(row, body.version)
    if meta(row).get("status") == "deleting":
        raise HTTPException(409, "Reopen and retry the interrupted deletion.")
    values = fields(body)
    if body.editor is not None:
        if row["source_type"] in ("deck", "document"):
            raise HTTPException(422, "This resource cannot contain rich text.")
        values["content"] = await run_in_threadpool(plain, body.editor)
        values["metadata"]["editor"] = body.editor
    if body.pages is not None:
        if row["source_type"] != "document" or len(body.pages) != len(
            meta(row).get("pages", [])
        ):
            raise HTTPException(422, "Check the document page count.")
        text = "\f".join(body.pages)
        if len(text) > 250000 or any("\f" in p for p in body.pages):
            raise HTTPException(413, "Document exceeds the editable text limit.")
        values["extracted_text"] = text
        values["metadata"].update(
            status="ready",
            pages=["corrected" if p.strip() else "empty" for p in body.pages],
        )
    return view(await update(db, row, body.version, values))


@router.delete("/{rid}")
async def remove(rid: UUID, body: Revision, db=Depends(store)):
    row = await one(db, rid)
    check(row, body.version)
    if row["source_type"] == "document":
        # Reserve the row before removing its object. A stale delete cannot destroy a newer edit.
        if meta(row).get("status") != "deleting":
            row = await update(
                db, row, body.version, {"metadata": {"status": "deleting"}}
            )
        await storage(db.uid, rid, "DELETE")
    await update(db, row, version(row), {}, delete=True)
    return {"deleted": True}


from core import academic


@router.get("/academic/progress")
async def academic_progress(db=Depends(store)):
    from core.weekly import completed

    docs = await academic.outlines(db)
    if not docs:
        return []
    taught = {
        x["topic"].casefold()
        for lessons in (await completed(db)).values()
        for x in lessons
    }
    assessed = {
        x["topic"].casefold()
        for x in await db.rows(
            "twin_concept_states",
            params={"select": "topic", "questions_attempted": "gt.0"},
        )
        if x.get("topic")
    }
    summary = []
    for doc in docs:
        form = doc["outline"]
        lines = list(
            dict.fromkeys(
                line.strip() for line in form["units"].splitlines() if line.strip()
            )
        )

        def matches(line, names):
            import re

            return any(
                term.strip().casefold() in names for term in re.split(r"[:,;·]", line)
            )

        summary.append(
            {
                "id": doc["id"],
                "name": doc["title"],
                "count": len(lines),
                "taught": sum(matches(line, taught) for line in lines),
                "assessed": sum(matches(line, assessed) for line in lines),
                "next": next(
                    (line[:90] for line in lines if not matches(line, taught)), ""
                ),
            }
        )
    return summary


@router.get("/academic/syllabi")
async def syllabi(db=Depends(store)):
    return await academic.outlines(db)


@router.post("/{rid}/syllabus")
async def propose(
    rid: UUID, body: Revision, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, "syllabus:" + str(rid))):
        return await academic.draft(db, rid, body, provider)


@router.put("/{rid}/syllabus")
async def review_syllabus(rid: UUID, body: academic.Review, db=Depends(store)):
    return await academic.save(db, rid, body)


@router.post("/upload", status_code=201)
async def upload(request: Request, db=Depends(store)):
    name = unquote(request.headers.get("X-File-Name", ""))
    if not 0 < len(name) <= 150 or any(c in "/\\" or ord(c) < 32 for c in name):
        raise HTTPException(
            422, "Use a file name of 1–150 characters without path separators."
        )
    ext = name.split(".")[-1].lower()
    data = bytearray()
    async for chunk in request.stream():
        if len(chunk) + len(data) > LIMIT:
            raise HTTPException(413, f"Maximum file size is {LIMIT//1048576} MB.")
        data.extend(chunk)
    content = bytes(data)
    await run_in_threadpool(validate, content, ext)
    try:
        rid = (
            UUID(request.headers["X-Upload-Id"])
            if "X-Upload-Id" in request.headers
            else uuid4()
        )
    except ValueError:
        raise HTTPException(422, "Invalid upload identifier.") from None
    digest = sha256(content).hexdigest()
    if "X-Upload-Id" in request.headers:
        try:
            prior = await one(db, rid)
        except HTTPException as exc:
            if exc.status_code != 404:
                raise
        else:
            if (
                meta(prior).get("digest") == digest
                and prior["source_type"] == "document"
            ):
                return view(prior)
            raise HTTPException(409, "Choose the file again for a new upload.")
    await storage(db.uid, rid, "POST", content)
    try:
        return view(
            await create(
                db,
                "document",
                Fields(title=name),
                "document_uploaded",
                id=str(rid),
                file_path=f"{db.uid}/{rid}",
                metadata={
                    "digest": digest,
                    "status": "uploaded",
                    "ext": ext,
                    "size": len(data),
                    "filename": name,
                },
            )
        )
    except HTTPException as exc:
        # A timed-out insert can still have committed. Never remove a linked original.
        try:
            existing = await one(db, rid)
        except HTTPException as lookup:
            if lookup.status_code == 404:
                await storage(db.uid, rid, "DELETE")
            raise exc
        if meta(existing).get("digest") == digest:
            return view(existing)
        raise


@router.get("/{rid}/file")
async def original(rid: UUID, db=Depends(store)):
    row = await one(db, rid)
    if row["source_type"] != "document" or meta(row).get("ext") not in MIME:
        raise HTTPException(404, "Original not found.")
    data = await storage(db.uid, rid, "GET")
    from fastapi.responses import StreamingResponse
    return StreamingResponse(
        (data[i:i+65536] for i in range(0,len(data),65536)),
        media_type=MIME[meta(row)["ext"]],
        headers={
            "Content-Disposition": "attachment",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.post("/{rid}/extract")
async def extract_document(
    rid: UUID, body: Revision, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, "extract:" + str(rid))):
        row = await one(db, rid)
        check(row, body.version)
        if row["source_type"] != "document":
            raise HTTPException(422, "Choose an uploaded document.")
        if meta(row).get("status") == "deleting":
            raise HTTPException(409, "Reopen and retry the interrupted deletion.")
        data = meta(row).copy()
        try:
            original_data = await storage(db.uid, rid, "GET")
            text, pages = await process(original_data, data["ext"], provider)
        except (TimeoutError, HTTPException) as exc:
            if not row.get("extracted_text"):
                data.update(
                    status="failed",
                    error=exc.detail
                    if isinstance(exc, HTTPException)
                    else "Processing timed out.",
                    pages=["manual"],
                )
                return view(await update(db, row, body.version, {"metadata": data}))
            raise HTTPException(
                502, "Extraction failed. Previous text preserved."
            ) from None
        if not text.strip() and row.get("extracted_text"):
            raise HTTPException(502, "No readable text. Previous text preserved.")
        status = (
            "failed"
            if not text.strip()
            else "partial"
            if any(p in ("empty", "OCR failed") for p in pages)
            else "ready"
        )
        data.update(
            status=status,
            pages=pages,
            error="Check failed pages or enter text manually."
            if status != "ready"
            else "",
        )
        event(data, "document_processed", status=status)
        return view(
            await update(
                db, row, body.version, {"metadata": data, "extracted_text": text}
            )
        )


@router.post("/{rid}/assist")
async def assistance(
    rid: UUID, body: RequestAI, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, "study:" + str(rid))):
        row = await one(db, rid)
        return await assist(row, body, provider, defaults=await teaching_guidance(db))


@router.post("/{rid}/guide", status_code=201)
async def guide(
    rid: UUID, body: RequestAI, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, "study:" + str(rid))):
        row = await one(db, rid)
        combined, sources = await combine(db, row, body)
        material = await assist(
            combined,
            body.model_copy(update={"action": "Study guide"}),
            provider,
            defaults=await teaching_guidance(db),
        )
        editor = {"type": "doc", "content": []}
        refs = []
        for section in material.sections:
            title = section.heading + (
                " · Additional explanation" if section.extra else ""
            )
            editor["content"].append(
                {
                    "type": "heading",
                    "attrs": {"level": 2},
                    "content": [{"type": "text", "text": title}],
                }
            )
            editor["content"].extend(text_doc(section.explanation)["content"])
            refs.append({"heading": title, "sections": section.sources})
        data = {
            "source": row["id"],
            "source_version": version(row),
            "source_name": row["title"],
            "references": refs,
            "editor": editor,
            "source_map": sources,
            "action": body.model_dump(mode="json", exclude={"version", "selection"}),
        }
        return view(
            await create(
                db,
                "guide",
                Fields(
                    title=material.name,
                    subject=row.get("subject") or "",
                    folder=meta(row).get("folder", ""),
                ),
                "guide_generated",
                content=plain(editor),
                metadata=data,
            )
        )


@router.post("/decks", status_code=201)
async def new_deck(body: Fields, db=Depends(store)):
    return view(await create(db, "deck", body, "deck_created", **deck_fields([])))


@router.post("/{rid}/deck", status_code=201)
async def generate_cards(
    rid: UUID, body: RequestAI, db=Depends(store), provider=Depends(get_gemini_provider)
):
    async with chat_in_flight.acquire((db.uid, "study:" + str(rid))):
        row = await one(db, rid)
        combined, sources = await combine(db, row, body)
        result = await assist(
            combined,
            body.model_copy(update={"action": "Flashcards"}),
            provider,
            Cards,
            defaults=await teaching_guidance(db),
        )
        values = deck_fields([make_card(c) for c in result.sections])
        values["metadata"].update(
            source_map=sources,
            source=row["id"],
            source_name=row["title"],
            source_version=version(row),
        )
        return view(
            await create(
                db,
                "deck",
                Fields(title=result.name, subject=row.get("subject") or ""),
                "cards_generated",
                **values,
            )
        )


@router.post("/{rid}/cards")
async def edit_card(rid: UUID, body: EditCard, db=Depends(store)):
    row = await one(db, rid)
    cards = get_cards(row)
    if body.id:
        card = find(cards, body.id)
        card.update(body.card.model_dump(), next=now(), streak=0, sources=[])
    elif len(cards) < 200:
        cards.append(make_card(body.card))
    else:
        raise HTTPException(422, "A deck holds up to 200 cards.")
    return view(await update(db, row, body.version, deck_fields(cards)))


@router.delete("/{rid}/cards/{cid}")
async def delete_card(rid: UUID, cid: UUID, body: Revision, db=Depends(store)):
    row = await one(db, rid)
    cards = get_cards(row)
    cards.remove(find(cards, cid))
    return view(await update(db, row, body.version, deck_fields(cards)))


@router.post("/{rid}/cards/{cid}/review")
async def review_card(rid: UUID, cid: UUID, body: Review, db=Depends(store)):
    row = await one(db, rid)
    cards = get_cards(row)
    card = find(cards, cid)
    review(card, body.known)
    values = deck_fields(cards)
    values["metadata"]["events"] = meta(row).get("events", [])
    event(
        values["metadata"],
        "flashcard_review",
        card_id=str(cid),
        known=body.known,
        due=card["next"],
    )
    return view(await update(db, row, body.version, values))

"""Authenticated identity, preferences and account self-service."""

from typing import Annotated

from core import account
from core import profile_settings as settings
from core.auth import AuthenticatedUser, bearer, get_current_user
from core.learning_profile import Profile, profile, save_profile
from core.mentor_store import Store, store
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials
from starlette.datastructures import UploadFile

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])
User = Annotated[AuthenticatedUser, Depends(get_current_user)]
Database = Annotated[Store, Depends(store)]
Token = Annotated[HTTPAuthorizationCredentials, Depends(bearer)]


@router.get("/me", response_model=AuthenticatedUser)
async def current_user(response: Response, user: User) -> AuthenticatedUser:
    response.headers["Cache-Control"] = "no-store"
    return user


@router.get("/learning-profile")
async def learning_profile(response: Response, db: Database):
    response.headers["Cache-Control"] = "no-store"
    return await profile(db)


@router.put("/learning-profile")
async def update_profile(body: Profile, response: Response, db: Database):
    response.headers["Cache-Control"] = "no-store"
    return await save_profile(db, body)


@router.get("/settings")
async def settings_read(response: Response, db: Database):
    response.headers["Cache-Control"] = "private, no-store"
    return settings.view(*await settings.read(db))


@router.put("/settings")
async def settings_save(body: settings.Changes, response: Response, db: Database):
    response.headers["Cache-Control"] = "private, no-store"
    return await settings.update(db, body)


@router.put("/personal")
async def personal(request: Request, response: Response, db: Database):
    response.headers["Cache-Control"] = "private, no-store"
    size = request.headers.get("content-length", "")
    if not size.isdecimal() or request.headers.get("transfer-encoding"):
        raise HTTPException(411, "Please send a known file size.")
    if len(size) > 8 or int(size) > settings.PHOTO_LIMIT + 16384:
        raise HTTPException(413, "Choose a profile image up to 3 MB.")
    async with request.form(max_files=1, max_fields=3) as form:
        image = form.get("image")
        if (
            set(form) - {"payload", "version", "image", "remove"}
            or (image is not None and not isinstance(image, UploadFile))
            or not all(
                isinstance(form.get(k, ""), str)
                for k in ("payload", "version", "remove")
            )
        ):
            raise HTTPException(422, "Invalid profile fields.")
        return await settings.edit_personal(
            db,
            form.get("payload", ""),
            form.get("version", ""),
            image,
            form.get("remove") == "true",
        )


@router.get("/photo")
async def avatar(db: Database):
    row, _, _ = await settings.read(db)
    return Response(
        await settings.photo(db.uid, row.get("avatar_url")),
        media_type="image/jpeg",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("/export")
async def download(response: Response, db: Database, user: User):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Content-Disposition"] = 'attachment; filename="anvix-data.json"'
    import json
    from fastapi.responses import StreamingResponse
    payload = await account.export(db,user)
    def chunks():
        buffer = bytearray()
        for text in json.JSONEncoder(ensure_ascii=False).iterencode(payload):
            buffer.extend(text.encode("utf-8"))
            if len(buffer)>=65536:
                yield bytes(buffer)
                buffer.clear()
        if buffer:
            yield bytes(buffer)
    return StreamingResponse(chunks(),headers=dict(response.headers),media_type="application/json")


@router.delete("/account")
async def delete_account(body: account.Erase, user: User, token: Token):
    return await account.erase(user, token.credentials)

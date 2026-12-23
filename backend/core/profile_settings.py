"""Owner-scoped profile settings. Only teaching defaults may enter AI prompts."""

import io
import json
import re
from datetime import date
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from typing import Literal
from uuid import UUID, uuid4

import httpx
from fastapi import HTTPException
from PIL import Image, ImageOps
from pydantic import Field, ValidationError, model_validator
from starlette.concurrency import run_in_threadpool

from core.config import get_settings
from core.learning_profile import PREFIX, Label, Level, Profile, StoredLearning, Strict
from core.mentor_store import now

PHOTO_LIMIT = 3 * 1024 * 1024
PHOTO_TYPES = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}
PHOTO_KEY = re.compile(r"avatar-[a-f0-9]{32}\.jpg")


class Contact(Strict):
    phone: str = Field(default="", max_length=24)
    country: str = Field(default="", max_length=90)
    state: str = Field(default="", max_length=90)
    city: str = Field(default="", max_length=90)
    bio: str = Field(default="", max_length=480)

    @model_validator(mode="after")
    def validate_phone(self):
        if self.phone and (
            not re.fullmatch(r"\+?[0-9 ()-]+", self.phone)
            or not 7 <= sum(c.isdigit() for c in self.phone) <= 15
        ):
            raise ValueError("Invalid phone number")
        return self


class Personal(Contact):
    full_name: str = Field(min_length=2, max_length=100)
    education_level: str = Field(default="", max_length=100)

    @model_validator(mode="after")
    def name(self):
        self.full_name = self.full_name.strip()
        if len(self.full_name) < 2 or not self.full_name.isprintable():
            raise ValueError("Enter a valid full name")
        return self


class Education(Strict):
    level: Level | None = None
    course: str = Field(default="", max_length=100)
    institution: str = Field(default="", max_length=140)
    specialization: str = Field(default="", max_length=120)
    year: str = Field(default="", max_length=50)
    exam: str = Field(default="", max_length=100)
    target: date | None = None
    subjects: str = Field(default="", max_length=240)
    skills: str = Field(default="", max_length=240)


class Teaching(Strict):
    style: Literal[
        "Simple",
        "Beginner friendly",
        "Advanced",
        "Detailed",
        "Step by step",
        "Practical",
        "Exam focused",
    ] = "Step by step"
    formats: list[
        Literal[
            "Text",
            "Visuals",
            "Real-world examples",
            "Simulations",
            "Practice questions",
        ]
    ] = Field(default_factory=list, max_length=5)
    pace: Literal["Slow", "Balanced", "Fast"] = "Balanced"
    difficulty: Literal["Adaptive", "Beginner", "Intermediate", "Advanced"] = "Adaptive"
    language: Literal["English", "Hindi", "Hinglish", "Marathi"] = "English"
    daily_minutes: int = Field(default=45, ge=10, le=360)
    simulation_days: int = Field(default=7, ge=7, le=14)
    voice: bool = True
    captions: bool = True
    autoplay: bool = True


class Notices(Strict):
    timezone: str = Field(default="Asia/Kolkata", max_length=64)
    at: str = Field(default="08:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    quiet_start: str = Field(default="22:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    quiet_end: str = Field(default="07:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    assessments: bool = False
    pending: bool = False

    @model_validator(mode="after")
    def timezone_exists(self):
        try:
            ZoneInfo(self.timezone)
        except (ValueError, ZoneInfoNotFoundError):
            raise ValueError("Choose an available time zone.") from None
        return self

    study: bool = False
    revision: bool = False
    practice: bool = False
    simulations: bool = False
    progress: bool = False
    product: bool = False


class Appearance(Strict):
    theme: Literal["Light", "Dark", "System"] = "Light"
    reduced_motion: bool = False
    large_text: bool = False


class Settings(Strict):
    agenda: dict = Field(default_factory=dict)
    contact: Contact = Field(default_factory=Contact)
    education: dict[Label, Education] = Field(default_factory=dict, max_length=24)
    teaching: Teaching = Field(default_factory=Teaching)
    notifications: Notices = Field(default_factory=Notices)
    appearance: Appearance = Field(default_factory=Appearance)
    previous_goal: str = ""


class Changes(Strict):
    version: str | None
    education_level: str | None = Field(default=None, max_length=100)
    learning: Profile | None = None
    education: dict[Label, Education] | None = Field(default=None, max_length=24)
    teaching: Teaching | None = None
    notifications: Notices | None = None
    appearance: Appearance | None = None

    @model_validator(mode="after")
    def sections(self):
        if self.education is not None and (
            not self.learning or set(self.education) - set(self.learning.domains)
        ):
            raise ValueError("Invalid education domain")
        if not any((self.learning, self.teaching, self.notifications, self.appearance)):
            raise ValueError("No settings submitted")
        return self


def unpack(value):
    value = value or ""
    if not value.startswith(PREFIX):
        return (
            {
                "domains": [],
                "goals": [value] if value.strip() and len(value) <= 90 else [],
                "level": "Beginner",
                "details": {},
                "deferred": False,
            },
            Settings(previous_goal=value),
        )
    try:
        data = json.loads(value[len(PREFIX) :])
        options = Settings.model_validate(data.pop("settings", {}))
        return StoredLearning.model_validate(data).model_dump(), options
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(
            409, "Your saved profile needs review. No fields were overwritten."
        ) from None


async def read(db):
    rows = await db.rows(
        "profiles",
        params={
            "select": "full_name,avatar_url,education_level,learning_goal,updated_at"
        },
    )
    if not rows:
        raise HTTPException(409, "Your profile is unavailable. Please sign in again.")
    row = rows[0]
    learning, settings = unpack(row.get("learning_goal"))
    return row, learning, settings


def view(row, learning, settings):
    avatar = row.get("avatar_url") or ""
    return dict(
        version=row.get("updated_at"),
        learning={**learning, "legacy": settings.previous_goal},
        photo=avatar if PHOTO_KEY.fullmatch(avatar) else None,
        personal=dict(
            full_name=row.get("full_name") or "",
            education_level=row.get("education_level") or "",
            **settings.contact.model_dump(),
        ),
        **settings.model_dump(mode="json", exclude={"contact", "previous_goal"}),
    )


async def write(db, row, learning, settings, changes):
    stamp = row.get("updated_at")
    updates = {
        **changes,
        "updated_at": now(),
        "learning_goal": PREFIX
        + json.dumps(
            {**learning, "settings": settings.model_dump(mode="json")},
            ensure_ascii=False,
        ),
    }
    result = await db.rows(
        "profiles",
        "PATCH",
        {"updated_at": "eq." + stamp if stamp else "is.null"},
        updates,
    )
    if not result:
        raise HTTPException(
            409, "Your profile changed elsewhere. Reload before saving."
        )
    return view(result[0], learning, settings)


def check_version(row, version):
    if row.get("updated_at") != version:
        raise HTTPException(
            409, "Your profile changed elsewhere. Reload before saving."
        )


def default_level(learning, settings, domain):
    if settings.teaching.difficulty != "Adaptive":
        return settings.teaching.difficulty
    return settings.education.get(domain, Education()).level or learning["level"]


def guidance(preference):
    # Strictly enumerated values only. Contact and education records are private.
    script = " in Devanagari script" if preference.language != "English" else ""
    if preference.language == "Hinglish":
        script = " (Use BOTH scripts. Casual Hindi grammar MUST be in Devanagari, never Romanised. Blend familiar English technical words in Latin script. For rhythm only: चलो, इसे एक simple example से समझते हैं।)"
    return (
        f"REQUIRED OUTPUT LANGUAGE: {preference.language}{script}. "
        f"Write all explanations, text, feedback, questions and EVERY narration segment in {preference.language}{script}. "
        "Keep technical terms, units and formulas intact. Explain difficult terms simply. Never guess missing facts. Follow this language "
        "even when the student's question or source is in another language. "
        f"Style: {preference.style}. Pace: {preference.pace}. "
        f"Prefer {', '.join(preference.formats) or 'suitable formats'} when supported. "
        f"Default difficulty: {preference.difficulty}. Explicit task, level or language choices take priority. "
        "Keep schema keys, enums, code, names and exact source quotations unchanged."
    )


async def teaching_guidance(db):
    try:
        _, _, settings = await read(db)
    except HTTPException as exc:
        if exc.status_code in (401, 403):
            raise
        return ""
    return guidance(settings.teaching)


async def update(db, body):
    row, learning, settings = await read(db)
    check_version(row, body.version)
    if body.learning:
        learning = body.learning.model_dump()
        settings.education = {
            k: v for k, v in settings.education.items() if k in learning["domains"]
        }
    for key in ("teaching", "education", "notifications", "appearance"):
        if getattr(body, key) is not None:
            setattr(settings, key, getattr(body, key))
    return await write(
        db,
        row,
        learning,
        settings,
        {"education_level": body.education_level}
        if body.education_level is not None
        else {},
    )


def normalize(data, mime):
    if len(data) > PHOTO_LIMIT:
        raise HTTPException(413, "Select a photo up to 3 MB.")
    try:
        with Image.open(io.BytesIO(data), formats=list(PHOTO_TYPES.values())) as image:
            if (
                image.width * image.height > 16000000
                or image.format != PHOTO_TYPES.get(mime)
                or getattr(image, "is_animated", False)
            ):
                raise ValueError
            crop = ImageOps.fit(
                ImageOps.exif_transpose(image).convert("RGB"), (512, 512)
            )
            out = io.BytesIO()
            crop.save(out, format="JPEG", quality=88)
            return out.getvalue()
    except (
        ValueError,
        OSError,
        SyntaxError,
        Image.DecompressionBombError,
        OverflowError,
    ):
        raise HTTPException(
            415, "Choose a valid still JPG, PNG or WebP photo up to 16 megapixels."
        ) from None


def admin_client():
    cfg = get_settings()
    secret = cfg.supabase_service_role_key
    if not secret or not cfg.supabase_url.startswith("https://"):
        raise HTTPException(503, "Private account services are not configured.")
    return httpx.AsyncClient(
        base_url=cfg.supabase_url.rstrip("/") + "/",
        timeout=25,
        headers={"apikey": secret, "Authorization": "Bearer " + secret},
        follow_redirects=False,
    )


async def photo(uid, key, method="GET", data=None):
    if not key or not PHOTO_KEY.fullmatch(key):
        raise HTTPException(404, "No profile photo.")
    try:
        async with admin_client() as client:
            res = await client.request(
                method,
                f"storage/v1/object/anvix-study/{UUID(uid)}/{key}",
                content=data,
                headers={"Content-Type": "image/jpeg"},
            )
            if res.is_success:
                return res.content
            if (
                method == "DELETE"
                and res.status_code in (400, 404)
                and str(res.json().get("statusCode")) == "404"
            ):
                return
            if method == "GET" and res.status_code in (400, 404):
                raise HTTPException(404, "No profile photo.")
    except (httpx.HTTPError, ValueError):
        pass
    raise HTTPException(503, "Private photo storage is unavailable. Please retry.")


async def edit_personal(db, payload, version, upload, remove):
    try:
        parsed = Personal.model_validate_json(payload)
    except ValidationError:
        raise HTTPException(
            422, "Check the full name, phone number and field lengths."
        ) from None
    row, learning, settings = await read(db)
    check_version(row, version or None)
    settings.contact = Contact(
        **parsed.model_dump(exclude={"full_name", "education_level"})
    )
    changes = parsed.model_dump(include={"full_name", "education_level"})
    old = row.get("avatar_url") or ""
    if upload:
        image = await run_in_threadpool(
            normalize, await upload.read(PHOTO_LIMIT + 1), upload.content_type
        )
        key = f"avatar-{uuid4().hex}.jpg"
        await photo(db.uid, key, "POST", image)
        changes["avatar_url"] = key
    elif remove:
        changes["avatar_url"] = None
    try:
        result = await write(db, row, learning, settings, changes)
    except HTTPException as exc:
        if upload and exc.status_code in (403, 409):
            await photo(db.uid, key, "DELETE")
        raise
    if (upload or remove) and PHOTO_KEY.fullmatch(old):
        try:
            await photo(db.uid, old, "DELETE")
        except HTTPException:
            result["warning"] = (
                "Profile saved. Cleanup of the previous private image failed."
            )
    return result

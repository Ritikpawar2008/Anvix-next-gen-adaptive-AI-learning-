"""Bounded study uploads. Object keys are derived only from authenticated and typed UUIDs."""

import os
import io
import re
from pathlib import PurePosixPath
from uuid import UUID
from zipfile import ZipFile

import httpx
from defusedxml.ElementTree import fromstring
from fastapi import HTTPException
from PIL import Image
from pypdf import PdfReader

from core.config import get_settings

LIMIT = (4 if os.getenv('VERCEL') else 10) * 1024 * 1024
MIME = {
    "txt": "text/plain",
    "md": "text/markdown",
    "pdf": "application/pdf",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
}
OFFICE = {"docx": "word/document.xml", "pptx": "ppt/presentation.xml"}


def validate(data, ext):
    if not data or ext not in MIME:
        raise HTTPException(
            415, "Choose a nonempty PDF, DOCX, PPTX, text, Markdown or supported image."
        )
    if len(data) > LIMIT:
        raise HTTPException(413, f"Maximum file size is {LIMIT//1048576} MB.")
    try:
        if ext in ("txt", "md"):
            text = data.decode("utf-8-sig")
            if not text.strip() or re.search(r"[\x00-\x08\x0b-\x0c\x0e-\x1f]", text):
                raise ValueError
            if len(text) > 250000:
                raise HTTPException(
                    413, "Split text into files under 250,000 characters."
                )
        elif ext == "pdf":
            if not data.startswith(b"%PDF-") or b"%%EOF" not in data[-1024:]:
                raise ValueError
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted or not 1 <= len(reader.pages) <= 100:
                raise HTTPException(422, "Choose an unlocked PDF with 1–100 pages.")
        elif ext in OFFICE:
            if not data.startswith(b"PK\x03\x04"):
                raise ValueError
            with ZipFile(io.BytesIO(data)) as z:
                files = z.infolist()
                if (
                    len(files) > 2000
                    or sum(i.file_size for i in files) > 40000000
                    or any(
                        i.flag_bits & 1
                        or ".." in PurePosixPath(i.filename).parts
                        or i.filename.lower().endswith("vbaproject.bin")
                        for i in files
                    )
                ):
                    raise ValueError
                parts = fromstring(z.read("[Content_Types].xml"))
                if not any(
                    p.get("PartName") == "/" + OFFICE[ext]
                    and p.get("ContentType") == MIME[ext] + ".main+xml"
                    for p in parts
                ):
                    raise ValueError
                fromstring(z.read(OFFICE[ext]))
        else:
            with Image.open(io.BytesIO(data)) as im:
                if (
                    im.width * im.height > 16000000
                    or Image.MIME.get(im.format) != MIME[ext]
                ):
                    raise ValueError
                im.verify()
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            415, "The file is damaged, unsafe or does not match its extension."
        ) from None


async def storage(uid, rid, method, data=None):
    cfg = get_settings()
    secret = cfg.supabase_service_role_key
    if not cfg.supabase_url.startswith("https://") or not secret:
        raise HTTPException(503, "Private study storage is not configured.")
    path = f"{UUID(str(uid))}/{UUID(str(rid))}"
    root = cfg.supabase_url.rstrip("/") + "/storage/v1/object/anvix-study/"
    try:
        async with httpx.AsyncClient(
            timeout=35,
            follow_redirects=False,
            headers={
                "apikey": secret,
                "Authorization": "Bearer " + secret,
                "Content-Type": "application/octet-stream",
            },
        ) as client:
            r = await client.request(method, root + path, content=data)
            if r.is_success:
                return r.content
            if (
                method == "DELETE"
                and r.status_code in (400, 404)
                and str(r.json().get("statusCode")) == "404"
            ):
                return
            if method == "GET" and r.status_code in (400, 404):
                raise HTTPException(
                    404, "Original file unavailable. Check private storage."
                )
    except (httpx.HTTPError, ValueError):
        pass
    raise HTTPException(
        503, "Private storage unavailable. Check the anvix-study bucket and retry."
    )

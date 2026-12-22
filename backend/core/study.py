"""Study resources in the deployed smart_notes schema. All rows use the user's JWT."""

import base64
import io
import json
from typing import Annotated
from urllib.parse import urlsplit
from uuid import UUID, uuid4

from fastapi import HTTPException
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from core.mentor_store import now

TABLE = "smart_notes"
Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=80)]
Title = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)
]
Text = Annotated[str, StringConstraints(max_length=250000)]
SELECT = "verified:metadata->syllabus->>subjects,id,title,subject,source_type,created_at,updated_at," + ",".join(
    f"{k}:metadata->{k}"
    for k in (
        "folder",
        "tags",
        "pinned",
        "opened",
        "status",
        "ext",
        "count",
        "due",
        "version",
    )
)


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Fields(Strict):
    title: Title
    subject: Short = ""
    folder: Short = ""
    tags: list[Short] = Field(default_factory=list, max_length=20)
    pinned: bool = False


class Write(Fields):
    version: str = Field(max_length=80)
    editor: dict | None = None
    pages: list[Text] | None = Field(default=None, max_length=100)


class Revision(Strict):
    version: str = Field(max_length=80)


def plain(doc):
    """Whitelist Tiptap's document structure. Never accept HTML, remote images or styles."""
    if len(json.dumps(doc, ensure_ascii=False)) > 1700000 or doc.get("type") != "doc":
        raise HTTPException(
            422, "Invalid or oversized note. Keep inline images under 1 MB in total."
        )
    output = []

    def walk(node, depth):
        if not isinstance(node, dict) or depth > 24:
            raise ValueError
        kind = node["type"]
        if kind not in (
            "doc",
            "heading",
            "paragraph",
            "text",
            "bold",
            "bulletList",
            "orderedList",
            "listItem",
            "taskList",
            "taskItem",
            "codeBlock",
            "blockquote",
            "image",
            "table",
            "tableHeader",
            "tableRow",
            "tableCell",
            "horizontalRule",
            "hardBreak",
        ):
            raise ValueError
        attrs = node.get("attrs", {})
        if not isinstance(attrs, dict) or any(
            key
            not in (
                "level",
                "start",
                "type",
                "checked",
                "language",
                "src",
                "alt",
                "title",
                "width",
                "height",
                "colspan",
                "rowspan",
                "colwidth",
                "align",
            )
            for key in attrs
        ):
            raise ValueError
        if kind == "image":
            prefix, data = attrs["src"].split(",", 1)
            if prefix not in (
                "data:image/jpeg;base64",
                "data:image/png;base64",
                "data:image/webp;base64",
            ):
                raise ValueError
            with Image.open(io.BytesIO(base64.b64decode(data, validate=True))) as im:
                if (
                    im.width * im.height > 12000000
                    or Image.MIME[im.format] != prefix[5:-7]
                ):
                    raise ValueError
                im.verify()
        if kind == "text":
            output.append(node["text"])
        for mark in node.get("marks", []):
            if mark["type"] not in (
                "bold",
                "italic",
                "underline",
                "strike",
                "code",
                "link",
            ):
                raise ValueError
            if mark["type"] == "link":
                url = urlsplit(mark["attrs"]["href"])
                if url.scheme not in ("http", "https") or not url.hostname:
                    raise ValueError
        for child in node.get("content", []):
            walk(child, depth + 1)
        if kind in ("paragraph", "heading", "hardBreak", "codeBlock"):
            output.append("\n")

    try:
        walk(doc, 0)
        result = "".join(output).strip()
        if len(result) > 250000 or "\x00" in result:
            raise ValueError
        return result
    except (
        KeyError,
        TypeError,
        ValueError,
        OSError,
        Image.DecompressionBombError,
        SyntaxError,
    ):
        raise HTTPException(
            422,
            "Unsupported formatting, image or link. Use HTTP(S) links and local images.",
        ) from None


def text_doc(text):
    return {
        "type": "doc",
        "content": [
            {
                "type": "paragraph",
                **({"content": [{"type": "text", "text": line}]} if line else {}),
            }
            for line in text.split("\n")
        ],
    }


def meta(item):
    return item.get("metadata") or {}


def version(item):
    return meta(item).get("version") or item["updated_at"]


def view(item):
    return {k: v for k, v in item.items() if k not in ("user_id", "file_path")} | {
        "version": version(item)
    }


def fields(body):
    return {
        "title": body.title,
        "subject": body.subject,
        "metadata": body.model_dump(include={"folder", "tags", "pinned"}),
    }


def event(data, name, **details):
    data["events"] = [*data.get("events", []), {"kind": name, "at": now(), **details}]


async def one(db, rid):
    rows = await db.rows(TABLE, params={"id": "eq." + str(UUID(str(rid)))})
    if not rows:
        raise HTTPException(404, "Study resource not found.")
    return rows[0]


async def create(db, kind, body, action, **extra):
    values = fields(body)
    data = {
        **values["metadata"],
        "opened": now(),
        "version": str(uuid4()),
        **extra.pop("metadata", {}),
    }
    event(data, action)
    return (
        await db.rows(
            TABLE,
            "POST",
            body={**values, "source_type": kind, **extra, "metadata": data},
        )
    )[0]


def check(item, expected):
    if version(item) != expected:
        raise HTTPException(
            409, "Changed in another tab. Reopen the latest version before editing."
        )


async def update(db, item, expected, changes, opened=False, delete=False):
    check(item, expected)
    query = {"id": "eq." + item["id"], "updated_at": "eq." + item["updated_at"]}
    if not delete:
        data = {**meta(item), **changes.get("metadata", {})}
        if "extracted_text" in changes and changes["extracted_text"] != item.get("extracted_text"):
            data.pop("syllabus", None)
        if opened:
            data["opened"] = now()
        else:
            data["version"] = str(uuid4())
            changes["updated_at"] = now()
        changes["metadata"] = data
    rows = await db.rows(
        TABLE, "DELETE" if delete else "PATCH", query, None if delete else changes
    )
    if not rows:
        raise HTTPException(409, "Resource changed. Reload before trying again.")
    return rows[0]


async def library(db, search=""):
    params = {"select": SELECT, "order": "created_at.desc,id", "limit": 200}
    if search.strip():
        import re

        term = re.sub(r"[^\w\s-]", " ", search.strip()).strip()
        if not term:
            return []
        token = "ilike.*" + term.replace("_", r"\_") + "*"
        params["or"] = (
            "("
            + ",".join(
                c + "." + token
                for c in (
                    "title",
                    "content",
                    "subject",
                    "extracted_text",
                    "metadata->>tags",
                    "metadata->>folder",
                )
            )
            + ")"
        )
    rows = []
    while True:
        batch = await db.rows(TABLE, params={**params, "offset": len(rows)})
        rows.extend(batch)
        if len(batch) < 200:
            break
    return rows


async def resolve_material(db, documents):
    """Load links under the active owner each turn; no text is copied into the canvas."""
    resolved = []
    for link in documents:
        if not link.get("study"):
            resolved.append(link)
            continue
        try:
            item = await one(db, link["id"])
        except HTTPException as error:
            if error.status_code == 404:
                raise HTTPException(
                    409,
                    "A linked study source was removed. Detach it before continuing.",
                ) from None
            raise
        data = (
            item.get("extracted_text")
            if item["source_type"] == "document"
            else item.get("content")
        )
        if not data or not data.strip() or item["source_type"] == "deck":
            raise HTTPException(422, "Add or extract text in Notes & Study first.")
        resolved.append(
            {
                "chunks": [
                    {
                        "source": f"{item['title']} · section {n}",
                        "text": part[i : i + 1200],
                    }
                    for n, part in enumerate(data.split("\f"), 1)
                    for i in range(0, len(part), 1100)
                ]
            }
        )
    return resolved

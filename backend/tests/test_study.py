import asyncio
import base64
import io
from uuid import uuid4

import pytest
from core.material import retrieve
from core.study import check, plain, resolve_material, text_doc
from core.study_cards import CardText, make_card, review
from core.study_files import validate
from fastapi import HTTPException
from fastapi.testclient import TestClient
from main import app
from PIL import Image
from routers import learning_twin


def test_ownership_required():
    client = TestClient(app)
    for method, path in [
        ("GET", ""),
        ("POST", ""),
        ("POST", "/upload"),
        ("DELETE", "/" + str(uuid4())),
        ("GET", "/" + str(uuid4()) + "/file"),
    ]:
        assert client.request(method, "/api/v1/notes" + path).status_code == 401
    assert client.get("/api/v1/twin/study").status_code == 401


def test_mentor_links_use_live_text_and_twin_records_evidence():
    key = str(uuid4())

    class DB:
        current = "First"

        async def rows(self, table, params):
            assert table == "smart_notes"
            if "id" not in params:
                return [{"events": [{"kind": "note_created"}]}]
            assert params["id"] == "eq." + key
            return [
                {
                    "source_type": "document",
                    "extracted_text": self.current,
                    "title": "Test",
                }
            ]

    db = DB()
    docs = [{"id": key, "study": True}]
    assert asyncio.run(resolve_material(db, docs))[0]["chunks"][0]["text"] == "First"
    db.current = "Page one\fEdited page"
    assert (
        retrieve(asyncio.run(resolve_material(db, docs)), "Edited")[0]["source"]
        == "Test · section 2"
    )
    assert "chunks" not in docs[0]
    from fastapi import Response

    result = asyncio.run(learning_twin.study_activity(Response(), db))
    assert result[0]["events"][0]["kind"] == "note_created"


def test_rich_text_security_and_images():
    assert plain(text_doc("one\ntwo")) == "one\ntwo"
    for url in ["javascript:alert(1)", "data:text/html,bad"]:
        doc = text_doc("click")
        doc["content"][0]["content"][0]["marks"] = [
            {"type": "link", "attrs": {"href": url}}
        ]
        with pytest.raises(HTTPException):
            plain(doc)
    with pytest.raises(HTTPException):
        plain(
            {
                "type": "doc",
                "content": [
                    {"type": "image", "attrs": {"src": "https://example.org/a.png"}}
                ],
            }
        )
    buf = io.BytesIO()
    Image.new("RGB", (20, 10)).save(buf, format="PNG")
    src = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    assert (
        plain({"type": "doc", "content": [{"type": "image", "attrs": {"src": src}}]})
        == ""
    )
    validate(buf.getvalue(), "png")


def test_revision_check_and_review_history():
    with pytest.raises(HTTPException) as e:
        check({"metadata": {"version": "new"}}, "old")
    assert e.value.status_code == 409
    card = make_card(CardText(question="A?", answer="B"))
    review(card, True)
    review(card, True)
    assert card["streak"] == 2
    review(card, False)
    assert len(card["reviews"]) == 3 and card["streak"] == 0


@pytest.mark.parametrize("ext", ["pdf", "png", "jpg", "webp", "docx", "pptx", "exe"])
def test_reject_extension_mismatch(ext):
    with pytest.raises(HTTPException):
        validate(b"plain text", ext)

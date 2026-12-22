from datetime import datetime, timedelta, timezone
from uuid import UUID, uuid4

from fastapi import HTTPException
from pydantic import Field

from core.study import Revision, Strict, Title, meta, now


class CardText(Strict):
    question: str = Field(min_length=1, max_length=700, pattern=r"\S")
    answer: str = Field(min_length=1, max_length=2000, pattern=r"\S")


class Generated(CardText):
    sources: list[int] = Field(min_length=1, max_length=100)


class Cards(Strict):
    name: Title
    sections: list[Generated] = Field(min_length=1, max_length=30)


class EditCard(Revision):
    card: CardText
    id: UUID | None = None


class Review(Revision):
    known: bool


def make_card(body):
    return {
        **body.model_dump(),
        "id": str(uuid4()),
        "reviews": [],
        "streak": 0,
        "next": now(),
    }


def get_cards(row):
    if row["source_type"] != "deck":
        raise HTTPException(422, "Choose a flashcard deck.")
    return meta(row)["cards"]


def find(cards, cid):
    for card in cards:
        if card["id"] == str(cid):
            return card
    raise HTTPException(404, "Card not found.")


def review(card, known):
    at = datetime.now(timezone.utc)
    card["reviews"].append({"at": at.isoformat(), "known": known})
    card["streak"] = card["streak"] + 1 if known else 0
    days = (1, 3, 7, 14, 30)[min(4, card["streak"] - 1)] if known else 1
    card["next"] = (at + timedelta(days=days)).isoformat()


def deck_fields(cards):
    return {
        "content": "\n".join(c["question"] + "\n" + c["answer"] for c in cards),
        "metadata": {
            "cards": cards,
            "count": len(cards),
            "due": min((c["next"] for c in cards), default=None),
        },
    }

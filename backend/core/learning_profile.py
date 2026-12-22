"""Versioned multi-interest preferences in the deployed profiles.learning_goal text column."""

from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

Level = Literal["Beginner", "Intermediate", "Advanced", "Professional"]
Label = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=90)
]
PREFIX = "ANVIX/learning-v1:"


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class StoredLearning(Strict):
    domains: list[Label] = Field(default_factory=list, max_length=24)
    goals: list[Label] = Field(default_factory=list, max_length=16)
    level: Level = "Beginner"
    details: dict[Label, Annotated[str, StringConstraints(max_length=240)]] = Field(
        default_factory=dict, max_length=24
    )
    deferred: bool = False

    @model_validator(mode="after")
    def clean(self):
        for values in (self.domains, self.goals):
            if len(set(v.casefold() for v in values)) != len(values):
                raise ValueError("Duplicate selection")
        if set(self.details) - set(self.domains):
            raise ValueError("Unknown domain")
        return self


class Profile(StoredLearning):
    @model_validator(mode="after")
    def complete(self):
        if not self.deferred and not (self.domains and self.goals):
            raise ValueError("Choose a domain and goal")
        return self


async def profile(db):
    from core.profile_settings import read

    _, learning, preferences = await read(db)
    return {**learning, "legacy": preferences.previous_goal}


async def save_profile(db, body):
    from core.profile_settings import read, write

    row, _, settings = await read(db)
    settings.education = {
        k: v for k, v in settings.education.items() if k in body.domains
    }
    return (await write(db, row, body.model_dump(), settings, {}))["learning"]

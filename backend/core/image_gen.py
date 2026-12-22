"""Optional Layer-A educational image generation via configured Gemini image models.

Uses mentor_reliability verification, cooldown, and fallback. Returns None cleanly when
image generation is unavailable (e.g. Free Tier quota 0) so the rich SVG illustration
library handles Layer A without fabricating images or pretending text is an image.
"""
from __future__ import annotations

import asyncio
import hashlib
import time
from dataclasses import dataclass

from google import genai

from core.mentor_reliability import ModelCandidate, RetryPolicy, recover_candidates

_VERIFY_CACHE: dict[tuple[str, str], tuple[bool, float]] = {}
_VERIFIED_TTL = 600.0
_UNAVAILABLE_TTL = 120.0


@dataclass(frozen=True)
class GeneratedIllustration:
    data: bytes
    mime_type: str
    model: str


def _key_scope(api_key: str) -> str:
    return hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:16]


def _model_list(primary: str, fallbacks: str) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for raw in [primary, *(fallbacks or "").split(",")]:
        name = (raw or "").strip()
        if name and name not in seen:
            seen.add(name)
            out.append(name)
    return out


class _ImageCandidateAdapter:
    def __init__(self, client, scope: str) -> None:
        self._client = client
        self.cache_scope = scope
        self.provider_name = "gemini-image"
        self.is_configured = True

    async def verify_model(self, model_name: str) -> bool:
        now = time.monotonic()
        key = (self.cache_scope, model_name)
        cached = _VERIFY_CACHE.get(key)
        if cached is not None and cached[1] > now:
            return cached[0]
        ref = model_name if model_name.startswith("models/") else f"models/{model_name}"
        try:
            info = await self._client.models.get(model=ref)
        except Exception as exc:
            if getattr(exc, "code", None) == 404:
                _VERIFY_CACHE[key] = (False, now + _UNAVAILABLE_TTL)
                return False
            raise
        actions = getattr(info, "supported_actions", None)
        ok = actions is None or not isinstance(actions, (list, tuple, set)) or "generateContent" in {str(a) for a in actions}
        _VERIFY_CACHE[key] = (ok, now + (_VERIFIED_TTL if ok else _UNAVAILABLE_TTL))
        return ok


async def generate_educational_image(settings, prompt: str) -> GeneratedIllustration | None:
    """Attempt real image generation via configured image models; return None if unavailable."""
    models = _model_list(
        getattr(settings, "mentor_image_model", ""),
        getattr(settings, "mentor_image_fallback_model", ""),
    )
    if not models or not settings.gemini_configured or not prompt.strip():
        return None
    api_key = settings.gemini_api_key.strip()
    scope = f"gemini-image:{_key_scope(api_key)}"
    policy = RetryPolicy(
        max_retries=len(models),
        total_seconds=35.0,
        first_chunk_timeout=20.0,
        backoff_base=0.5,
        backoff_max=2.0,
        verify_timeout=5.0,
    )
    safe_prompt = (
        "Clean educational textbook diagram illustration on a pure white background, "
        "accurate scientific proportions, crisp line art, muted educational colors, "
        "no text labels, no watermarks: " + prompt.strip()[:400]
    )
    try:
        async with genai.Client(
            api_key=api_key,
            http_options={"retry_options": {"attempts": 1}},
        ).aio as client:
            adapter = _ImageCandidateAdapter(client, scope)
            candidates = [
                ModelCandidate(
                    provider=adapter,
                    model=name,
                    role="primary" if i == 0 else "fallback" if i == 1 else f"fallback_{i}",
                    requires_verification=i > 0,
                )
                for i, name in enumerate(models)
            ]

            async def attempt(candidate: ModelCandidate, timeout: float):
                async with asyncio.timeout(timeout):
                    response = await client.models.generate_content(
                        model=candidate.model,
                        contents=safe_prompt,
                        config={"response_modalities": ["IMAGE"]},
                    )
                for part in (response.candidates[0].content.parts or []):
                    inline = getattr(part, "inline_data", None)
                    if inline and inline.data and str(inline.mime_type).startswith("image/"):
                        return GeneratedIllustration(
                            data=inline.data,
                            mime_type=str(inline.mime_type),
                            model=candidate.model,
                        )
                raise ValueError("Empty image response")

            return await recover_candidates(candidates, attempt, None, lambda: False, policy=policy)
    except Exception:
        return None

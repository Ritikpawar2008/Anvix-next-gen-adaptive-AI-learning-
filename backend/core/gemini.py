"""Safe lazy-initialized wrapper around the official google-genai SDK."""

import hashlib
import time
from typing import Optional
from google import genai
from core.config import Settings, get_settings

_VERIFIED_TTL_SECONDS = 600.0
_UNAVAILABLE_TTL_SECONDS = 60.0
_model_verification_cache: dict[tuple[str, str, str], tuple[bool, float]] = {}


def _key_fingerprint(api_key: str) -> str:
    """Return a non-reversible short digest for scoping in-memory caches."""
    return hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:16]


def reset_model_cache() -> None:
    """Clear in-memory model verification cache (used by tests)."""
    _model_verification_cache.clear()


def _supports_generation(model_info: object) -> bool:
    """Confirm model metadata permits generateContent when actions are listed."""
    actions = getattr(model_info, "supported_actions", None)
    if actions is None:
        return True
    if not isinstance(actions, (list, tuple, set)):
        return True
    normalized = {str(a).strip() for a in actions}
    return "generateContent" in normalized


class GeminiNotConfiguredError(RuntimeError):
    """Raised when an AI operation is requested without GEMINI_API_KEY set."""


class GeminiClientProvider:
    """Provides a lazily constructed google.genai.Client without leaking credentials."""

    provider_name = "gemini"

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: Optional[genai.Client] = None

    @property
    def is_configured(self) -> bool:
        """Return True if GEMINI_API_KEY is present."""
        return self._settings.gemini_configured

    @property
    def default_model(self) -> str:
        """Return configured default Gemini model identifier."""
        return self._settings.gemini_default_model.strip()

    @property
    def fallback_models(self) -> list[str]:
        """Return ordered fallback model identifiers from a single or comma-separated env value."""
        raw = self._settings.gemini_fallback_model or ""
        primary = self.default_model
        seen: set[str] = {primary}
        out: list[str] = []
        for item in raw.split(","):
            name = item.strip()
            if name and name not in seen:
                seen.add(name)
                out.append(name)
        return out

    @property
    def fallback_model(self) -> str:
        """Return first configured fallback Gemini model identifier (empty disables fallback)."""
        items = self.fallback_models
        return items[0] if items else ""

    @property
    def cache_scope(self) -> str:
        """Return a non-sensitive cache scope bound to provider name and API key digest."""
        return f"{self.provider_name}:{_key_fingerprint(self._settings.gemini_api_key.strip())}"

    @property
    def reliability_settings(self) -> dict[str, float | int]:
        """Return bounded retry and timeout knobs from environment settings."""
        return {
            "max_retries": self._settings.gemini_max_retries,
            "total_seconds": self._settings.gemini_request_timeout_seconds,
            "first_chunk_timeout": self._settings.gemini_first_chunk_timeout_seconds,
            "backoff_base": self._settings.gemini_backoff_base_seconds,
            "backoff_max": self._settings.gemini_backoff_max_seconds,
            "verify_timeout": self._settings.gemini_verify_timeout_seconds,
        }

    def status_summary(self) -> dict[str, object]:
        """Return non-sensitive Gemini configuration status."""
        return {
            "configured": self.is_configured,
            "default_model": self.default_model,
            "fallback_configured": bool(self.fallback_model and self.fallback_model != self.default_model),
            "sdk": "google-genai",
        }

    def get_client(self) -> genai.Client:
        """Return an authenticated google-genai Client or raise GeminiNotConfiguredError."""
        if not self.is_configured:
            raise GeminiNotConfiguredError(
                "GEMINI_API_KEY is not configured in backend/.env."
            )
        if self._client is None:
            # Keep SDK-level retries disabled so our reliability layer owns backoff,
            # Retry-After, per-model quota handling, status updates, and fallback.
            self._client = genai.Client(
                api_key=self._settings.gemini_api_key.strip(),
                http_options={"retry_options": {"attempts": 1}},
            )
        return self._client

    async def verify_model(self, model_name: str) -> bool:
        """Verify that model_name exists, is accessible to this API key, and supports generateContent."""
        name = (model_name or "").strip()
        if not name or not self.is_configured:
            return False
        cache_key = (self.provider_name, _key_fingerprint(self._settings.gemini_api_key.strip()), name)
        now = time.monotonic()
        cached = _model_verification_cache.get(cache_key)
        if cached is not None and cached[1] > now:
            return cached[0]
        model_ref = name if name.startswith("models/") else f"models/{name}"
        try:
            info = await self.get_client().aio.models.get(model=model_ref)
        except Exception as exc:
            code = getattr(exc, "code", None)
            if code == 404:
                _model_verification_cache[cache_key] = (False, now + _UNAVAILABLE_TTL_SECONDS)
                return False
            # Auth, permission, quota, and transient errors propagate so the
            # reliability coordinator can decide whether to abort or back off.
            raise
        available = _supports_generation(info)
        ttl = _VERIFIED_TTL_SECONDS if available else _UNAVAILABLE_TTL_SECONDS
        _model_verification_cache[cache_key] = (available, now + ttl)
        return available

    async def verify_fallback(self) -> bool:
        """Verify that the configured fallback model is available to this API key."""
        alternate = self.fallback_model
        if not alternate or alternate == self.default_model:
            return False
        return await self.verify_model(alternate)


def get_gemini_provider() -> GeminiClientProvider:
    """FastAPI dependency returning the GeminiClientProvider."""
    return GeminiClientProvider(get_settings())

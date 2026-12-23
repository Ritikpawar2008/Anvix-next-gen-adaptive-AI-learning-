"""Bounded retry, verified model fallback, cooldown, and deduplication for AI Mentor.

Never log API keys, auth headers, raw exception text, prompts, student questions, or lesson bodies.
"""
from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import logging
from logging.handlers import RotatingFileHandler
import math
import random
import re
import time
from typing import Any, Protocol

from fastapi import HTTPException
import httpx
from pydantic import ValidationError

from core.config import BACKEND_DIR

STATUS_THINKING = "preparing"
STATUS_PREPARING = "generating"
STATUS_SEARCHING = "searching"
STATUS_WHITEBOARD = "whiteboard"
STATUS_RETRYING = "retrying"
STATUS_SWITCHING = "switching"
STATUS_READY = "ready"

TOTAL_SECONDS = 95.0
MAX_RETRIES = 3
FIRST_CHUNK_TIMEOUT = 25.0
BACKOFF_BASE = 1.0
BACKOFF_MAX = 8.0
VERIFY_TIMEOUT = 6.0

UNAVAILABLE = "Unable to connect; your question is saved."
SETUP = "Unable to connect; your question is saved. Please contact your administrator if this continues."
IN_PROGRESS = "A response for this lesson is already in progress. Please wait a moment."

_MODEL_NAME_RE = re.compile(r"[^a-zA-Z0-9._:/-]")
_AUTH_ERROR_REASONS = frozenset({
    "API_KEY_INVALID",
    "API_KEY_EXPIRED",
    "API_KEY_SERVICE_BLOCKED",
    "API_KEY_HTTP_REFERRER_BLOCKED",
    "API_KEY_IP_ADDRESS_BLOCKED",
    "CONSUMER_INVALID",
    "BILLING_DISABLED",
})

class _SafeRotatingFileHandler(RotatingFileHandler):
    """Avoid stderr traceback storms when Windows/OneDrive temporarily locks mentor.log during rollover."""

    def doRollover(self) -> None:
        try:
            super().doRollover()
        except OSError:
            pass


log = logging.getLogger("anvix.mentor.recovery")
log.setLevel(logging.INFO)
if not log.handlers:
    try:
        folder = BACKEND_DIR / "logs"
        folder.mkdir(exist_ok=True)
        handler = _SafeRotatingFileHandler(folder / "mentor.log", maxBytes=512_000, backupCount=3, encoding="utf-8")
        handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(message)s"))
        log.addHandler(handler)
    except OSError:
        # Read-only deployments still emit structured records to stderr.
        log.addHandler(logging.StreamHandler())


def _safe_token(value: object, fallback: str = "unknown") -> str:
    text = _MODEL_NAME_RE.sub("", str(value or "").strip())
    return text[:64] or fallback


class ProviderAdapter(Protocol):
    """Minimal contract enabling additional AI providers to join the fallback chain."""

    default_model: str
    fallback_model: str
    is_configured: bool

    def get_client(self) -> Any: ...
    async def verify_model(self, model_name: str) -> bool: ...


@dataclass(frozen=True)
class RetryPolicy:
    max_retries: int = MAX_RETRIES
    total_seconds: float = TOTAL_SECONDS
    first_chunk_timeout: float = FIRST_CHUNK_TIMEOUT
    backoff_base: float = BACKOFF_BASE
    backoff_max: float = BACKOFF_MAX
    verify_timeout: float = VERIFY_TIMEOUT
    cooldown_seconds: float = 300.0


@dataclass(frozen=True)
class ModelCandidate:
    provider: Any
    model: str
    role: str = "fallback"
    requires_verification: bool = True

    @property
    def provider_name(self) -> str:
        return _safe_token(getattr(self.provider, "provider_name", "gemini"), "gemini")

    @property
    def cache_scope(self) -> str:
        scope = getattr(self.provider, "cache_scope", None)
        if isinstance(scope, str) and scope.strip():
            return scope.strip()
        return self.provider_name


@dataclass(frozen=True)
class Failure:
    code: int
    reason: str
    transient: bool = False
    fallback_eligible: bool = False
    delay: float = 0.0
    model_scoped: bool = False
    cooldown_seconds: float = 0.0
    fields: str = ""


class CooldownRegistry:
    """In-memory cooldown tracker for models whose quota is temporarily exhausted."""

    def __init__(self) -> None:
        self._until: dict[tuple[str, str], float] = {}

    def record(self, scope: str, model: str, seconds: float) -> None:
        if seconds <= 0:
            return
        self._until[(scope, model)] = time.monotonic() + seconds

    def remaining(self, scope: str, model: str) -> float:
        expires = self._until.get((scope, model), 0.0)
        rem = expires - time.monotonic()
        if rem <= 0:
            self._until.pop((scope, model), None)
            return 0.0
        return rem

    def clear(self) -> None:
        self._until.clear()


class InFlightGuard:
    """Prevents concurrent duplicate chat requests for the same (user_id, session_id)."""

    def __init__(self) -> None:
        self._active: set[tuple[str, str]] = set()

    @asynccontextmanager
    async def acquire(self, key: tuple[str, str]):
        if key in self._active:
            log.warning("request=duplicate blocked=true")
            raise HTTPException(409, IN_PROGRESS)
        self._active.add(key)
        try:
            yield
        finally:
            self._active.discard(key)

    def clear(self) -> None:
        self._active.clear()


model_cooldowns = CooldownRegistry()
chat_in_flight = InFlightGuard()


def reset_runtime_state() -> None:
    """Clear in-memory cooldowns and in-flight locks (used by tests)."""
    model_cooldowns.clear()
    chat_in_flight.clear()


def policy_for(provider: Any) -> RetryPolicy:
    """Build RetryPolicy from provider settings if exposed, else defaults."""
    raw = getattr(provider, "reliability_settings", None)
    if not isinstance(raw, dict):
        return RetryPolicy()
    return RetryPolicy(
        max_retries=int(raw.get("max_retries", MAX_RETRIES)),
        total_seconds=float(raw.get("total_seconds", TOTAL_SECONDS)),
        first_chunk_timeout=float(raw.get("first_chunk_timeout", FIRST_CHUNK_TIMEOUT)),
        backoff_base=float(raw.get("backoff_base", BACKOFF_BASE)),
        backoff_max=float(raw.get("backoff_max", BACKOFF_MAX)),
        verify_timeout=float(raw.get("verify_timeout", VERIFY_TIMEOUT)),
    )


def retry_after(value: object) -> float:
    """Parse HTTP Retry-After (seconds or HTTP-date) or protobuf Duration ('12s')."""
    if not value:
        return 0.0
    text = str(value).strip()
    if not text:
        return 0.0
    try:
        seconds = float(text.removesuffix("s"))
        return max(0.0, seconds) if math.isfinite(seconds) else 0.0
    except ValueError:
        try:
            date = parsedate_to_datetime(text)
            if date.tzinfo is None:
                date = date.replace(tzinfo=timezone.utc)
            return max(0.0, (date - datetime.now(timezone.utc)).total_seconds())
        except (TypeError, ValueError, OverflowError):
            return 0.0


def _normalized_headers(response: Any) -> dict[str, str]:
    headers = getattr(response, "headers", None)
    if not headers or not hasattr(headers, "items"):
        return {}
    return {str(k).lower(): str(v) for k, v in headers.items()}


def _error_details(exc: Any) -> tuple[list[dict[str, Any]], str]:
    payload = getattr(exc, "details", None) or {}
    if isinstance(payload, dict) and isinstance(payload.get("error"), dict):
        payload = payload["error"]
    details_raw = payload.get("details", []) if isinstance(payload, dict) else payload
    details = [d for d in (details_raw if isinstance(details_raw, list) else []) if isinstance(d, dict)]
    message = getattr(exc, "message", None)
    if not message and isinstance(payload, dict):
        message = payload.get("message", "")
    return details, str(message or "").lower()


def classify(exc: BaseException) -> Failure:
    """Classify HTTP, transport, validation, and Gemini RPC error metadata without exposing text."""
    if isinstance(exc, (TimeoutError, httpx.TimeoutException)):
        return Failure(504, "timeout", transient=True, fallback_eligible=True)
    if isinstance(exc, httpx.NetworkError):
        return Failure(503, "connection", transient=True, fallback_eligible=True)
    if isinstance(exc, ValidationError):
        # Log ONLY field paths and error type codes — never input values or student text.
        summary = []
        for err in exc.errors()[:6]:
            loc = ".".join(_safe_token(part, "item") for part in err.get("loc", ()))
            kind = _safe_token(err.get("type", "invalid"), "invalid")
            summary.append(f"{loc}:{kind}" if loc else kind)
        return Failure(
            502,
            "invalid_output",
            transient=False,
            fallback_eligible=True,
            fields=",".join(summary),
        )
    if getattr(exc, "mentor_reason", None) == "invalid_output":
        return Failure(
            502,
            "invalid_output",
            transient=False,
            fallback_eligible=True,
            fields="visual:invalid",
        )

    response = getattr(exc, "response", None)
    code = getattr(exc, "code", None)
    if not isinstance(code, int) or isinstance(code, bool):
        code = getattr(response, "status_code", None)
    if not isinstance(code, int) or isinstance(code, bool):
        code = 502

    headers = _normalized_headers(response)
    delay = retry_after(headers.get("retry-after"))
    details, message = _error_details(exc)

    auth_reason = False
    billing_hard = bool(re.search(r"billing disabled|insufficient credits|account suspended", message))
    quota_hard = bool(re.search(r"per day|daily (?:limit|quota)|monthly (?:limit|quota)|limit:\s*0\b", message))
    model_scoped = bool(re.search(r"\bmodel:\s*[a-z0-9._/-]+", message))

    for detail in details:
        detail_type = str(detail.get("@type", ""))
        delay = max(delay, retry_after(detail.get("retryDelay")))
        if detail_type.endswith("ErrorInfo") or "reason" in detail:
            reason_code = str(detail.get("reason", "")).upper()
            if reason_code == "BILLING_DISABLED":
                billing_hard = True
            elif reason_code in _AUTH_ERROR_REASONS:
                auth_reason = True
        for violation in detail.get("violations") or []:
            if not isinstance(violation, dict):
                continue
            quota_id = str(violation.get("quotaId", "")).lower()
            dimensions = violation.get("quotaDimensions")
            if "permodel" in quota_id or (isinstance(dimensions, dict) and "model" in dimensions):
                model_scoped = True
            if "perday" in quota_id or "permonth" in quota_id or str(violation.get("quotaValue")) == "0":
                quota_hard = True

    if auth_reason or re.search(r"api key not valid|invalid api key|api_key_invalid|expired api key", message):
        return Failure(code, "authentication", transient=False, fallback_eligible=False)
    if billing_hard:
        return Failure(429 if code == 429 else code, "quota_exhausted", transient=False, fallback_eligible=False, delay=delay)
    if code == 429:
        if quota_hard and model_scoped:
            cooldown = max(delay, 300.0)
            return Failure(
                429,
                "model_quota_exhausted",
                transient=False,
                fallback_eligible=True,
                delay=delay,
                model_scoped=True,
                cooldown_seconds=cooldown,
            )
        if quota_hard:
            return Failure(429, "quota_exhausted", transient=False, fallback_eligible=False, delay=delay)
        return Failure(429, "rate_limit", transient=True, fallback_eligible=True, delay=delay)
    if code == 503:
        return Failure(503, "overload", transient=True, fallback_eligible=True, delay=delay)
    if code == 504:
        return Failure(504, "timeout", transient=True, fallback_eligible=True, delay=delay)
    if code == 401:
        return Failure(401, "authentication", transient=False, fallback_eligible=False)
    if code == 403:
        return Failure(403, "permission", transient=False, fallback_eligible=False)
    if code == 404:
        return Failure(404, "unsupported_model", transient=False, fallback_eligible=False)
    if code == 400:
        return Failure(400, "bad_request", transient=False, fallback_eligible=False)
    return Failure(code, "provider_error", transient=False, fallback_eligible=False)


def compute_backoff(retry_index: int, provider_delay: float, policy: RetryPolicy) -> float:
    """Compute bounded exponential backoff with jitter, honoring Retry-After as a floor."""
    exp = min(policy.backoff_max, policy.backoff_base * (2 ** max(0, retry_index)))
    jitter = random.uniform(0.05, min(0.5, max(0.05, exp * 0.25)))
    if provider_delay > 0:
        return max(exp + jitter, provider_delay + random.uniform(0.05, 0.35))
    return exp + jitter


def build_candidates(provider: Any, extra_candidates: Sequence[ModelCandidate] = ()) -> list[ModelCandidate]:
    """Assemble an ordered, deduplicated primary -> fallback -> extra providers chain."""
    primary_model = str(getattr(provider, "default_model", "") or "").strip()
    candidates: list[ModelCandidate] = []
    seen: set[tuple[str, str]] = set()

    def add(candidate: ModelCandidate) -> None:
        if not candidate.model or not getattr(candidate.provider, "is_configured", False):
            return
        key = (candidate.provider_name, candidate.model)
        if key in seen:
            return
        seen.add(key)
        candidates.append(candidate)

    add(ModelCandidate(provider=provider, model=primary_model, role="primary", requires_verification=False))
    raw_list = getattr(provider, "fallback_models", None)
    if isinstance(raw_list, (list, tuple)):
        fallbacks = [str(m or "").strip() for m in raw_list]
    else:
        raw_single = str(getattr(provider, "fallback_model", "") or "")
        fallbacks = [m.strip() for m in raw_single.split(",")]
    for idx, fb_model in enumerate(fallbacks):
        if fb_model and fb_model != primary_model:
            role = "fallback" if idx == 0 else f"fallback_{idx + 1}"
            add(ModelCandidate(provider=provider, model=fb_model, role=role, requires_verification=True))
    for extra in extra_candidates:
        add(extra)
    return candidates


async def verify_candidate(candidate: ModelCandidate, policy: RetryPolicy) -> bool:
    """Verify non-primary models against the provider API before ever routing student traffic."""
    if not candidate.requires_verification:
        return True
    verifier = getattr(candidate.provider, "verify_model", None)
    try:
        async with asyncio.timeout(policy.verify_timeout):
            if callable(verifier):
                verified = bool(await verifier(candidate.model))
            elif candidate.role == "fallback" and callable(getattr(candidate.provider, "verify_fallback", None)):
                verified = bool(await candidate.provider.verify_fallback())
            else:
                log.warning(
                    "verification=%s provider=%s model=%s available=false reason=unverified_provider",
                    _safe_token(candidate.role),
                    candidate.provider_name,
                    _safe_token(candidate.model),
                )
                return False
    except HTTPException:
        raise
    except Exception as exc:
        failure = classify(exc)
        log.warning(
            "verification=%s provider=%s model=%s available=false http=%d reason=%s",
            _safe_token(candidate.role),
            candidate.provider_name,
            _safe_token(candidate.model),
            failure.code,
            failure.reason,
        )
        if failure.reason in ("authentication", "permission"):
            raise HTTPException(503, SETUP) from None
        return False

    log.info(
        "verification=%s provider=%s model=%s available=%s",
        _safe_token(candidate.role),
        candidate.provider_name,
        _safe_token(candidate.model),
        str(verified).lower(),
    )
    return verified


async def _noop(_: str) -> None:
    return None


async def recover_candidates(
    candidates: Sequence[ModelCandidate],
    attempt: Callable[[ModelCandidate, float], Awaitable[Any]],
    notify: Callable[[str], Awaitable[None]] | None,
    has_output: Callable[[], bool],
    *,
    policy: RetryPolicy | None = None,
    cooldowns: CooldownRegistry | None = None,
    on_reset: Callable[[], Awaitable[None]] | None = None,
) -> Any:
    """Execute bounded retries and verified fallback across ordered candidates.

    Only generation runs inside this loop; database persistence runs once outside it.
    """
    cfg = policy or RetryPolicy()
    registry = cooldowns if cooldowns is not None else model_cooldowns
    emit_status = notify or _noop
    if not candidates:
        raise HTTPException(503, SETUP)

    max_total_attempts = max(1, 1 + max(0, cfg.max_retries))
    total_attempts = 0
    retry_sleeps = 0
    loop = asyncio.get_running_loop()
    deadline = loop.time() + cfg.total_seconds
    saw_quota = False
    saw_timeout = False

    async def find_next_verified(start_index: int) -> tuple[int, ModelCandidate] | None:
        for idx in range(start_index, len(candidates)):
            cand = candidates[idx]
            if registry.remaining(cand.cache_scope, cand.model)>0:
                continue
            if await verify_candidate(cand, cfg):
                return idx, cand
        return None

    try:
        async with asyncio.timeout_at(deadline):
            index = 0
            while index < len(candidates) and total_attempts < max_total_attempts:
                candidate = candidates[index]
                has_later = index + 1 < len(candidates)
                remaining_budget = max_total_attempts - total_attempts

                # Respect a per-model cooldown across lessons and voice segments.
                if candidate.role == "primary":
                    rem_cooldown = registry.remaining(candidate.cache_scope, candidate.model)
                    if rem_cooldown > 0:
                        next_verified = await find_next_verified(index + 1)
                        if next_verified is None:
                            raise HTTPException(503, UNAVAILABLE)
                        log.info(
                            "generation=%s provider=%s model=%s skipped=cooldown remaining_s=%.1f",
                            _safe_token(candidate.role),
                            candidate.provider_name,
                            _safe_token(candidate.model),
                            rem_cooldown,
                        )
                        await emit_status(STATUS_SWITCHING)
                        index = next_verified[0]
                        continue

                # Reserve attempt capacity for an alternate candidate when available.
                # Reserve capacity for distinct verified alternatives before repeating
                # a failing fallback. With four attempts and three models this is 2/1/1.
                reserve = len(candidates) - index - 1 if index > 0 else 0
                candidate_limit = min(2, max(1, remaining_budget - reserve)) if has_later else remaining_budget
                switched = False

                for local_attempt in range(1, candidate_limit + 1):
                    total_attempts += 1
                    started = loop.time()
                    time_left = max(0.1, deadline - started)
                    attempt_timeout = min(cfg.first_chunk_timeout, time_left) if has_later else time_left
                    try:
                        result = await attempt(candidate, attempt_timeout)
                        elapsed_ms = int((loop.time() - started) * 1000)
                        log.info(
                            "generation=%s provider=%s model=%s attempt=%d total_attempt=%d validated=true duration_ms=%d",
                            _safe_token(candidate.role),
                            candidate.provider_name,
                            _safe_token(candidate.model),
                            local_attempt,
                            total_attempts,
                            elapsed_ms,
                        )
                        return result
                    except HTTPException:
                        raise
                    except Exception as exc:
                        elapsed_ms = int((loop.time() - started) * 1000)
                        failure = classify(exc)
                        fields_part = f" fields={failure.fields}" if failure.fields else ""
                        if failure.reason == "provider_error":
                            fields_part += f" exc_type={_safe_token(type(exc).__name__)}"
                        log.warning(
                            "generation=%s provider=%s model=%s attempt=%d total_attempt=%d http=%d reason=%s retry_after=%.2f partial=%s duration_ms=%d%s",
                            _safe_token(candidate.role),
                            candidate.provider_name,
                            _safe_token(candidate.model),
                            local_attempt,
                            total_attempts,
                            failure.code,
                            failure.reason,
                            failure.delay,
                            str(bool(has_output())).lower(),
                            elapsed_ms,
                            fields_part,
                        )

                    if failure.reason == "timeout":
                        saw_timeout = True
                    if failure.reason in ("quota_exhausted", "model_quota_exhausted"):
                        saw_quota = True

                    if failure.reason == "model_quota_exhausted":
                        registry.record(candidate.cache_scope, candidate.model, failure.cooldown_seconds)

                    if not failure.transient and not failure.fallback_eligible:
                        if failure.reason in ("authentication", "permission", "unsupported_model", "bad_request"):
                            raise HTTPException(503, SETUP) from None
                        raise HTTPException(502, UNAVAILABLE) from None

                    if failure.reason == "invalid_output":
                        # Only recover from schema validation failure by switching cleanly
                        # to a verified alternate model after resetting any partial draft.
                        if has_later and total_attempts < max_total_attempts:
                            next_verified = await find_next_verified(index + 1)
                            if next_verified is not None:
                                if on_reset is not None:
                                    await on_reset()
                                await emit_status(STATUS_SWITCHING)
                                index = next_verified[0]
                                switched = True
                                break
                        raise HTTPException(502, UNAVAILABLE) from None

                    if has_output():
                        raise HTTPException(503, UNAVAILABLE) from None

                    if total_attempts >= max_total_attempts:
                        break

                    # Try another retry on the same model if transient and candidate budget remains.
                    if failure.transient and local_attempt < candidate_limit:
                        delay = compute_backoff(retry_sleeps, failure.delay, cfg)
                        retry_sleeps += 1
                        if loop.time() + delay < deadline:
                            await emit_status(STATUS_RETRYING)
                            await asyncio.sleep(delay)
                            continue
                        # Retry-After would exceed the overall request deadline;
                        # fall through immediately to try a verified alternate if available.

                    if failure.fallback_eligible and has_later:
                        next_verified = await find_next_verified(index + 1)
                        if next_verified is not None:
                            if (
                                candidate.role == "primary"
                                and local_attempt >= 2
                                and failure.reason in ("overload", "timeout")
                            ):
                                # Short circuit-breaker cooldown so sustained 503/504 spikes on primary
                                # don't add 25-40s of dead wait to every subsequent student turn.
                                registry.record(candidate.cache_scope, candidate.model, 120.0)
                                log.info(
                                    "generation=%s provider=%s model=%s cooldown_s=120 reason=%s",
                                    _safe_token(candidate.role),
                                    candidate.provider_name,
                                    _safe_token(candidate.model),
                                    failure.reason,
                                )
                            if failure.transient and 0 < failure.delay and loop.time() + failure.delay < deadline:
                                switch_pause = min(failure.delay, 2.0)
                                await asyncio.sleep(switch_pause)
                            await emit_status(STATUS_SWITCHING)
                            index = next_verified[0]
                            switched = True
                            break
                        # No verified alternate available: do not loop forever on exhausted primary.
                        if not failure.transient:
                            break
                        if local_attempt < candidate_limit:
                            delay = compute_backoff(retry_sleeps, failure.delay, cfg)
                            retry_sleeps += 1
                            if loop.time() + delay < deadline:
                                await emit_status(STATUS_RETRYING)
                                await asyncio.sleep(delay)
                                continue
                    break

                if not switched:
                    break
    except TimeoutError:
        log.warning("generation=deadline seconds=%.1f total_attempts=%d", cfg.total_seconds, total_attempts)
        raise HTTPException(504, UNAVAILABLE) from None

    log.warning(
        "generation=exhausted total_attempts=%d quota=%s timeout=%s",
        total_attempts,
        str(saw_quota).lower(),
        str(saw_timeout).lower(),
    )
    raise HTTPException(504 if saw_timeout and not saw_quota else 503, UNAVAILABLE)


async def recover(
    provider: Any,
    attempt: Callable[[str], Awaitable[Any]],
    notify: Callable[[str], Awaitable[None]] | None,
    has_output: Callable[[], bool],
    *,
    policy: RetryPolicy | None = None,
    extra_candidates: Sequence[ModelCandidate] = (),
    cooldowns: CooldownRegistry | None = None,
) -> Any:
    """Backward-compatible single-callback wrapper over recover_candidates."""
    candidates = build_candidates(provider, extra_candidates)
    return await recover_candidates(
        candidates,
        lambda candidate, _timeout: attempt(candidate.model),
        notify,
        has_output,
        policy=policy or policy_for(provider),
        cooldowns=cooldowns,
    )

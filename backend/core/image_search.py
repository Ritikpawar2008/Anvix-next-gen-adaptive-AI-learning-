"""Provider-based educational web image discovery, ranking, licensing check, and safe local caching.

Supported official APIs (never scrapes HTML):
- Google Custom Search JSON API (active only when GOOGLE_CSE_API_KEY and GOOGLE_CSE_CX are set)
- Wikimedia Commons MediaWiki API (openly licensed rasterized diagrams/photos)
- Openverse API (Creative Commons / public-domain images)

All fetched images are downloaded server-side, SSRF-checked, magic-byte validated (PNG/JPEG/WebP),
size-bounded, and served from the authenticated backend cache so the browser never hotlinks
external pages or renders untrusted third-party SVG markup.
"""
from __future__ import annotations

import asyncio
from dataclasses import asdict, dataclass, field
import hashlib
import html
import io
import ipaddress
import json
import logging
import os
from pathlib import Path
import re
import socket
import tempfile
import time
from typing import Any
from urllib.parse import urlparse

from google.genai import types
import httpx
from PIL import Image

from core.config import BACKEND_DIR
from core.mentor_reliability import model_cooldowns

log = logging.getLogger("anvix.mentor.images")

CACHE_DIR = (
    Path(tempfile.gettempdir()) / "anvix-image-cache"
    if os.environ.get("VERCEL")
    else BACKEND_DIR / "cache" / "images"
)
_MAX_CACHE_FILES = 200
_MAX_PIXELS = 16_000_000
_MIN_RATIO = 0.55
_MAX_RATIO = 2.2
_USER_AGENT = "ANVIX-Educational-Mentor/1.0 (+https://anvix.app/educational-mentor; educational-platform)"
_ID_RE = re.compile(r"^[a-f0-9]{32}$")
_TAG_RE = re.compile(r"<[^>]+>")
_STOPWORDS = frozenset({
    "the", "and", "for", "with", "that", "this", "from", "into", "your", "about",
    "how", "what", "why", "explain", "show", "using", "basic", "basics", "structure",
    "works", "work", "system", "overview", "introduction", "lesson", "file", "image",
    "svg", "png", "jpg", "jpeg", "webp",
})
_LANG_QUALIFIER_RE = re.compile(
    r"(?:(?:\bin\b|\bedition\b|\bversion\b|\blabels?\b|\btranslated\b|[,(\[-_])\s*"
    r"(?:marathi|hindi|tamil|telugu|malayalam|bengali|gujarati|kannada|punjabi|urdu|assamese|odia|nepali|sinhala|"
    r"french|german|spanish|portuguese|russian|japanese|chinese|arabic|korean|italian|dutch|polish|turkish|catalan|"
    r"croatian|hungarian|czech|swedish|persian|hebrew|ukrainian|greek|vietnamese|indonesian|malay|thai|esperanto|"
    r"galician|basque|welsh|latin|latvian|lithuanian|estonian|macedonian|albanian|georgian|armenian)\b|"
    r"[\u0400-\u04ff\u0600-\u06ff\u0900-\u0dff\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af])",
    re.I,
)
_NON_ENGLISH_RE = re.compile(
    r"(?:[-_(](?:ja|ru|de|fr|es|pt|zh|ar|ko|it|nl|pl|tr|uk|cs|sv|fa|he|hr|hu|ca|id|vi|hi|ta|te|ml|bn|el|ro|bg|fi|no|da|sk|sl|sr|mr|gu|kn|pa|ur|ne|si|eo|gl|cy|eu|ms|th|lv|lt|et|mk|sq|ka|hy|az|uz|kk|ky|mn|sw|as|or)(?:[-_.)]|$)|"
    r"\s(?:as|hr|ca|de|fr|es|ru|ja|zh|ta|hi|mr|bn|te|ml|gu|kn|pa|ur|fa|ar|ko|pl|tr|nl|it|pt|sv|fi|da|cs|sk|sl|sr|ro|bg|el|hu|vi|th|ms|ne|si|eo|eu|gl|cy|lv|lt|et|mk|sq|ka|hy|az|uz|kk|ky|mn|sw)\s*$)",
    re.I,
)
_DIAGRAM_KEYWORD_RE = re.compile(
    r"\b(?:diagram|schematic|cross[- ]?section|cutaway|labeled|labelled|components|anatomy|block\s+diagram|architecture|flowchart|blueprint|exploded)\b",
    re.I,
)
_PHOTO_PENALTY_RE = re.compile(
    r"\b(?:dam\s+\d+|station\s+new\s+zealand|interior|exterior|control\s+room|man\s+with|building|scenic|landscape|sunset|river\s+view|motherboard\s+\d+)\b",
    re.I,
)
_AMATEUR_OR_MISMATCH_RE = re.compile(
    r"\b(?:my\s+own\s+work|untitled|draft|test\s+image|placeholder|clipart|coloring\s+page)\b",
    re.I,
)
_TRUSTED_EDU_RE = re.compile(
    r"\b(?:openstax|nasa|nih|nhlbi|nci|usgs|noaa|cdc|britannica|textbook|mariana\s+ruiz|ladyofhats|gray'?s\s+anatomy|cnx)\b",
    re.I,
)
_QUERY_FILLER_RE = re.compile(
    r"\b(?:labeled|labelled|annotated|detailed|educational|overview|architecture|structure|showing|with|diagram|schematic|illustration|cross[- ]?section|cutaway|historical|vintage|simple|basic|modern)\b",
    re.I,
)
_PENALTY_RE = re.compile(
    r"\b(?:logo|icon|favicon|emoji|stamp|coin|meme|poster|book cover|magazine|screenshot|banner|watermark|avatar|silhouette)\b",
    re.I,
)
_EDU_BOOST_RE = re.compile(
    r"\b(?:diagram|schematic|labeled|labelled|cross[- ]?section|cutaway|anatomy|architecture|chart|map|historical|english|en|plant|board|motherboard|turbine|fort|flow)\b",
    re.I,
)
_OPEN_LICENSE_RE = re.compile(r"(?:cc[- ]?0|public[- ]?domain|\bpd[m]?\b|cc[- ]?by|attribution|share[- ]?alike|gfdl)", re.I)
_RESTRICTED_LICENSE_RE = re.compile(r"(?:all rights reserved|fair use|copyrighted|non[- ]?free|editorial only|\bnc\b|noncommercial)", re.I)
_EXT_BY_MIME = {"image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp"}


@dataclass(frozen=True)
class ImageCandidate:
    source_name: str
    title: str
    description: str
    download_url: str
    source_url: str
    license_name: str
    license_url: str
    author: str
    width: int
    height: int
    mime_hint: str
    score: float = 0.0


@dataclass(frozen=True)
class CachedImage:
    id: str
    title: str
    source_name: str
    source_url: str
    license_name: str
    license_url: str
    author: str
    attribution: str
    mime_type: str
    width: int
    height: int
    created_at: float
    verified_pixels: bool = False
    verification_note: str = ""
    legend_notes: list[str] = field(default_factory=list)
    detected_regions: list[dict[str, Any]] = field(default_factory=list)


def _clean_text(value: object, limit: int = 240) -> str:
    text = _TAG_RE.sub(" ", html.unescape(str(value or "")))
    text = re.sub(r"\s+", " ", text).strip()
    return text[:limit]


def _query_tokens(query: str) -> set[str]:
    return {
        tok
        for tok in re.findall(r"[a-z0-9]{3,}", query.lower())
        if tok not in _STOPWORDS
    }


def _safe_https_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    return parsed.scheme == "https" and bool(parsed.hostname) and not parsed.username and not parsed.password


async def _host_is_public(hostname: str) -> bool:
    """Reject loopback, private, link-local, multicast, or reserved IP destinations (SSRF guard)."""
    if not hostname:
        return False
    low = hostname.strip().lower()
    if low in ("localhost", "localhost.localdomain") or low.endswith((".local", ".internal")):
        return False
    try:
        literal = ipaddress.ip_address(low)
        return literal.is_global
    except ValueError:
        pass
    try:
        infos = await asyncio.to_thread(socket.getaddrinfo, low, 443, type=socket.SOCK_STREAM)
    except OSError:
        return False
    if not infos:
        return False
    for info in infos:
        addr = info[4][0]
        try:
            ip = ipaddress.ip_address(addr)
        except ValueError:
            return False
        if not ip.is_global:
            return False
    return True


def detect_raster_mime(data: bytes) -> str | None:
    """Validate actual raster magic bytes; reject SVG, HTML, scripts, and malformed files."""
    if len(data) < 32:
        return None
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def validate_raster_bytes(data: bytes) -> tuple[str, int, int] | None:
    """Validate magic bytes AND decoded Pillow image dimensions/integrity (decompression-bomb guard)."""
    mime = detect_raster_mime(data)
    if not mime:
        return None
    try:
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
        with Image.open(io.BytesIO(data)) as im:
            w, h = im.size
            if w < 1 or h < 1 or w * h > _MAX_PIXELS:
                return None
            # Reject extreme banners/skyscrapers only for real downloaded assets (allow tiny 1x1 test fixtures).
            if w >= 320 and h >= 220:
                ratio = w / h
                if ratio < _MIN_RATIO or ratio > _MAX_RATIO:
                    return None
            fmt_mime = Image.MIME.get(im.format or "", "")
            if fmt_mime and fmt_mime != mime:
                return None
            return mime, w, h
    except Exception:
        return None


def _build_attribution(source_name: str, license_name: str, author: str) -> str:
    parts = [source_name]
    if license_name:
        parts.append(license_name[:48])
    if author:
        parts.append(author[:64])
    return " · ".join(parts)[:240]


def score_candidate(cand: ImageCandidate, query: str) -> float:
    """Score educational relevance, image quality, English readability, and open licensing."""
    if not _safe_https_url(cand.download_url) or not _safe_https_url(cand.source_url):
        return -100.0
    if cand.width and cand.width < 320:
        return -100.0
    if cand.height and cand.height < 220:
        return -100.0
    if cand.width and cand.height:
        ratio = cand.width / cand.height
        if ratio > _MAX_RATIO or ratio < _MIN_RATIO:
            return -100.0
    if _RESTRICTED_LICENSE_RE.search(cand.license_name or ""):
        return -50.0
    if _NON_ENGLISH_RE.search(cand.title) or _LANG_QUALIFIER_RE.search(cand.title):
        return -80.0

    tokens = _query_tokens(query)
    haystack = f"{cand.title} {cand.description} {cand.author}".lower()
    matched = sum(1 for tok in tokens if tok in haystack)
    if tokens and matched == 0:
        return -20.0
    if len(tokens) >= 2 and matched < 1:
        return -20.0

    score = 10.0 * matched / max(1, len(tokens))
    title_low = cand.title.lower()
    q_low = query.lower()
    score += 3.5 * sum(1 for tok in tokens if tok in title_low) / max(1, len(tokens))

    is_diagram_query = bool(_DIAGRAM_KEYWORD_RE.search(query))
    is_svg = cand.mime_hint == "image/svg+xml"
    has_diagram_cue = bool(_DIAGRAM_KEYWORD_RE.search(haystack))

    if has_diagram_cue:
        score += 3.8
    if _EDU_BOOST_RE.search(haystack):
        score += 2.2
    if _TRUSTED_EDU_RE.search(haystack):
        score += 3.4
    if _AMATEUR_OR_MISMATCH_RE.search(title_low):
        score -= 5.0
    # Penalize Venn/Euler set diagrams and moons-only/numbered-index charts for planetary-order / solar-system queries.
    if re.search(r"\b(?:solar\s+system|planets?)\b", q_low):
        if re.search(r"\b(?:euler|venn|classification|set\s+diagram)\b", title_low):
            score -= 12.0
        if not re.search(r"\bmoons?\b", q_low) and re.search(r"\b(?:moons?\s+of|numbered|unlabeled|unlabelled|scale\s+comparison\s+of\s+moons)\b", title_low):
            score -= 16.0
        if re.search(r"\b(?:planets?|orbits?|order|inner|outer|sun)\b", haystack) and not re.search(r"\bmoons?\s+of\b", title_low):
            score += 3.0
    # Penalize chipset Northbridge/Southbridge diagrams for internal CPU architecture queries.
    if re.search(r"\b(?:cpu|processor)\s+(?:architecture|internal|core|diagram)\b", q_low) and re.search(r"\b(?:northbridge|southbridge|\bnb\s+and\s+sb\b)\b", title_low):
        score -= 12.0
    if is_svg:
        score += 6.5
    elif is_diagram_query and not has_diagram_cue:
        score -= 3.5
    if _PHOTO_PENALTY_RE.search(title_low) and not is_svg:
        score -= 4.5
    if _OPEN_LICENSE_RE.search(cand.license_name or ""):
        score += 2.5
    if cand.source_name == "Wikimedia Commons":
        score += 1.6
    elif cand.source_name == "Openverse":
        score += 0.8
    if 900 <= cand.width <= 2400 and 550 <= cand.height <= 2000:
        score += 1.8
    elif 640 <= cand.width <= 2400 and 420 <= cand.height <= 2000:
        score += 1.0
    elif cand.width and cand.width < 600:
        score -= 2.0
    if re.search(r"(?:[-_\s(]en(?:[-_.)\s]|$)|\benglish\b)", cand.title, re.I):
        score += 2.5
    if _PENALTY_RE.search(cand.title):
        score -= 5.0
    return round(score, 3)


def provider_status(settings: Any) -> dict[str, bool]:
    """Return honest availability status without exposing credentials."""
    enabled = bool(getattr(settings, "mentor_image_search_enabled", True))
    return {
        "enabled": enabled,
        "google_custom_search": enabled and bool(getattr(settings, "google_cse_configured", False)),
        "wikimedia_commons": enabled,
        "openverse": enabled,
    }


async def _search_google_cse(client: httpx.AsyncClient, settings: Any, query: str) -> list[ImageCandidate]:
    if not getattr(settings, "google_cse_configured", False):
        return []
    params = {
        "key": settings.google_cse_api_key.strip(),
        "cx": settings.google_cse_cx.strip(),
        "q": query,
        "searchType": "image",
        "safe": "active",
        "num": "6",
        "rights": "cc_publicdomain,cc_attribute,cc_sharealike",
    }
    try:
        r = await client.get("https://www.googleapis.com/customsearch/v1", params=params)
        if r.status_code != 200:
            log.warning("image_search provider=google_cse http=%d", r.status_code)
            return []
        items = r.json().get("items") or []
    except (httpx.HTTPError, ValueError):
        return []
    out: list[ImageCandidate] = []
    for item in items:
        img = item.get("image") or {}
        dl = str(item.get("link") or "")
        src = str(img.get("contextLink") or dl)
        out.append(ImageCandidate(
            source_name="Google Custom Search",
            title=_clean_text(item.get("title"), 120),
            description=_clean_text(item.get("snippet"), 200),
            download_url=dl,
            source_url=src,
            license_name="Openly licensed (CSE filter)",
            license_url="",
            author=_clean_text(item.get("displayLink"), 64),
            width=int(img.get("width") or 0),
            height=int(img.get("height") or 0),
            mime_hint=str(item.get("mime") or ""),
        ))
    return out


async def _search_wikimedia(
    client: httpx.AsyncClient,
    query: str,
    *,
    error_sink: list[str] | None = None,
) -> list[ImageCandidate]:
    params = {
        "action": "query",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrsearch": f"{query} filetype:bitmap|drawing",
        "gsrlimit": "15",
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": "1200",
        "format": "json",
    }
    pages: dict[str, Any] = {}
    for attempt in range(2):
        try:
            r = await client.get("https://commons.wikimedia.org/w/api.php", params=params)
            if r.status_code != 200:
                log.warning("image_search provider=wikimedia http=%d", r.status_code)
                if error_sink is not None:
                    error_sink.append(f"http_{r.status_code}")
                if r.status_code in (429, 503) and attempt == 0:
                    await asyncio.sleep(0.6)
                    continue
                return []
            payload = r.json()
            err = payload.get("error") if isinstance(payload, dict) else None
            if isinstance(err, dict):
                code = _clean_text(err.get("code") or "api_error", 48)
                log.warning("image_search provider=wikimedia error=%s attempt=%d", code, attempt + 1)
                if attempt == 0 and any(k in code.lower() for k in ("busy", "maxlag", "rate", "timeout")):
                    await asyncio.sleep(0.75)
                    continue
                if error_sink is not None:
                    error_sink.append(code)
                return []
            pages = ((payload.get("query") or {}).get("pages")) or {}
            break
        except (httpx.HTTPError, ValueError):
            if error_sink is not None:
                error_sink.append("network_error")
            return []
    out: list[ImageCandidate] = []
    for p in sorted(pages.values(), key=lambda x: x.get("index", 99)):
        ii_list = p.get("imageinfo") or []
        if not ii_list:
            continue
        ii = ii_list[0]
        mime = str(ii.get("mime") or "").lower()
        # Use Wikimedia's server-rasterized PNG thumburl for SVGs and large bitmaps.
        if mime == "image/svg+xml":
            dl = str(ii.get("thumburl") or "")
        elif mime in ("image/png", "image/jpeg", "image/webp"):
            dl = str(ii.get("thumburl") or ii.get("url") or "")
        else:
            continue
        if not dl:
            continue
        meta = ii.get("extmetadata") or {}
        raw_title = str(p.get("title") or "").removeprefix("File:")
        raw_title = re.sub(r"\.[a-z0-9]{2,5}$", "", raw_title, flags=re.I).replace("_", " ")
        desc = _clean_text((meta.get("ImageDescription") or {}).get("value"), 200)
        lic = _clean_text((meta.get("LicenseShortName") or {}).get("value"), 64)
        lic_url = _clean_text((meta.get("LicenseUrl") or {}).get("value"), 240)
        artist = _clean_text((meta.get("Artist") or {}).get("value") or (meta.get("Credit") or {}).get("value"), 80)
        src_url = str(ii.get("descriptionurl") or dl)
        out.append(ImageCandidate(
            source_name="Wikimedia Commons",
            title=_clean_text(raw_title, 120),
            description=desc,
            download_url=dl,
            source_url=src_url,
            license_name=lic,
            license_url=lic_url if _safe_https_url(lic_url) else "",
            author=artist,
            width=int(ii.get("thumbwidth") or ii.get("width") or 0),
            height=int(ii.get("thumbheight") or ii.get("height") or 0),
            mime_hint=mime,
        ))
    return out


async def _search_openverse(client: httpx.AsyncClient, query: str) -> list[ImageCandidate]:
    if model_cooldowns.remaining("openverse", "api") > 0:
        return []
    params = {
        "q": query,
        "page_size": "8",
        "mature": "false",
        "license_type": "commercial,modification",
    }
    try:
        r = await client.get("https://api.openverse.org/v1/images/", params=params)
        if r.status_code == 429:
            retry_raw = r.headers.get("retry-after", "")
            cooldown = float(retry_raw) if retry_raw.isdigit() else 60.0
            model_cooldowns.record("openverse", "api", min(3600.0, max(30.0, cooldown)))
            log.warning("image_search provider=openverse http=429 cooldown_s=%.0f", cooldown)
            return []
        if r.status_code != 200:
            log.warning("image_search provider=openverse http=%d", r.status_code)
            return []
        results = r.json().get("results") or []
    except (httpx.HTTPError, ValueError):
        return []
    out: list[ImageCandidate] = []
    for item in results:
        raw_url = str(item.get("url") or "")
        thumb_url = str(item.get("thumbnail") or "")
        dl = raw_url if (raw_url and not raw_url.lower().endswith(".svg")) else (thumb_url or raw_url)
        src = str(item.get("foreign_landing_url") or raw_url or thumb_url)
        lic_code = str(item.get("license") or "").upper()
        lic_ver = str(item.get("license_version") or "").strip()
        lic_name = f"CC {lic_code} {lic_ver}".strip() if lic_code and lic_code != "PDM" else ("Public Domain" if lic_code == "PDM" else "")
        lic_url = str(item.get("license_url") or "")
        out.append(ImageCandidate(
            source_name="Openverse",
            title=_clean_text(item.get("title"), 120),
            description=_clean_text(f"{item.get('source', '')} {' '.join(t.get('name', '') for t in (item.get('tags') or [])[:6] if isinstance(t, dict))}", 200),
            download_url=dl,
            source_url=src,
            license_name=lic_name,
            license_url=lic_url if _safe_https_url(lic_url) else "",
            author=_clean_text(item.get("creator"), 80),
            width=int(item.get("width") or 0),
            height=int(item.get("height") or 0),
            mime_hint="",
        ))
    return out


_SEARCH_CACHE: dict[str, tuple[float, list[ImageCandidate]]] = {}
_SEARCH_CACHE_TTL = 1800.0
_SEARCH_CACHE_MAX = 128


def _vision_models(provider: Any) -> list[str]:
    model = str(getattr(provider, "default_model", "") or "").strip()
    fallbacks = list(getattr(provider, "fallback_models", ()) or ())
    ordered = [m for m in [*fallbacks, model] if m]
    seen: set[str] = set()
    scope = str(getattr(provider, "cache_scope", "gemini") or "gemini")
    out: list[str] = []
    for name in ordered:
        if name in seen:
            continue
        seen.add(name)
        if model_cooldowns.remaining(scope, name) > 0:
            continue
        out.append(name)
    return out


async def _pick_with_ai(provider: Any, topic: str, query: str, ranked: list[ImageCandidate]) -> list[int]:
    """Metadata shortlist ranker (runs BEFORE downloading & pixel-verifying top candidates)."""
    if not provider or not getattr(provider, "is_configured", False) or not ranked:
        return list(range(min(4, len(ranked))))
    choices = _vision_models(provider)
    if not choices:
        return list(range(min(4, len(ranked))))
    shortlist = [
        {
            "idx": i,
            "title": c.title,
            "desc": c.description[:120],
            "source": c.source_name,
            "kind": "svg_diagram" if c.mime_hint == "image/svg+xml" else "raster",
            "license": c.license_name,
            "size": f"{c.width}x{c.height}",
        }
        for i, c in enumerate(ranked[:8])
    ]
    prompt = json.dumps({"topic": topic, "query": query, "candidates": shortlist}, ensure_ascii=False)
    instruction = (
        "Rank the accurate, readable English educational diagram indices from candidates for the topic (best first). "
        "Strongly prefer svg_diagram schematics, textbook cross-sections, cutaways, or anatomical/technical diagrams over plain scenic "
        "photographs, control rooms, or tangled case photos. "
        "Strictly reject Euler/Venn classification boxes or moons-only/numbered-index charts for planetary-order solar system questions, "
        "Northbridge/Southbridge chipset diagrams for internal CPU architecture, non-English editions "
        "(titles with language qualifiers like in Tamil, Marathi, Hindi, -ja, -fr, -de, -ru, -ca, -sv), "
        "unrelated subjects, logos, stamps, or vague photos. "
        'Reply ONLY with strict JSON: {"idxs": [0, 2]} or {"idxs": []} if none accurately depict the standard topic.'
    )
    try:
        client = provider.get_client()
        for candidate_model in choices[:2]:
            try:
                async with asyncio.timeout(5.0):
                    resp = await client.aio.models.generate_content(
                        model=candidate_model,
                        contents=prompt,
                        config={"system_instruction": instruction, "response_mime_type": "application/json", "temperature": 0},
                    )
                payload = json.loads(resp.text or "{}")
                if isinstance(payload.get("idxs"), list):
                    valid = []
                    for item in payload["idxs"]:
                        if isinstance(item, int) and not isinstance(item, bool) and 0 <= item < len(shortlist) and item not in valid:
                            valid.append(item)
                    return valid
                picked = payload.get("idx")
                if isinstance(picked, int) and not isinstance(picked, bool) and -1 <= picked < len(shortlist):
                    return [] if picked == -1 else [picked]
            except Exception as exc:
                if getattr(exc, "code", None) == 429:
                    model_cooldowns.record(str(getattr(provider, "cache_scope", "gemini")), candidate_model, 300.0)
                continue
    except Exception:
        pass
    # Fall through to pixel verification on top ranked candidates rather than blindly trusting [0].
    return list(range(min(4, len(ranked))))


async def verify_image_pixels(
    provider: Any,
    image_bytes: bytes,
    mime_type: str,
    *,
    topic: str,
    query: str,
    title: str,
    source_name: str,
    expected_labels: list[str] | None = None,
    timeout_s: float = 9.0,
) -> dict[str, Any] | None:
    """Inspect ACTUAL downloaded image pixels with multimodal Gemini.

    Returns a validated verdict dict (accept, accuracy_score, shows_requested_concept,
    readable_english, reason, legend_notes, detected_regions) or None if unavailable.
    Never accepts an image blindly when verification fails or rejects it.
    """
    if not provider or not getattr(provider, "is_configured", False):
        return None
    choices = _vision_models(provider)
    if not choices:
        return None
    labels_hint = [s[:48] for s in (expected_labels or [])[:10] if s and s.strip()]
    prompt_text = json.dumps(
        {
            "topic": topic,
            "query": query,
            "title": title,
            "source": source_name,
            "expected_concepts": labels_hint,
        },
        ensure_ascii=False,
    )
    instruction = (
        "You are an expert educational diagram auditor inspecting an actual downloaded image. "
        "Carefully examine ONLY what is visibly drawn and written in the pixels — do NOT guess or hallucinate labels! "
        "Set accept=true ONLY if ALL are true: "
        "(1) shows_requested_concept=true — depicts the EXACT requested educational concept. "
        "REJECT: Euler/Venn classification boxes for solar system; moons-only charts or numbered/unlabeled grids (e.g. 1, 1.1, 2.1...) when the topic asks for the solar system or order of planets (for solar system & planet order, the Sun and the 8 planets Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune MUST be visibly depicted/ordered and clearly recognizable or labeled in English); "
        "Northbridge/Southbridge chipset diagrams for internal CPU CU/ALU/Registers/Cache; generic photos, logos, or unrelated diagrams; "
        "(2) readable_english=true — text/labels are readable in English (or standard letter-coded textbook schematic whose codes/anatomy are unmistakable and truthful without guessing); "
        "(3) accuracy_score >= 4 (1-5 scientific/educational accuracy and visual clarity). "
        "For legend_notes, ONLY explain single-letter/number codes if you are certain what standard code or printed key they represent (max 10 strings, <= 60 chars each). NEVER invent fake mappings like guessing what arbitrary numbers mean on an unlabeled chart — if a diagram relies on unexplained numbers, set accept=false! "
        "For detected_regions, return up to 8 key educational parts you can CLEARLY see with normalized coordinates x,y in [0.04, 0.96] relative to the image width/height (origin top-left). "
        "Each x,y MUST point directly onto the ACTUAL organ, component, or visual structure pixels — NOT onto the text label in the margin! Omit uncertain ones. "
        'Reply ONLY with strict JSON: {"accept": bool, "accuracy_score": int, "shows_requested_concept": bool, '
        '"readable_english": bool, "reason": "short <= 120 chars", "legend_notes": ["..."], '
        '"detected_regions": [{"label": "Stomach", "x": 0.62, "y": 0.54, "detail": "<= 120 chars"}]}.'
    )
    img_part = types.Part.from_bytes(data=image_bytes, mime_type=mime_type)
    try:
        client = provider.get_client()
        for model_name in choices[:2]:
            try:
                async with asyncio.timeout(timeout_s):
                    resp = await client.aio.models.generate_content(
                        model=model_name,
                        contents=[img_part, prompt_text],
                        config={
                            "system_instruction": instruction,
                            "response_mime_type": "application/json",
                            "temperature": 0,
                        },
                    )
                raw = json.loads(resp.text or "{}")
                if not isinstance(raw, dict):
                    continue
                accept = bool(raw.get("accept"))
                score_val = raw.get("accuracy_score", 0)
                score_int = int(score_val) if isinstance(score_val, (int, float)) and not isinstance(score_val, bool) else 0
                shows = bool(raw.get("shows_requested_concept"))
                readable = bool(raw.get("readable_english"))
                reason = _clean_text(raw.get("reason"), 140)
                legend_raw = raw.get("legend_notes") or []
                legend = [_clean_text(x, 72) for x in legend_raw[:10] if isinstance(x, str) and x.strip()]
                regions: list[dict[str, Any]] = []
                for item in (raw.get("detected_regions") or [])[:8]:
                    if not isinstance(item, dict):
                        continue
                    lbl = _clean_text(item.get("label"), 48)
                    det = _clean_text(item.get("detail"), 160) or lbl
                    rx, ry = item.get("x"), item.get("y")
                    if (
                        lbl
                        and isinstance(rx, (int, float)) and not isinstance(rx, bool)
                        and isinstance(ry, (int, float)) and not isinstance(ry, bool)
                        and 0.04 <= float(rx) <= 0.96
                        and 0.04 <= float(ry) <= 0.96
                    ):
                        regions.append({"label": lbl, "x": round(float(rx), 4), "y": round(float(ry), 4), "detail": det})
                verdict = {
                    "accept": bool(accept and shows and readable and score_int >= 4),
                    "accuracy_score": score_int,
                    "shows_requested_concept": shows,
                    "readable_english": readable,
                    "reason": reason,
                    "legend_notes": legend,
                    "detected_regions": regions,
                }
                log.info(
                    "image_vision model=%s accept=%s score=%d shows=%s english=%s regions=%d",
                    model_name, verdict["accept"], score_int, shows, readable, len(regions),
                )
                return verdict
            except Exception as exc:
                if getattr(exc, "code", None) == 429:
                    model_cooldowns.record(str(getattr(provider, "cache_scope", "gemini")), model_name, 300.0)
                continue
    except Exception:
        pass
    return None


def _prune_cache(ttl_seconds: int) -> None:
    if not CACHE_DIR.exists():
        return
    now = time.time()
    metas = sorted(CACHE_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime)
    remaining = len(metas)
    for meta_path in metas:
        expired = (now - meta_path.stat().st_mtime) > ttl_seconds
        if expired or remaining > _MAX_CACHE_FILES:
            stem = meta_path.stem
            for ext in (".json", ".png", ".jpg", ".webp"):
                (CACHE_DIR / f"{stem}{ext}").unlink(missing_ok=True)
            remaining -= 1


def save_image_bytes(
    data: bytes,
    *,
    title: str,
    source_name: str,
    source_url: str,
    license_name: str,
    license_url: str = "",
    author: str = "",
    max_bytes: int = 4 * 1024 * 1024,
    ttl_seconds: int = 86400,
    width: int = 0,
    height: int = 0,
    verified_pixels: bool = False,
    verification_note: str = "",
    legend_notes: list[str] | None = None,
    detected_regions: list[dict[str, Any]] | None = None,
) -> CachedImage | None:
    """Validate raster magic bytes, Pillow integrity, pixel bounds, and size, then store safely."""
    if not data or len(data) > max_bytes:
        return None
    validated = validate_raster_bytes(data)
    if not validated:
        return None
    mime, real_w, real_h = validated
    ext = _EXT_BY_MIME[mime]
    image_id = hashlib.sha256(data + source_url.encode("utf-8", "ignore")).hexdigest()[:32]
    record = CachedImage(
        id=image_id,
        title=_clean_text(title, 120) or "Educational illustration",
        source_name=_clean_text(source_name, 64),
        source_url=source_url if _safe_https_url(source_url) else "",
        license_name=_clean_text(license_name, 64),
        license_url=license_url if _safe_https_url(license_url) else "",
        author=_clean_text(author, 80),
        attribution=_build_attribution(source_name, license_name, author),
        mime_type=mime,
        width=real_w or max(0, int(width)),
        height=real_h or max(0, int(height)),
        created_at=time.time(),
        verified_pixels=bool(verified_pixels),
        verification_note=_clean_text(verification_note, 140),
        legend_notes=[_clean_text(x, 72) for x in (legend_notes or [])[:10] if isinstance(x, str) and x.strip()],
        detected_regions=list((detected_regions or [])[:8]),
    )
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        img_path = CACHE_DIR / f"{image_id}{ext}"
        meta_path = CACHE_DIR / f"{image_id}.json"
        img_path.write_bytes(data)
        meta_path.write_text(json.dumps(asdict(record), ensure_ascii=False), encoding="utf-8")
        _prune_cache(ttl_seconds)
    except OSError:
        log.debug("image_cache write skipped (read-only filesystem)")
    return record


async def persist_image_durable(data: bytes, record: CachedImage) -> bool:
    """Persist verified educational asset in Supabase Storage (`anvix-study/mentor-images/`).

    Uses the existing private bucket under a shared non-user prefix so saved lessons survive
    local cache expiry, eviction, and ephemeral server deployments without new DB tables.
    """
    ext = _EXT_BY_MIME.get(record.mime_type)
    if not ext or not _ID_RE.match(record.id):
        return False
    try:
        from core.profile_settings import admin_client

        async with admin_client() as client:
            r1 = await client.post(
                f"storage/v1/object/anvix-study/mentor-images/{record.id}{ext}",
                content=data,
                headers={"Content-Type": record.mime_type, "x-upsert": "true"},
            )
            r2 = await client.post(
                f"storage/v1/object/anvix-study/mentor-images/{record.id}.json",
                content=json.dumps(asdict(record), ensure_ascii=False).encode("utf-8"),
                headers={"Content-Type": "application/json", "x-upsert": "true"},
            )
            return r1.is_success and r2.is_success
    except Exception:
        return False


def load_cached_image(image_id: str) -> tuple[bytes, CachedImage] | None:
    """Load validated cached image bytes and metadata strictly by 32-char lowercase hex ID."""
    if not _ID_RE.match(image_id or ""):
        return None
    meta_path = CACHE_DIR / f"{image_id}.json"
    if not meta_path.is_file():
        return None
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        ext = _EXT_BY_MIME.get(meta.get("mime_type", ""))
        if not ext:
            return None
        img_path = CACHE_DIR / f"{image_id}{ext}"
        if not img_path.is_file():
            return None
        data = img_path.read_bytes()
        if detect_raster_mime(data) != meta["mime_type"]:
            return None
        return data, CachedImage(
            id=meta["id"],
            title=meta["title"],
            source_name=meta["source_name"],
            source_url=meta["source_url"],
            license_name=meta["license_name"],
            license_url=meta.get("license_url", ""),
            author=meta.get("author", ""),
            attribution=meta.get("attribution", ""),
            mime_type=meta["mime_type"],
            width=int(meta.get("width", 0)),
            height=int(meta.get("height", 0)),
            created_at=float(meta.get("created_at", 0.0)),
            verified_pixels=bool(meta.get("verified_pixels", False)),
            verification_note=str(meta.get("verification_note", "")),
            legend_notes=list(meta.get("legend_notes") or []),
            detected_regions=list(meta.get("detected_regions") or []),
        )
    except (OSError, ValueError, TypeError, KeyError):
        return None


async def load_cached_image_async(image_id: str) -> tuple[bytes, CachedImage] | None:
    """Check local disk cache first; on miss, restore from durable Supabase Storage."""
    local = load_cached_image(image_id)
    if local:
        return local
    if not _ID_RE.match(image_id or ""):
        return None
    try:
        from core.profile_settings import admin_client

        async with admin_client() as client:
            mr = await client.get(f"storage/v1/object/anvix-study/mentor-images/{image_id}.json")
            if not mr.is_success:
                return None
            meta = mr.json()
            mime = meta.get("mime_type", "")
            ext = _EXT_BY_MIME.get(mime)
            if not ext:
                return None
            ir = await client.get(f"storage/v1/object/anvix-study/mentor-images/{image_id}{ext}")
            if not ir.is_success:
                return None
            data = ir.content
            if detect_raster_mime(data) != mime:
                return None
            try:
                CACHE_DIR.mkdir(parents=True, exist_ok=True)
                (CACHE_DIR / f"{image_id}{ext}").write_bytes(data)
                (CACHE_DIR / f"{image_id}.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
                local = load_cached_image(image_id)
                if local:
                    return local
            except OSError:
                log.debug("image_cache restore write skipped (read-only filesystem)")
            return data, CachedImage(
                id=image_id,
                title=_clean_text(meta.get("title", ""), 120) or "Educational illustration",
                source_name=_clean_text(meta.get("source_name", ""), 64),
                source_url=str(meta.get("source_url", "")),
                license_name=_clean_text(meta.get("license_name", ""), 64),
                license_url=str(meta.get("license_url", "")),
                author=_clean_text(meta.get("author", ""), 80),
                attribution=_clean_text(meta.get("attribution", ""), 160),
                mime_type=mime,
                width=int(meta.get("width", 0) or 0),
                height=int(meta.get("height", 0) or 0),
                created_at=float(meta.get("created_at", 0.0) or 0.0),
                verified_pixels=bool(meta.get("verified_pixels", False)),
                verification_note=_clean_text(meta.get("verification_note", ""), 140),
                legend_notes=list(meta.get("legend_notes") or []),
                detected_regions=list(meta.get("detected_regions") or []),
            )
    except Exception:
        return None


async def _download_validated(client: httpx.AsyncClient, url: str, max_bytes: int) -> bytes | None:
    """Stream-download an HTTPS raster image with SSRF, redirect, size, and magic-byte checks."""
    current = url
    for _ in range(4):
        if not _safe_https_url(current):
            return None
        host = urlparse(current).hostname or ""
        if not await _host_is_public(host):
            log.warning("image_download blocked=private_host")
            return None
        try:
            async with client.stream("GET", current, follow_redirects=False) as resp:
                if resp.status_code in (301, 302, 303, 307, 308):
                    loc = resp.headers.get("location") or ""
                    current = str(resp.url.join(loc))
                    continue
                if resp.status_code != 200:
                    return None
                ctype = (resp.headers.get("content-type") or "").split(";")[0].strip().lower()
                if ctype and not ctype.startswith("image/"):
                    return None
                buf = bytearray()
                async for chunk in resp.aiter_bytes():
                    buf.extend(chunk)
                    if len(buf) > max_bytes:
                        return None
                data = bytes(buf)
                return data if detect_raster_mime(data) else None
        except httpx.HTTPError:
            return None
    return None


def _query_variants(query: str) -> list[str]:
    """Produce smart diagram-first and concise fallback variants because Wikimedia ANDs all words."""
    variants = [query]
    stripped = re.sub(r"\s+", " ", _QUERY_FILLER_RE.sub(" ", query)).strip()
    if stripped and stripped.lower() != query.lower():
        if len(stripped.split()) >= 2:
            variants.append(f"{stripped} diagram")
        variants.append(stripped)
    elif stripped and not _DIAGRAM_KEYWORD_RE.search(query):
        # Even for plain noun queries like "computer motherboard", try a diagram variant too.
        variants.insert(0, f"{stripped} diagram")
    words = stripped.split() if stripped else query.split()
    if len(words) > 2:
        variants.append(f"{' '.join(words[:2])} diagram")
        variants.append(" ".join(words[:2]))
    seen: set[str] = set()
    out: list[str] = []
    for v in variants:
        clean = v.strip()
        key = clean.lower()
        if clean and key not in seen:
            seen.add(key)
            out.append(clean)
    return out[:4]


async def find_educational_image(
    settings: Any,
    query: str,
    *,
    topic: str = "",
    provider: Any = None,
    expected_labels: list[str] | None = None,
    require_vision: bool = False,
    persist: bool = True,
    total_budget_seconds: float = 24.0,
    transport: httpx.AsyncBaseTransport | None = None,
) -> CachedImage | None:
    """Discover, rank, download, pixel-verify, and cache a relevant openly licensed educational image."""
    clean_query = _clean_text(query, 120)
    if not clean_query or not getattr(settings, "mentor_image_search_enabled", True):
        return None
    timeout = float(getattr(settings, "mentor_image_search_timeout_seconds", 8.0))
    max_bytes = int(getattr(settings, "mentor_image_max_bytes", 4 * 1024 * 1024))
    ttl = int(getattr(settings, "mentor_image_cache_ttl_seconds", 86400))
    deadline = time.monotonic() + total_budget_seconds
    cache_key = clean_query.lower()

    async with httpx.AsyncClient(
        timeout=timeout,
        headers={"User-Agent": _USER_AGENT},
        follow_redirects=False,
        transport=transport,
    ) as client:
        candidates: list[ImageCandidate] = []
        now = time.monotonic()
        cached_search = _SEARCH_CACHE.get(cache_key) if transport is None else None
        if cached_search and (now - cached_search[0]) < _SEARCH_CACHE_TTL:
            candidates = list(cached_search[1])
        else:
            seen_urls: set[str] = set()
            wm_errors: list[str] = []
            for attempt_query in _query_variants(clean_query):
                if time.monotonic() >= deadline:
                    break
                tasks = [
                    _search_wikimedia(client, attempt_query, error_sink=wm_errors),
                    _search_openverse(client, attempt_query),
                ]
                if getattr(settings, "google_cse_configured", False):
                    tasks.insert(0, _search_google_cse(client, settings, attempt_query))
                batches = await asyncio.gather(*tasks, return_exceptions=True)

                for batch in batches:
                    if not isinstance(batch, list):
                        continue
                    for item in batch:
                        if item.download_url in seen_urls:
                            continue
                        seen_urls.add(item.download_url)
                        sc = score_candidate(item, attempt_query)
                        if sc >= 3.0:
                            candidates.append(ImageCandidate(**{**asdict(item), "score": sc}))
                if sum(1 for c in candidates if c.source_name == "Wikimedia Commons" and c.mime_hint == "image/svg+xml" and c.width >= 800 and c.score >= 16.0) >= 2:
                    break
                if sum(1 for c in candidates if c.source_name == "Wikimedia Commons" and c.width >= 800 and c.score >= 18.0) >= 3:
                    break
            if candidates and transport is None and not wm_errors:
                candidates.sort(key=lambda c: c.score, reverse=True)
                _SEARCH_CACHE[cache_key] = (time.monotonic(), list(candidates[:12]))
                if len(_SEARCH_CACHE) > _SEARCH_CACHE_MAX:
                    oldest_k = next(iter(_SEARCH_CACHE))
                    _SEARCH_CACHE.pop(oldest_k, None)

        if not candidates:
            log.info("image_search result=none")
            return None

        candidates.sort(key=lambda c: c.score, reverse=True)
        picked_idxs = await _pick_with_ai(provider, topic or clean_query, clean_query, candidates[:8])
        if not picked_idxs:
            log.info("image_search result=rejected_by_metadata_verifier")
            return None

        # Append uninspected shortlist backups so if pixel verification rejects #1 we keep trying.
        ordered_idxs: list[int] = list(picked_idxs)
        for fallback_idx in range(min(6, len(candidates))):
            if fallback_idx not in ordered_idxs:
                ordered_idxs.append(fallback_idx)

        vision_active = bool(require_vision or (provider and getattr(provider, "is_configured", False)))
        inspected = 0
        for idx in ordered_idxs:
            if inspected >= 5 or time.monotonic() >= deadline:
                break
            cand = candidates[idx]
            data = await _download_validated(client, cand.download_url, max_bytes)
            if not data:
                continue
            validated = validate_raster_bytes(data)
            if not validated:
                continue
            actual_mime, real_w, real_h = validated
            inspected += 1

            verdict: dict[str, Any] | None = None
            if vision_active:
                if not provider or not getattr(provider, "is_configured", False):
                    log.info("image_search result=vision_required_but_unconfigured")
                    return None
                remaining = max(3.0, min(10.0, deadline - time.monotonic()))
                verdict = await verify_image_pixels(
                    provider,
                    data,
                    actual_mime,
                    topic=topic or clean_query,
                    query=clean_query,
                    title=cand.title,
                    source_name=cand.source_name,
                    expected_labels=expected_labels,
                    timeout_s=remaining,
                )
                if not verdict or not verdict["accept"]:
                    log.info("image_search candidate_rejected idx=%d verdict=%s", idx, bool(verdict))
                    continue

            cached = save_image_bytes(
                data,
                title=cand.title,
                source_name=cand.source_name,
                source_url=cand.source_url,
                license_name=cand.license_name,
                license_url=cand.license_url,
                author=cand.author,
                max_bytes=max_bytes,
                ttl_seconds=ttl,
                width=real_w,
                height=real_h,
                verified_pixels=bool(verdict and verdict["accept"]),
                verification_note=(verdict or {}).get("reason", ""),
                legend_notes=(verdict or {}).get("legend_notes") or [],
                detected_regions=(verdict or {}).get("detected_regions") or [],
            )
            if cached:
                if persist and transport is None:
                    await persist_image_durable(data, cached)
                log.info(
                    "image_search result=cached provider=%s id=%s verified_pixels=%s regions=%d",
                    _clean_text(cand.source_name, 24),
                    cached.id,
                    cached.verified_pixels,
                    len(cached.detected_regions),
                )
                return cached
    log.info("image_search result=no_candidate_passed_verification")
    return None

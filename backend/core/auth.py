"""Verify identity through Supabase Auth; never decode an unverified JWT locally."""

from uuid import UUID
from urllib.parse import urlparse

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from core.config import get_settings

bearer = HTTPBearer(auto_error=False)


class AuthenticatedUser(BaseModel):
    id: UUID
    email: str | None = None
    full_name: str | None = None
    avatar_url: str | None = None


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> AuthenticatedUser:
    unauthorized = HTTPException(
        status_code=401,
        detail="Invalid or expired access token.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise unauthorized
    settings = get_settings()
    url = settings.supabase_url.strip().rstrip("/")
    parsed = urlparse(url)
    secure_url = parsed.scheme == "https" or (
        parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1"}
    )
    if not settings.supabase_configured or not parsed.hostname or not secure_url or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise HTTPException(status_code=503, detail="Authentication is not configured.")
    try:
        # Supabase validates signature, expiry and identity. The anon/publishable key
        # identifies the project; the caller's access token supplies the identity.
        async with httpx.AsyncClient(timeout=10.0, follow_redirects=False) as client:
            response = await client.get(
                f"{url}/auth/v1/user",
                headers={
                    "apikey": settings.supabase_anon_key,
                    "Authorization": f"Bearer {credentials.credentials}",
                },
            )
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Authentication service unavailable.") from None
    if response.status_code in {401, 403}:
        raise unauthorized
    if response.status_code != 200:
        raise HTTPException(status_code=503, detail="Authentication service unavailable.")
    try:
        payload = response.json()
        # Auth metadata is display-only and is never used for authorization.
        metadata = payload.get("user_metadata") or {}
        return AuthenticatedUser(
            id=payload["id"], email=payload.get("email"),
            full_name=metadata.get("full_name"), avatar_url=metadata.get("avatar_url"),
        )
    except (ValueError, KeyError, TypeError, AttributeError):
        raise HTTPException(status_code=502, detail="Invalid authentication service response.") from None

"""Application settings loaded safely from environment variables."""

from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """Typed environment configuration for the ANVIX FastAPI backend."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    vapid_public_key: str = ""
    vapid_private_key: str = ""
    vapid_subject: str = ""
    cron_secret: str = ""
    app_name: str = Field(default="ANVIX Backend API")
    app_env: str = Field(default="development")
    backend_host: str = Field(default="127.0.0.1")
    backend_port: int = Field(default=8000)
    cors_origins: str = Field(default="http://localhost:5173,http://127.0.0.1:5173")

    gemini_api_key: str = Field(default="")
    gemini_default_model: str = Field(default="gemini-3.8-flash")
    gemini_fallback_model: str = Field(default="gemini-3.5-flash-lite,gemini-3.1-flash-lite")
    gemini_max_retries: int = Field(default=3, ge=0, le=5)
    gemini_request_timeout_seconds: float = Field(default=95.0, gt=0, le=180)
    gemini_first_chunk_timeout_seconds: float = Field(default=15.0, gt=0, le=90)
    gemini_backoff_base_seconds: float = Field(default=1.0, gt=0, le=10)
    gemini_backoff_max_seconds: float = Field(default=8.0, gt=0, le=30)
    gemini_verify_timeout_seconds: float = Field(default=6.0, gt=0, le=20)
    mentor_tts_model: str = "gemini-3.8-flash-tts"
    mentor_tts_fallback_model: str = Field(
        default="gemini-3.8-flash-lite-tts,gemini-3.1-flash-tts-preview,gemini-2.5-flash-preview-tts"
    )
    mentor_stt_model: str = "gemini-3.5-flash-lite"
    mentor_stt_fallback_model: str = Field(default="gemini-3.1-flash-lite")
    mentor_image_model: str = Field(default="gemini-nano-banana-2.1")
    mentor_image_fallback_model: str = Field(
        default="gemini-3.1-flash-lite-image,gemini-3.1-flash-image,gemini-3-pro-image"
    )
    mentor_image_search_enabled: bool = Field(default=True)
    mentor_image_search_timeout_seconds: float = Field(default=8.0, gt=0, le=30)
    mentor_image_max_bytes: int = Field(default=4 * 1024 * 1024, gt=0, le=8 * 1024 * 1024)
    mentor_image_cache_ttl_seconds: int = Field(default=86400, ge=60, le=604800)
    google_cse_api_key: str = Field(default="")
    google_cse_cx: str = Field(default="")
    mentor_voice: str = "Kore"

    supabase_url: str = Field(default="")
    supabase_anon_key: str = Field(default="")
    supabase_service_role_key: str = Field(default="")

    @property
    def cors_origins_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a clean list."""
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def gemini_configured(self) -> bool:
        """Return whether a non-empty Gemini API key is configured."""
        return bool(self.gemini_api_key.strip())

    @property
    def supabase_configured(self) -> bool:
        """Return whether Supabase backend URL and anon key are configured."""
        return bool(self.supabase_url.strip() and self.supabase_anon_key.strip())

    @property
    def google_cse_configured(self) -> bool:
        """Return whether Google Custom Search JSON API credentials are configured."""
        return bool(self.google_cse_api_key.strip() and self.google_cse_cx.strip())


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()

"""Central configuration for AgriOS backend.

All secrets are read from environment variables (or backend/.env).
Nothing secret is ever exposed to the frontend.
"""
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BASE_DIR.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BASE_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
        protected_namespaces=(),
    )

    # --- App ---
    app_name: str = "AgriOS API"
    app_version: str = "1.0.0"
    environment: str = "development"

    # --- Database ---
    database_url: str = "postgresql+psycopg2://postgres:password@localhost:5432/agrios"

    # --- AI (Google Gemini) ---
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"
    gemini_enabled: bool = False

    # --- Market (data.gov.in / AGMARKNET) ---
    datagovin_api_key: str = ""

    # --- ML model (plant disease) ---
    hf_model_id: str = "linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification"
    model_cache_dir: Path = BASE_DIR / "ml_artifacts"
    model_load_on_startup: bool = False

    # --- Uploads ---
    upload_dir: Path = BASE_DIR / "uploads"
    max_upload_bytes: int = 5 * 1024 * 1024  # 5 MB
    allowed_image_types: tuple[str, ...] = (
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/bmp",
    )

    # --- Caching (seconds) ---
    weather_cache_ttl: int = 1800          # 30 min
    market_cache_ttl: int = 21600          # 6 hours

    # --- Rate limiting (per IP, per window) ---
    rate_limit_requests: int = 240
    rate_limit_window: int = 60

    # --- CORS ---
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    @field_validator("database_url", mode="before")
    @classmethod
    def _normalize_database_url(cls, value: str) -> str:
        """Make hosted database URLs (Render, Heroku, …) usable as-is.

        * ``postgres://`` / bare ``postgresql://`` → ``postgresql+psycopg2://``
          (SQLAlchemy only loads the psycopg2 dialect by that name).
        * Render Postgres requires SSL from outside its network — append
          ``sslmode=require`` when the URL doesn't say otherwise.
        """
        if not isinstance(value, str) or "://" not in value:
            return value
        scheme, sep, rest = value.partition("://")
        if scheme in ("postgres", "postgresql"):
            value = f"postgresql+psycopg2{sep}{rest}"
        if "onrender.com" in value and "sslmode=" not in value:
            value += ("&" if "?" in value else "?") + "sslmode=require"
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [o.strip() for o in self.cors_origins.split(",") if o.strip()]
        # A single "*" allows any origin (safe here: no cookies/credentials).
        return ["*"] if "*" in origins else origins

    @property
    def gemini_configured(self) -> bool:
        return bool(self.gemini_api_key.strip())


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()

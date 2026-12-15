"""AgriOS FastAPI application entrypoint."""
from __future__ import annotations

import logging
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api import (
    assistant,
    disease,
    farms,
    fertilizer,
    finance,
    irrigation,
    market,
    reports,
    tasks,
    weather,
)
from app.config import settings
from app.database import engine
from app.utils.errors import install_error_handlers
from app.utils.rate_limit import check_rate_limit

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
log = logging.getLogger("agrios")

api_prefix = "/api"


def _database_status() -> str:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return "ok"
    except Exception as exc:  # pragma: no cover
        log.warning("Database health check failed: %s", exc)
        return "unavailable"


def _model_status() -> str:
    try:
        from app.ml.predictor import predictor

        return "ready" if predictor.is_ready else "not_configured"
    except Exception:  # pragma: no cover
        return "not_configured"


def _market_source() -> str:
    return "live" if settings.datagovin_api_key.strip() else "sample"


def _weather_source() -> str:
    return "live"


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "AgriOS – Autonomous AI Operating System for Farmers. "
        "REST API for farm, crop, weather, market, irrigation, fertilizer, "
        "finance, disease detection and the multi-agent AI assistant."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def _security_and_timing(request: Request, call_next):
    started = time.perf_counter()
    if request.url.path.startswith(api_prefix):
        try:
            check_rate_limit(request)
        except Exception as exc:  # ApiError -> handled by exception handlers
            from app.utils.errors import ApiError

            if isinstance(exc, ApiError):
                from fastapi.responses import JSONResponse

                return JSONResponse(
                    status_code=exc.status_code, content={"detail": exc.detail}
                )
            raise
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    response.headers.setdefault("X-Response-Time-Ms", f"{(time.perf_counter() - started) * 1000:.0f}")
    return response


install_error_handlers(app)


@app.get(f"{api_prefix}/health", tags=["system"])
def health() -> dict:
    """Liveness + capability probe used by the frontend to label demo states."""
    db_status = _database_status()
    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "database": db_status,
        "version": settings.app_version,
        "disease_model": _model_status(),
        "gemini_configured": settings.gemini_configured,
        "market_source": _market_source(),
        "weather_source": _weather_source(),
        "rate_limit": {
            "requests": settings.rate_limit_requests,
            "window_seconds": settings.rate_limit_window,
        },
    }


@app.get(f"{api_prefix}/meta/languages", tags=["system"])
def languages() -> dict:
    return {
        "languages": [
            {"code": "en", "label": "English"},
            {"code": "ta", "label": "தமிழ்"},
        ]
    }


# --- Feature routers -------------------------------------------------------
app.include_router(farms.router, prefix=api_prefix, tags=["farms", "crops", "soil"])
app.include_router(weather.router, prefix=api_prefix, tags=["weather"])
app.include_router(market.router, prefix=api_prefix, tags=["market"])
app.include_router(finance.router, prefix=api_prefix, tags=["finance"])
app.include_router(disease.router, prefix=api_prefix, tags=["disease"])
app.include_router(irrigation.router, prefix=api_prefix, tags=["irrigation"])
app.include_router(fertilizer.router, prefix=api_prefix, tags=["fertilizer"])
app.include_router(assistant.router, prefix=api_prefix, tags=["ai-assistant"])
app.include_router(tasks.router, prefix=api_prefix, tags=["tasks"])
app.include_router(reports.router, prefix=api_prefix, tags=["reports", "dashboard"])


@app.on_event("startup")
def on_startup() -> None:
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    settings.model_cache_dir.mkdir(parents=True, exist_ok=True)
    log.info(
        "AgriOS API started – db=%s market=%s gemini=%s",
        _database_status(),
        _market_source(),
        "configured" if settings.gemini_configured else "not configured",
    )

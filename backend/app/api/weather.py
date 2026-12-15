"""Weather endpoints backed by Open-Meteo (contract 7).

Responses are cached in `weather_records` for `settings.weather_cache_ttl`
(30 min). When Open-Meteo is unreachable the newest cached record is served
with `is_live: false`; with no cache at all the API returns 503 instead of
inventing numbers.
"""
from __future__ import annotations

from typing import Optional

import httpx
from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import get_db, resolve_farm_id
from app.models import Farm
from app.services.weather_service import (
    AlertsOut,
    CurrentWeatherOut,
    ForecastOut,
    get_alerts,
    get_current,
    get_forecast,
)

router = APIRouter()


def _resolve_farm(db: Session, farm_id: Optional[int], lat: Optional[float], lon: Optional[float], name: Optional[str]) -> Farm:
    # If explicit coordinates are given, build a transient farm-like object (not persisted).
    if lat is not None and lon is not None:
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise HTTPException(status_code=400, detail="Invalid coordinates")
        f = Farm(name=name or "Selected location", latitude=lat, longitude=lon, location=name or f"{lat:.4f}, {lon:.4f}", district="", state="")
        # give it an id-like attribute? services may use farm.id for cache; use None-safe
        f.id = farm_id or 0
        return f
    resolved = resolve_farm_id(db, farm_id)
    farm = db.get(Farm, resolved)
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    return farm


@router.get("/weather/geocode", tags=["weather"])
def weather_geocode(q: str = Query(..., min_length=2, description="Place name to search")):
    """Geocode a place name using Open-Meteo Geocoding (free, no API key)."""
    try:
        r = httpx.get(
            "https://geocoding-api.open-meteo.com/v1/search",
            params={"name": q, "count": 5, "language": "en", "format": "json"},
            timeout=10.0,
        )
        r.raise_for_status()
        data = r.json()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Geocoding failed: {e}")
    results = []
    for item in (data.get("results") or []):
        results.append({
            "name": item.get("name"),
            "admin1": item.get("admin1"),
            "country": item.get("country"),
            "latitude": item.get("latitude"),
            "longitude": item.get("longitude"),
            "display_name": ", ".join([x for x in [item.get("name"), item.get("admin1"), item.get("country")] if x]),
        })
    return {"query": q, "results": results}


@router.get("/weather/current", response_model=CurrentWeatherOut, tags=["weather"])
def weather_current(
    farm_id: Optional[int] = Query(None, description="Omitted -> default farm"),
    lat: Optional[float] = Query(None, description="Override latitude"),
    lon: Optional[float] = Query(None, description="Override longitude"),
    name: Optional[str] = Query(None, description="Display name for override location"),
    db: Session = Depends(get_db),
) -> CurrentWeatherOut:
    farm = _resolve_farm(db, farm_id, lat, lon, name)
    return get_current(db, farm)


@router.get("/weather/forecast", response_model=ForecastOut, tags=["weather"])
def weather_forecast(
    farm_id: Optional[int] = Query(None, description="Omitted -> default farm"),
    days: int = Query(7, ge=1, le=16, description="Forecast days (1-16)"),
    lat: Optional[float] = Query(None),
    lon: Optional[float] = Query(None),
    name: Optional[str] = Query(None),
    db: Session = Depends(get_db),
) -> ForecastOut:
    farm = _resolve_farm(db, farm_id, lat, lon, name)
    return get_forecast(db, farm, days=days)


@router.get("/weather/alerts", response_model=AlertsOut, tags=["weather"])
def weather_alerts(
    farm_id: Optional[int] = Query(None, description="Omitted -> default farm"),
    lat: Optional[float] = Query(None),
    lon: Optional[float] = Query(None),
    name: Optional[str] = Query(None),
    db: Session = Depends(get_db),
) -> AlertsOut:
    farm = _resolve_farm(db, farm_id, lat, lon, name)
    return get_alerts(db, farm)

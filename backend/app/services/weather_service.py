"""Open-Meteo weather integration with a persistent cache.

Data flow for every weather endpoint:

1. Look up the newest `weather_records` row for the farm/kind. If it is younger
   than `settings.weather_cache_ttl` (30 min) it is served immediately.
2. Otherwise call Open-Meteo (`httpx`, 15 s timeout) and store the response.
3. If Open-Meteo fails, fall back to the newest cached record and label it
   `is_live: false` with a `source` that says it is cached.
4. If there is no cache either, raise HTTP 503 — numbers are never invented.

The WMO weather-code table below is maintained here (not fetched) so the API
works offline for cached data.
"""
from __future__ import annotations

import datetime as dt
import json
import logging
import math
import threading
import time
from typing import Any, Literal, Optional

import httpx
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Farm, WeatherRecord
from app.utils.errors import ApiError

log = logging.getLogger("agrios.weather")

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
METNO_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact"
METNO_SOURCE = "MET Norway (Open-Meteo unavailable)"
REQUEST_TIMEOUT = 25.0
SOURCE_LIVE = "Open-Meteo"
SOURCE_CACHED = "Cached weather data (Open-Meteo unreachable)"
SERVICE_UNAVAILABLE = (
    "Weather service unavailable: neither Open-Meteo nor the MET Norway fallback "
    "could be reached, and no cached weather data exists for this farm yet. "
    "Try again later."
)

# --- WMO weather interpretation codes --------------------------------------
WMO_CODES: dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    56: "Light freezing drizzle",
    57: "Dense freezing drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    66: "Light freezing rain",
    67: "Heavy freezing rain",
    71: "Slight snow fall",
    73: "Moderate snow fall",
    75: "Heavy snow fall",
    77: "Snow grains",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    85: "Slight snow showers",
    86: "Heavy snow showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}

_COMPASS = [
    "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
    "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW",
]


def describe_weather_code(code: Any) -> str:
    """Human-readable description for a WMO weather code."""
    try:
        return WMO_CODES.get(int(code), "Unknown conditions")
    except (TypeError, ValueError):
        return "Unknown conditions"


def wind_direction_label(degrees: Any) -> Optional[str]:
    """Convert degrees to a 16-point compass label (e.g. 45 -> 'NE')."""
    try:
        value = float(degrees)
    except (TypeError, ValueError):
        return None
    if math.isnan(value):
        return None
    idx = int(((value % 360) + 11.25) // 22.5) % 16
    return _COMPASS[idx]


def _num(value: Any, digits: int = 1) -> Optional[float]:
    if value is None:
        return None
    try:
        return round(float(value), digits)
    except (TypeError, ValueError):
        return None


def _as_int(value: Any) -> Optional[int]:
    if value is None:
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


def _percent_to_fraction(value: Any) -> Optional[float]:
    """Open-Meteo percentages (0-100) become fractions (0-1)."""
    parsed = _num(value, 2)
    return None if parsed is None else round(parsed / 100.0, 2)


def _iso_now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)


# --- Response schemas ------------------------------------------------------
class CurrentWeatherOut(BaseModel):
    """`GET /api/weather/current` payload (contract §7)."""

    farm_id: int
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    location_label: Optional[str] = None
    temperature_c: Optional[float] = None
    feels_like_c: Optional[float] = None
    humidity_percent: Optional[float] = None
    rain_probability: Optional[float] = Field(
        None, description="0-1, from hourly precipitation probability"
    )
    precipitation_mm: Optional[float] = None
    wind_speed_kmh: Optional[float] = None
    wind_direction: Optional[str] = None
    pressure_hpa: Optional[float] = None
    cloud_cover_percent: Optional[float] = None
    uv_index: Optional[float] = None
    weather_code: Optional[int] = None
    weather_description: Optional[str] = None
    is_day: Optional[bool] = None
    source: str = SOURCE_LIVE
    is_live: bool = True
    fetched_at: dt.datetime


class ForecastDay(BaseModel):
    date: dt.date
    temp_max_c: Optional[float] = None
    temp_min_c: Optional[float] = None
    rain_probability: Optional[float] = None
    precipitation_mm: Optional[float] = None
    wind_speed_kmh: Optional[float] = None
    humidity_percent: Optional[float] = None
    weather_code: Optional[int] = None
    description: Optional[str] = None


class ForecastOut(BaseModel):
    """`GET /api/weather/forecast` payload (contract §7)."""

    farm_id: int
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    days: list[ForecastDay] = Field(default_factory=list)
    total_precipitation_mm: float = 0.0
    max_rain_day: Optional[dt.date] = None
    source: str = SOURCE_LIVE
    is_live: bool = True
    fetched_at: dt.datetime


class WeatherAlert(BaseModel):
    type: Literal["heavy_rain", "heat_wave", "strong_wind", "dry_spell"]
    severity: Literal["info", "warning", "danger"]
    message: str
    date: dt.date


class AlertsOut(BaseModel):
    """`GET /api/weather/alerts` payload (contract §7)."""

    alerts: list[WeatherAlert] = Field(default_factory=list)
    source: str = SOURCE_LIVE
    is_live: bool = True
    fetched_at: dt.datetime


# --- MET Norway fallback ----------------------------------------------------
# Open-Meteo rate-limits whole egress IPs (shared on free hosts). MET Norway's
# locationforecast is free, key-less and global, so it is used when Open-Meteo
# fails. Values are real live data, labelled with the actual source.
_SYMBOL_TEXT: dict[str, str] = {
    "clearsky": "Clear sky",
    "cloudy": "Cloudy",
    "fair": "Fair",
    "fog": "Fog",
    "heavyrain": "Heavy rain",
    "heavyrainandthunder": "Heavy rain and thunder",
    "heavyrainshowers": "Heavy rain showers",
    "lightrain": "Light rain",
    "lightrainandthunder": "Light rain and thunder",
    "lightrainshowers": "Light rain showers",
    "lightsleet": "Light sleet",
    "lightsnow": "Light snow",
    "partlycloudy": "Partly cloudy",
    "rain": "Rain",
    "rainandthunder": "Rain and thunder",
    "rainshowers": "Rain showers",
    "sleet": "Sleet",
    "snow": "Snow",
    "snowshowers": "Snow showers",
    "thunderstorm": "Thunderstorm",
}


def _symbol_text(code: Any) -> str:
    base = str(code or "").split("_")[0]
    return _SYMBOL_TEXT.get(base, str(code) if code else "Unknown conditions")


def _metno_get(farm: Farm) -> list[dict[str, Any]]:
    """Fetch the MET Norway timeseries (requires a descriptive User-Agent)."""
    with httpx.Client(
        timeout=REQUEST_TIMEOUT,
        follow_redirects=True,
        headers={"User-Agent": "AgriOS/1.0 (agrios-three.vercel.app)"},
    ) as client:
        response = client.get(
            METNO_URL,
            params={"lat": round(float(farm.latitude or 0), 4), "lon": round(float(farm.longitude or 0), 4)},
        )
        response.raise_for_status()
        series = (response.json().get("properties") or {}).get("timeseries") or []
    if not series:
        raise ValueError("MET Norway returned no forecast data")
    return series


def _farm_timezone(farm: Farm) -> dt.timezone:
    """Approximate the farm's timezone from its longitude (no tz database)."""
    hours = max(-12, min(14, round(float(farm.longitude or 0) / 15)))
    return dt.timezone(dt.timedelta(hours=hours))


def _metno_entry(entry: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any], Any]:
    data = entry.get("data") or {}
    details = (data.get("instant") or {}).get("details") or {}
    step = data.get("next_1_hours") or data.get("next_6_hours") or {}
    symbol = (step.get("summary") or {}).get("symbol_code")
    return details, (step.get("details") or {}), symbol


def _metno_current(farm: Farm) -> dict[str, Any]:
    series = _metno_get(farm)
    details, step_details, symbol = _metno_entry(series[0])
    wind_ms = details.get("wind_speed")
    return {
        "farm_id": farm.id,
        "latitude": farm.latitude,
        "longitude": farm.longitude,
        "location_label": _location_label(farm),
        "temperature_c": _num(details.get("air_temperature")),
        "feels_like_c": None,  # MET Norway compact has no apparent temperature
        "humidity_percent": _num(details.get("relative_humidity")),
        "rain_probability": None,
        "precipitation_mm": _num(step_details.get("precipitation_amount")),
        "wind_speed_kmh": _num(None if wind_ms is None else float(wind_ms) * 3.6),
        "wind_direction": wind_direction_label(details.get("wind_from_direction")),
        "pressure_hpa": _num(details.get("air_pressure_at_sea_level")),
        "cloud_cover_percent": _num(details.get("cloud_area_fraction")),
        "uv_index": None,
        "weather_code": None,
        "weather_description": _symbol_text(symbol),
        "is_day": None,
        "source": METNO_SOURCE,
        "is_live": True,
        "fetched_at": _iso_now().isoformat(timespec="seconds"),
    }


def _metno_forecast(farm: Farm, days: int) -> dict[str, Any]:
    series = _metno_get(farm)
    tz = _farm_timezone(farm)
    buckets: dict[dt.date, dict[str, Any]] = {}
    for entry in series:
        try:
            stamp = dt.datetime.fromisoformat(str(entry.get("time", "")).replace("Z", "+00:00"))
        except ValueError:
            continue
        day = stamp.astimezone(tz).date()
        details, step_details, symbol = _metno_entry(entry)
        temp = details.get("air_temperature")
        bucket = buckets.setdefault(
            day,
            {"temps": [], "precip": 0.0, "wind": [], "humidity": [], "symbols": {}},
        )
        if temp is not None:
            bucket["temps"].append(float(temp))
        if step_details.get("precipitation_amount") is not None:
            bucket["precip"] += float(step_details["precipitation_amount"])
        if details.get("wind_speed") is not None:
            bucket["wind"].append(float(details["wind_speed"]) * 3.6)
        if details.get("relative_humidity") is not None:
            bucket["humidity"].append(float(details["relative_humidity"]))
        if symbol:
            bucket["symbols"][symbol] = bucket["symbols"].get(symbol, 0) + 1

    out_days: list[dict[str, Any]] = []
    for day in sorted(buckets)[:days]:
        b = buckets[day]
        symbol = max(b["symbols"], key=b["symbols"].get) if b["symbols"] else None
        out_days.append(
            {
                "date": day,
                "temp_max_c": _num(max(b["temps"]) if b["temps"] else None),
                "temp_min_c": _num(min(b["temps"]) if b["temps"] else None),
                "rain_probability": None,
                "precipitation_mm": _num(b["precip"]),
                "wind_speed_kmh": _num(max(b["wind"]) if b["wind"] else None),
                "humidity_percent": _num(
                    sum(b["humidity"]) / len(b["humidity"]) if b["humidity"] else None
                ),
                "weather_code": None,
                "description": _symbol_text(symbol),
            }
        )

    total = round(sum(d["precipitation_mm"] or 0.0 for d in out_days), 1)
    max_rain_day = None
    if out_days:
        wettest = max(out_days, key=lambda d: d["precipitation_mm"] or 0.0)
        if (wettest["precipitation_mm"] or 0.0) > 0:
            max_rain_day = wettest["date"]

    return {
        "farm_id": farm.id,
        "latitude": farm.latitude,
        "longitude": farm.longitude,
        "days": out_days,
        "total_precipitation_mm": total,
        "max_rain_day": max_rain_day,
        "source": METNO_SOURCE,
        "is_live": True,
        "fetched_at": _iso_now().isoformat(timespec="seconds"),
    }


# --- HTTP + cache primitives ----------------------------------------------
def _http_get(url: str, params: dict[str, Any]) -> dict[str, Any]:
    """Perform a GET against Open-Meteo with retry/backoff. Raises on failure.

    Free-tier hosts share egress IPs, so Open-Meteo can answer 429. Retry a
    few times honouring Retry-After before giving up.
    """
    retryable = {429, 500, 502, 503, 504}
    max_attempts = 3
    last_exc: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            with httpx.Client(
                timeout=REQUEST_TIMEOUT,
                follow_redirects=True,
                headers={"User-Agent": "AgriOS/1.0 (+https://agrios-three.vercel.app)"},
            ) as client:
                response = client.get(url, params=params)
                if response.status_code in retryable and attempt < max_attempts:
                    retry_after = response.headers.get("Retry-After")
                    try:
                        delay = float(retry_after) if retry_after else 0.0
                    except ValueError:
                        delay = 0.0
                    delay = min(max(delay, 2.0 * attempt), 12.0)
                    log.warning(
                        "Open-Meteo HTTP %s (attempt %s/%s), retrying in %.1fs",
                        response.status_code, attempt, max_attempts, delay,
                    )
                    last_exc = httpx.HTTPStatusError(
                        f"HTTP {response.status_code}", request=response.request, response=response
                    )
                    time.sleep(delay)
                    continue
                response.raise_for_status()
                return response.json()
        except Exception as exc:  # pragma: no cover - network dependent
            last_exc = exc
            if attempt < max_attempts:
                delay = min(2.0 * attempt, 8.0)
                log.warning(
                    "Open-Meteo request failed (attempt %s/%s): %s - retrying in %.1fs",
                    attempt, max_attempts, exc, delay,
                )
                time.sleep(delay)
    assert last_exc is not None
    raise last_exc


# --- In-process dedupe cache ------------------------------------------------
# A dashboard load fires current + forecast + alerts (alerts re-reads the
# forecast). Sharing one upstream response per farm/kind for a couple of
# minutes cuts Open-Meteo calls and the chance of hitting its rate limit.
_PROCESS_CACHE: dict[str, tuple[float, dict[str, Any]]] = {}
_PROCESS_LOCKS: dict[str, threading.Lock] = {}
_PROCESS_GUARD = threading.Lock()
_PROCESS_TTL = 120.0


def _fetch_deduped(key: str, fetch) -> dict[str, Any]:
    """Return a cached upstream payload or fetch it once across threads."""
    with _PROCESS_GUARD:
        hit = _PROCESS_CACHE.get(key)
        if hit and time.monotonic() - hit[0] <= _PROCESS_TTL:
            return hit[1]
        lock = _PROCESS_LOCKS.setdefault(key, threading.Lock())
    with lock:
        with _PROCESS_GUARD:
            hit = _PROCESS_CACHE.get(key)
            if hit and time.monotonic() - hit[0] <= _PROCESS_TTL:
                return hit[1]
        data = fetch()
        with _PROCESS_GUARD:
            _PROCESS_CACHE[key] = (time.monotonic(), data)
            if len(_PROCESS_CACHE) > 128:  # prune oldest entries
                for old_key, _ in sorted(_PROCESS_CACHE.items(), key=lambda kv: kv[1][0])[:64]:
                    _PROCESS_CACHE.pop(old_key, None)
        return data


def _cache_latest(db: Session, farm_id: int, kind: str) -> Optional[WeatherRecord]:
    return (
        db.query(WeatherRecord)
        .filter(WeatherRecord.farm_id == farm_id, WeatherRecord.kind == kind)
        .order_by(WeatherRecord.recorded_at.desc())
        .limit(1)
        .first()
    )


def _is_fresh(record: WeatherRecord) -> bool:
    age = _iso_now() - record.recorded_at
    return age.total_seconds() <= float(settings.weather_cache_ttl)


def _cache_put(
    db: Session,
    farm_id: int,
    kind: str,
    farm: Farm,
    payload: dict[str, Any],
) -> None:
    """Persist a successful response. Cache failures never break the response."""
    try:
        # Normalise so JSON columns never receive date/datetime objects.
        safe = json.loads(json.dumps(payload, default=str))
        db.add(
            WeatherRecord(
                farm_id=farm_id,
                kind=kind,
                recorded_at=_iso_now(),
                latitude=farm.latitude,
                longitude=farm.longitude,
                source=SOURCE_LIVE,
                payload=safe,
            )
        )
        db.commit()
    except Exception as exc:  # pragma: no cover - defensive
        log.warning("Weather cache write failed: %s", exc)
        db.rollback()


def _location_label(farm: Farm) -> Optional[str]:
    if farm.location:
        return farm.location
    parts = [p for p in (farm.village, farm.district) if p]
    return ", ".join(parts) if parts else None


def _require_coordinates(farm: Farm) -> tuple[float, float]:
    if farm.latitude is None or farm.longitude is None:
        from app.utils.errors import bad_request

        raise bad_request(
            f"Farm '{farm.name}' has no latitude/longitude configured, so weather "
            "cannot be fetched for it."
        )
    return float(farm.latitude), float(farm.longitude)


# --- Current weather -------------------------------------------------------
_CURRENT_VARS = (
    "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,"
    "rain,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,"
    "cloud_cover,uv_index"
)


def _nearest_hour_index(times: list[str]) -> Optional[int]:
    """Index of the hourly entry closest to the current UTC hour."""
    if not times:
        return None
    now = _iso_now().replace(minute=0, second=0, microsecond=0)
    best_idx: Optional[int] = None
    best_diff: Optional[float] = None
    for idx, raw in enumerate(times):
        try:
            stamp = dt.datetime.fromisoformat(raw)
        except ValueError:
            continue
        if stamp.tzinfo is not None:
            stamp = stamp.replace(tzinfo=None)
        diff = abs((stamp - now).total_seconds())
        if best_diff is None or diff < best_diff:
            best_idx, best_diff = idx, diff
    return best_idx


def _current_rain_probability(data: dict[str, Any]) -> Optional[float]:
    """Hourly precipitation probability nearest now, falling back to the daily max."""
    hourly = data.get("hourly") or {}
    times = hourly.get("time") or []
    values = hourly.get("precipitation_probability") or []
    idx = _nearest_hour_index(times)
    if idx is not None and idx < len(values):
        parsed = _percent_to_fraction(values[idx])
        if parsed is not None:
            return parsed

    daily = data.get("daily") or {}
    daily_values = daily.get("precipitation_probability_max") or []
    if daily_values:
        return _percent_to_fraction(daily_values[0])
    return None


def _build_current(farm: Farm, data: dict[str, Any]) -> dict[str, Any]:
    current = data.get("current") or {}
    code = current.get("weather_code")
    return {
        "farm_id": farm.id,
        "latitude": data.get("latitude", farm.latitude),
        "longitude": data.get("longitude", farm.longitude),
        "location_label": _location_label(farm),
        "temperature_c": _num(current.get("temperature_2m")),
        "feels_like_c": _num(current.get("apparent_temperature")),
        "humidity_percent": _num(current.get("relative_humidity_2m")),
        "rain_probability": _current_rain_probability(data),
        "precipitation_mm": _num(current.get("precipitation")),
        "wind_speed_kmh": _num(current.get("wind_speed_10m")),
        "wind_direction": wind_direction_label(current.get("wind_direction_10m")),
        "pressure_hpa": _num(current.get("surface_pressure")),
        "cloud_cover_percent": _num(current.get("cloud_cover")),
        "uv_index": _num(current.get("uv_index")),
        "weather_code": _as_int(code),
        "weather_description": describe_weather_code(code),
        "is_day": bool(current["is_day"]) if current.get("is_day") is not None else None,
        "source": SOURCE_LIVE,
        "is_live": True,
        "fetched_at": _iso_now().isoformat(timespec="seconds"),
    }


def get_current(db: Session, farm: Farm) -> CurrentWeatherOut:
    """Current conditions for a farm: cache → Open-Meteo → stale cache → 503."""
    _require_coordinates(farm)

    cached = _cache_latest(db, farm.id, "current")
    if cached is not None and _is_fresh(cached):
        return CurrentWeatherOut.model_validate(cached.payload)

    params = {
        "latitude": farm.latitude,
        "longitude": farm.longitude,
        "current": _CURRENT_VARS,
        "hourly": "precipitation_probability",
        "daily": "precipitation_probability_max",
        "forecast_days": 1,
    }
    try:
        data = _fetch_deduped(
            f"current:{farm.id}:{farm.latitude}:{farm.longitude}",
            lambda: _http_get(OPEN_METEO_URL, params),
        )
        payload = _build_current(farm, data)
    except Exception as exc:
        log.warning("Open-Meteo current fetch failed for farm %s: %s", farm.id, exc)
        try:
            fallback = _metno_current(farm)
            _cache_put(db, farm.id, "current", farm, fallback)
            return CurrentWeatherOut.model_validate(fallback)
        except Exception as metno_exc:
            log.warning("MET Norway current fallback failed for farm %s: %s", farm.id, metno_exc)
        if cached is not None:
            stale = dict(cached.payload)
            stale["is_live"] = False
            stale["source"] = SOURCE_CACHED
            stale.setdefault(
                "fetched_at", cached.recorded_at.isoformat(timespec="seconds")
            )
            return CurrentWeatherOut.model_validate(stale)
        reason = f"{type(exc).__name__}: {exc}".strip()
        raise ApiError(503, f"{SERVICE_UNAVAILABLE} ({reason})") from exc

    _cache_put(db, farm.id, "current", farm, payload)
    return CurrentWeatherOut.model_validate(payload)


# --- Forecast --------------------------------------------------------------
_DAILY_VARS = (
    "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,"
    "precipitation_probability_max,wind_speed_10m_max,relative_humidity_2m_mean"
)


def _build_forecast(farm: Farm, data: dict[str, Any], days: int) -> dict[str, Any]:
    daily = data.get("daily") or {}
    dates = daily.get("time") or []
    codes = daily.get("weather_code") or []
    tmax = daily.get("temperature_2m_max") or []
    tmin = daily.get("temperature_2m_min") or []
    precip = daily.get("precipitation_sum") or []
    prob = daily.get("precipitation_probability_max") or []
    wind = daily.get("wind_speed_10m_max") or []
    humidity = daily.get("relative_humidity_2m_mean") or []

    out_days: list[dict[str, Any]] = []
    for idx, raw_date in enumerate(dates[:days]):
        try:
            day = dt.date.fromisoformat(str(raw_date)[:10])
        except ValueError:
            continue
        code = codes[idx] if idx < len(codes) else None
        out_days.append(
            {
                "date": day,
                "temp_max_c": _num(tmax[idx] if idx < len(tmax) else None),
                "temp_min_c": _num(tmin[idx] if idx < len(tmin) else None),
                "rain_probability": _percent_to_fraction(
                    prob[idx] if idx < len(prob) else None
                ),
                "precipitation_mm": _num(precip[idx] if idx < len(precip) else None),
                "wind_speed_kmh": _num(wind[idx] if idx < len(wind) else None),
                "humidity_percent": _num(humidity[idx] if idx < len(humidity) else None),
                "weather_code": _as_int(code),
                "description": describe_weather_code(code),
            }
        )

    total = round(sum(d["precipitation_mm"] or 0.0 for d in out_days), 1)
    max_rain_day = None
    if out_days:
        wettest = max(out_days, key=lambda d: d["precipitation_mm"] or 0.0)
        if (wettest["precipitation_mm"] or 0.0) > 0:
            max_rain_day = wettest["date"]

    return {
        "farm_id": farm.id,
        "latitude": data.get("latitude", farm.latitude),
        "longitude": data.get("longitude", farm.longitude),
        "days": out_days,
        "total_precipitation_mm": total,
        "max_rain_day": max_rain_day,
        "source": SOURCE_LIVE,
        "is_live": True,
        "fetched_at": _iso_now().isoformat(timespec="seconds"),
    }


def get_forecast(db: Session, farm: Farm, days: int = 7) -> ForecastOut:
    """`days`-day forecast for a farm: cache → Open-Meteo → stale cache → 503."""
    _require_coordinates(farm)

    cached = _cache_latest(db, farm.id, "forecast")
    if cached is not None and _is_fresh(cached):
        payload = dict(cached.payload)
        stored_days = payload.get("days") or []
        if len(stored_days) >= days:
            payload["days"] = stored_days[:days]
            total = round(
                sum(d.get("precipitation_mm") or 0.0 for d in payload["days"]), 1
            )
            payload["total_precipitation_mm"] = total
            wettest = None
            for d in payload["days"]:
                if (d.get("precipitation_mm") or 0.0) > 0 and (
                    wettest is None
                    or d["precipitation_mm"] > wettest.get("precipitation_mm", 0)
                ):
                    wettest = d
            payload["max_rain_day"] = wettest.get("date") if wettest else None
            return ForecastOut.model_validate(payload)

    params = {
        "latitude": farm.latitude,
        "longitude": farm.longitude,
        "daily": _DAILY_VARS,
        "forecast_days": days,
        "timezone": "auto",
    }
    try:
        data = _fetch_deduped(
            f"forecast:{farm.id}:{farm.latitude}:{farm.longitude}:{days}",
            lambda: _http_get(OPEN_METEO_URL, params),
        )
        payload = _build_forecast(farm, data, days)
    except Exception as exc:
        log.warning("Open-Meteo forecast fetch failed for farm %s: %s", farm.id, exc)
        try:
            fallback = _metno_forecast(farm, days)
            _cache_put(db, farm.id, "forecast", farm, fallback)
            return ForecastOut.model_validate(fallback)
        except Exception as metno_exc:
            log.warning("MET Norway forecast fallback failed for farm %s: %s", farm.id, metno_exc)
        if cached is not None:
            stale = dict(cached.payload)
            stale["is_live"] = False
            stale["source"] = SOURCE_CACHED
            stale.setdefault(
                "fetched_at", cached.recorded_at.isoformat(timespec="seconds")
            )
            return ForecastOut.model_validate(stale)
        reason = f"{type(exc).__name__}: {exc}".strip()
        raise ApiError(503, f"{SERVICE_UNAVAILABLE} ({reason})") from exc

    _cache_put(db, farm.id, "forecast", farm, payload)
    return ForecastOut.model_validate(payload)


# --- Alerts ----------------------------------------------------------------
def _fmt(value: Optional[float]) -> str:
    return "?" if value is None else f"{value:g}"


def derive_alerts(forecast: ForecastOut) -> list[WeatherAlert]:
    """Derive deterministic alerts from actual forecast values (contract §7).

    Thresholds:
    - precipitation >= 20 mm/day  -> `heavy_rain` (>= 40 mm is `danger`)
    - temp_max >= 38 °C           -> `heat_wave`  (>= 42 °C is `danger`)
    - wind >= 40 km/h             -> `strong_wind` (>= 60 km/h is `danger`)
    - precipitation < 0.1 mm for >= 5 consecutive days -> `dry_spell`
    """
    alerts: list[WeatherAlert] = []

    for day in forecast.days:
        precip = day.precipitation_mm or 0.0
        if precip >= 40:
            alerts.append(
                WeatherAlert(
                    type="heavy_rain",
                    severity="danger",
                    message=(
                        f"Heavy rain forecast on {day.date}: {_fmt(precip)} mm "
                        f"expected. Clear field drainage and postpone spray operations."
                    ),
                    date=day.date,
                )
            )
        elif precip >= 20:
            alerts.append(
                WeatherAlert(
                    type="heavy_rain",
                    severity="warning",
                    message=(
                        f"Heavy rain forecast on {day.date}: {_fmt(precip)} mm "
                        f"expected. Check drainage before irrigation."
                    ),
                    date=day.date,
                )
            )

        tmax = day.temp_max_c
        if tmax is not None and tmax >= 42:
            alerts.append(
                WeatherAlert(
                    type="heat_wave",
                    severity="danger",
                    message=(
                        f"Extreme heat forecast on {day.date}: {_fmt(tmax)} °C "
                        f"maximum. Irrigate early morning and shade young plants."
                    ),
                    date=day.date,
                )
            )
        elif tmax is not None and tmax >= 38:
            alerts.append(
                WeatherAlert(
                    type="heat_wave",
                    severity="warning",
                    message=(
                        f"Heat wave conditions forecast on {day.date}: "
                        f"{_fmt(tmax)} °C maximum. Plan irrigation before midday."
                    ),
                    date=day.date,
                )
            )

        wind = day.wind_speed_kmh or 0.0
        if wind >= 60:
            alerts.append(
                WeatherAlert(
                    type="strong_wind",
                    severity="danger",
                    message=(
                        f"Strong wind forecast on {day.date}: {_fmt(wind)} km/h. "
                        f"Do not spray; secure nets and structures."
                    ),
                    date=day.date,
                )
            )
        elif wind >= 40:
            alerts.append(
                WeatherAlert(
                    type="strong_wind",
                    severity="warning",
                    message=(
                        f"Strong wind forecast on {day.date}: {_fmt(wind)} km/h. "
                        f"Postpone pesticide spraying."
                    ),
                    date=day.date,
                )
            )

    # Dry spell: longest run of consecutive days with effectively no rain.
    run_start: Optional[dt.date] = None
    run_end: Optional[dt.date] = None
    run_len = 0
    best: Optional[tuple[int, dt.date, dt.date, float]] = None
    for day in forecast.days:
        if (day.precipitation_mm or 0.0) < 0.1:
            if run_len == 0:
                run_start = day.date
            run_len += 1
            run_end = day.date
            if best is None or run_len > best[0]:
                best = (run_len, run_start, run_end, 0.0)
        else:
            run_len = 0
            run_start = None
            run_end = None

    if best is not None and best[0] >= 5 and best[1] is not None and best[2] is not None:
        length, start, end, _ = best
        alerts.append(
            WeatherAlert(
                type="dry_spell",
                severity="warning",
                message=(
                    f"Dry spell: no significant rain forecast for {length} "
                    f"consecutive days ({start} to {end}, 0.0 mm total). "
                    f"Plan irrigation water in advance."
                ),
                date=start,
            )
        )

    alerts.sort(key=lambda a: (a.date, a.type))
    return alerts


def get_alerts(db: Session, farm: Farm) -> AlertsOut:
    """Weather alerts derived from the 7-day forecast."""
    forecast = get_forecast(db, farm, days=7)
    return AlertsOut(
        alerts=derive_alerts(forecast),
        source=forecast.source,
        is_live=forecast.is_live,
        fetched_at=forecast.fetched_at,
    )

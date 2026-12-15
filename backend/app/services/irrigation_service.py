"""Irrigation recommendation engine.

Combines, in priority order:

1. the latest stored ``SoilRecord.moisture_percent`` **with its declared
   ``moisture_source``** (``sensor`` / ``manual`` / ``estimated``),
2. a caller-supplied moisture value + source from the request body (which
   overrides the stored record),
3. the crop type + growth stage water need (bundled FAO-56 style Kc table
   in :mod:`app.services.knowledge`),
4. a real Open-Meteo forecast (via ``weather_service`` when available,
   otherwise a direct call with a 30-minute cache in ``weather_records``),
5. rain probability for the next 24 h and rainfall over the last 7 days.

Every water figure is labelled as an **estimate** with its basis string,
every recommendation carries ``requires_human_confirmation=True`` and the
decision is explained as an explicit ``factors`` array.
"""
from __future__ import annotations

import datetime as dt
import logging
from typing import Any, Optional

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Crop, Farm, IrrigationLog, SoilRecord, WeatherRecord
from app.services import knowledge as kn
from app.utils.errors import not_found

log = logging.getLogger("agrios.irrigation")

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
WEATHER_TIMEOUT_S = 8.0

# Canonical crop name (TNAU key) -> crop-water table key.
_WATER_KEY_BY_CANONICAL = {"Corn (Maize)": "corn"}


# ---------------------------------------------------------------------------
# Weather helpers
# ---------------------------------------------------------------------------
def _water_key(crop_name: Optional[str]) -> Optional[str]:
    if not crop_name:
        return None
    token = str(crop_name).strip().lower()
    if token in kn.CROP_WATER_NEED:
        return token
    canonical = kn.resolve_crop_key(token)
    if canonical:
        mapped = _WATER_KEY_BY_CANONICAL.get(canonical, canonical.lower())
        if mapped in kn.CROP_WATER_NEED:
            return mapped
    return None


def _cache_fresh(record: WeatherRecord) -> bool:
    age = dt.datetime.utcnow() - record.recorded_at
    return age.total_seconds() < settings.weather_cache_ttl


def _snapshot_from_payload(
    payload: dict[str, Any], source: str, is_live: bool, fetched_at: Optional[dt.datetime]
) -> Optional[dict[str, Any]]:
    if not isinstance(payload, dict):
        return None
    rain_prob = payload.get("rain_probability_24h")
    recent = payload.get("recent_rainfall_mm")
    days = payload.get("days")
    if rain_prob is None and isinstance(days, list) and days:
        values = [
            d.get("rain_probability")
            for d in days[:2]
            if isinstance(d, dict) and d.get("rain_probability") is not None
        ]
        rain_prob = max(values) if values else None
    if rain_prob is None and recent is None:
        return None
    return {
        "rain_probability": rain_prob,
        "recent_rainfall_mm": recent,
        "source": source,
        "is_live": is_live,
        "fetched_at": fetched_at,
    }


def _cached_snapshot(db: Session, farm: Farm) -> Optional[dict[str, Any]]:
    """Fresh ``weather_records`` row written by AgriOS (or a compatible shape)."""
    stmt = (
        select(WeatherRecord)
        .where(WeatherRecord.farm_id == farm.id)
        .order_by(WeatherRecord.recorded_at.desc())
        .limit(5)
    )
    for row in db.scalars(stmt).all():
        if not _cache_fresh(row):
            continue
        snap = _snapshot_from_payload(
            row.payload or {},
            source=f"Open-Meteo (cached {row.recorded_at:%Y-%m-%d %H:%M})",
            is_live=False,
            fetched_at=row.recorded_at,
        )
        if snap:
            return snap
    return None


def _interpret_service_result(result: Any) -> Optional[dict[str, Any]]:
    """Best-effort interpretation of a foreign ``weather_service`` result."""
    if not isinstance(result, dict):
        return None
    payload = result
    for key in ("forecast", "data"):
        if isinstance(result.get(key), dict):
            payload = result[key]
    snap = _snapshot_from_payload(
        payload,
        source=str(result.get("source") or payload.get("source") or "Open-Meteo"),
        is_live=bool(result.get("is_live", True)),
        fetched_at=None,
    )
    return snap


def _weather_via_service(db: Session, farm: Farm) -> Optional[dict[str, Any]]:
    """Prefer the shared weather service when it exists and works."""
    try:
        from app.services import weather_service  # type: ignore
    except Exception:
        return None
    for name in ("get_forecast", "forecast", "get_weather", "get_current_and_forecast"):
        fn = getattr(weather_service, name, None)
        if not callable(fn):
            continue
        attempts: list[tuple[tuple, dict]] = [
            ((db, farm), {}),
            ((db, farm.id), {}),
            ((), {"db": db, "farm": farm}),
            ((), {"db": db, "farm_id": farm.id}),
        ]
        for args, kwargs in attempts:
            try:
                snap = _interpret_service_result(fn(*args, **kwargs))
            except Exception:
                continue
            if snap:
                return snap
    return None


def _fetch_open_meteo(db: Session, farm: Farm) -> Optional[dict[str, Any]]:
    """Direct Open-Meteo call: 24 h rain probability + last-7-day rainfall.

    The parsed result is cached in ``weather_records`` for
    ``settings.weather_cache_ttl`` (30 minutes).
    """
    params = {
        "latitude": farm.latitude,
        "longitude": farm.longitude,
        "hourly": "precipitation_probability,precipitation",
        "past_days": kn.IRRIGATION_THRESHOLDS["rainfall_lookback_days"],
        "forecast_days": 2,
        "timezone": "auto",
    }
    try:
        with httpx.Client(timeout=WEATHER_TIMEOUT_S) as client:
            resp = client.get(OPEN_METEO_URL, params=params)
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        log.warning("Open-Meteo fetch failed for farm %s: %s", farm.id, exc)
        return None

    hourly = data.get("hourly") or {}
    times = hourly.get("time") or []
    probs = hourly.get("precipitation_probability") or []
    precips = hourly.get("precipitation") or []
    now = dt.datetime.now().astimezone()

    rain_prob: Optional[float] = None
    recent_mm = 0.0
    has_recent = False
    for i, ts in enumerate(times):
        try:
            when = dt.datetime.fromisoformat(ts)
        except ValueError:
            continue
        hours_ahead = (when - now).total_seconds() / 3600.0
        if 0 <= hours_ahead <= 24 and i < len(probs) and probs[i] is not None:
            rain_prob = max(rain_prob or 0.0, float(probs[i]) / 100.0)
        if hours_ahead < 0 and -24 * 7 <= hours_ahead and i < len(precips) and precips[i] is not None:
            recent_mm += float(precips[i])
            has_recent = True

    fetched_at = dt.datetime.utcnow()
    payload = {
        "rain_probability_24h": rain_prob,
        "recent_rainfall_mm": round(recent_mm, 1) if has_recent else None,
        "fetched_at": fetched_at.isoformat(timespec="seconds"),
        "latitude": farm.latitude,
        "longitude": farm.longitude,
    }
    db.add(
        WeatherRecord(
            farm_id=farm.id,
            kind="forecast",
            recorded_at=fetched_at,
            latitude=farm.latitude,
            longitude=farm.longitude,
            source="Open-Meteo",
            payload=payload,
        )
    )
    db.commit()
    return {
        "rain_probability": rain_prob,
        "recent_rainfall_mm": payload["recent_rainfall_mm"],
        "source": "Open-Meteo",
        "is_live": True,
        "fetched_at": fetched_at,
    }


def get_weather_snapshot(db: Session, farm: Farm) -> dict[str, Any]:
    """Rain probability (24 h) + rainfall (last 7 days) for a farm.

    Order: fresh cache -> shared ``weather_service`` -> direct Open-Meteo
    call (which itself is cached).  Unavailable data stays ``None`` and is
    reported honestly - never replaced with a made-up number.
    """
    unavailable = {
        "rain_probability": None,
        "recent_rainfall_mm": None,
        "source": "Weather unavailable (farm has no coordinates)",
        "is_live": False,
        "fetched_at": None,
    }
    if farm.latitude is None or farm.longitude is None:
        return unavailable

    cached = _cached_snapshot(db, farm)
    if cached:
        # Fill any gap with a live fetch when only one metric is cached.
        if cached.get("rain_probability") is None or cached.get("recent_rainfall_mm") is None:
            live = _fetch_open_meteo(db, farm) or {}
            for key in ("rain_probability", "recent_rainfall_mm"):
                if cached.get(key) is None and live.get(key) is not None:
                    cached[key] = live[key]
        return cached

    service_snap = _weather_via_service(db, farm)
    live_snap = _fetch_open_meteo(db, farm)

    merged: dict[str, Any] = {
        "rain_probability": None,
        "recent_rainfall_mm": None,
        "source": "Weather unavailable (Open-Meteo unreachable)",
        "is_live": False,
        "fetched_at": None,
    }
    for snap in (live_snap, service_snap):  # live result wins
        if not snap:
            continue
        for key in ("rain_probability", "recent_rainfall_mm"):
            if snap.get(key) is not None:
                merged[key] = snap[key]
        if snap.get("rain_probability") is not None or snap.get("recent_rainfall_mm") is not None:
            merged["source"] = snap.get("source") or merged["source"]
            merged["is_live"] = bool(snap.get("is_live"))
            merged["fetched_at"] = snap.get("fetched_at")
    return merged


# ---------------------------------------------------------------------------
# Recommendation engine
# ---------------------------------------------------------------------------
def _latest_moisture(db: Session, farm_id: int) -> tuple[Optional[float], str, Optional[dt.date]]:
    """Latest stored soil moisture + its source (never mislabelled)."""
    stmt = (
        select(SoilRecord)
        .where(SoilRecord.farm_id == farm_id)
        .order_by(SoilRecord.recorded_on.desc(), SoilRecord.id.desc())
        .limit(1)
    )
    record = db.scalars(stmt).first()
    if record is None or record.moisture_percent is None:
        return None, "unavailable", record.recorded_on if record else None
    source = record.moisture_source or "estimated"
    if source not in ("sensor", "manual", "estimated"):
        source = "estimated"
    return float(record.moisture_percent), source, record.recorded_on


def compute_recommendation(
    db: Session,
    farm_id: int,
    crop_id: Optional[int] = None,
    soil_moisture_percent: Optional[float] = None,
    soil_moisture_source: Optional[str] = None,
) -> dict[str, Any]:
    """Build the full recommendation payload without persisting anything."""
    thresholds = kn.IRRIGATION_THRESHOLDS
    low = thresholds["moisture_low_percent"]
    high = thresholds["moisture_high_percent"]
    rain_high = thresholds["rain_probability_high"]
    recent_rain_mm = thresholds["recent_rainfall_mm"]

    farm = db.get(Farm, farm_id)
    if farm is None:
        raise not_found("Farm")

    crop: Optional[Crop] = None
    if crop_id is not None:
        crop = db.get(Crop, crop_id)
        if crop is None:
            raise not_found("Crop")

    factors: list[dict[str, str]] = []

    # 1+2) moisture: request body overrides the stored record.
    recorded_on: Optional[dt.date] = None
    if soil_moisture_percent is not None:
        moisture: Optional[float] = float(soil_moisture_percent)
        # A value typed into the request is a manual entry unless declared.
        moisture_source = soil_moisture_source or "manual"
        moisture_origin = "request"
    else:
        moisture, moisture_source, recorded_on = _latest_moisture(db, farm_id)
        moisture_origin = "soil_records"

    # 3) crop stage water need.
    stage = crop.growth_stage if crop else None
    crop_label = crop.name if crop else "the crop"
    wkey = _water_key(crop.name if crop else None)
    stage_key = stage if stage in kn.GROWTH_STAGES else "vegetative"
    kc_table = kn.CROP_WATER_NEED.get(wkey or "", kn.DEFAULT_STAGE_KC)
    kc = float(kc_table.get(stage_key, kn.DEFAULT_STAGE_KC[stage_key]))

    area_acres = 0.0
    if crop is not None and crop.area_acres:
        area_acres = float(crop.area_acres)
    elif farm.area_acres:
        area_acres = float(farm.area_acres)

    water_mm = round(kc * kn.DEFAULT_ETO_MM, 1)
    if area_acres > 0:
        liters = round(water_mm * area_acres * kn.LITERS_PER_ACRE_MM, 1)
        basis = (
            f"Estimated: Kc {kc} ({stage_key} stage) × {kn.DEFAULT_ETO_MM} mm/day "
            f"reference ETo = {water_mm} mm × {area_acres:g} acres × "
            f"{kn.LITERS_PER_ACRE_MM:,.0f} L/acre·mm "
            "(FAO-56 style crop-coefficient estimate, not a measured flow rate)"
        )
    else:
        liters = None
        basis = (
            "Estimated water need is unavailable: no acreage is recorded for "
            "this crop/farm (area is required to convert mm to litres)."
        )

    # 4+5) weather.
    weather = get_weather_snapshot(db, farm)
    rain_prob: Optional[float] = weather.get("rain_probability")
    recent: Optional[float] = weather.get("recent_rainfall_mm")

    stage_phrase = f" at {stage} stage" if stage else ""

    # ---- explicit, auditable decision rules -----------------------------
    if moisture is None:
        recommendation = "monitor"
        reason = (
            "No soil moisture reading is available for this farm, so neither "
            "irrigation nor a skip can be justified. Record a reading "
            "(sensor or manual) and re-run the recommendation."
        )
        factors.append(
            {
                "factor": "soil_moisture",
                "value": "unavailable",
                "impact": "unknown",
                "detail": "No SoilRecord moisture value and no value supplied in "
                          "the request - the API will not guess one.",
            }
        )
    elif moisture >= high:
        recommendation = "skip"
        reason = (
            f"Soil moisture {moisture:g}% ({moisture_source}) is at or above the "
            f"{high:.0f}% upper band{stage_phrase} - the root zone has enough "
            "water; irrigation is not needed."
        )
        factors.append(
            {
                "factor": "soil_moisture",
                "value": f"{moisture:g}% ({moisture_source})",
                "impact": "skip",
                "detail": f"At/above the {high:.0f}% upper threshold used for "
                          "this rule set.",
            }
        )
    elif moisture < low:
        if rain_prob is not None and rain_prob >= rain_high:
            recommendation = "monitor"
            reason = (
                f"Soil moisture {moisture:g}% ({moisture_source}) is below the "
                f"{low:.0f}% threshold{stage_phrase}, but the rain probability is "
                f"{rain_prob:.0%} in the next 24 h - defer irrigation, re-check "
                "moisture after the rain and irrigate if it does not recover."
            )
        else:
            recommendation = "irrigate"
            rp_text = (
                f"{rain_prob:.0%} rain probability in the next 24 h is below the "
                f"{rain_high:.0%} deferral threshold"
                if rain_prob is not None
                else "no rain forecast is available to justify deferring"
            )
            reason = (
                f"Soil moisture {moisture:g}% ({moisture_source}) is below the "
                f"{low:.0f}% threshold{stage_phrase} and {rp_text}, so irrigate."
            )
        factors.append(
            {
                "factor": "soil_moisture",
                "value": f"{moisture:g}% ({moisture_source})",
                "impact": "irrigate" if recommendation == "irrigate" else "defer",
                "detail": f"Below the {low:.0f}% dry threshold used for this "
                          "rule set.",
            }
        )
    else:  # adequate band: low <= moisture < high
        if recent is not None and recent >= recent_rain_mm:
            recommendation = "skip"
            reason = (
                f"Soil moisture {moisture:g}% ({moisture_source}) is inside the "
                f"{low:.0f}-{high:.0f}% band and {recent:g} mm of rain fell in "
                "the last 7 days - no irrigation needed; keep monitoring."
            )
        elif rain_prob is not None and rain_prob >= rain_high:
            recommendation = "skip"
            reason = (
                f"Soil moisture {moisture:g}% ({moisture_source}) is inside the "
                f"{low:.0f}-{high:.0f}% band and {rain_prob:.0%} rain is expected "
                "in the next 24 h - irrigation deferred."
            )
        else:
            recommendation = "monitor"
            reason = (
                f"Soil moisture {moisture:g}% ({moisture_source}) is inside the "
                f"{low:.0f}-{high:.0f}% band{stage_phrase} - no irrigation is "
                "indicated right now; re-check in 24 h."
            )
        factors.append(
            {
                "factor": "soil_moisture",
                "value": f"{moisture:g}% ({moisture_source})",
                "impact": "monitor",
                "detail": f"Inside the {low:.0f}-{high:.0f}% adequate band.",
            }
        )

    if moisture_origin == "soil_records" and recorded_on is not None:
        factors.append(
            {
                "factor": "moisture_data_origin",
                "value": f"soil_records ({recorded_on.isoformat()})",
                "impact": "reference",
                "detail": "Latest stored SoilRecord was used because the request "
                          "did not supply a moisture value.",
            }
        )
    elif moisture_origin == "request":
        factors.append(
            {
                "factor": "moisture_data_origin",
                "value": "request body",
                "impact": "override",
                "detail": "Supplied value overrides the stored SoilRecord.",
            }
        )

    factors.append(
        {
            "factor": "crop_stage",
            "value": f"{crop_label} - {stage or 'unknown stage'}, Kc {kc}",
            "impact": "water_need",
            "detail": f"Stage-based crop coefficient from the bundled FAO-56 "
                      f"style table; ETo reference {kn.DEFAULT_ETO_MM} mm/day.",
        }
    )
    if rain_prob is not None:
        factors.append(
            {
                "factor": "rain_probability",
                "value": f"{rain_prob:.0%} next 24 h",
                "impact": "defer" if rain_prob >= rain_high else "none",
                "detail": f"Rule defers irrigation at >= {rain_high:.0%}.",
            }
        )
    else:
        factors.append(
            {
                "factor": "rain_probability",
                "value": "unavailable",
                "impact": "unknown",
                "detail": "Weather source unavailable - decision relies on soil "
                          "moisture alone.",
            }
        )
    if recent is not None:
        factors.append(
            {
                "factor": "recent_rainfall",
                "value": f"{recent:g} mm (last 7 days)",
                "impact": "skip" if recent >= recent_rain_mm else "none",
                "detail": f"Rule treats >= {recent_rain_mm:g} mm/7 days as "
                          "sufficient recent rain.",
            }
        )
    else:
        factors.append(
            {
                "factor": "recent_rainfall",
                "value": "unavailable",
                "impact": "unknown",
                "detail": "No 7-day rainfall total available from cache or live "
                          "fetch.",
            }
        )
    factors.append(
        {
            "factor": "weather_source",
            "value": weather.get("source") or "unavailable",
            "impact": "live" if weather.get("is_live") else "reference",
            "detail": "Open-Meteo via shared weather service or direct call "
                      "with a 30-minute cache.",
        }
    )

    if recommendation == "irrigate":
        suggested_time = "Early morning 06:00 - 08:00 (avoid midday evaporation)"
    elif recommendation == "skip":
        suggested_time = "No irrigation scheduled - re-check in 24-48 h"
    else:
        suggested_time = "Re-check soil moisture tomorrow 06:00 - 08:00"

    return {
        "farm_id": farm.id,
        "crop_id": crop.id if crop else None,
        "recommendation": recommendation,
        "reason": reason,
        "suggested_time": suggested_time,
        "water_requirement_liters": liters,
        "water_estimate_basis": basis,
        "soil_moisture_percent": moisture,
        "soil_moisture_source": moisture_source,
        "rain_probability": rain_prob,
        "recent_rainfall_mm": recent,
        "weather_source": weather.get("source"),
        "weather_fetched_at": weather.get("fetched_at"),
        "weather_is_live": bool(weather.get("is_live")),
        "factors": factors,
        "requires_human_confirmation": True,
    }


def recommend(
    db: Session,
    farm_id: int,
    crop_id: Optional[int] = None,
    soil_moisture_percent: Optional[float] = None,
    soil_moisture_source: Optional[str] = None,
) -> tuple[IrrigationLog, dict[str, Any]]:
    """Compute the recommendation, persist an ``IrrigationLog`` and return
    ``(log_row, response_payload)``."""
    payload = compute_recommendation(
        db,
        farm_id=farm_id,
        crop_id=crop_id,
        soil_moisture_percent=soil_moisture_percent,
        soil_moisture_source=soil_moisture_source,
    )
    log_row = IrrigationLog(
        farm_id=payload["farm_id"],
        crop_id=payload["crop_id"],
        recommendation=payload["recommendation"],
        reason=payload["reason"],
        suggested_time=payload["suggested_time"],
        water_requirement_liters=payload["water_requirement_liters"],
        water_estimate_basis=payload["water_estimate_basis"],
        soil_moisture_percent=payload["soil_moisture_percent"],
        soil_moisture_source=payload["soil_moisture_source"],
        rain_probability=payload["rain_probability"],
        recent_rainfall_mm=payload["recent_rainfall_mm"],
        weather_source=payload["weather_source"],
        status="recommended",
        notes=None,
    )
    db.add(log_row)
    db.commit()
    db.refresh(log_row)

    payload = dict(payload)
    payload["log_id"] = log_row.id
    payload["created_at"] = log_row.created_at
    return log_row, payload


def history(
    db: Session, farm_id: Optional[int] = None, limit: int = 50, offset: int = 0
) -> list[IrrigationLog]:
    stmt = select(IrrigationLog).order_by(
        IrrigationLog.created_at.desc(), IrrigationLog.id.desc()
    )
    if farm_id is not None:
        stmt = stmt.where(IrrigationLog.farm_id == farm_id)
    return list(db.scalars(stmt.limit(limit).offset(offset)).all())


def update_log(
    db: Session, log_id: int, status: str, notes: Optional[str] = None
) -> IrrigationLog:
    row = db.get(IrrigationLog, log_id)
    if row is None:
        raise not_found("Irrigation log")
    row.status = status
    if notes is not None:
        row.notes = notes
    if status == "completed":
        row.performed_at = dt.datetime.utcnow()
    db.commit()
    db.refresh(row)
    return row

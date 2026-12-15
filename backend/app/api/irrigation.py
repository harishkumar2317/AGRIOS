"""Smart irrigation recommendation engine.

Uses real farm/crop/soil data and the live (or cached) Open-Meteo forecast.
Recommendations are explainable and always require human confirmation before
any physical action.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.entities import Crop, Farm, IrrigationLog, SoilRecord
from app.services.weather_service import get_forecast

router = APIRouter(prefix='/irrigation')

# Reference evapotranspiration-ish daily water need (mm/day equivalent, simplified)
# by crop stage. These are transparent rule-of-thumb values, not sensor readings.
_STAGE_MM = {
    "seedling": 2.5,
    "vegetative": 4.0,
    "flowering": 5.5,
    "fruiting": 5.0,
    "maturity": 3.0,
    "harvest": 1.5,
}
_CROP_FACTOR = {
    "rice": 1.3, "paddy": 1.3, "sugarcane": 1.2, "banana": 1.2,
    "tomato": 1.0, "brinjal": 1.0, "chilli": 0.9, "onion": 0.85,
    "groundnut": 0.9, "cotton": 1.0, "maize": 1.0, "turmeric": 1.0,
    "coconut": 1.1, "mango": 0.9, "default": 1.0,
}


def _crop_factor(name: str) -> float:
    n = (name or "").lower()
    for k, v in _CROP_FACTOR.items():
        if k in n:
            return v
    return _CROP_FACTOR["default"]


def _latest_soil(db: Session, farm_id: int) -> Optional[SoilRecord]:
    return (
        db.query(SoilRecord)
        .filter(SoilRecord.farm_id == farm_id)
        .order_by(desc(SoilRecord.recorded_on), desc(SoilRecord.created_at))
        .first()
    )


def _resolve_moisture(db: Session, farm_id: int, crop: Optional[Crop], override: Optional[float], source_override: Optional[str]):
    if override is not None:
        return float(override), (source_override or "manual"), "Value provided in the request."
    soil = _latest_soil(db, farm_id)
    if soil and soil.moisture_percent is not None:
        return float(soil.moisture_percent), (soil.moisture_source or "manual"), (
            f"Latest soil record ({soil.recorded_on}) — {soil.source_label or soil.moisture_source or 'recorded value'}."
        )
    # No measured value: return a conservative estimated default, clearly labelled.
    return 35.0, "estimated", "No soil moisture record found; using a conservative default estimate (35%). Record a soil reading for a better recommendation."


def _forecast_snapshot(db: Session, farm: Farm) -> dict[str, Any]:
    try:
        fc_obj = get_forecast(db, farm, days=3)
        fc = fc_obj.model_dump() if hasattr(fc_obj, "model_dump") else fc_obj
        raw_days = fc.get("days") or []
        days = [d.model_dump() if hasattr(d, "model_dump") else d for d in raw_days]
        today = days[0] if days else {}
        rain_prob = today.get("precipitation_probability_max")
        precip_today = today.get("precipitation_sum_mm")
        precip_3d = sum(float(d.get("precipitation_sum_mm") or 0) for d in days[:3])
        fetched = fc.get("fetched_at")
        if hasattr(fetched, "isoformat"):
            fetched = fetched.isoformat()
        return {
            "available": True,
            "rain_probability": rain_prob,
            "recent_rainfall_mm": precip_today,
            "precip_3d_mm": round(precip_3d, 2),
            "source": fc.get("source", "Open-Meteo"),
            "is_live": bool(fc.get("is_live")),
            "fetched_at": fetched,
            "today": today,
            "days": days,
        }
    except Exception:
        return {
            "available": False,
            "rain_probability": None,
            "recent_rainfall_mm": None,
            "precip_3d_mm": None,
            "source": "unavailable",
            "is_live": False,
            "fetched_at": None,
            "today": {},
            "days": [],
        }


@router.post("/recommend")
def recommend(body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    farm_id = body.get("farm_id")
    crop_id = body.get("crop_id")
    moisture_override = body.get("soil_moisture_percent")
    source_override = body.get("soil_moisture_source")

    if farm_id is None:
        # fall back to default farm
        farm = db.query(Farm).filter(Farm.is_default == True).first()  # noqa: E712
        if not farm:
            farm = db.query(Farm).order_by(Farm.id.asc()).first()
        if not farm:
            raise HTTPException(status_code=404, detail="No farm found")
    else:
        farm = db.query(Farm).filter(Farm.id == farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found")

    crop = None
    if crop_id is not None:
        crop = db.query(Crop).filter(Crop.id == crop_id).first()
        if not crop:
            raise HTTPException(status_code=404, detail="Crop not found")
        if crop.farm_id != farm.id:
            # Be forgiving: UI may have a stale crop selection from another farm.
            crop = None

    moisture, moisture_source, moisture_note = _resolve_moisture(
        db, farm.id, crop, float(moisture_override) if moisture_override is not None else None, source_override
    )
    weather = _forecast_snapshot(db, farm)

    stage = (crop.growth_stage if crop and crop.growth_stage else "vegetative").lower()
    crop_name = crop.name if crop else "Crop"
    stage_mm = _STAGE_MM.get(stage, 4.0)
    factor = _crop_factor(crop_name)
    area_acres = float(crop.area_acres) if crop and crop.area_acres else float(farm.area_acres or 1.0)

    # Base need: mm/day * crop factor * area. 1 mm over 1 acre ≈ 4046.86 litres.
    base_litres_per_acre = stage_mm * factor * 4046.86
    # Adjust for current moisture (lower moisture => more water).
    if moisture < 25:
        moisture_factor = 1.0
        moisture_band = "low"
    elif moisture < 45:
        moisture_factor = 0.6
        moisture_band = "moderate"
    elif moisture < 65:
        moisture_factor = 0.25
        moisture_band = "adequate"
    else:
        moisture_factor = 0.0
        moisture_band = "high"

    rain_prob = weather.get("rain_probability")
    recent_rain = weather.get("recent_rainfall_mm")
    rain_skip = (rain_prob is not None and float(rain_prob) >= 70) or (recent_rain is not None and float(recent_rain) >= 5)

    factors = [
        {"factor": "Crop", "value": crop_name, "impact": "context", "detail": f"Growth stage: {stage}"},
        {"factor": "Soil moisture", "value": f"{moisture:.1f}% ({moisture_source})", "impact": "high" if moisture_band == "low" else "medium", "detail": moisture_note},
        {"factor": "Crop water need", "value": f"{stage_mm} mm/day × factor {factor}", "impact": "medium", "detail": f"Rule-of-thumb for {stage} stage (transparent estimate)."},
        {"factor": "Rain probability today", "value": f"{rain_prob}%" if rain_prob is not None else "unavailable", "impact": "high" if rain_skip else "low", "detail": f"Source: {weather['source']}" + ("" if weather["is_live"] else " (cached/unavailable)")},
        {"factor": "Recent rainfall", "value": f"{recent_rain} mm" if recent_rain is not None else "unavailable", "impact": "medium" if (recent_rain or 0) > 0 else "low", "detail": "Today's precipitation from weather service."},
        {"factor": "Farm area basis", "value": f"{area_acres:.2f} acres", "impact": "info", "detail": "Used to scale litre estimate."},
    ]

    if rain_skip and moisture_band != "low":
        recommendation = "skip"
        reason = "Rain is likely or recent rainfall was sufficient; skipping irrigation avoids waterlogging."
        suggested_time = "Re-check after rainfall"
        water_litres = 0.0
    elif moisture_band == "high":
        recommendation = "skip"
        reason = f"Soil moisture is adequate ({moisture:.1f}%). Irrigation is not needed now."
        suggested_time = "Re-check tomorrow morning"
        water_litres = 0.0
    elif moisture_band == "adequate":
        recommendation = "monitor"
        reason = f"Soil moisture is moderate ({moisture:.1f}%). Monitor and irrigate if it drops below 35%."
        suggested_time = "Check again this evening / tomorrow morning"
        water_litres = round(base_litres_per_acre * area_acres * 0.25, 0)
    else:
        recommendation = "irrigate"
        reason = f"Soil moisture is low ({moisture:.1f}%) for {crop_name} at {stage} stage. Irrigation is recommended."
        suggested_time = "Early morning (before 8:00 AM) or late evening"
        water_litres = round(base_litres_per_acre * area_acres * moisture_factor, 0)

    water_basis = (
        f"Estimated: {stage_mm} mm/day × crop factor {factor} × {area_acres:.2f} acres × moisture adjustment "
        f"({moisture_band}). 1 mm/acre ≈ 4047 L. This is a planning estimate, not a measured flow."
    )

    rec = {
        "recommendation": recommendation,
        "reason": reason,
        "suggested_time": suggested_time,
        "water_requirement_liters": water_litres,
        "water_estimate_basis": water_basis,
        "soil_moisture_percent": round(moisture, 2),
        "soil_moisture_source": moisture_source,
        "rain_probability": rain_prob,
        "recent_rainfall_mm": recent_rain,
        "weather_source": weather["source"],
        "weather_is_live": weather["is_live"],
        "weather_fetched_at": weather["fetched_at"],
        "factors": factors,
        "requires_human_confirmation": True,
    }

    import json as _json
    log = IrrigationLog(
        farm_id=farm.id,
        crop_id=crop.id if crop else None,
        recommendation=recommendation,
        reason=reason,
        suggested_time=suggested_time,
        water_requirement_liters=water_litres,
        water_estimate_basis=water_basis,
        soil_moisture_percent=round(moisture, 2),
        soil_moisture_source=moisture_source,
        rain_probability=float(rain_prob) if rain_prob is not None else None,
        recent_rainfall_mm=float(recent_rain) if recent_rain is not None else None,
        weather_source=weather["source"],
        status="planned",
        notes=_json.dumps({"factors": factors, "requires_human_confirmation": True, "weather_fetched_at": str(weather.get("fetched_at"))}),
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    rec["id"] = log.id
    rec["farm_id"] = farm.id
    rec["crop_id"] = crop.id if crop else None
    rec["status"] = log.status
    rec["created_at"] = log.created_at
    return rec


@router.get("/history")
def history(
    farm_id: Optional[int] = Query(default=None),
    crop_id: Optional[int] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[dict]:
    q = db.query(IrrigationLog).order_by(desc(IrrigationLog.created_at))
    if farm_id is not None:
        q = q.filter(IrrigationLog.farm_id == farm_id)
    if crop_id is not None:
        q = q.filter(IrrigationLog.crop_id == crop_id)
    rows = q.limit(limit).all()
    out = []
    for r in rows:
        factors = []
        requires = True
        weather_fetched_at = None
        if r.notes:
            try:
                meta = _json.loads(r.notes)
                if isinstance(meta, dict):
                    factors = meta.get("factors") or []
                    requires = meta.get("requires_human_confirmation", True)
                    weather_fetched_at = meta.get("weather_fetched_at")
            except Exception:
                pass
        out.append({
            "id": r.id,
            "farm_id": r.farm_id,
            "crop_id": r.crop_id,
            "recommendation": r.recommendation,
            "reason": r.reason,
            "suggested_time": r.suggested_time,
            "water_requirement_liters": r.water_requirement_liters,
            "water_estimate_basis": r.water_estimate_basis,
            "soil_moisture_percent": r.soil_moisture_percent,
            "soil_moisture_source": r.soil_moisture_source,
            "rain_probability": r.rain_probability,
            "recent_rainfall_mm": r.recent_rainfall_mm,
            "weather_source": r.weather_source,
            "weather_fetched_at": weather_fetched_at,
            "status": r.status,
            "factors": factors,
            "requires_human_confirmation": requires,
            "created_at": r.created_at,
            "updated_at": r.updated_at,
        })
    return out


@router.patch("/{log_id}")
def update_status(log_id: int, body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    row = db.query(IrrigationLog).filter(IrrigationLog.id == log_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Irrigation log not found")
    status = body.get("status")
    if status not in {"planned", "completed", "skipped"}:
        raise HTTPException(status_code=400, detail="status must be planned, completed, or skipped")
    row.status = status
    if body.get("notes"):
        existing = row.reason or ""
        row.reason = (existing + "\nNote: " + str(body["notes"])).strip()
    db.commit()
    db.refresh(row)
    return {"id": row.id, "status": row.status, "updated_at": row.updated_at}

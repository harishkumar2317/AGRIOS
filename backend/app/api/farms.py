"""Farms, crops and soil record endpoints (contract §2 and §3).

All aggregates (`crop_count`, `total_expenses`, `days_to_harvest`, ...) are
computed by the backend — the client never does the maths.
"""
from __future__ import annotations

import datetime as dt
from collections import defaultdict
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.api.deps import get_db, resolve_farm_id
from app.models import (
    Crop,
    Expense,
    Farm,
    HarvestRecord,
    SalesRecord,
    SoilRecord,
)
from app.schemas.farm import (
    CropCreate,
    CropMetaOut,
    CropOut,
    CropUpdate,
    FarmCreate,
    FarmEvent,
    FarmHistoryOut,
    FarmOut,
    FarmUpdate,
    MonthAmount,
    SoilRecordCreate,
    SoilRecordOut,
    crop_meta,
    crop_to_out,
    farms_to_outs,
    farm_to_out,
    soil_to_out,
    stages_for,
)
from app.schemas.report import CropHistoryOut
from app.services.report_service import crop_history
from app.utils.errors import bad_request, not_found

import httpx
from fastapi import HTTPException

router = APIRouter()


@router.get("/farms/pincode/{pincode}", tags=["farms"])
def lookup_pincode(pincode: str):
    """Lookup Indian PIN code -> post office/village/district/state and geocode to lat/lon.

    Uses India Post public API (no key) + Open-Meteo geocoding (no key).
    """
    pin = "".join(ch for ch in (pincode or "") if ch.isdigit())
    if len(pin) != 6:
        raise HTTPException(status_code=400, detail="PIN code must be 6 digits")
    try:
        r = httpx.get(f"https://api.postalpincode.in/pincode/{pin}", timeout=10.0)
        r.raise_for_status()
        payload = r.json()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"PIN code lookup failed: {e}")

    if not isinstance(payload, list) or not payload:
        raise HTTPException(status_code=404, detail="PIN code not found")
    entry = payload[0] or {}
    if str(entry.get("Status", "")).lower() != "success":
        raise HTTPException(status_code=404, detail=entry.get("Message") or "Invalid PIN code")

    offices = entry.get("PostOffice") or []
    if not offices:
        raise HTTPException(status_code=404, detail="No locations found for this PIN code")

    # Use first office as primary; also return options
    primary = offices[0]
    district = primary.get("District") or ""
    state = primary.get("State") or ""
    block = primary.get("Block") or ""
    # Prefer village-like name; PostOffice Name is often the locality
    village_options = []
    seen = set()
    for o in offices:
        name = (o.get("Name") or "").strip()
        if name and name.lower() not in seen:
            seen.add(name.lower())
            village_options.append({
                "name": name,
                "village": name,
                "district": o.get("District") or district,
                "state": o.get("State") or state,
                "block": o.get("Block") or block,
            })
    village = primary.get("Name") or block or district

    # Geocode to lat/lon (best effort). Try multiple queries.
    latitude = None
    longitude = None
    queries = [
        f"{village}, {district}, {state}",
        f"{village}, {district}",
        f"{village}, {state}",
        f"{district}, {state}",
        f"{block}, {district}, {state}",
        f"{district}",
    ]
    tried = set()
    for q in queries:
        q = (q or "").strip().strip(",")
        if not q or q.lower() in tried:
            continue
        tried.add(q.lower())
        try:
            g = httpx.get(
                "https://geocoding-api.open-meteo.com/v1/search",
                params={"name": q, "count": 5, "language": "en", "format": "json"},
                timeout=10.0,
            )
            g.raise_for_status()
            gdata = g.json()
            results = gdata.get("results") or []
            best = None
            for item in results:
                if (item.get("country_code") or "").upper() != "IN":
                    continue
                # prefer same state
                if state and str(item.get("admin1", "")).lower() == state.lower():
                    best = item
                    break
                if best is None:
                    best = item
            if best is None and results:
                # only accept non-IN if nothing else (rare)
                best = results[0] if (results[0].get("country_code") or "").upper() == "IN" else None
            if best:
                latitude = best.get("latitude")
                longitude = best.get("longitude")
                break
        except Exception:
            continue

    return {
        "pincode": pin,
        "village": village,
        "district": district,
        "state": state,
        "block": block,
        "location_name": ", ".join([x for x in [village, district, state] if x]),
        "latitude": latitude,
        "longitude": longitude,
        "options": village_options[:15],
        "geocoded": latitude is not None and longitude is not None,
        "source": "India Post PIN API + Open-Meteo geocoding",
    }


# --- Farms -----------------------------------------------------------------
@router.get("/farms", response_model=list[FarmOut], tags=["farms"])
def list_farms(db: Session = Depends(get_db)) -> list[FarmOut]:
    """List all farms with backend-computed aggregates (crop counts, totals)."""
    farms = (
        db.query(Farm).order_by(Farm.is_default.desc(), Farm.id.asc()).all()
    )
    return farms_to_outs(db, farms)


@router.post("/farms", response_model=FarmOut, tags=["farms"])
def create_farm(payload: FarmCreate, db: Session = Depends(get_db)) -> FarmOut:
    """Create a farm. `name` is required (2-120 chars); the first farm created
    automatically becomes the default demo farm."""
    farm = Farm(
        name=payload.name,
        location=payload.location,
        village=payload.village,
        district=payload.district,
        state=payload.state,
        area_acres=payload.area_acres or 0.0,
        soil_type=payload.soil_type,
        irrigation_method=payload.irrigation_method,
        latitude=payload.latitude,
        longitude=payload.longitude,
        is_default=False,
        notes=payload.notes,
    )
    db.add(farm)
    db.flush()

    other_count = db.query(Farm).filter(Farm.id != farm.id).count()
    if payload.is_default or other_count == 0:
        db.query(Farm).filter(Farm.id != farm.id).update({Farm.is_default: False})
        farm.is_default = True

    db.commit()
    db.refresh(farm)
    return farm_to_out(db, farm)


@router.get("/farms/{farm_id}", response_model=FarmOut, tags=["farms"])
def get_farm(farm_id: int, db: Session = Depends(get_db)) -> FarmOut:
    """Fetch one farm including its aggregates."""
    farm = db.get(Farm, farm_id)
    if farm is None:
        raise not_found("Farm")
    return farm_to_out(db, farm)


@router.put("/farms/{farm_id}", response_model=FarmOut, tags=["farms"])
def update_farm(
    farm_id: int, payload: FarmUpdate, db: Session = Depends(get_db)
) -> FarmOut:
    """Update a farm. Only the fields present in the body are changed."""
    farm = db.get(Farm, farm_id)
    if farm is None:
        raise not_found("Farm")

    data = payload.model_dump(exclude_unset=True)
    if data.get("name") is None and "name" in data:
        raise bad_request("name cannot be null.")
    data = {k: v for k, v in data.items() if v is not None}

    if data.get("is_default") is True:
        db.query(Farm).filter(Farm.id != farm.id).update({Farm.is_default: False})

    for key, value in data.items():
        setattr(farm, key, value)

    db.commit()
    db.refresh(farm)
    return farm_to_out(db, farm)


@router.delete("/farms/{farm_id}", tags=["farms"])
def delete_farm(farm_id: int, db: Session = Depends(get_db)) -> dict:
    """Delete a farm. Crops and soil records cascade; money records are
    removed by database-level foreign keys."""
    farm = db.get(Farm, farm_id)
    if farm is None:
        raise not_found("Farm")
    db.delete(farm)
    db.commit()
    return {"ok": True}


@router.get("/farms/{farm_id}/history", response_model=FarmHistoryOut, tags=["farms"])
def farm_history(farm_id: int, db: Session = Depends(get_db)) -> FarmHistoryOut:
    """Farm timeline: crops, soil records, monthly expenses and events
    (planting, harvests, soil tests, sales) newest first."""
    farm = db.get(Farm, farm_id)
    if farm is None:
        raise not_found("Farm")

    crops = (
        db.query(Crop).filter(Crop.farm_id == farm.id).order_by(Crop.id.desc()).all()
    )
    soil_records = (
        db.query(SoilRecord)
        .filter(SoilRecord.farm_id == farm.id)
        .order_by(SoilRecord.recorded_on.desc(), SoilRecord.id.desc())
        .all()
    )

    expenses = db.query(Expense).filter(Expense.farm_id == farm.id).all()
    by_month: dict[str, float] = defaultdict(float)
    for expense in expenses:
        key = f"{expense.expense_date.year:04d}-{expense.expense_date.month:02d}"
        by_month[key] += expense.amount
    expenses_by_month = [
        MonthAmount(month=key, amount=round(by_month[key], 2))
        for key in sorted(by_month)
    ]

    crop_names = {c.id: c.name for c in crops}
    events: list[FarmEvent] = []
    for crop in crops:
        if crop.planting_date is not None:
            events.append(
                FarmEvent(
                    date=crop.planting_date,
                    type="crop_planted",
                    title=f"{crop.name} planted",
                    detail=crop.variety or crop.growth_stage,
                )
            )
    harvests = (
        db.query(HarvestRecord)
        .filter(HarvestRecord.farm_id == farm.id)
        .order_by(HarvestRecord.harvest_date.desc())
        .all()
    )
    for harvest in harvests:
        crop_name = crop_names.get(harvest.crop_id, "Crop")
        events.append(
            FarmEvent(
                date=harvest.harvest_date,
                type="crop_harvested",
                title=f"{crop_name} harvested",
                detail=f"{harvest.quantity:g} {harvest.unit}",
            )
        )
    for record in soil_records:
        parts = []
        if record.ph is not None:
            parts.append(f"pH {record.ph:g}")
        if record.moisture_percent is not None:
            parts.append(
                f"moisture {record.moisture_percent:g}% ({record.moisture_source})"
            )
        events.append(
            FarmEvent(
                date=record.recorded_on,
                type="soil_test",
                title="Soil test recorded",
                detail=", ".join(parts) or record.source_label,
            )
        )
    sales = db.query(SalesRecord).filter(SalesRecord.farm_id == farm.id).all()
    for sale in sales:
        events.append(
            FarmEvent(
                date=sale.sale_date,
                type="sale",
                title=f"Sold {sale.commodity}",
                detail=(
                    f"{sale.quantity:g} {sale.unit} @ INR {sale.price_per_unit:g}"
                    + (f" ({sale.market})" if sale.market else "")
                ),
            )
        )
    events.sort(key=lambda e: e.date, reverse=True)

    return FarmHistoryOut(
        farm=farm_to_out(db, farm),
        crops=[crop_to_out(c, farm.name) for c in crops],
        soil_records=[soil_to_out(r) for r in soil_records],
        expenses_by_month=expenses_by_month,
        events=events[:100],
    )


# --- Crops -----------------------------------------------------------------
@router.get("/crops/meta", response_model=CropMetaOut, tags=["crops"])
def crops_meta() -> CropMetaOut:
    """Reference data: common crops with default varieties, canonical growth
    stages and health statuses."""
    return crop_meta()


@router.get("/crops/meta/stages", tags=["crops"])
def crop_stages(
    crop: Optional[str] = Query(None, description="Crop name, e.g. Tomato"),
) -> dict:
    """Growth-stage list for a specific crop (`?crop=Tomato`). Falls back to
    the canonical stage list for unknown crops."""
    return {"crop": crop, "stages": stages_for(crop)}


@router.get("/crops", response_model=list[CropOut], tags=["crops"])
def list_crops(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    status: Optional[Literal["active", "harvested", "failed"]] = Query(
        None, description="Filter by crop status"
    ),
    search: Optional[str] = Query(None, description="Match name or variety"),
    db: Session = Depends(get_db),
) -> list[CropOut]:
    """List crops of a farm, optionally filtered by status or search term."""
    resolved = resolve_farm_id(db, farm_id)
    farm = db.get(Farm, resolved)
    query = db.query(Crop).filter(Crop.farm_id == resolved)
    if status:
        query = query.filter(Crop.status == status)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(or_(Crop.name.ilike(pattern), Crop.variety.ilike(pattern)))
    crops = query.order_by(Crop.id.desc()).all()
    farm_name = farm.name if farm else ""
    return [crop_to_out(c, farm_name) for c in crops]


@router.post("/crops", response_model=CropOut, tags=["crops"])
def create_crop(payload: CropCreate, db: Session = Depends(get_db)) -> CropOut:
    """Create a crop. `farm_id` defaults to the demo farm; harvest date must
    be on or after the planting date."""
    resolved = resolve_farm_id(db, payload.farm_id)
    farm = db.get(Farm, resolved)
    crop = Crop(
        farm_id=resolved,
        name=payload.name,
        variety=payload.variety,
        planting_date=payload.planting_date,
        expected_harvest_date=payload.expected_harvest_date,
        growth_stage=payload.growth_stage,
        area_acres=payload.area_acres,
        health_status=payload.health_status,
        status=payload.status,
        notes=payload.notes,
    )
    db.add(crop)
    db.commit()
    db.refresh(crop)
    return crop_to_out(crop, farm.name if farm else "")


@router.get("/crops/{crop_id}", response_model=CropOut, tags=["crops"])
def get_crop(crop_id: int, db: Session = Depends(get_db)) -> CropOut:
    """Fetch one crop with computed progress fields."""
    crop = db.get(Crop, crop_id)
    if crop is None:
        raise not_found("Crop")
    farm = db.get(Farm, crop.farm_id)
    return crop_to_out(crop, farm.name if farm else "")


@router.put("/crops/{crop_id}", response_model=CropOut, tags=["crops"])
def update_crop(
    crop_id: int, payload: CropUpdate, db: Session = Depends(get_db)
) -> CropOut:
    """Update a crop. Only fields present in the body are changed."""
    crop = db.get(Crop, crop_id)
    if crop is None:
        raise not_found("Crop")

    data = payload.model_dump(exclude_unset=True)
    if data.get("name") is None and "name" in data:
        raise bad_request("name cannot be null.")
    # NULL is accepted only for nullable columns; the rest means "unchanged".
    not_null = {"name", "growth_stage", "area_acres", "health_status", "status"}
    data = {k: v for k, v in data.items() if v is not None or k not in not_null}

    for key, value in data.items():
        setattr(crop, key, value)

    if (
        crop.planting_date is not None
        and crop.expected_harvest_date is not None
        and crop.expected_harvest_date < crop.planting_date
    ):
        raise bad_request("expected_harvest_date must be on or after planting_date")

    db.commit()
    db.refresh(crop)
    farm = db.get(Farm, crop.farm_id)
    return crop_to_out(crop, farm.name if farm else "")


@router.delete("/crops/{crop_id}", tags=["crops"])
def delete_crop(crop_id: int, db: Session = Depends(get_db)) -> dict:
    """Delete a crop (cycles and scans cascade; related logs are detached)."""
    crop = db.get(Crop, crop_id)
    if crop is None:
        raise not_found("Crop")
    db.delete(crop)
    db.commit()
    return {"ok": True}


@router.get("/crops/{crop_id}/history", response_model=CropHistoryOut, tags=["crops"])
def crop_full_history(crop_id: int, db: Session = Depends(get_db)) -> CropHistoryOut:
    """Everything recorded against a crop: cycles, scans, irrigations,
    fertilizer plans, harvests and tasks."""
    crop = db.get(Crop, crop_id)
    if crop is None:
        raise not_found("Crop")
    return crop_history(db, crop)


# --- Soil ------------------------------------------------------------------
@router.get("/soil", response_model=list[SoilRecordOut], tags=["soil"])
def list_soil(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    db: Session = Depends(get_db),
) -> list[SoilRecordOut]:
    """Soil test records for a farm, newest first."""
    resolved = resolve_farm_id(db, farm_id)
    rows = (
        db.query(SoilRecord)
        .filter(SoilRecord.farm_id == resolved)
        .order_by(SoilRecord.recorded_on.desc(), SoilRecord.id.desc())
        .all()
    )
    return [soil_to_out(r) for r in rows]


@router.post("/soil", response_model=SoilRecordOut, tags=["soil"])
def create_soil(payload: SoilRecordCreate, db: Session = Depends(get_db)) -> SoilRecordOut:
    """Record a soil test. `moisture_source` must be sensor, manual or
    estimated — estimates are never labelled as sensor readings."""
    resolved = resolve_farm_id(db, payload.farm_id)
    record = SoilRecord(
        farm_id=resolved,
        recorded_on=payload.recorded_on or dt.date.today(),
        ph=payload.ph,
        nitrogen=payload.nitrogen,
        phosphorus=payload.phosphorus,
        potassium=payload.potassium,
        moisture_percent=payload.moisture_percent,
        moisture_source=payload.moisture_source,
        source_label=payload.source_label,
        notes=payload.notes,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return soil_to_out(record)

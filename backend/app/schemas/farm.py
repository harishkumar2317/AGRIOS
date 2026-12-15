"""Pydantic v2 schemas for farms, crops and soil records.

Every request body and every response payload in the farm/crop/soil area is
validated through these models. Aggregate fields (`crop_count`, `days_to_harvest`,
...) are computed by the backend helpers at the bottom of this module.
"""
from __future__ import annotations

import datetime as dt
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from app.models import Crop, Expense, Farm, SalesRecord, SoilRecord

# --- Enumerations (contract §3) -------------------------------------------
GrowthStage = Literal[
    "seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"
]
HealthStatus = Literal["good", "attention", "critical", "unknown"]
CropStatus = Literal["active", "harvested", "failed"]
MoistureSource = Literal["sensor", "manual", "estimated"]


# --- Farms -----------------------------------------------------------------
class FarmCreate(BaseModel):
    """Payload for `POST /api/farms` (contract §2)."""

    model_config = ConfigDict(from_attributes=True)

    name: str = Field(min_length=2, max_length=120, description="2-120 characters")
    location: str = Field("", max_length=255)
    village: Optional[str] = Field(None, max_length=120)
    district: Optional[str] = Field(None, max_length=120)
    state: Optional[str] = Field(None, max_length=120)
    area_acres: Optional[float] = Field(None, gt=0, description="Must be > 0")
    soil_type: Optional[str] = Field(None, max_length=80)
    irrigation_method: Optional[str] = Field(None, max_length=80)
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    is_default: bool = False
    notes: Optional[str] = None


class FarmUpdate(BaseModel):
    """Payload for `PUT /api/farms/{id}` — all fields optional (absent = unchanged)."""

    model_config = ConfigDict(from_attributes=True)

    name: Optional[str] = Field(None, min_length=2, max_length=120)
    location: Optional[str] = Field(None, max_length=255)
    village: Optional[str] = Field(None, max_length=120)
    district: Optional[str] = Field(None, max_length=120)
    state: Optional[str] = Field(None, max_length=120)
    area_acres: Optional[float] = Field(None, gt=0)
    soil_type: Optional[str] = Field(None, max_length=80)
    irrigation_method: Optional[str] = Field(None, max_length=80)
    latitude: Optional[float] = Field(None, ge=-90, le=90)
    longitude: Optional[float] = Field(None, ge=-180, le=180)
    is_default: Optional[bool] = None
    notes: Optional[str] = None


class FarmOut(BaseModel):
    """Farm with backend-computed aggregates (contract §2)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    location: str
    village: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    area_acres: float
    soil_type: Optional[str] = None
    irrigation_method: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_default: bool
    notes: Optional[str] = None
    created_at: dt.datetime
    updated_at: dt.datetime
    crop_count: int = 0
    active_crop_count: int = 0
    total_expenses: float = 0.0
    total_income: float = 0.0
    net_profit: float = 0.0


class MonthAmount(BaseModel):
    """`{"month": "2026-11", "amount": 4200.0}`."""

    month: str = Field(description="Month key, YYYY-MM")
    amount: float


class FarmEvent(BaseModel):
    """One entry of the farm history timeline."""

    date: dt.date
    type: str = Field(description="crop_planted | crop_harvested | soil_test | sale")
    title: str
    detail: Optional[str] = None


class FarmHistoryOut(BaseModel):
    """Response of `GET /api/farms/{id}/history` (contract §2)."""

    farm: FarmOut
    crops: list["CropOut"]
    soil_records: list["SoilRecordOut"]
    expenses_by_month: list[MonthAmount]
    events: list[FarmEvent]


# --- Crops -----------------------------------------------------------------
class CropCreate(BaseModel):
    """Payload for `POST /api/crops` (contract §3)."""

    model_config = ConfigDict(from_attributes=True)

    name: str = Field(min_length=1, max_length=120)
    farm_id: Optional[int] = Field(None, description="Omitted → default demo farm")
    variety: Optional[str] = Field(None, max_length=120)
    planting_date: Optional[dt.date] = None
    expected_harvest_date: Optional[dt.date] = None
    growth_stage: GrowthStage = "seedling"
    area_acres: float = Field(0.0, ge=0)
    health_status: HealthStatus = "unknown"
    status: CropStatus = "active"
    notes: Optional[str] = None

    @model_validator(mode="after")
    def _check_dates(self) -> "CropCreate":
        if (
            self.planting_date is not None
            and self.expected_harvest_date is not None
            and self.expected_harvest_date < self.planting_date
        ):
            raise ValueError(
                "expected_harvest_date must be on or after planting_date"
            )
        return self


class CropUpdate(BaseModel):
    """Payload for `PUT /api/crops/{id}` — all fields optional."""

    model_config = ConfigDict(from_attributes=True)

    name: Optional[str] = Field(None, min_length=1, max_length=120)
    variety: Optional[str] = Field(None, max_length=120)
    planting_date: Optional[dt.date] = None
    expected_harvest_date: Optional[dt.date] = None
    growth_stage: Optional[GrowthStage] = None
    area_acres: Optional[float] = Field(None, ge=0)
    health_status: Optional[HealthStatus] = None
    status: Optional[CropStatus] = None
    notes: Optional[str] = None

    @model_validator(mode="after")
    def _check_dates(self) -> "CropUpdate":
        if (
            self.planting_date is not None
            and self.expected_harvest_date is not None
            and self.expected_harvest_date < self.planting_date
        ):
            raise ValueError(
                "expected_harvest_date must be on or after planting_date"
            )
        return self


class CropOut(BaseModel):
    """Crop with backend-computed progress fields (contract §3)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    farm_name: str
    name: str
    variety: Optional[str] = None
    planting_date: Optional[dt.date] = None
    expected_harvest_date: Optional[dt.date] = None
    growth_stage: str
    area_acres: float
    health_status: str
    status: str
    notes: Optional[str] = None
    days_since_planting: Optional[int] = None
    days_to_harvest: Optional[int] = None
    progress_percent: Optional[int] = None
    created_at: dt.datetime
    updated_at: dt.datetime


class CropMetaOut(BaseModel):
    """Response of `GET /api/crops/meta` (contract §3)."""

    common_crops: list[dict]
    stages: list[str]
    health_statuses: list[str]


# --- Soil ------------------------------------------------------------------
class SoilRecordCreate(BaseModel):
    """Payload for `POST /api/soil` (contract §2)."""

    model_config = ConfigDict(from_attributes=True)

    farm_id: Optional[int] = None
    recorded_on: dt.date = Field(default_factory=dt.date.today)
    ph: Optional[float] = Field(None, ge=0, le=14)
    nitrogen: Optional[float] = Field(None, ge=0)
    phosphorus: Optional[float] = Field(None, ge=0)
    potassium: Optional[float] = Field(None, ge=0)
    moisture_percent: Optional[float] = Field(None, ge=0, le=100)
    moisture_source: MoistureSource = "manual"
    source_label: Optional[str] = Field(None, max_length=120)
    notes: Optional[str] = None


class SoilRecordOut(BaseModel):
    """Soil record as returned by the API (contract §2)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    recorded_on: dt.date
    ph: Optional[float] = None
    nitrogen: Optional[float] = None
    phosphorus: Optional[float] = None
    potassium: Optional[float] = None
    moisture_percent: Optional[float] = None
    moisture_source: str
    source_label: Optional[str] = None
    notes: Optional[str] = None
    created_at: dt.datetime


# --- Backend builders ------------------------------------------------------
def _aggregates(db: Session, farm_ids: list[int]) -> dict[int, dict]:
    """Batch-compute crop counts and finance totals for a set of farms."""
    result: dict[int, dict] = {
        fid: {
            "crop_count": 0,
            "active_crop_count": 0,
            "total_expenses": 0.0,
            "total_income": 0.0,
        }
        for fid in farm_ids
    }
    if not farm_ids:
        return result

    crop_rows = (
        db.query(
            Crop.farm_id,
            func.count(Crop.id),
            func.coalesce(
                func.sum(case((Crop.status == "active", 1), else_=0)), 0
            ),
        )
        .filter(Crop.farm_id.in_(farm_ids))
        .group_by(Crop.farm_id)
        .all()
    )
    for farm_id, total, active in crop_rows:
        result[farm_id]["crop_count"] = int(total)
        result[farm_id]["active_crop_count"] = int(active)

    expense_rows = (
        db.query(Expense.farm_id, func.coalesce(func.sum(Expense.amount), 0.0))
        .filter(Expense.farm_id.in_(farm_ids))
        .group_by(Expense.farm_id)
        .all()
    )
    for farm_id, total in expense_rows:
        result[farm_id]["total_expenses"] = float(total or 0)

    income_rows = (
        db.query(
            SalesRecord.farm_id,
            func.coalesce(func.sum(SalesRecord.total_amount), 0.0),
        )
        .filter(SalesRecord.farm_id.in_(farm_ids))
        .group_by(SalesRecord.farm_id)
        .all()
    )
    for farm_id, total in income_rows:
        result[farm_id]["total_income"] = float(total or 0)

    for agg in result.values():
        agg["net_profit"] = agg["total_income"] - agg["total_expenses"]
    return result


def farm_to_out(db: Session, farm: Farm) -> FarmOut:
    """Serialize one farm including its aggregates."""
    agg = _aggregates(db, [farm.id])[farm.id]
    return FarmOut(
        **{c: getattr(farm, c) for c in FarmOut.model_fields if c not in agg},
        **agg,
    )


def farms_to_outs(db: Session, farms: list[Farm]) -> list[FarmOut]:
    """Serialize many farms with a single pass of aggregate queries."""
    aggs = _aggregates(db, [f.id for f in farms])
    out: list[FarmOut] = []
    for farm in farms:
        agg = aggs.get(farm.id, {})
        out.append(
            FarmOut(
                **{
                    c: getattr(farm, c)
                    for c in FarmOut.model_fields
                    if c not in agg
                },
                **agg,
            )
        )
    return out


def crop_to_out(crop: Crop, farm_name: str) -> CropOut:
    """Serialize a crop with backend-computed progress values (contract §3)."""
    today = dt.date.today()
    days_since: Optional[int] = None
    days_to: Optional[int] = None
    progress: Optional[int] = None

    if crop.planting_date is not None:
        days_since = (today - crop.planting_date).days
    if crop.expected_harvest_date is not None:
        days_to = (crop.expected_harvest_date - today).days
    if crop.planting_date is not None and crop.expected_harvest_date is not None:
        span = (crop.expected_harvest_date - crop.planting_date).days
        if span <= 0:
            progress = 100 if today >= crop.expected_harvest_date else 0
        else:
            elapsed = (today - crop.planting_date).days
            progress = max(0, min(100, round(elapsed * 100 / span)))

    return CropOut(
        id=crop.id,
        farm_id=crop.farm_id,
        farm_name=farm_name,
        name=crop.name,
        variety=crop.variety,
        planting_date=crop.planting_date,
        expected_harvest_date=crop.expected_harvest_date,
        growth_stage=crop.growth_stage,
        area_acres=crop.area_acres,
        health_status=crop.health_status,
        status=crop.status,
        notes=crop.notes,
        days_since_planting=days_since,
        days_to_harvest=days_to,
        progress_percent=progress,
        created_at=crop.created_at,
        updated_at=crop.updated_at,
    )


def soil_to_out(record: SoilRecord) -> SoilRecordOut:
    """Serialize a soil record exactly as shown in contract §2."""
    return SoilRecordOut(
        id=record.id,
        farm_id=record.farm_id,
        recorded_on=record.recorded_on,
        ph=record.ph,
        nitrogen=record.nitrogen,
        phosphorus=record.phosphorus,
        potassium=record.potassium,
        moisture_percent=record.moisture_percent,
        moisture_source=record.moisture_source,
        source_label=record.source_label,
        notes=record.notes,
        created_at=record.created_at,
    )


# --- Reference data for GET /api/crops/meta -------------------------------
CANONICAL_STAGES: list[str] = [
    "seedling",
    "vegetative",
    "flowering",
    "fruiting",
    "maturity",
    "harvested",
]

HEALTH_STATUSES: list[str] = ["good", "attention", "critical", "unknown"]

# Common Indian crops with their default variety and the growth stages that
# apply to them (stages are always a subset of the canonical enum so any value
# returned by /api/crops/meta can be sent back in a crop create/update).
COMMON_CROPS: list[dict] = [
    {
        "name": "Tomato",
        "default_variety": "PKM 1",
        "stages": ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"],
    },
    {
        "name": "Onion",
        "default_variety": "Agretech Red",
        "stages": ["seedling", "vegetative", "flowering", "maturity", "harvested"],
    },
    {
        "name": "Rice",
        "default_variety": "ADT 43",
        "stages": ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"],
    },
    {
        "name": "Banana",
        "default_variety": "Poovan",
        "stages": ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"],
    },
    {
        "name": "Brinjal",
        "default_variety": "PLR 1",
        "stages": ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"],
    },
    {
        "name": "Chilli",
        "default_variety": "Guntur Red",
        "stages": ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"],
    },
    {
        "name": "Groundnut",
        "default_variety": "TAG 24",
        "stages": ["seedling", "vegetative", "flowering", "maturity", "harvested"],
    },
    {
        "name": "Maize",
        "default_variety": "DKC 9108",
        "stages": ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"],
    },
    {
        "name": "Cotton",
        "default_variety": "Hira",
        "stages": ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"],
    },
    {
        "name": "Sugarcane",
        "default_variety": "Co 86032",
        "stages": ["seedling", "vegetative", "maturity", "harvested"],
    },
]


def crop_meta() -> CropMetaOut:
    """Build the response of `GET /api/crops/meta`."""
    return CropMetaOut(
        common_crops=COMMON_CROPS,
        stages=list(CANONICAL_STAGES),
        health_statuses=list(HEALTH_STATUSES),
    )


def stages_for(crop_name: str | None) -> list[str]:
    """Crop-specific stage list for `GET /api/crops/meta/stages?crop=`."""
    if crop_name:
        for entry in COMMON_CROPS:
            if entry["name"].lower() == crop_name.strip().lower():
                return list(entry["stages"])
    return list(CANONICAL_STAGES)

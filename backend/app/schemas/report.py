"""Pydantic v2 schemas for reports, dashboard and notifications (contract §10, §13).

These schemas aggregate data from several subsystems; each sub-schema lives in
the module that owns its endpoint area, so no endpoint ever serializes raw ORM
objects without validation.
"""
from __future__ import annotations

import datetime as dt
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.farm import CropOut, FarmOut, MonthAmount, SoilRecordOut
from app.schemas.finance import (
    ExpenseOut,
    FinanceSummaryOut,
    HarvestOut,
    SalesRecordOut,
)
from app.schemas.market import (
    BestMarket,
    CompareMarket,
    DashboardMarketItem,
    MarketPriceOut,
    PriceSummary,
)
from app.services.weather_service import CurrentWeatherOut


# --- Shared child schemas --------------------------------------------------
class DiseaseScanOut(BaseModel):
    """Disease scan as embedded in reports (contract §4 shape)."""

    model_config = ConfigDict(from_attributes=True, protected_namespaces=())

    id: int
    farm_id: Optional[int] = None
    crop_id: Optional[int] = None
    filename: Optional[str] = None
    model_status: str
    model_name: Optional[str] = None
    prediction: Optional[str] = None
    prediction_key: Optional[str] = None
    confidence: Optional[float] = None
    is_healthy: Optional[bool] = None
    crop_name_detected: Optional[str] = None
    symptoms: Optional[str] = None
    causes: Optional[str] = None
    recommendations: Optional[str] = None
    warning: Optional[str] = None
    payload: dict = Field(default_factory=dict)
    created_at: dt.datetime


class IrrigationLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    crop_id: Optional[int] = None
    recommendation: str
    reason: Optional[str] = None
    suggested_time: Optional[str] = None
    water_requirement_liters: Optional[float] = None
    water_estimate_basis: Optional[str] = None
    soil_moisture_percent: Optional[float] = None
    soil_moisture_source: str
    rain_probability: Optional[float] = None
    recent_rainfall_mm: Optional[float] = None
    weather_source: Optional[str] = None
    status: str
    performed_at: Optional[dt.datetime] = None
    notes: Optional[str] = None
    created_at: dt.datetime
    updated_at: dt.datetime


class FertilizerPlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    crop_id: Optional[int] = None
    crop_name: str
    growth_stage: str
    soil_ph: Optional[float] = None
    nitrogen: Optional[float] = None
    phosphorus: Optional[float] = None
    potassium: Optional[float] = None
    nutrient_status: dict = Field(default_factory=dict)
    guidance: list = Field(default_factory=list)
    source: str
    missing_fields: list = Field(default_factory=list)
    notes: Optional[str] = None
    created_at: dt.datetime
    updated_at: dt.datetime


class CropCycleOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    crop_id: int
    cycle_number: int
    planting_date: Optional[dt.date] = None
    harvest_date: Optional[dt.date] = None
    area_acres: Optional[float] = None
    yield_observed: Optional[float] = None
    yield_unit: Optional[str] = None
    revenue: Optional[float] = None
    notes: Optional[str] = None
    created_at: dt.datetime
    updated_at: dt.datetime


class TaskOut(BaseModel):
    """Daily action plan task (contract §12 shape)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    crop_id: Optional[int] = None
    task_date: dt.date
    due_date: Optional[dt.date] = None
    title: str
    category: str
    priority: str
    status: str
    details: Optional[str] = None
    source: Optional[str] = None
    completed_at: Optional[dt.datetime] = None
    created_at: dt.datetime
    updated_at: dt.datetime


class NotificationOut(BaseModel):
    """Notification (contract §13)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: Optional[int] = None
    title: str
    body: Optional[str] = None
    type: str
    severity: str
    link: Optional[str] = None
    is_read: bool
    created_at: dt.datetime


class CropHistoryOut(BaseModel):
    """Response of `GET /api/crops/{id}/history` (contract §3)."""

    crop: CropOut
    cycles: list[CropCycleOut] = Field(default_factory=list)
    scans: list[DiseaseScanOut] = Field(default_factory=list)
    irrigations: list[IrrigationLogOut] = Field(default_factory=list)
    fertilizer_plans: list[FertilizerPlanOut] = Field(default_factory=list)
    harvests: list["HarvestOut"] = Field(default_factory=list)
    tasks: list[TaskOut] = Field(default_factory=list)


# --- Dashboard (contract §10) ----------------------------------------------
class DashboardTotals(BaseModel):
    farm_area_acres: float
    active_crops: int
    total_expenses: float
    total_income: float
    net_profit: float
    currency: str = "INR"


class SoilMoistureInfo(BaseModel):
    percent: Optional[float] = None
    source: str = "unavailable"
    recorded_on: Optional[dt.date] = None
    soil_type: Optional[str] = None


class CropHealthSummary(BaseModel):
    good: int = 0
    attention: int = 0
    critical: int = 0
    unknown: int = 0


class DashboardResponse(BaseModel):
    """Response of `GET /api/reports/dashboard` (contract §10).

    Subsystems without data degrade to `null`/zero states with the correct
    honesty flags — this payload never fails because a subsystem is empty.
    """

    farm: FarmOut
    totals: DashboardTotals
    weather: Optional[CurrentWeatherOut] = None
    rainfall_forecast_mm: float = 0.0
    soil_moisture: SoilMoistureInfo
    crop_health_summary: CropHealthSummary
    recent_scans: list[DiseaseScanOut] = Field(default_factory=list)
    market_overview: list[DashboardMarketItem] = Field(default_factory=list)
    today_activities: list[TaskOut] = Field(default_factory=list)
    notifications: list[NotificationOut] = Field(default_factory=list)
    weather_is_live: bool = False
    market_is_sample: bool = True
    generated_at: dt.datetime


# --- Report endpoints (contract §13) ---------------------------------------
class FarmReportOut(BaseModel):
    """Response of `GET /api/reports/farm`."""

    farm: FarmOut
    crops: list[CropOut] = Field(default_factory=list)
    crop_status_counts: dict[str, int] = Field(default_factory=dict)
    expenses_by_month: list[MonthAmount] = Field(default_factory=list)
    income_by_month: list[MonthAmount] = Field(default_factory=list)
    total_expenses: float = 0.0
    total_income: float = 0.0
    net_profit: float = 0.0
    harvest_count: int = 0
    latest_soil: Optional[SoilRecordOut] = None


class FinanceReportOut(BaseModel):
    """Response of `GET /api/reports/finance`."""

    summary: FinanceSummaryOut
    recent_expenses: list[ExpenseOut] = Field(default_factory=list)
    recent_income: list[SalesRecordOut] = Field(default_factory=list)


class CropHealthEntry(BaseModel):
    crop: CropOut
    scan_count: int = 0
    last_scan: Optional[DiseaseScanOut] = None


class CropHealthReportOut(BaseModel):
    """Response of `GET /api/reports/crop-health`."""

    crop_count: int = 0
    health_summary: CropHealthSummary = Field(default_factory=CropHealthSummary)
    crops: list[CropHealthEntry] = Field(default_factory=list)
    recent_scans: list[DiseaseScanOut] = Field(default_factory=list)


class DiseaseReportOut(BaseModel):
    """Response of `GET /api/reports/disease`."""

    count: int = 0
    healthy_count: int = 0
    unhealthy_count: int = 0
    scans: list[DiseaseScanOut] = Field(default_factory=list)


class IrrigationReportOut(BaseModel):
    """Response of `GET /api/reports/irrigation`."""

    count: int = 0
    total_water_liters: float = 0.0
    by_recommendation: dict[str, int] = Field(default_factory=dict)
    last_irrigation_date: Optional[dt.date] = None
    logs: list[IrrigationLogOut] = Field(default_factory=list)


class FertilizerReportOut(BaseModel):
    """Response of `GET /api/reports/fertilizer`."""

    count: int = 0
    crops_covered: list[str] = Field(default_factory=list)
    plans: list[FertilizerPlanOut] = Field(default_factory=list)


class MarketReportOut(BaseModel):
    """Response of `GET /api/reports/market`."""

    commodity: Optional[str] = None
    state: Optional[str] = None
    source: str
    is_sample: bool
    is_live: bool
    summary: PriceSummary = Field(default_factory=PriceSummary)
    markets: list[CompareMarket] = Field(default_factory=list)
    best_market: Optional[BestMarket] = None
    prices: list[MarketPriceOut] = Field(default_factory=list)
    updated_at: Optional[dt.date] = None

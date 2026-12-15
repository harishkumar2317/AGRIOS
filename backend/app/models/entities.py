"""AgriOS SQLAlchemy models.

All application data lives here. Timestamps are maintained by the ORM.
Indexes are declared on every foreign key and on frequently filtered columns.
"""
from __future__ import annotations

import datetime as dt
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)


class TimestampMixin:
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime, default=utcnow, nullable=False
    )
    updated_at: Mapped[dt.datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow, nullable=False
    )


# --------------------------------------------------------------------------
# Farms
# --------------------------------------------------------------------------
class Farm(Base, TimestampMixin):
    __tablename__ = "farms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    location: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    village: Mapped[Optional[str]] = mapped_column(String(120))
    district: Mapped[Optional[str]] = mapped_column(String(120))
    state: Mapped[Optional[str]] = mapped_column(String(120))
    area_acres: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    soil_type: Mapped[Optional[str]] = mapped_column(String(80))
    irrigation_method: Mapped[Optional[str]] = mapped_column(String(80))
    latitude: Mapped[Optional[float]] = mapped_column(Float)
    longitude: Mapped[Optional[float]] = mapped_column(Float)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)

    crops: Mapped[list["Crop"]] = relationship(
        back_populates="farm", cascade="all, delete-orphan", lazy="selectin"
    )
    soil_records: Mapped[list["SoilRecord"]] = relationship(
        back_populates="farm", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_farms_district", "district"),
        Index("ix_farms_state", "state"),
    )


# --------------------------------------------------------------------------
# Crops
# --------------------------------------------------------------------------
class Crop(Base, TimestampMixin):
    __tablename__ = "crops"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    variety: Mapped[Optional[str]] = mapped_column(String(120))
    planting_date: Mapped[Optional[dt.date]] = mapped_column(Date)
    expected_harvest_date: Mapped[Optional[dt.date]] = mapped_column(Date)
    growth_stage: Mapped[str] = mapped_column(String(60), default="seedling", nullable=False)
    area_acres: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    health_status: Mapped[str] = mapped_column(String(40), default="unknown", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)

    farm: Mapped[Farm] = relationship(back_populates="crops")
    cycles: Mapped[list["CropCycle"]] = relationship(
        back_populates="crop", cascade="all, delete-orphan"
    )
    disease_scans: Mapped[list["DiseaseScan"]] = relationship(
        back_populates="crop", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_crops_name", "name"),
        Index("ix_crops_status", "status"),
    )


class CropCycle(Base, TimestampMixin):
    __tablename__ = "crop_cycles"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    crop_id: Mapped[int] = mapped_column(
        ForeignKey("crops.id", ondelete="CASCADE"), nullable=False, index=True
    )
    cycle_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    planting_date: Mapped[Optional[dt.date]] = mapped_column(Date)
    harvest_date: Mapped[Optional[dt.date]] = mapped_column(Date)
    area_acres: Mapped[Optional[float]] = mapped_column(Float)
    yield_observed: Mapped[Optional[float]] = mapped_column(Float)
    yield_unit: Mapped[Optional[str]] = mapped_column(String(30))
    revenue: Mapped[Optional[float]] = mapped_column(Numeric(14, 2))
    notes: Mapped[Optional[str]] = mapped_column(Text)

    crop: Mapped[Crop] = relationship(back_populates="cycles")


# --------------------------------------------------------------------------
# Soil
# --------------------------------------------------------------------------
class SoilRecord(Base, TimestampMixin):
    __tablename__ = "soil_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    recorded_on: Mapped[dt.date] = mapped_column(Date, default=utcnow, nullable=False)
    ph: Mapped[Optional[float]] = mapped_column(Float)
    nitrogen: Mapped[Optional[float]] = mapped_column(Float)      # kg/ha or ppm - as reported
    phosphorus: Mapped[Optional[float]] = mapped_column(Float)
    potassium: Mapped[Optional[float]] = mapped_column(Float)
    moisture_percent: Mapped[Optional[float]] = mapped_column(Float)
    # 'sensor' | 'manual' | 'estimated'
    moisture_source: Mapped[str] = mapped_column(String(20), default="manual", nullable=False)
    source_label: Mapped[Optional[str]] = mapped_column(String(120))
    notes: Mapped[Optional[str]] = mapped_column(Text)

    farm: Mapped[Farm] = relationship(back_populates="soil_records")

    __table_args__ = (Index("ix_soil_farm_date", "farm_id", "recorded_on"),)


# --------------------------------------------------------------------------
# Weather cache
# --------------------------------------------------------------------------
class WeatherRecord(Base):
    __tablename__ = "weather_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("farms.id", ondelete="SET NULL"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20), nullable=False)  # current | forecast
    recorded_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, nullable=False)
    valid_for: Mapped[Optional[dt.datetime]] = mapped_column(DateTime)
    latitude: Mapped[Optional[float]] = mapped_column(Float)
    longitude: Mapped[Optional[float]] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(80), default="Open-Meteo", nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)

    __table_args__ = (
        Index("ix_weather_farm_kind_recorded", "farm_id", "kind", "recorded_at"),
    )


# --------------------------------------------------------------------------
# Disease scans
# --------------------------------------------------------------------------
class DiseaseScan(Base):
    __tablename__ = "disease_scans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("farms.id", ondelete="SET NULL"), index=True
    )
    crop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("crops.id", ondelete="SET NULL"), index=True
    )
    filename: Mapped[Optional[str]] = mapped_column(String(255))
    stored_path: Mapped[Optional[str]] = mapped_column(String(500))
    model_status: Mapped[str] = mapped_column(String(30), default="not_configured", nullable=False)
    model_name: Mapped[Optional[str]] = mapped_column(String(200))
    prediction: Mapped[Optional[str]] = mapped_column(String(200))
    prediction_key: Mapped[Optional[str]] = mapped_column(String(200))
    confidence: Mapped[Optional[float]] = mapped_column(Float)
    is_healthy: Mapped[Optional[bool]] = mapped_column(Boolean)
    crop_name_detected: Mapped[Optional[str]] = mapped_column(String(120))
    symptoms: Mapped[Optional[str]] = mapped_column(Text)
    causes: Mapped[Optional[str]] = mapped_column(Text)
    recommendations: Mapped[Optional[str]] = mapped_column(Text)
    warning: Mapped[Optional[str]] = mapped_column(Text)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    crop: Mapped[Optional[Crop]] = relationship(back_populates="disease_scans")

    __table_args__ = (Index("ix_disease_created", "created_at"),)


# --------------------------------------------------------------------------
# Irrigation
# --------------------------------------------------------------------------
class IrrigationLog(Base, TimestampMixin):
    __tablename__ = "irrigation_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    crop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("crops.id", ondelete="SET NULL"), index=True
    )
    recommendation: Mapped[str] = mapped_column(String(60), nullable=False)  # irrigate | skip | monitor
    reason: Mapped[Optional[str]] = mapped_column(Text)
    suggested_time: Mapped[Optional[str]] = mapped_column(String(120))
    water_requirement_liters: Mapped[Optional[float]] = mapped_column(Float)
    water_estimate_basis: Mapped[Optional[str]] = mapped_column(Text)
    soil_moisture_percent: Mapped[Optional[float]] = mapped_column(Float)
    # 'sensor' | 'manual' | 'estimated' | 'unavailable'
    soil_moisture_source: Mapped[str] = mapped_column(String(20), default="unavailable", nullable=False)
    rain_probability: Mapped[Optional[float]] = mapped_column(Float)
    recent_rainfall_mm: Mapped[Optional[float]] = mapped_column(Float)
    weather_source: Mapped[Optional[str]] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(20), default="recommended", nullable=False)
    performed_at: Mapped[Optional[dt.datetime]] = mapped_column(DateTime)
    notes: Mapped[Optional[str]] = mapped_column(Text)

    __table_args__ = (Index("ix_irrigation_farm_created", "farm_id", "created_at"),)


# --------------------------------------------------------------------------
# Fertilizer plans
# --------------------------------------------------------------------------
class FertilizerPlan(Base, TimestampMixin):
    __tablename__ = "fertilizer_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    crop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("crops.id", ondelete="SET NULL"), index=True
    )
    crop_name: Mapped[str] = mapped_column(String(120), nullable=False)
    growth_stage: Mapped[str] = mapped_column(String(60), nullable=False)
    soil_ph: Mapped[Optional[float]] = mapped_column(Float)
    nitrogen: Mapped[Optional[float]] = mapped_column(Float)
    phosphorus: Mapped[Optional[float]] = mapped_column(Float)
    potassium: Mapped[Optional[float]] = mapped_column(Float)
    nutrient_status: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    guidance: Mapped[list[Any]] = mapped_column(JSON, default=list, nullable=False)
    source: Mapped[str] = mapped_column(String(200), nullable=False)
    missing_fields: Mapped[list[Any]] = mapped_column(JSON, default=list, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text)


# --------------------------------------------------------------------------
# Market prices
# --------------------------------------------------------------------------
class MarketPrice(Base):
    __tablename__ = "market_prices"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    commodity: Mapped[str] = mapped_column(String(160), nullable=False)
    state: Mapped[Optional[str]] = mapped_column(String(120))
    district: Mapped[Optional[str]] = mapped_column(String(120))
    market: Mapped[Optional[str]] = mapped_column(String(160))
    price_date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    min_price: Mapped[Optional[float]] = mapped_column(Float)
    max_price: Mapped[Optional[float]] = mapped_column(Float)
    modal_price: Mapped[Optional[float]] = mapped_column(Float)
    unit: Mapped[str] = mapped_column(String(40), default="Quintal", nullable=False)
    source: Mapped[str] = mapped_column(String(160), nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint(
            "commodity", "market", "price_date", "source", name="uq_market_price_row"
        ),
        Index("ix_market_commodity_date", "commodity", "price_date"),
        Index("ix_market_state", "state"),
    )


# --------------------------------------------------------------------------
# Finance
# --------------------------------------------------------------------------
class Expense(Base, TimestampMixin):
    __tablename__ = "expenses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(60), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    expense_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(String(500))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, nullable=False)

    __table_args__ = (Index("ix_expense_farm_date", "farm_id", "expense_date"),)


class HarvestRecord(Base, TimestampMixin):
    __tablename__ = "harvest_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    crop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("crops.id", ondelete="SET NULL"), index=True
    )
    harvest_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(30), default="kg", nullable=False)
    quality: Mapped[Optional[str]] = mapped_column(String(60))
    notes: Mapped[Optional[str]] = mapped_column(Text)


class SalesRecord(Base, TimestampMixin):
    __tablename__ = "sales_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    crop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("crops.id", ondelete="SET NULL"), index=True
    )
    commodity: Mapped[str] = mapped_column(String(160), nullable=False)
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str] = mapped_column(String(30), default="kg", nullable=False)
    price_per_unit: Mapped[float] = mapped_column(Float, nullable=False)
    total_amount: Mapped[float] = mapped_column(Float, nullable=False)
    sale_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    market: Mapped[Optional[str]] = mapped_column(String(160))
    buyer: Mapped[Optional[str]] = mapped_column(String(160))
    notes: Mapped[Optional[str]] = mapped_column(Text)

    __table_args__ = (Index("ix_sales_farm_date", "farm_id", "sale_date"),)


# --------------------------------------------------------------------------
# AI assistant
# --------------------------------------------------------------------------
class AIConversation(Base):
    __tablename__ = "ai_conversations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    farm_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("farms.id", ondelete="SET NULL"), index=True
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # user | assistant
    message: Mapped[str] = mapped_column(Text, nullable=False)
    language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    intent: Mapped[Optional[str]] = mapped_column(String(80))
    agents_used: Mapped[list[Any]] = mapped_column(JSON, default=list, nullable=False)
    data_references: Mapped[list[Any]] = mapped_column(JSON, default=list, nullable=False)
    engine: Mapped[Optional[str]] = mapped_column(String(60))  # gemini | rules
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, nullable=False, index=True)


class AgentResult(Base):
    __tablename__ = "agent_results"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    conversation_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("ai_conversations.id", ondelete="SET NULL"), index=True
    )
    session_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    agent_name: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="ok", nullable=False)
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


# --------------------------------------------------------------------------
# Daily action planner
# --------------------------------------------------------------------------
class DailyActionPlan(Base, TimestampMixin):
    __tablename__ = "daily_action_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[int] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True
    )
    crop_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("crops.id", ondelete="SET NULL"), index=True
    )
    task_date: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    due_date: Mapped[Optional[dt.date]] = mapped_column(Date)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    category: Mapped[str] = mapped_column(String(60), default="general", nullable=False)
    priority: Mapped[str] = mapped_column(String(20), default="medium", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="pending", nullable=False)
    details: Mapped[Optional[str]] = mapped_column(Text)
    source: Mapped[Optional[str]] = mapped_column(String(200))
    completed_at: Mapped[Optional[dt.datetime]] = mapped_column(DateTime)

    __table_args__ = (Index("ix_plan_farm_date", "farm_id", "task_date"),)


# --------------------------------------------------------------------------
# Notifications
# --------------------------------------------------------------------------
class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    farm_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("farms.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    body: Mapped[Optional[str]] = mapped_column(Text)
    type: Mapped[str] = mapped_column(String(40), default="info", nullable=False)
    severity: Mapped[str] = mapped_column(String(20), default="info", nullable=False)
    link: Mapped[Optional[str]] = mapped_column(String(255))
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[dt.datetime] = mapped_column(
        DateTime, default=utcnow, nullable=False, index=True
    )

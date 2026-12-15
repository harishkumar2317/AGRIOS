"""Pydantic v2 schemas for the AI/ML endpoints of AgriOS.

Every request body and structured response of the disease, irrigation,
fertilizer, assistant and task routers is defined here.  ORM-backed output
models use ``ConfigDict(from_attributes=True)`` so they can validate
SQLAlchemy rows directly.
"""
from __future__ import annotations

import datetime as dt
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

# ---------------------------------------------------------------------------
# Disease
# ---------------------------------------------------------------------------
class Top3Item(BaseModel):
    label: str
    confidence: float


class DiseaseScanOut(BaseModel):
    """A stored disease scan (contract §4)."""

    model_config = ConfigDict(from_attributes=True)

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
    payload: dict[str, Any] = Field(default_factory=dict)
    created_at: dt.datetime


class ModelStatusOut(BaseModel):
    status: Literal["ready", "not_configured"]
    model_name: str
    architecture: str
    trained_on: str
    num_classes: int
    reported_accuracy: float
    labels: list[str]
    limitations: str


class KnowledgeOut(BaseModel):
    name: str
    symptoms: str
    causes: str
    recommendations: str
    key: Optional[str] = None


# ---------------------------------------------------------------------------
# Irrigation
# ---------------------------------------------------------------------------
MoistureSource = Literal["sensor", "manual", "estimated", "unavailable"]


class IrrigationRecommendRequest(BaseModel):
    farm_id: Optional[int] = Field(None, description="Omitted -> default demo farm")
    crop_id: Optional[int] = None
    soil_moisture_percent: Optional[float] = Field(
        None, ge=0, le=100, description="Overrides the latest stored soil record"
    )
    soil_moisture_source: Optional[MoistureSource] = Field(
        None, description="Where the supplied moisture value came from"
    )


class IrrigationFactor(BaseModel):
    factor: str
    value: str
    impact: str
    detail: str


class IrrigationRecommendOut(BaseModel):
    log_id: int
    recommendation: Literal["irrigate", "skip", "monitor"]
    reason: str
    suggested_time: Optional[str] = None
    water_requirement_liters: Optional[float] = None
    water_estimate_basis: Optional[str] = None
    soil_moisture_percent: Optional[float] = None
    soil_moisture_source: MoistureSource
    rain_probability: Optional[float] = None
    recent_rainfall_mm: Optional[float] = None
    weather_source: Optional[str] = None
    weather_fetched_at: Optional[dt.datetime] = None
    weather_is_live: bool = False
    factors: list[IrrigationFactor] = Field(default_factory=list)
    requires_human_confirmation: bool = True
    created_at: dt.datetime


class IrrigationUpdateRequest(BaseModel):
    status: Literal["completed", "skipped", "recommended"]
    notes: Optional[str] = None


# ---------------------------------------------------------------------------
# Fertilizer
# ---------------------------------------------------------------------------
class FertilizerPlanRequest(BaseModel):
    farm_id: Optional[int] = None
    crop_id: Optional[int] = None
    crop_name: Optional[str] = Field(None, max_length=120)
    growth_stage: Optional[str] = Field(None, max_length=60)
    soil_ph: Optional[float] = Field(None, ge=0, le=14)
    nitrogen: Optional[float] = Field(None, ge=0, description="kg/ha")
    phosphorus: Optional[float] = Field(None, ge=0, description="ppm")
    potassium: Optional[float] = Field(None, ge=0, description="ppm")


class NutrientItemOut(BaseModel):
    value: Optional[float] = None
    unit: Optional[str] = None
    status: str
    advice: str


class NutrientStatusOut(BaseModel):
    ph: NutrientItemOut
    n: NutrientItemOut
    p: NutrientItemOut
    k: NutrientItemOut


class GuidanceRowOut(BaseModel):
    stage: str
    recommendation: str
    products: str
    dosage: str
    notes: str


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
    nutrient_status: dict[str, Any] = Field(default_factory=dict)
    guidance: list[Any] = Field(default_factory=list)
    source: str
    missing_fields: list[Any] = Field(default_factory=list)
    notes: Optional[str] = None
    requires_human_confirmation: bool = True
    created_at: dt.datetime


class FertilizerReferenceOut(BaseModel):
    crop: Optional[str] = None
    available_crops: list[str] = Field(default_factory=list)
    source: Optional[str] = None
    npk_total: Optional[str] = None
    stages: list[GuidanceRowOut] = Field(default_factory=list)
    message: Optional[str] = None


# ---------------------------------------------------------------------------
# Assistant
# ---------------------------------------------------------------------------
class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    session_id: Optional[str] = Field(None, max_length=64)
    farm_id: Optional[int] = None
    language: Literal["en", "ta"] = "en"


class AgentUsedOut(BaseModel):
    name: str
    status: str
    summary: str


class DataReferenceOut(BaseModel):
    label: str
    value: str
    source: str


class SuggestedActionOut(BaseModel):
    label: str
    href: str


class ChatResponseOut(BaseModel):
    session_id: str
    conversation_id: int
    reply: str
    language: str
    intent: str
    engine: Literal["gemini", "rules"]
    agents_used: list[AgentUsedOut] = Field(default_factory=list)
    data_references: list[DataReferenceOut] = Field(default_factory=list)
    suggested_actions: list[SuggestedActionOut] = Field(default_factory=list)
    language_note: Optional[str] = None
    requires_human_confirmation: bool = True


class HistoryMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: str
    message: str
    language: str
    intent: Optional[str] = None
    agents_used: list[Any] = Field(default_factory=list)
    data_references: list[Any] = Field(default_factory=list)
    engine: Optional[str] = None
    created_at: dt.datetime


class HistoryOut(BaseModel):
    session_id: str
    messages: list[HistoryMessageOut]


class SessionOut(BaseModel):
    session_id: str
    last_message_at: Optional[dt.datetime] = None
    message_count: int


# ---------------------------------------------------------------------------
# Tasks / daily action plan
# ---------------------------------------------------------------------------
class TaskOut(BaseModel):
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


class TaskCreate(BaseModel):
    farm_id: Optional[int] = None
    crop_id: Optional[int] = None
    task_date: Optional[dt.date] = None
    due_date: Optional[dt.date] = None
    title: str = Field(..., min_length=2, max_length=255)
    category: Literal[
        "irrigation", "inspection", "fertilizer", "disease",
        "harvest", "market", "finance", "general",
    ] = "general"
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    status: Literal["pending", "completed", "skipped"] = "pending"
    details: Optional[str] = None
    source: Optional[str] = Field(None, max_length=200)


class TaskUpdate(BaseModel):
    farm_id: Optional[int] = None
    crop_id: Optional[int] = None
    task_date: Optional[dt.date] = None
    due_date: Optional[dt.date] = None
    title: Optional[str] = Field(None, min_length=2, max_length=255)
    category: Optional[
        Literal[
            "irrigation", "inspection", "fertilizer", "disease",
            "harvest", "market", "finance", "general",
        ]
    ] = None
    priority: Optional[Literal["low", "medium", "high", "urgent"]] = None
    status: Optional[Literal["pending", "completed", "skipped"]] = None
    details: Optional[str] = None
    source: Optional[str] = Field(None, max_length=200)


class GenerateRequest(BaseModel):
    farm_id: Optional[int] = None
    date: Optional[dt.date] = None


class GenerateOut(BaseModel):
    tasks: list[TaskOut]
    count: int
    source: str
    generated_at: dt.datetime


class ActionPlanOut(BaseModel):
    tasks: list[TaskOut]
    count: int
    generated_at: dt.datetime
    sources: list[str] = Field(default_factory=list)

"""Pydantic v2 schemas for finance (expenses, income/sales, harvests).

Validation rules from contract §9:
- `amount`, `quantity`, `price_per_unit` must be > 0.
- `category` must be one of the eight allowed values.
- `total_amount` is always computed server-side (never trusted from the client).
"""
from __future__ import annotations

import datetime as dt
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

ExpenseCategory = Literal[
    "seeds",
    "fertilizer",
    "labour",
    "irrigation",
    "pesticide",
    "equipment",
    "transport",
    "other",
]


# --- Expenses --------------------------------------------------------------
class ExpenseCreate(BaseModel):
    """Payload for `POST /api/finance/expenses` (contract §9)."""

    model_config = ConfigDict(from_attributes=True)

    farm_id: Optional[int] = Field(None, description="Omitted → default demo farm")
    category: ExpenseCategory
    amount: float = Field(gt=0, description="INR, must be > 0")
    expense_date: dt.date
    description: Optional[str] = Field(None, max_length=500)


class ExpenseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    category: str
    amount: float
    expense_date: dt.date
    description: Optional[str] = None
    created_at: dt.datetime


# --- Income / sales --------------------------------------------------------
class IncomeCreate(BaseModel):
    """Payload for `POST /api/finance/income` (contract §9)."""

    model_config = ConfigDict(from_attributes=True)

    farm_id: Optional[int] = Field(None, description="Omitted → default demo farm")
    crop_id: Optional[int] = None
    commodity: str = Field(min_length=1, max_length=160)
    quantity: float = Field(gt=0)
    unit: str = Field("kg", max_length=30)
    price_per_unit: float = Field(gt=0, description="INR per unit, must be > 0")
    sale_date: dt.date
    market: Optional[str] = Field(None, max_length=160)
    buyer: Optional[str] = Field(None, max_length=160)
    notes: Optional[str] = None


class SalesRecordOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    crop_id: Optional[int] = None
    commodity: str
    quantity: float
    unit: str
    price_per_unit: float
    total_amount: float
    sale_date: dt.date
    market: Optional[str] = None
    buyer: Optional[str] = None
    notes: Optional[str] = None
    created_at: dt.datetime


# --- Harvests --------------------------------------------------------------
class HarvestCreate(BaseModel):
    """Payload for `POST /api/finance/harvests` (contract §9)."""

    model_config = ConfigDict(from_attributes=True)

    farm_id: Optional[int] = Field(None, description="Omitted → default demo farm")
    crop_id: Optional[int] = None
    harvest_date: dt.date
    quantity: float = Field(gt=0)
    unit: str = Field("kg", max_length=30)
    quality: Optional[str] = Field(None, max_length=60)
    notes: Optional[str] = None


class HarvestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    farm_id: int
    crop_id: Optional[int] = None
    harvest_date: dt.date
    quantity: float
    unit: str
    quality: Optional[str] = None
    notes: Optional[str] = None
    created_at: dt.datetime


# --- Summary ---------------------------------------------------------------
class ExpenseCategoryTotal(BaseModel):
    category: str
    amount: float
    percent: float = Field(description="Share of total expenses, 0-100")


class IncomeByCrop(BaseModel):
    crop: str
    amount: float


class MonthlyPoint(BaseModel):
    month: str = Field(description="Month key, YYYY-MM")
    expenses: float
    income: float
    profit: float


class FinanceSummaryOut(BaseModel):
    """Response of `GET /api/finance/summary` (contract §9).

    `from_` is exposed as `"from"` in JSON via the field alias.
    """

    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    total_expenses: float
    total_income: float
    net_profit: float
    currency: str = "INR"
    expense_count: int
    income_count: int
    expense_by_category: list[ExpenseCategoryTotal]
    income_by_crop: list[IncomeByCrop]
    monthly: list[MonthlyPoint]
    from_: Optional[dt.date] = Field(None, alias="from")
    to: Optional[dt.date] = None

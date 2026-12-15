"""Finance endpoints (contract §9): expenses, income/sales, harvests and the
server-computed summary (totals, category percentages, monthly series)."""
from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db, resolve_farm_id
from app.schemas.finance import (
    ExpenseCreate,
    ExpenseOut,
    FinanceSummaryOut,
    HarvestCreate,
    HarvestOut,
    IncomeCreate,
    SalesRecordOut,
)
from app.services import finance_service

router = APIRouter()


# --- Summary ---------------------------------------------------------------
@router.get("/finance/summary", response_model=FinanceSummaryOut, tags=["finance"])
def finance_summary(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    from_: Optional[date] = Query(None, alias="from", description="Start date (YYYY-MM-DD)"),
    to: Optional[date] = Query(None, description="End date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
) -> FinanceSummaryOut:
    """Totals, expense breakdown by category (with percent), income by crop
    and a zero-filled monthly series — all computed server-side."""
    resolved = resolve_farm_id(db, farm_id)
    return finance_service.summary(db, resolved, from_, to)


# --- Expenses --------------------------------------------------------------
@router.get("/finance/expenses", response_model=list[ExpenseOut], tags=["finance"])
def list_expenses(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    category: Optional[
        Literal[
            "seeds",
            "fertilizer",
            "labour",
            "irrigation",
            "pesticide",
            "equipment",
            "transport",
            "other",
        ]
    ] = Query(None, description="Category filter"),
    from_: Optional[date] = Query(None, alias="from", description="Start date"),
    to: Optional[date] = Query(None, description="End date"),
    db: Session = Depends(get_db),
) -> list[ExpenseOut]:
    """Expenses for a farm with optional category and date-range filters."""
    resolved = resolve_farm_id(db, farm_id)
    return finance_service.list_expenses(
        db, resolved, category=category, from_=from_, to=to
    )


@router.post("/finance/expenses", response_model=ExpenseOut, tags=["finance"])
def create_expense(payload: ExpenseCreate, db: Session = Depends(get_db)) -> ExpenseOut:
    """Record an expense. `amount` must be > 0 and `category` must be one of
    the eight allowed values."""
    resolved = resolve_farm_id(db, payload.farm_id)
    return finance_service.create_expense(db, payload, resolved)


@router.delete("/finance/expenses/{expense_id}", tags=["finance"])
def delete_expense(expense_id: int, db: Session = Depends(get_db)) -> dict:
    """Delete an expense record."""
    finance_service.delete_expense(db, expense_id)
    return {"ok": True}


# --- Income ----------------------------------------------------------------
@router.get("/finance/income", response_model=list[SalesRecordOut], tags=["finance"])
def list_income(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    from_: Optional[date] = Query(None, alias="from", description="Start date"),
    to: Optional[date] = Query(None, description="End date"),
    db: Session = Depends(get_db),
) -> list[SalesRecordOut]:
    """Sales records for a farm with optional date-range filters."""
    resolved = resolve_farm_id(db, farm_id)
    return finance_service.list_income(db, resolved, from_, to)


@router.post("/finance/income", response_model=SalesRecordOut, tags=["finance"])
def create_income(payload: IncomeCreate, db: Session = Depends(get_db)) -> SalesRecordOut:
    """Record a sale. `quantity` and `price_per_unit` must be > 0;
    `total_amount` is computed server-side (quantity × price_per_unit)."""
    resolved = resolve_farm_id(db, payload.farm_id)
    return finance_service.create_income(db, payload, resolved)


@router.delete("/finance/income/{sale_id}", tags=["finance"])
def delete_income(sale_id: int, db: Session = Depends(get_db)) -> dict:
    """Delete a sales record."""
    finance_service.delete_income(db, sale_id)
    return {"ok": True}


# --- Harvests --------------------------------------------------------------
@router.get("/finance/harvests", response_model=list[HarvestOut], tags=["finance"])
def list_harvests(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    db: Session = Depends(get_db),
) -> list[HarvestOut]:
    """Harvest records for a farm, newest first."""
    resolved = resolve_farm_id(db, farm_id)
    return finance_service.list_harvests(db, resolved)


@router.post("/finance/harvests", response_model=HarvestOut, tags=["finance"])
def create_harvest(payload: HarvestCreate, db: Session = Depends(get_db)) -> HarvestOut:
    """Record a harvest. `quantity` must be > 0."""
    resolved = resolve_farm_id(db, payload.farm_id)
    return finance_service.create_harvest(db, payload, resolved)

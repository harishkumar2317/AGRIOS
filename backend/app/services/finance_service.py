"""Finance service: server-side summary maths and CRUD for money records.

All totals, category percentages, crop income splits and the zero-filled
monthly series are computed here — the client only ever sends inputs.
"""
from __future__ import annotations

import datetime as dt
from collections import defaultdict
from typing import Optional

from sqlalchemy.orm import Session

from app.models import Crop, Expense, HarvestRecord, SalesRecord
from app.schemas.finance import (
    ExpenseCategoryTotal,
    ExpenseCreate,
    ExpenseOut,
    FinanceSummaryOut,
    HarvestCreate,
    HarvestOut,
    IncomeByCrop,
    IncomeCreate,
    MonthlyPoint,
    SalesRecordOut,
)
from app.utils.errors import bad_request, not_found

MAX_MONTHS = 240  # safety cap for pathological date ranges


def parse_range(
    from_: Optional[dt.date], to: Optional[dt.date]
) -> tuple[Optional[dt.date], Optional[dt.date]]:
    """Validate the `from`/`to` query params (contract §9)."""
    if from_ is not None and to is not None and from_ > to:
        raise bad_request("'from' date must be on or before 'to' date.")
    return from_, to


def _month_key(value: dt.date) -> str:
    return f"{value.year:04d}-{value.month:02d}"


def _iter_months(start: dt.date, end: dt.date):
    """Yield the first day of every month from `start` to `end` inclusive."""
    cursor = dt.date(start.year, start.month, 1)
    last = dt.date(end.year, end.month, 1)
    count = 0
    while cursor <= last and count < MAX_MONTHS:
        yield cursor
        if cursor.month == 12:
            cursor = dt.date(cursor.year + 1, 1, 1)
        else:
            cursor = dt.date(cursor.year, cursor.month + 1, 1)
        count += 1


# --- Summary ---------------------------------------------------------------
def summary(
    db: Session,
    farm_id: int,
    from_: Optional[dt.date] = None,
    to: Optional[dt.date] = None,
) -> FinanceSummaryOut:
    """Build the full finance summary for one farm (contract §9)."""
    from_, to = parse_range(from_, to)

    expense_query = db.query(Expense).filter(Expense.farm_id == farm_id)
    income_query = db.query(SalesRecord).filter(SalesRecord.farm_id == farm_id)
    if from_ is not None:
        expense_query = expense_query.filter(Expense.expense_date >= from_)
        income_query = income_query.filter(SalesRecord.sale_date >= from_)
    if to is not None:
        expense_query = expense_query.filter(Expense.expense_date <= to)
        income_query = income_query.filter(SalesRecord.sale_date <= to)

    expenses = expense_query.all()
    sales = income_query.all()

    total_expenses = round(sum(e.amount for e in expenses), 2)
    total_income = round(sum(s.total_amount for s in sales), 2)

    by_category: dict[str, float] = defaultdict(float)
    for e in expenses:
        by_category[e.category] += e.amount
    expense_by_category = [
        ExpenseCategoryTotal(
            category=category,
            amount=round(amount, 2),
            percent=round(amount / total_expenses * 100, 1)
            if total_expenses
            else 0.0,
        )
        for category, amount in sorted(
            by_category.items(), key=lambda kv: kv[1], reverse=True
        )
    ]

    by_crop: dict[str, float] = defaultdict(float)
    for s in sales:
        by_crop[s.commodity] += s.total_amount
    income_by_crop = [
        IncomeByCrop(crop=crop, amount=round(amount, 2))
        for crop, amount in sorted(by_crop.items(), key=lambda kv: kv[1], reverse=True)
    ]

    # Monthly series: use the requested window, otherwise the span of the data.
    expense_dates = [e.expense_date for e in expenses]
    income_dates = [s.sale_date for s in sales]
    data_dates = expense_dates + income_dates

    start = from_
    end = to
    if start is None and data_dates:
        start = min(data_dates)
    if end is None and data_dates:
        end = max(data_dates)

    monthly: list[MonthlyPoint] = []
    if start is not None and end is not None:
        expense_by_month: dict[str, float] = defaultdict(float)
        for e in expenses:
            expense_by_month[_month_key(e.expense_date)] += e.amount
        income_by_month: dict[str, float] = defaultdict(float)
        for s in sales:
            income_by_month[_month_key(s.sale_date)] += s.total_amount

        for month_start in _iter_months(start, end):
            key = _month_key(month_start)
            month_expenses = round(expense_by_month.get(key, 0.0), 2)
            month_income = round(income_by_month.get(key, 0.0), 2)
            monthly.append(
                MonthlyPoint(
                    month=key,
                    expenses=month_expenses,
                    income=month_income,
                    profit=round(month_income - month_expenses, 2),
                )
            )

    return FinanceSummaryOut(
        total_expenses=total_expenses,
        total_income=total_income,
        net_profit=round(total_income - total_expenses, 2),
        currency="INR",
        expense_count=len(expenses),
        income_count=len(sales),
        expense_by_category=expense_by_category,
        income_by_crop=income_by_crop,
        monthly=monthly,
        **{"from_": from_, "to": to},
    )


# --- Expenses --------------------------------------------------------------
def list_expenses(
    db: Session,
    farm_id: int,
    category: Optional[str] = None,
    from_: Optional[dt.date] = None,
    to: Optional[dt.date] = None,
) -> list[ExpenseOut]:
    from_, to = parse_range(from_, to)
    query = db.query(Expense).filter(Expense.farm_id == farm_id)
    if category:
        query = query.filter(Expense.category == category)
    if from_ is not None:
        query = query.filter(Expense.expense_date >= from_)
    if to is not None:
        query = query.filter(Expense.expense_date <= to)
    rows = query.order_by(Expense.expense_date.desc(), Expense.id.desc()).all()
    return [ExpenseOut.model_validate(r) for r in rows]


def create_expense(db: Session, payload: ExpenseCreate, farm_id: int) -> ExpenseOut:
    row = Expense(
        farm_id=farm_id,
        category=payload.category,
        amount=round(float(payload.amount), 2),
        expense_date=payload.expense_date,
        description=payload.description,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return ExpenseOut.model_validate(row)


def delete_expense(db: Session, expense_id: int) -> None:
    row = db.get(Expense, expense_id)
    if row is None:
        raise not_found("Expense")
    db.delete(row)
    db.commit()


# --- Income ----------------------------------------------------------------
def list_income(
    db: Session,
    farm_id: int,
    from_: Optional[dt.date] = None,
    to: Optional[dt.date] = None,
) -> list[SalesRecordOut]:
    from_, to = parse_range(from_, to)
    query = db.query(SalesRecord).filter(SalesRecord.farm_id == farm_id)
    if from_ is not None:
        query = query.filter(SalesRecord.sale_date >= from_)
    if to is not None:
        query = query.filter(SalesRecord.sale_date <= to)
    rows = query.order_by(SalesRecord.sale_date.desc(), SalesRecord.id.desc()).all()
    return [SalesRecordOut.model_validate(r) for r in rows]


def create_income(db: Session, payload: IncomeCreate, farm_id: int) -> SalesRecordOut:
    """Create a sale; `total_amount` is always computed server-side."""
    if payload.crop_id is not None and db.get(Crop, payload.crop_id) is None:
        raise not_found("Crop")
    row = SalesRecord(
        farm_id=farm_id,
        crop_id=payload.crop_id,
        commodity=payload.commodity,
        quantity=float(payload.quantity),
        unit=payload.unit,
        price_per_unit=float(payload.price_per_unit),
        total_amount=round(float(payload.quantity) * float(payload.price_per_unit), 2),
        sale_date=payload.sale_date,
        market=payload.market,
        buyer=payload.buyer,
        notes=payload.notes,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return SalesRecordOut.model_validate(row)


def delete_income(db: Session, sale_id: int) -> None:
    row = db.get(SalesRecord, sale_id)
    if row is None:
        raise not_found("Income record")
    db.delete(row)
    db.commit()


# --- Harvests --------------------------------------------------------------
def list_harvests(db: Session, farm_id: int) -> list[HarvestOut]:
    rows = (
        db.query(HarvestRecord)
        .filter(HarvestRecord.farm_id == farm_id)
        .order_by(HarvestRecord.harvest_date.desc(), HarvestRecord.id.desc())
        .all()
    )
    return [HarvestOut.model_validate(r) for r in rows]


def create_harvest(db: Session, payload: HarvestCreate, farm_id: int) -> HarvestOut:
    if payload.crop_id is not None and db.get(Crop, payload.crop_id) is None:
        raise not_found("Crop")
    row = HarvestRecord(
        farm_id=farm_id,
        crop_id=payload.crop_id,
        harvest_date=payload.harvest_date,
        quantity=float(payload.quantity),
        unit=payload.unit,
        quality=payload.quality,
        notes=payload.notes,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return HarvestOut.model_validate(row)

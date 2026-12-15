"""Market endpoints (contract §8).

With `DATAGOVIN_API_KEY` set, rows come from data.gov.in and are persisted to
`market_prices`. Without a key the API serves the seeded sample dataset with
`is_sample: true` and `is_live: false` — live prices are never fabricated.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.schemas.market import (
    MarketCompareResponse,
    MarketHistoryResponse,
    MarketMetaResponse,
    MarketPricesResponse,
)
from app.services import market_service

router = APIRouter()


@router.get("/market/meta", response_model=MarketMetaResponse, tags=["market"])
def market_meta(db: Session = Depends(get_db)) -> MarketMetaResponse:
    """Distinct commodities, states, districts, markets and units available
    in the stored price data (used to populate filter dropdowns)."""
    return market_service.get_meta(db)


@router.get("/market/prices", response_model=MarketPricesResponse, tags=["market"])
def market_prices(
    commodity: Optional[str] = Query(None, description="Commodity name filter"),
    state: Optional[str] = Query(None, description="State filter"),
    district: Optional[str] = Query(None, description="District filter"),
    market: Optional[str] = Query(None, description="Market filter"),
    days: int = Query(30, ge=1, le=365, description="Window in days (1-365)"),
    db: Session = Depends(get_db),
) -> MarketPricesResponse:
    """Price rows for the window plus summary statistics (min/max/modal
    average/change percent) and the honesty labels `source`, `is_sample`,
    `is_live`."""
    return market_service.get_prices(
        db,
        commodity=commodity,
        state=state,
        district=district,
        market=market,
        days=days,
    )


@router.get("/market/compare", response_model=MarketCompareResponse, tags=["market"])
def market_compare(
    commodity: str = Query(..., description="Commodity to compare"),
    state: Optional[str] = Query(None, description="State filter"),
    days: int = Query(7, ge=1, le=365, description="Window in days (1-365)"),
    db: Session = Depends(get_db),
) -> MarketCompareResponse:
    """Latest price per market with `vs_average_percent`, the cross-market
    average and the `best_market` with `potential_gain_percent`."""
    return market_service.get_compare(db, commodity=commodity, state=state, days=days)


@router.get("/market/history", response_model=MarketHistoryResponse, tags=["market"])
def market_history(
    commodity: str = Query(..., description="Commodity name"),
    market: Optional[str] = Query(None, description="Market filter"),
    days: int = Query(90, ge=1, le=365, description="Window in days (1-365)"),
    db: Session = Depends(get_db),
) -> MarketHistoryResponse:
    """Daily price time series (oldest → newest) for charting."""
    return market_service.get_history(
        db, commodity=commodity, market=market, days=days
    )

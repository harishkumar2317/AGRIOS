"""Pydantic v2 schemas for market prices (contract §8).

Honesty labels travel with every response: `source`, `is_sample` and `is_live`
tell the frontend whether prices came from data.gov.in right now, from a cached
live row, or from the bundled sample dataset.
"""
from __future__ import annotations

import datetime as dt
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class MarketPriceOut(BaseModel):
    """One price row (contract §8)."""

    model_config = ConfigDict(from_attributes=True)

    commodity: str
    state: Optional[str] = None
    district: Optional[str] = None
    market: Optional[str] = None
    price_date: dt.date
    min_price: Optional[float] = None
    max_price: Optional[float] = None
    modal_price: Optional[float] = None
    unit: str
    source: str
    is_sample: bool


class PriceSummary(BaseModel):
    min: Optional[float] = None
    max: Optional[float] = None
    modal_avg: Optional[float] = None
    change_percent: Optional[float] = Field(
        None, description="Modal price change between first and last date of the window"
    )
    count: int = 0


class MarketPricesResponse(BaseModel):
    """Response of `GET /api/market/prices` (contract §8)."""

    commodity: Optional[str] = None
    state: Optional[str] = None
    source: str
    is_sample: bool
    is_live: bool
    updated_at: Optional[dt.date] = None
    prices: list[MarketPriceOut] = Field(default_factory=list)
    summary: PriceSummary = Field(default_factory=PriceSummary)


class CompareMarket(BaseModel):
    market: Optional[str] = None
    district: Optional[str] = None
    modal_price: Optional[float] = None
    min_price: Optional[float] = None
    max_price: Optional[float] = None
    price_date: Optional[dt.date] = None
    vs_average_percent: Optional[float] = None


class BestMarket(BaseModel):
    market: Optional[str] = None
    modal_price: Optional[float] = None
    potential_gain_percent: Optional[float] = Field(
        None, description="Gain vs the cross-market average if you sell here"
    )


class MarketCompareResponse(BaseModel):
    """Response of `GET /api/market/compare` (contract §8)."""

    commodity: str
    state: Optional[str] = None
    is_sample: bool
    is_live: bool
    source: str
    markets: list[CompareMarket] = Field(default_factory=list)
    average_modal_price: Optional[float] = None
    best_market: Optional[BestMarket] = None
    updated_at: Optional[dt.date] = None


class MarketHistoryPoint(BaseModel):
    date: dt.date
    modal_price: Optional[float] = None
    min_price: Optional[float] = None
    max_price: Optional[float] = None


class MarketHistoryResponse(BaseModel):
    """Response of `GET /api/market/history` (contract §8)."""

    commodity: str
    market: Optional[str] = None
    is_sample: bool
    is_live: bool
    source: str
    points: list[MarketHistoryPoint] = Field(default_factory=list)
    updated_at: Optional[dt.date] = None


class MarketMetaResponse(BaseModel):
    """Response of `GET /api/market/meta` (contract §8)."""

    commodities: list[str] = Field(default_factory=list)
    states: list[str] = Field(default_factory=list)
    districts: dict[str, list[str]] = Field(default_factory=dict)
    markets: dict[str, list[str]] = Field(default_factory=dict)
    units: dict[str, str] = Field(default_factory=dict)


class DashboardMarketItem(BaseModel):
    """One row of the dashboard `market_overview` list (contract §10)."""

    commodity: str
    modal_price: Optional[float] = None
    unit: str
    market: Optional[str] = None
    change_percent: Optional[float] = None
    is_sample: bool = True
    price_date: Optional[dt.date] = None

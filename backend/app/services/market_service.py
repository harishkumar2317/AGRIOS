"""Market price service (data.gov.in / AGMARKNET) with honest source labels.

Behaviour:

- **With `DATAGOVIN_API_KEY`**: query the well-known data.gov.in resource
  "Current Daily Price of Various Commodities from Various Markets", map the
  rows to `market_prices` (upsert) and serve them with
  `source="data.gov.in / AGMARKNET"`, `is_sample=false`, `is_live=true`.
  Calls are throttled in-process by `settings.market_cache_ttl`.
- **Without a key**: serve rows from the `market_prices` table that were seeded
  with `is_sample=true`, always labelled
  `source="Sample dataset (AGMARKNET API key not configured)"`,
  `is_sample=true`, `is_live=false`.

Live prices are never fabricated: if the upstream call fails the service falls
back to whatever rows exist in the database and downgrades `is_live`.
"""
from __future__ import annotations

import datetime as dt
import logging
import time
from typing import Any, Optional

import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.models import MarketPrice
from app.schemas.market import (
    BestMarket,
    CompareMarket,
    DashboardMarketItem,
    MarketCompareResponse,
    MarketHistoryPoint,
    MarketHistoryResponse,
    MarketMetaResponse,
    MarketPriceOut,
    MarketPricesResponse,
    PriceSummary,
)
from app.utils.errors import bad_request

log = logging.getLogger("agrios.market")

RESOURCE_URL = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
LIVE_SOURCE = "data.gov.in / AGMARKNET"
SAMPLE_SOURCE = "Sample dataset (AGMARKNET API key not configured)"
CACHED_SOURCE = "data.gov.in / AGMARKNET (cached, upstream unavailable)"
REQUEST_TIMEOUT = 15.0
FETCH_LIMIT = 1000

# In-process throttle: filter-key -> monotonic time of last successful refresh.
_last_refresh: dict[str, float] = {}


# --- Helpers ---------------------------------------------------------------
def _key_configured() -> bool:
    return bool(settings.datagovin_api_key.strip())


def _parse_date(value: Any) -> Optional[dt.date]:
    if value in (None, ""):
        return None
    text = str(value).strip()[:10]
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return dt.datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def _to_float(value: Any) -> Optional[float]:
    if value in (None, ""):
        return None
    try:
        return float(str(value).replace(",", "").strip())
    except (TypeError, ValueError):
        return None


def _lower(value: Optional[str]) -> Optional[str]:
    return value.strip().lower() if isinstance(value, str) and value.strip() else None


def _days_ago(days: int) -> dt.date:
    return dt.date.today() - dt.timedelta(days=max(0, days))


# --- Live refresh ----------------------------------------------------------
def _fetch_live(params: dict[str, Any]) -> list[dict[str, Any]]:
    """GET the data.gov.in resource. Raises `httpx.HTTPError` on failure."""
    with httpx.Client(timeout=REQUEST_TIMEOUT, follow_redirects=True) as client:
        response = client.get(RESOURCE_URL, params=params)
        response.raise_for_status()
        data = response.json()
    if isinstance(data, dict):
        records = data.get("records")
        return records if isinstance(records, list) else []
    return []


def _upsert_rows(db: Session, rows: list[dict[str, Any]]) -> int:
    """Insert or update live rows. Returns the number of rows processed."""
    processed = 0
    for row in rows:
        if not isinstance(row, dict):
            continue
        commodity = str(row.get("commodity") or "").strip()
        price_date = _parse_date(row.get("arrival_date"))
        if not commodity or price_date is None:
            continue
        market = str(row.get("market") or "").strip()
        district = str(row.get("district") or "").strip() or None
        state = str(row.get("state") or "").strip() or None
        unit = str(row.get("unit") or "").strip() or "Quintal"

        existing = (
            db.query(MarketPrice)
            .filter(
                MarketPrice.commodity == commodity,
                MarketPrice.market == market,
                MarketPrice.price_date == price_date,
                MarketPrice.source == LIVE_SOURCE,
            )
            .first()
        )
        if existing is None:
            db.add(
                MarketPrice(
                    commodity=commodity,
                    state=state,
                    district=district,
                    market=market,
                    price_date=price_date,
                    min_price=_to_float(row.get("min_price")),
                    max_price=_to_float(row.get("max_price")),
                    modal_price=_to_float(row.get("modal_price")),
                    unit=unit,
                    source=LIVE_SOURCE,
                    is_sample=False,
                )
            )
        else:
            existing.state = state or existing.state
            existing.district = district or existing.district
            existing.min_price = _to_float(row.get("min_price"))
            existing.max_price = _to_float(row.get("max_price"))
            existing.modal_price = _to_float(row.get("modal_price"))
            existing.unit = unit
            existing.is_sample = False
        processed += 1
    return processed


def refresh_live(
    db: Session,
    commodity: Optional[str] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
) -> bool:
    """Fetch + upsert live prices. Returns True when upstream succeeded."""
    throttle_key = "|".join(
        (_lower(commodity) or "", _lower(state) or "", _lower(district) or "")
    )
    now = time.monotonic()
    last = _last_refresh.get(throttle_key)
    if last is not None and now - last < float(settings.market_cache_ttl):
        return True  # recently refreshed; serve stored live rows

    params: dict[str, Any] = {
        "api-key": settings.datagovin_api_key,
        "format": "json",
        "limit": FETCH_LIMIT,
    }
    if commodity:
        params["filters[commodity]"] = commodity
    if state:
        params["filters[state]"] = state
    if district:
        params["filters[district]"] = district

    try:
        rows = _fetch_live(params)
        _upsert_rows(db, rows)
        db.commit()
    except Exception as exc:
        log.warning("data.gov.in refresh failed: %s", exc)
        db.rollback()
        return False
    _last_refresh[throttle_key] = now
    return True


# --- Row loading + source envelope ----------------------------------------
def _load_rows(
    db: Session,
    *,
    commodity: Optional[str] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
    market: Optional[str] = None,
    days: int = 30,
    do_refresh: bool = True,
) -> tuple[list[MarketPrice], str, bool, bool, bool]:
    """Load rows plus the (source, is_sample, is_live, refreshed) labels."""
    refreshed = False
    if _key_configured() and do_refresh:
        refreshed = refresh_live(db, commodity=commodity, state=state, district=district)

    query = db.query(MarketPrice).filter(MarketPrice.price_date >= _days_ago(days))
    if commodity:
        query = query.filter(func.lower(MarketPrice.commodity) == commodity.lower())
    if state:
        query = query.filter(func.lower(MarketPrice.state) == state.lower())
    if district:
        query = query.filter(func.lower(MarketPrice.district) == district.lower())
    if market:
        query = query.filter(func.lower(MarketPrice.market) == market.lower())

    if _key_configured():
        live_rows = (
            query.filter(MarketPrice.is_sample == False)  # noqa: E712 - column filter
            .order_by(MarketPrice.price_date.desc())
            .all()
        )
        rows = live_rows
        if not rows:
            # No live rows yet — fall back to the labelled sample dataset.
            rows = (
                query.filter(MarketPrice.is_sample == True)  # noqa: E712
                .order_by(MarketPrice.price_date.desc())
                .all()
            )
    else:
        rows = (
            query.filter(MarketPrice.is_sample == True)  # noqa: E712
            .order_by(MarketPrice.price_date.desc())
            .all()
        )

    has_live = any(not r.is_sample for r in rows)
    if has_live and refreshed:
        labels = (LIVE_SOURCE, False, True)
    elif has_live:
        labels = (CACHED_SOURCE, False, False)
    elif rows:
        labels = (SAMPLE_SOURCE, True, False)
    elif _key_configured():
        labels = (LIVE_SOURCE, False, False)
    else:
        labels = (SAMPLE_SOURCE, True, False)
    return rows, *labels, refreshed


# --- Summary maths ---------------------------------------------------------
def _summarize(rows: list[MarketPrice]) -> PriceSummary:
    if not rows:
        return PriceSummary(count=0)

    mins = [r.min_price for r in rows if r.min_price is not None]
    maxs = [r.max_price for r in rows if r.max_price is not None]
    modals = [r.modal_price for r in rows if r.modal_price is not None]

    by_date: dict[dt.date, list[float]] = {}
    for row in rows:
        if row.modal_price is not None:
            by_date.setdefault(row.price_date, []).append(row.modal_price)

    change: Optional[float] = None
    if len(by_date) >= 2:
        ordered = sorted(by_date)
        first = sum(by_date[ordered[0]]) / len(by_date[ordered[0]])
        last = sum(by_date[ordered[-1]]) / len(by_date[ordered[-1]])
        if first:
            change = round((last - first) / first * 100, 1)

    return PriceSummary(
        min=round(min(mins), 2) if mins else None,
        max=round(max(maxs), 2) if maxs else None,
        modal_avg=round(sum(modals) / len(modals), 2) if modals else None,
        change_percent=change,
        count=len(rows),
    )


def _updated_at(rows: list[MarketPrice]) -> Optional[dt.date]:
    return max((r.price_date for r in rows), default=None)


def _price_out(row: MarketPrice) -> MarketPriceOut:
    return MarketPriceOut(
        commodity=row.commodity,
        state=row.state,
        district=row.district,
        market=row.market,
        price_date=row.price_date,
        min_price=row.min_price,
        max_price=row.max_price,
        modal_price=row.modal_price,
        unit=row.unit,
        source=row.source,
        is_sample=row.is_sample,
    )


# --- Public API ------------------------------------------------------------
def get_meta(db: Session) -> MarketMetaResponse:
    """Distinct commodities/states/districts/markets/units from stored rows."""
    commodities = [
        r[0]
        for r in db.query(MarketPrice.commodity)
        .distinct()
        .order_by(MarketPrice.commodity)
        .all()
    ]
    states = [
        r[0]
        for r in db.query(MarketPrice.state)
        .distinct()
        .filter(MarketPrice.state.isnot(None))
        .order_by(MarketPrice.state)
        .all()
    ]

    districts: dict[str, list[str]] = {}
    district_rows = (
        db.query(MarketPrice.state, MarketPrice.district)
        .distinct()
        .filter(MarketPrice.state.isnot(None), MarketPrice.district.isnot(None))
        .order_by(MarketPrice.state, MarketPrice.district)
        .all()
    )
    for state, district in district_rows:
        districts.setdefault(state, [])
        if district not in districts[state]:
            districts[state].append(district)

    markets: dict[str, list[str]] = {}
    market_rows = (
        db.query(MarketPrice.district, MarketPrice.market)
        .distinct()
        .filter(MarketPrice.district.isnot(None), MarketPrice.market.isnot(None))
        .order_by(MarketPrice.district, MarketPrice.market)
        .all()
    )
    for district, market in market_rows:
        markets.setdefault(district, [])
        if market not in markets[district]:
            markets[district].append(market)

    units: dict[str, str] = {}
    unit_rows = (
        db.query(MarketPrice.commodity, MarketPrice.unit)
        .distinct()
        .order_by(MarketPrice.commodity)
        .all()
    )
    for commodity, unit in unit_rows:
        units.setdefault(commodity, unit or "Quintal")

    return MarketMetaResponse(
        commodities=commodities,
        states=states,
        districts=districts,
        markets=markets,
        units=units,
    )


def get_prices(
    db: Session,
    commodity: Optional[str] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
    market: Optional[str] = None,
    days: int = 30,
) -> MarketPricesResponse:
    """Price rows for the window with summary statistics (contract §8)."""
    if days < 1:
        raise bad_request("'days' must be at least 1.")
    rows, source, is_sample, is_live, _ = _load_rows(
        db,
        commodity=commodity,
        state=state,
        district=district,
        market=market,
        days=days,
    )
    return MarketPricesResponse(
        commodity=commodity,
        state=state,
        source=source,
        is_sample=is_sample,
        is_live=is_live,
        updated_at=_updated_at(rows),
        prices=[_price_out(r) for r in rows],
        summary=_summarize(rows),
    )


def get_compare(
    db: Session,
    commodity: str,
    state: Optional[str] = None,
    days: int = 7,
) -> MarketCompareResponse:
    """Latest price per market plus cross-market average and best market."""
    if days < 1:
        raise bad_request("'days' must be at least 1.")
    if not commodity or not commodity.strip():
        raise bad_request("'commodity' is required for market comparison.")
    rows, source, is_sample, is_live, _ = _load_rows(
        db, commodity=commodity, state=state, days=days
    )

    # Latest row per market (rows are already sorted by date descending).
    latest_by_market: dict[str, MarketPrice] = {}
    for row in rows:
        key = (row.market or "").lower()
        if key not in latest_by_market:
            latest_by_market[key] = row

    modals = [
        r.modal_price for r in latest_by_market.values() if r.modal_price is not None
    ]
    average = round(sum(modals) / len(modals), 2) if modals else None

    markets: list[CompareMarket] = []
    for row in sorted(
        latest_by_market.values(), key=lambda r: (r.modal_price or 0), reverse=True
    ):
        vs_avg: Optional[float] = None
        if average and row.modal_price is not None:
            vs_avg = round((row.modal_price - average) / average * 100, 1)
        markets.append(
            CompareMarket(
                market=row.market,
                district=row.district,
                modal_price=row.modal_price,
                min_price=row.min_price,
                max_price=row.max_price,
                price_date=row.price_date,
                vs_average_percent=vs_avg,
            )
        )

    best: Optional[BestMarket] = None
    priced = [m for m in markets if m.modal_price is not None]
    if priced:
        top = max(priced, key=lambda m: m.modal_price or 0)
        potential: Optional[float] = None
        if average:
            potential = round(
                ((top.modal_price or 0) - average) / average * 100, 1
            )
        best = BestMarket(
            market=top.market,
            modal_price=top.modal_price,
            potential_gain_percent=potential,
        )

    return MarketCompareResponse(
        commodity=commodity,
        state=state,
        is_sample=is_sample,
        is_live=is_live,
        source=source,
        markets=markets,
        average_modal_price=average,
        best_market=best,
        updated_at=_updated_at(rows),
    )


def get_history(
    db: Session,
    commodity: str,
    market: Optional[str] = None,
    days: int = 90,
) -> MarketHistoryResponse:
    """Time series of (aggregated) daily prices for one commodity/market."""
    if days < 1:
        raise bad_request("'days' must be at least 1.")
    if not commodity or not commodity.strip():
        raise bad_request("'commodity' is required for market history.")
    rows, source, is_sample, is_live, _ = _load_rows(
        db, commodity=commodity, market=market, days=days
    )

    by_date: dict[dt.date, list[MarketPrice]] = {}
    for row in rows:
        by_date.setdefault(row.price_date, []).append(row)

    points: list[MarketHistoryPoint] = []
    for date in sorted(by_date):
        group = by_date[date]
        modals = [r.modal_price for r in group if r.modal_price is not None]
        mins = [r.min_price for r in group if r.min_price is not None]
        maxs = [r.max_price for r in group if r.max_price is not None]
        points.append(
            MarketHistoryPoint(
                date=date,
                modal_price=round(sum(modals) / len(modals), 2) if modals else None,
                min_price=round(min(mins), 2) if mins else None,
                max_price=round(max(maxs), 2) if maxs else None,
            )
        )

    return MarketHistoryResponse(
        commodity=commodity,
        market=market,
        is_sample=is_sample,
        is_live=is_live,
        source=source,
        points=points,
        updated_at=max(by_date) if by_date else None,
    )


def overview(db: Session, limit: int = 8) -> list[DashboardMarketItem]:
    """Latest stored price per commodity for the dashboard (no network call)."""
    since = _days_ago(30)
    rows = (
        db.query(MarketPrice)
        .filter(MarketPrice.price_date >= since)
        .order_by(MarketPrice.commodity.asc(), MarketPrice.price_date.desc())
        .all()
    )

    seen: set[str] = set()
    latest: list[MarketPrice] = []
    for row in rows:
        key = row.commodity.lower()
        if key in seen:
            continue
        seen.add(key)
        latest.append(row)

    items: list[DashboardMarketItem] = []
    for row in latest[: max(1, limit)]:
        # Change percent for this commodity across the 30-day window.
        group = [r for r in rows if r.commodity.lower() == row.commodity.lower()]
        summary = _summarize(group)
        items.append(
            DashboardMarketItem(
                commodity=row.commodity,
                modal_price=row.modal_price,
                unit=row.unit,
                market=row.market,
                change_percent=summary.change_percent,
                is_sample=row.is_sample,
                price_date=row.price_date,
            )
        )
    return items


def market_report(
    db: Session,
    commodity: Optional[str] = None,
    state: Optional[str] = None,
    days: int = 30,
) -> dict[str, Any]:
    """Data for `GET /api/reports/market` (trends + comparison)."""
    if commodity:
        rows, source, is_sample, is_live, _ = _load_rows(
            db, commodity=commodity, state=state, days=days
        )
        compare = get_compare(db, commodity=commodity, state=state, days=days)
        return {
            "commodity": commodity,
            "state": state,
            "source": source,
            "is_sample": is_sample,
            "is_live": is_live,
            "summary": _summarize(rows),
            "markets": compare.markets,
            "best_market": compare.best_market,
            "prices": [_price_out(r) for r in rows],
            "updated_at": _updated_at(rows),
        }

    rows, source, is_sample, is_live, _ = _load_rows(
        db, state=state, days=days
    )
    # Keep only the newest row per commodity for a compact overview.
    latest: dict[str, MarketPrice] = {}
    for row in sorted(rows, key=lambda r: r.price_date, reverse=True):
        latest.setdefault(row.commodity.lower(), row)
    picked = sorted(latest.values(), key=lambda r: r.commodity)[:20]
    return {
        "commodity": None,
        "state": state,
        "source": source,
        "is_sample": is_sample,
        "is_live": is_live,
        "summary": _summarize(rows),
        "markets": [],
        "best_market": None,
        "prices": [_price_out(r) for r in picked],
        "updated_at": _updated_at(rows),
    }

"""Dashboard, report and notification endpoints (contract §10 and §13).

`GET /api/reports/export` produces real file downloads (CSV via the `csv`
module, PDF via reportlab). Every report degrades gracefully when a subsystem
has no data.
"""
from __future__ import annotations

from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response, StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_db, resolve_farm_id
from app.models import Farm, Notification
from app.schemas.report import (
    CropHealthReportOut,
    DashboardResponse,
    DiseaseReportOut,
    FarmReportOut,
    FertilizerReportOut,
    FinanceReportOut,
    IrrigationReportOut,
    MarketReportOut,
    NotificationOut,
)
from app.services import report_service
from app.utils.errors import bad_request, not_found

router = APIRouter()


# --- Dashboard -------------------------------------------------------------
@router.get("/reports/dashboard", response_model=DashboardResponse, tags=["dashboard"])
def dashboard(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    db: Session = Depends(get_db),
) -> DashboardResponse:
    """Single-call dashboard payload: farm + totals, current weather (or a
    null weather block with `weather_is_live: false`), rainfall forecast sum,
    latest soil moisture with its source, crop health counts, recent scans,
    market overview, today's tasks and unread notifications."""
    resolved = resolve_farm_id(db, farm_id)
    farm = db.get(Farm, resolved)
    return report_service.dashboard(db, farm)


# --- Reports ---------------------------------------------------------------
@router.get("/reports/farm", response_model=FarmReportOut, tags=["reports"])
def farm_report(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    db: Session = Depends(get_db),
) -> FarmReportOut:
    """Farm performance: crops, status counts, monthly expenses/income,
    totals, harvest count and the latest soil record."""
    resolved = resolve_farm_id(db, farm_id)
    farm = db.get(Farm, resolved)
    return report_service.farm_report(db, farm)


@router.get("/reports/finance", response_model=FinanceReportOut, tags=["reports"])
def finance_report(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    from_: Optional[date] = Query(None, alias="from", description="Start date"),
    to: Optional[date] = Query(None, description="End date"),
    db: Session = Depends(get_db),
) -> FinanceReportOut:
    """Finance report: full summary plus the 20 most recent expenses and
    sales within the optional date range."""
    resolved = resolve_farm_id(db, farm_id)
    return report_service.finance_report(db, resolved, from_, to)


@router.get("/reports/crop-health", response_model=CropHealthReportOut, tags=["reports"])
def crop_health_report(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    db: Session = Depends(get_db),
) -> CropHealthReportOut:
    """Per-crop health status with scan counts and the latest scan."""
    resolved = resolve_farm_id(db, farm_id)
    farm = db.get(Farm, resolved)
    return report_service.crop_health_report(db, farm)


@router.get("/reports/disease", response_model=DiseaseReportOut, tags=["reports"])
def disease_report(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    limit: int = Query(50, ge=1, le=200, description="Max scans to return"),
    db: Session = Depends(get_db),
) -> DiseaseReportOut:
    """Disease detection history with healthy/unhealthy counts."""
    resolved = resolve_farm_id(db, farm_id)
    return report_service.disease_report(db, resolved, limit=limit)


@router.get("/reports/irrigation", response_model=IrrigationReportOut, tags=["reports"])
def irrigation_report(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    db: Session = Depends(get_db),
) -> IrrigationReportOut:
    """Irrigation history with recommendation counts, total estimated water
    and the last irrigation date."""
    resolved = resolve_farm_id(db, farm_id)
    return report_service.irrigation_report(db, resolved)


@router.get("/reports/fertilizer", response_model=FertilizerReportOut, tags=["reports"])
def fertilizer_report(
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    db: Session = Depends(get_db),
) -> FertilizerReportOut:
    """Fertilizer plans for the farm with the crops they cover."""
    resolved = resolve_farm_id(db, farm_id)
    return report_service.fertilizer_report(db, resolved)


@router.get("/reports/market", response_model=MarketReportOut, tags=["reports"])
def market_report(
    commodity: Optional[str] = Query(None, description="Commodity filter"),
    state: Optional[str] = Query(None, description="State filter"),
    days: int = Query(30, ge=1, le=365, description="Window in days"),
    db: Session = Depends(get_db),
) -> MarketReportOut:
    """Market trend report with summary, per-market comparison and the
    honesty labels `source`, `is_sample`, `is_live`."""
    return report_service.market_report(
        db, commodity=commodity, state=state, days=days
    )


# --- Export ----------------------------------------------------------------
@router.get("/reports/export", tags=["reports"])
def export_report(
    report: str = Query(
        ..., description="One of: finance, farm, disease, irrigation, market"
    ),
    farm_id: Optional[int] = Query(None, description="Omitted → default farm"),
    format: Literal["csv", "pdf"] = Query("csv", description="File format"),
    from_: Optional[date] = Query(None, alias="from", description="Start date"),
    to: Optional[date] = Query(None, description="End date"),
    db: Session = Depends(get_db),
) -> Response:
    """Download a report as a real file: `text/csv` (streamed) or
    `application/pdf`, always with `Content-Disposition: attachment`."""
    if report not in report_service.EXPORT_REPORTS:
        raise bad_request(
            f"Unknown report '{report}'. Valid reports: "
            + ", ".join(report_service.EXPORT_REPORTS)
        )

    if report == "market":
        farm = None
        if farm_id is not None:
            farm = db.get(Farm, farm_id)
            if farm is None:
                raise not_found("Farm")
    else:
        resolved = resolve_farm_id(db, farm_id)
        farm = db.get(Farm, resolved)

    content = report_service.build_export(report, db, farm, from_, to)
    filename = report_service.export_filename(report, format)
    disposition = f'attachment; filename="{filename}"'

    if format == "csv":
        text = report_service.render_csv(content)

        def iter_lines():
            for line in text.splitlines():
                yield line + "\r\n"

        return StreamingResponse(
            iter_lines(),
            media_type="text/csv",
            headers={"Content-Disposition": disposition},
        )

    pdf_bytes = report_service.render_pdf(content)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": disposition},
    )


# --- Notifications ---------------------------------------------------------
@router.get("/notifications", response_model=list[NotificationOut], tags=["notifications"])
def list_notifications(
    unread_only: bool = Query(False, description="Return only unread items"),
    limit: int = Query(50, ge=1, le=200, description="Max rows to return"),
    db: Session = Depends(get_db),
) -> list[NotificationOut]:
    """List notifications newest first (optionally unread only)."""
    query = db.query(Notification)
    if unread_only:
        query = query.filter(Notification.is_read == False)  # noqa: E712
    rows = query.order_by(Notification.created_at.desc()).limit(limit).all()
    return [NotificationOut.model_validate(r) for r in rows]


@router.post("/notifications/{notification_id}/read", tags=["notifications"])
def mark_notification_read(
    notification_id: int, db: Session = Depends(get_db)
) -> dict:
    """Mark a single notification as read."""
    row = db.get(Notification, notification_id)
    if row is None:
        raise not_found("Notification")
    row.is_read = True
    db.commit()
    return {"ok": True}


@router.post("/notifications/read-all", tags=["notifications"])
def mark_all_notifications_read(db: Session = Depends(get_db)) -> dict:
    """Mark every notification as read."""
    db.query(Notification).update(
        {Notification.is_read: True}, synchronize_session=False
    )
    db.commit()
    return {"ok": True}

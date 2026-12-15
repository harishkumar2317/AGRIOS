"""Report + dashboard assembly and file export builders.

Every subsystem is treated as optional: when weather, soil, market or scans
have no data the dashboard returns empty/zero states with the correct honesty
flags instead of raising.
"""
from __future__ import annotations

import csv
import datetime as dt
import io
import logging
from collections import defaultdict
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models import (
    Crop,
    CropCycle,
    DailyActionPlan,
    DiseaseScan,
    Expense,
    Farm,
    FertilizerPlan,
    HarvestRecord,
    IrrigationLog,
    Notification,
    SalesRecord,
    SoilRecord,
)
from app.schemas.farm import (
    CropOut,
    MonthAmount,
    SoilRecordOut,
    crop_to_out,
    farm_to_out,
    soil_to_out,
)
from app.schemas.finance import FinanceSummaryOut, HarvestOut  # noqa: F401
from app.schemas.report import (
    CropHealthEntry,
    CropHealthReportOut,
    CropHistoryOut,
    CropCycleOut,
    CropHealthSummary,
    DashboardResponse,
    DashboardTotals,
    DiseaseReportOut,
    DiseaseScanOut,
    FertilizerPlanOut,
    FertilizerReportOut,
    FinanceReportOut,
    FarmReportOut,
    IrrigationLogOut,
    IrrigationReportOut,
    MarketReportOut,
    NotificationOut,
    SoilMoistureInfo,
    TaskOut,
)
from app.services import finance_service, market_service, weather_service
from app.utils.errors import bad_request

log = logging.getLogger("agrios.reports")

EXPORT_REPORTS = ("finance", "farm", "disease", "irrigation", "market")
PRIORITY_RANK = {"urgent": 0, "high": 1, "medium": 2, "low": 3}


def _now() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc).replace(tzinfo=None)


# --- Serializers -----------------------------------------------------------
def _scan_out(scan: DiseaseScan) -> DiseaseScanOut:
    return DiseaseScanOut(
        id=scan.id,
        farm_id=scan.farm_id,
        crop_id=scan.crop_id,
        filename=scan.filename,
        model_status=scan.model_status,
        model_name=scan.model_name,
        prediction=scan.prediction,
        prediction_key=scan.prediction_key,
        confidence=scan.confidence,
        is_healthy=scan.is_healthy,
        crop_name_detected=scan.crop_name_detected,
        symptoms=scan.symptoms,
        causes=scan.causes,
        recommendations=scan.recommendations,
        warning=scan.warning,
        payload=scan.payload or {},
        created_at=scan.created_at,
    )


def _task_out(task: DailyActionPlan) -> TaskOut:
    return TaskOut.model_validate(task)


def _month_totals(rows: list[Any], date_attr: str, amount_attr: str) -> list[MonthAmount]:
    totals: dict[str, float] = defaultdict(float)
    for row in rows:
        day: dt.date = getattr(row, date_attr)
        key = f"{day.year:04d}-{day.month:02d}"
        totals[key] += float(getattr(row, amount_attr) or 0)
    return [
        MonthAmount(month=key, amount=round(totals[key], 2))
        for key in sorted(totals)
    ]


def _health_summary(crops: list[Crop]) -> CropHealthSummary:
    counts = {"good": 0, "attention": 0, "critical": 0, "unknown": 0}
    for crop in crops:
        key = crop.health_status if crop.health_status in counts else "unknown"
        counts[key] += 1
    return CropHealthSummary(**counts)


# --- Dashboard -------------------------------------------------------------
def dashboard(db: Session, farm: Farm) -> DashboardResponse:
    """Assemble `GET /api/reports/dashboard` (contract §10)."""
    farm_out = farm_to_out(db, farm)

    # Weather — optional subsystem, degrade to null + honest flag.
    weather = None
    weather_is_live = False
    try:
        weather = weather_service.get_current(db, farm)
        weather_is_live = weather.is_live
    except Exception as exc:
        log.info("Dashboard weather unavailable for farm %s: %s", farm.id, exc)

    rainfall_forecast_mm = 0.0
    try:
        forecast = weather_service.get_forecast(db, farm, days=7)
        rainfall_forecast_mm = forecast.total_precipitation_mm
    except Exception as exc:
        log.info("Dashboard forecast unavailable for farm %s: %s", farm.id, exc)

    # Soil moisture — latest record with its honest source label.
    soil_record = (
        db.query(SoilRecord)
        .filter(SoilRecord.farm_id == farm.id)
        .order_by(SoilRecord.recorded_on.desc())
        .limit(1)
        .first()
    )
    soil_moisture = SoilMoistureInfo(
        percent=soil_record.moisture_percent if soil_record else None,
        source=soil_record.moisture_source if soil_record else "unavailable",
        recorded_on=soil_record.recorded_on if soil_record else None,
        soil_type=farm.soil_type,
    )

    # Crop health summary.
    crops = db.query(Crop).filter(Crop.farm_id == farm.id).all()
    health_summary = _health_summary(crops)

    # Recent disease scans.
    scans = (
        db.query(DiseaseScan)
        .filter(DiseaseScan.farm_id == farm.id)
        .order_by(DiseaseScan.created_at.desc())
        .limit(10)
        .all()
    )

    # Market overview — served from stored rows, never fabricated.
    try:
        market_overview = market_service.overview(db, limit=8)
    except Exception as exc:  # pragma: no cover - defensive
        log.warning("Dashboard market overview failed: %s", exc)
        market_overview = []
    market_is_sample = not market_overview or all(
        item.is_sample for item in market_overview
    )

    # Today's planned activities.
    today = dt.date.today()
    tasks = (
        db.query(DailyActionPlan)
        .filter(
            DailyActionPlan.farm_id == farm.id,
            DailyActionPlan.task_date == today,
        )
        .limit(50)
        .all()
    )
    tasks.sort(
        key=lambda t: (
            PRIORITY_RANK.get(t.priority, 9),
            t.due_date or t.task_date,
            t.id,
        )
    )
    today_activities = [_task_out(t) for t in tasks[:20]]

    # Notifications (farm-specific + global).
    notifications = (
        db.query(Notification)
        .filter(
            (Notification.farm_id == farm.id) | (Notification.farm_id.is_(None))
        )
        .order_by(Notification.created_at.desc())
        .limit(10)
        .all()
    )

    totals = DashboardTotals(
        farm_area_acres=farm_out.area_acres,
        active_crops=farm_out.active_crop_count,
        total_expenses=farm_out.total_expenses,
        total_income=farm_out.total_income,
        net_profit=farm_out.net_profit,
        currency="INR",
    )

    return DashboardResponse(
        farm=farm_out,
        totals=totals,
        weather=weather,
        rainfall_forecast_mm=rainfall_forecast_mm,
        soil_moisture=soil_moisture,
        crop_health_summary=health_summary,
        recent_scans=[_scan_out(s) for s in scans],
        market_overview=market_overview,
        today_activities=today_activities,
        notifications=[NotificationOut.model_validate(n) for n in notifications],
        weather_is_live=weather_is_live,
        market_is_sample=market_is_sample,
        generated_at=_now(),
    )


# --- Reports ---------------------------------------------------------------
def farm_report(db: Session, farm: Farm) -> FarmReportOut:
    """`GET /api/reports/farm` — farm performance overview."""
    farm_out = farm_to_out(db, farm)
    crops = (
        db.query(Crop)
        .filter(Crop.farm_id == farm.id)
        .order_by(Crop.id.desc())
        .all()
    )
    expenses = db.query(Expense).filter(Expense.farm_id == farm.id).all()
    sales = db.query(SalesRecord).filter(SalesRecord.farm_id == farm.id).all()
    harvest_count = (
        db.query(HarvestRecord)
        .filter(HarvestRecord.farm_id == farm.id)
        .count()
    )
    latest_soil = (
        db.query(SoilRecord)
        .filter(SoilRecord.farm_id == farm.id)
        .order_by(SoilRecord.recorded_on.desc())
        .limit(1)
        .first()
    )

    status_counts: dict[str, int] = defaultdict(int)
    for crop in crops:
        status_counts[crop.status] += 1

    return FarmReportOut(
        farm=farm_out,
        crops=[crop_to_out(c, farm.name) for c in crops],
        crop_status_counts=dict(status_counts),
        expenses_by_month=_month_totals(expenses, "expense_date", "amount"),
        income_by_month=_month_totals(sales, "sale_date", "total_amount"),
        total_expenses=farm_out.total_expenses,
        total_income=farm_out.total_income,
        net_profit=farm_out.net_profit,
        harvest_count=harvest_count,
        latest_soil=soil_to_out(latest_soil) if latest_soil else None,
    )


def finance_report(
    db: Session,
    farm_id: int,
    from_: Optional[dt.date] = None,
    to: Optional[dt.date] = None,
) -> FinanceReportOut:
    """`GET /api/reports/finance` — summary plus recent money movements."""
    summary = finance_service.summary(db, farm_id, from_, to)
    recent_expenses = finance_service.list_expenses(db, farm_id, from_=from_, to=to)
    recent_income = finance_service.list_income(db, farm_id, from_=from_, to=to)
    return FinanceReportOut(
        summary=summary,
        recent_expenses=recent_expenses[:20],
        recent_income=recent_income[:20],
    )


def crop_health_report(db: Session, farm: Farm) -> CropHealthReportOut:
    """`GET /api/reports/crop-health` — per-crop health with latest scans."""
    crops = (
        db.query(Crop)
        .filter(Crop.farm_id == farm.id)
        .order_by(Crop.id.desc())
        .all()
    )
    scans = (
        db.query(DiseaseScan)
        .filter(DiseaseScan.farm_id == farm.id)
        .order_by(DiseaseScan.created_at.desc())
        .all()
    )
    scans_by_crop: dict[int, list[DiseaseScan]] = defaultdict(list)
    for scan in scans:
        if scan.crop_id is not None:
            scans_by_crop[scan.crop_id].append(scan)

    entries: list[CropHealthEntry] = []
    for crop in crops:
        crop_scans = scans_by_crop.get(crop.id, [])
        entries.append(
            CropHealthEntry(
                crop=crop_to_out(crop, farm.name),
                scan_count=len(crop_scans),
                last_scan=_scan_out(crop_scans[0]) if crop_scans else None,
            )
        )

    return CropHealthReportOut(
        crop_count=len(crops),
        health_summary=_health_summary(crops),
        crops=entries,
        recent_scans=[_scan_out(s) for s in scans[:10]],
    )


def disease_report(db: Session, farm_id: int, limit: int = 50) -> DiseaseReportOut:
    """`GET /api/reports/disease` — detection history and health ratios."""
    limit = max(1, min(limit, 200))
    scans = (
        db.query(DiseaseScan)
        .filter(DiseaseScan.farm_id == farm_id)
        .order_by(DiseaseScan.created_at.desc())
        .limit(limit)
        .all()
    )
    healthy = sum(1 for s in scans if s.is_healthy is True)
    unhealthy = sum(1 for s in scans if s.is_healthy is False)
    return DiseaseReportOut(
        count=len(scans),
        healthy_count=healthy,
        unhealthy_count=unhealthy,
        scans=[_scan_out(s) for s in scans],
    )


def irrigation_report(db: Session, farm_id: int) -> IrrigationReportOut:
    """`GET /api/reports/irrigation` — history plus water statistics."""
    logs = (
        db.query(IrrigationLog)
        .filter(IrrigationLog.farm_id == farm_id)
        .order_by(IrrigationLog.created_at.desc())
        .limit(200)
        .all()
    )
    by_recommendation: dict[str, int] = defaultdict(int)
    total_water = 0.0
    last_date: Optional[dt.date] = None
    for log_row in logs:
        by_recommendation[log_row.recommendation] += 1
        total_water += float(log_row.water_requirement_liters or 0)
        moment = log_row.performed_at or log_row.created_at
        day = moment.date() if isinstance(moment, dt.datetime) else None
        if day is not None and (last_date is None or day > last_date):
            last_date = day

    return IrrigationReportOut(
        count=len(logs),
        total_water_liters=round(total_water, 1),
        by_recommendation=dict(by_recommendation),
        last_irrigation_date=last_date,
        logs=[IrrigationLogOut.model_validate(r) for r in logs],
    )


def fertilizer_report(db: Session, farm_id: int) -> FertilizerReportOut:
    """`GET /api/reports/fertilizer` — planned fertilizer usage."""
    plans = (
        db.query(FertilizerPlan)
        .filter(FertilizerPlan.farm_id == farm_id)
        .order_by(FertilizerPlan.created_at.desc())
        .limit(200)
        .all()
    )
    crops_covered = sorted({p.crop_name for p in plans})
    return FertilizerReportOut(
        count=len(plans),
        crops_covered=crops_covered,
        plans=[FertilizerPlanOut.model_validate(p) for p in plans],
    )


def market_report(
    db: Session,
    commodity: Optional[str] = None,
    state: Optional[str] = None,
    days: int = 30,
) -> MarketReportOut:
    """`GET /api/reports/market` — market trends with honesty labels."""
    data = market_service.market_report(db, commodity=commodity, state=state, days=days)
    return MarketReportOut(**data)


# --- Crop history (used by the farms router) --------------------------------
def crop_history(db: Session, crop: Crop) -> CropHistoryOut:
    """`GET /api/crops/{id}/history` (contract §3)."""
    farm = db.get(Farm, crop.farm_id)
    farm_name = farm.name if farm else ""

    cycles = (
        db.query(CropCycle)
        .filter(CropCycle.crop_id == crop.id)
        .order_by(CropCycle.cycle_number)
        .all()
    )
    scans = (
        db.query(DiseaseScan)
        .filter(DiseaseScan.crop_id == crop.id)
        .order_by(DiseaseScan.created_at.desc())
        .all()
    )
    irrigations = (
        db.query(IrrigationLog)
        .filter(IrrigationLog.crop_id == crop.id)
        .order_by(IrrigationLog.created_at.desc())
        .all()
    )
    plans = (
        db.query(FertilizerPlan)
        .filter(FertilizerPlan.crop_id == crop.id)
        .order_by(FertilizerPlan.created_at.desc())
        .all()
    )
    harvests = (
        db.query(HarvestRecord)
        .filter(HarvestRecord.crop_id == crop.id)
        .order_by(HarvestRecord.harvest_date.desc())
        .all()
    )
    tasks = (
        db.query(DailyActionPlan)
        .filter(DailyActionPlan.crop_id == crop.id)
        .order_by(DailyActionPlan.task_date.desc())
        .all()
    )

    return CropHistoryOut(
        crop=crop_to_out(crop, farm_name),
        cycles=[CropCycleOut.model_validate(c) for c in cycles],
        scans=[_scan_out(s) for s in scans],
        irrigations=[IrrigationLogOut.model_validate(i) for i in irrigations],
        fertilizer_plans=[FertilizerPlanOut.model_validate(p) for p in plans],
        harvests=[HarvestOut.model_validate(h) for h in harvests],
        tasks=[_task_out(t) for t in tasks],
    )


# --- Export ----------------------------------------------------------------
def _clip(value: Any, limit: int = 70) -> str:
    text = "" if value is None else str(value)
    return text if len(text) <= limit else text[: limit - 1] + "…"


def build_export(
    report: str,
    db: Session,
    farm: Optional[Farm],
    from_: Optional[dt.date] = None,
    to: Optional[dt.date] = None,
) -> dict[str, Any]:
    """Build tabular content shared by the CSV and PDF exporters."""
    if report not in EXPORT_REPORTS:
        raise bad_request(
            f"Unknown report '{report}'. Valid reports: " + ", ".join(EXPORT_REPORTS)
        )

    farm_label = f"{farm.name} (id {farm.id})" if farm else "All farms"
    meta = [f"Farm: {farm_label}"]
    if report == "finance":
        meta.append(
            f"Range: {from_ or 'earliest'} to {to or 'today'}"
        )

    if report == "finance":
        farm_id = farm.id if farm else None
        if farm_id is None:
            raise bad_request("A valid farm_id is required for the finance report.")
        summary = finance_service.summary(db, farm_id, from_, to)
        expenses = finance_service.list_expenses(db, farm_id, from_=from_, to=to)
        sales = finance_service.list_income(db, farm_id, from_=from_, to=to)
        headers = ["Type", "Date", "Category / Commodity", "Details", "Amount (INR)"]
        rows: list[list[str]] = []
        for e in expenses:
            rows.append(
                [
                    "expense",
                    str(e.expense_date),
                    e.category,
                    e.description or "",
                    f"{e.amount:.2f}",
                ]
            )
        for s in sales:
            detail = f"{s.quantity:g} {s.unit} @ {s.price_per_unit:g}"
            if s.market:
                detail += f" ({s.market})"
            rows.append(
                [
                    "income",
                    str(s.sale_date),
                    s.commodity,
                    detail,
                    f"{s.total_amount:.2f}",
                ]
            )
        rows.sort(key=lambda r: r[1], reverse=True)
        summary_lines = [
            f"Total expenses: INR {summary.total_expenses:.2f} "
            f"({summary.expense_count} records)",
            f"Total income: INR {summary.total_income:.2f} "
            f"({summary.income_count} records)",
            f"Net profit: INR {summary.net_profit:.2f}",
        ]
        title = "Finance report"

    elif report == "farm":
        if farm is None:
            raise bad_request("A valid farm_id is required for the farm report.")
        report_data = farm_report(db, farm)
        meta.append(f"Location: {farm.location or 'n/a'}")
        meta.append(f"Area: {farm.area_acres} acres")
        headers = [
            "Crop",
            "Variety",
            "Planting date",
            "Expected harvest",
            "Stage",
            "Health",
            "Status",
            "Area (acres)",
        ]
        rows = [
            [
                c.name,
                c.variety or "",
                str(c.planting_date or ""),
                str(c.expected_harvest_date or ""),
                c.growth_stage,
                c.health_status,
                c.status,
                f"{c.area_acres:g}",
            ]
            for c in report_data.crops
        ]
        summary_lines = [
            f"Crops: {len(report_data.crops)} "
            f"(status counts: {report_data.crop_status_counts})",
            f"Total expenses: INR {report_data.total_expenses:.2f}",
            f"Total income: INR {report_data.total_income:.2f}",
            f"Net profit: INR {report_data.net_profit:.2f}",
            f"Harvest records: {report_data.harvest_count}",
        ]
        title = "Farm performance report"

    elif report == "disease":
        if farm is None:
            raise bad_request("A valid farm_id is required for the disease report.")
        report_data = disease_report(db, farm.id, limit=200)
        headers = [
            "Date",
            "Crop",
            "Prediction",
            "Confidence",
            "Healthy",
            "Model status",
        ]
        rows = []
        for scan in report_data.scans:
            crop_name = ""
            if scan.crop_id is not None:
                crop = db.get(Crop, scan.crop_id)
                crop_name = crop.name if crop else ""
            crop_name = crop_name or scan.crop_name_detected or ""
            rows.append(
                [
                    scan.created_at.strftime("%Y-%m-%d"),
                    crop_name,
                    scan.prediction or "no prediction",
                    f"{scan.confidence:.3f}" if scan.confidence is not None else "",
                    {True: "yes", False: "no", None: ""}[scan.is_healthy],
                    scan.model_status,
                ]
            )
        summary_lines = [
            f"Scans: {report_data.count}",
            f"Healthy: {report_data.healthy_count}",
            f"Unhealthy: {report_data.unhealthy_count}",
        ]
        title = "Disease detection report"

    elif report == "irrigation":
        if farm is None:
            raise bad_request("A valid farm_id is required for the irrigation report.")
        report_data = irrigation_report(db, farm.id)
        headers = [
            "Date",
            "Crop",
            "Recommendation",
            "Status",
            "Water (L)",
            "Moisture %",
            "Moisture source",
            "Reason",
        ]
        rows = []
        for entry in report_data.logs:
            crop_name = ""
            if entry.crop_id is not None:
                crop = db.get(Crop, entry.crop_id)
                crop_name = crop.name if crop else ""
            moment = entry.performed_at or entry.created_at
            rows.append(
                [
                    moment.strftime("%Y-%m-%d") if moment else "",
                    crop_name,
                    entry.recommendation,
                    entry.status,
                    f"{entry.water_requirement_liters:g}"
                    if entry.water_requirement_liters is not None
                    else "",
                    f"{entry.soil_moisture_percent:g}"
                    if entry.soil_moisture_percent is not None
                    else "",
                    entry.soil_moisture_source,
                    entry.reason or "",
                ]
            )
        summary_lines = [
            f"Irrigation records: {report_data.count}",
            f"By recommendation: {report_data.by_recommendation}",
            f"Total water (estimated): {report_data.total_water_liters:g} L",
            f"Last irrigation: {report_data.last_irrigation_date or 'n/a'}",
        ]
        title = "Irrigation report"

    else:  # market
        data = market_service.market_report(
            db,
            commodity=None,
            state=None,
            days=30,
        )
        headers = [
            "Date",
            "Commodity",
            "Market",
            "District",
            "Min",
            "Max",
            "Modal",
            "Unit",
        ]
        rows = [
            [
                str(p.price_date),
                p.commodity,
                p.market or "",
                p.district or "",
                f"{p.min_price:g}" if p.min_price is not None else "",
                f"{p.max_price:g}" if p.max_price is not None else "",
                f"{p.modal_price:g}" if p.modal_price is not None else "",
                p.unit,
            ]
            for p in data["prices"]
        ]
        summary = data["summary"]
        summary_lines = [
            f"Rows: {summary.count}",
            f"Min: {summary.min}  Max: {summary.max}  Modal avg: {summary.modal_avg}",
            f"Change: {summary.change_percent}%",
            f"Source: {data['source']} (sample={data['is_sample']}, live={data['is_live']})",
        ]
        title = "Market price report"

    return {
        "title": title,
        "meta": meta,
        "headers": headers,
        "rows": rows,
        "summary": summary_lines,
        "generated_at": _now().isoformat(timespec="seconds"),
    }


def render_csv(content: dict[str, Any]) -> str:
    """Render export content as CSV text (RFC 4180 via the csv module)."""
    buffer = io.StringIO()
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow([content["title"]])
    for line in content["meta"]:
        writer.writerow([line])
    writer.writerow([])
    writer.writerow(content["headers"])
    writer.writerows(content["rows"])
    writer.writerow([])
    for line in content["summary"]:
        writer.writerow([line])
    writer.writerow([f"Generated at: {content['generated_at']}"])
    return buffer.getvalue()


def render_pdf(content: dict[str, Any]) -> bytes:
    """Render export content as a PDF via reportlab."""
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=15 * mm,
        bottomMargin=15 * mm,
        title=f"AgriOS - {content['title']}",
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Title"],
        alignment=TA_LEFT,
        fontSize=16,
        spaceAfter=6,
    )
    meta_style = ParagraphStyle(
        "ReportMeta",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#444444"),
        spaceAfter=2,
    )
    cell_style = ParagraphStyle(
        "ReportCell",
        parent=styles["Normal"],
        fontSize=8,
        leading=10,
    )

    story: list[Any] = [Paragraph(content["title"], title_style)]
    for line in content["meta"]:
        story.append(Paragraph(_clip(line, 160), meta_style))
    story.append(Paragraph(f"Generated at: {content['generated_at']}", meta_style))
    story.append(Spacer(1, 6 * mm))

    table_data = [
        [Paragraph(f"<b>{_clip(h, 40)}</b>", cell_style) for h in content["headers"]]
    ]
    for row in content["rows"]:
        table_data.append([Paragraph(_clip(v, 70), cell_style) for v in row])
    if len(table_data) == 1:
        table_data.append(["No data for this report"] + [""] * (len(content["headers"]) - 1))

    table = Table(table_data, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#2e7d32")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#bbbbbb")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f4f7f4")]),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    story.append(table)
    story.append(Spacer(1, 6 * mm))
    for line in content["summary"]:
        story.append(Paragraph(_clip(line, 200), meta_style))

    doc.build(story)
    return buffer.getvalue()


def export_filename(report: str, fmt: str) -> str:
    return f"agrios_{report}_report.{fmt}"

"""Daily action planner / task endpoints.

Tasks are stored in `daily_action_plans`. The /generate endpoint creates
rule-based tasks from real farm data (weather, crops, soil, scans) — no fake
external data.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.entities import Crop, DailyActionPlan, DiseaseScan, Farm, SoilRecord
from app.services.weather_service import get_forecast

router = APIRouter(prefix='/tasks')


def _task_out(r: DailyActionPlan) -> dict:
    return {
        "id": r.id,
        "farm_id": r.farm_id,
        "crop_id": r.crop_id,
        "task_date": r.task_date,
        "due_date": r.due_date,
        "title": r.title,
        "category": r.category,
        "priority": r.priority,
        "status": r.status,
        "details": r.details,
        "source": r.source,
        "completed_at": r.completed_at,
        "created_at": r.created_at,
        "updated_at": r.updated_at,
    }


@router.get("")
def list_tasks(
    farm_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    date_from: Optional[date] = Query(default=None),
    date_to: Optional[date] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[dict]:
    q = db.query(DailyActionPlan).order_by(desc(DailyActionPlan.task_date), desc(DailyActionPlan.id))
    if farm_id is not None:
        q = q.filter(DailyActionPlan.farm_id == farm_id)
    if status:
        q = q.filter(DailyActionPlan.status == status)
    if category:
        q = q.filter(DailyActionPlan.category == category)
    if date_from:
        q = q.filter(DailyActionPlan.task_date >= date_from)
    if date_to:
        q = q.filter(DailyActionPlan.task_date <= date_to)
    return [_task_out(r) for r in q.limit(limit).all()]


@router.post("")
def create_task(body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    title = (body.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="title is required")
    farm_id = body.get("farm_id")
    if farm_id is not None and not db.query(Farm).filter(Farm.id == farm_id).first():
        raise HTTPException(status_code=404, detail="Farm not found")
    crop_id = body.get("crop_id")
    if crop_id is not None and not db.query(Crop).filter(Crop.id == crop_id).first():
        raise HTTPException(status_code=404, detail="Crop not found")
    row = DailyActionPlan(
        farm_id=farm_id,
        crop_id=crop_id,
        task_date=body.get("task_date") or date.today(),
        due_date=body.get("due_date"),
        title=title,
        category=body.get("category") or "general",
        priority=body.get("priority") or "medium",
        status=body.get("status") or "pending",
        details=body.get("details"),
        source="manual",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _task_out(row)


@router.post("/generate")
def generate(body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    farm_id = body.get("farm_id")
    target_date = body.get("date") or body.get("task_date")
    if isinstance(target_date, str):
        target_date = date.fromisoformat(target_date)
    if target_date is None:
        target_date = date.today()

    farm = None
    if farm_id is not None:
        farm = db.query(Farm).filter(Farm.id == farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found")
    else:
        farm = db.query(Farm).filter(Farm.is_default == True).first() or db.query(Farm).first()  # noqa: E712
    if not farm:
        raise HTTPException(status_code=404, detail="No farm found")

    # Avoid duplicating a generated plan for same farm+date.
    existing = (
        db.query(DailyActionPlan)
        .filter(DailyActionPlan.farm_id == farm.id, DailyActionPlan.task_date == target_date)
        .count()
    )
    if existing > 0:
        rows = (
            db.query(DailyActionPlan)
            .filter(DailyActionPlan.farm_id == farm.id, DailyActionPlan.task_date == target_date)
            .order_by(DailyActionPlan.id.desc())
            .all()
        )
        return {"generated": 0, "message": "Plan already exists for this date.", "source": "rule_engine", "tasks": [_task_out(r) for r in rows]}

    tasks: list[DailyActionPlan] = []
    sources = []

    # Weather-driven tasks
    try:
        fc = get_forecast(db, farm, days=3)
        days = fc.get("days") or []
        today = days[0] if days else {}
        rain_prob = today.get("precipitation_probability_max")
        precip = today.get("precipitation_sum_mm")
        sources.append(f"Weather forecast ({fc.get('source','Open-Meteo')})")
        if rain_prob is not None and float(rain_prob) >= 60:
            tasks.append(DailyActionPlan(
                farm_id=farm.id, task_date=target_date, due_date=target_date,
                title="Rain likely — postpone irrigation and fertilizer spraying",
                category="weather", priority="high", status="pending",
                details=f"Forecast rain probability is {rain_prob}% with {precip or 0} mm expected. Avoid irrigation and foliar sprays to prevent runoff.",
                source="Open-Meteo forecast",
            ))
        elif precip is not None and float(precip) >= 10:
            tasks.append(DailyActionPlan(
                farm_id=farm.id, task_date=target_date, due_date=target_date,
                title="Heavy rain expected — check field drainage",
                category="weather", priority="high", status="pending",
                details=f"Forecast precipitation {precip} mm. Ensure drainage channels are clear to prevent waterlogging.",
                source="Open-Meteo forecast",
            ))
        else:
            tasks.append(DailyActionPlan(
                farm_id=farm.id, task_date=target_date, due_date=target_date,
                title="Check weather before field operations",
                category="weather", priority="low", status="pending",
                details="No heavy rain signal today. Confirm local conditions before spraying or irrigation.",
                source="Open-Meteo forecast",
            ))
    except Exception:
        tasks.append(DailyActionPlan(
            farm_id=farm.id, task_date=target_date, due_date=target_date,
            title="Review weather conditions manually",
            category="weather", priority="medium", status="pending",
            details="Live weather could not be fetched. Check local forecast before irrigation or spraying.",
            source="weather unavailable",
        ))

    # Crop-driven tasks
    crops = db.query(Crop).filter(Crop.farm_id == farm.id).all()
    for crop in crops:
        stage = (crop.growth_stage or "").lower()
        name = crop.name
        if stage in {"flowering", "fruiting"}:
            tasks.append(DailyActionPlan(
                farm_id=farm.id, crop_id=crop.id, task_date=target_date, due_date=target_date,
                title=f"Inspect {name} for pests and disease ({stage} stage)",
                category="scouting", priority="high", status="pending",
                details=f"{name} is in {stage} stage — scout for pests, flower/fruit drop, and leaf symptoms. Use the Disease Detection module if you see lesions.",
                source="Crop stage rule",
            ))
        elif stage in {"seedling", "vegetative"}:
            tasks.append(DailyActionPlan(
                farm_id=farm.id, crop_id=crop.id, task_date=target_date, due_date=target_date,
                title=f"Check {name} soil moisture and weed pressure",
                category="irrigation", priority="medium", status="pending",
                details=f"{name} is in {stage} stage. Verify soil moisture and remove early weeds; use Irrigation module for a recommendation.",
                source="Crop stage rule",
            ))
        if crop.expected_harvest_date:
            days_left = (crop.expected_harvest_date - target_date).days
            if 0 <= days_left <= 7:
                tasks.append(DailyActionPlan(
                    farm_id=farm.id, crop_id=crop.id, task_date=target_date, due_date=crop.expected_harvest_date,
                    title=f"Prepare harvest for {name} ({days_left} days left)",
                    category="harvest", priority="high", status="pending",
                    details=f"Expected harvest is {crop.expected_harvest_date.isoformat()}. Arrange labour/crates and check market prices.",
                    source="Crop harvest date",
                ))

    # Soil-driven task
    soil = db.query(SoilRecord).filter(SoilRecord.farm_id == farm.id).order_by(desc(SoilRecord.recorded_on)).first()
    if soil and soil.moisture_percent is not None and float(soil.moisture_percent) < 30:
        tasks.append(DailyActionPlan(
            farm_id=farm.id, task_date=target_date, due_date=target_date,
            title="Low soil moisture recorded — review irrigation plan",
            category="irrigation", priority="high", status="pending",
            details=f"Latest soil moisture is {soil.moisture_percent}% ({soil.moisture_source or 'recorded'} on {soil.recorded_on}). Run Smart Irrigation for a recommendation.",
            source=f"Soil record {soil.recorded_on}",
        ))
    elif not soil:
        tasks.append(DailyActionPlan(
            farm_id=farm.id, task_date=target_date, due_date=target_date,
            title="Record a soil test / moisture reading",
            category="soil", priority="medium", status="pending",
            details="No soil record found for this farm. Add a soil record to improve irrigation and fertilizer recommendations.",
            source="Missing soil data",
        ))

    # Disease follow-up
    bad_scan = (
        db.query(DiseaseScan)
        .filter(DiseaseScan.farm_id == farm.id, DiseaseScan.is_healthy == False)  # noqa: E712
        .order_by(desc(DiseaseScan.created_at))
        .first()
    )
    if bad_scan:
        tasks.append(DailyActionPlan(
            farm_id=farm.id, crop_id=bad_scan.crop_id, task_date=target_date, due_date=target_date,
            title=f"Follow up on disease scan: {bad_scan.prediction}",
            category="disease", priority="high", status="pending",
            details=f"Latest unhealthy scan detected {bad_scan.prediction} (confidence {round((bad_scan.confidence or 0)*100)}%). Confirm with an agronomist before treatment.",
            source="Disease scan history",
        ))

    # Always add a record-keeping task
    tasks.append(DailyActionPlan(
        farm_id=farm.id, task_date=target_date, due_date=target_date,
        title="Log today's farm expenses and activities",
        category="finance", priority="low", status="pending",
        details="Record any expenses, labour, inputs or sales in Farm Finance to keep profit tracking accurate.",
        source="Daily practice",
    ))

    # cap and save
    tasks = tasks[:12]
    for t in tasks:
        db.add(t)
    db.commit()
    for t in tasks:
        db.refresh(t)

    return {"generated": len(tasks), "message": f"Generated {len(tasks)} tasks for {target_date.isoformat()}.", "source": "rule_engine", "sources": sources, "tasks": [_task_out(t) for t in tasks]}


@router.patch("/{task_id}")
def update_task(task_id: int, body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    row = db.query(DailyActionPlan).filter(DailyActionPlan.id == task_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Task not found")
    for field in ["title", "category", "priority", "status", "details", "due_date", "task_date", "crop_id"]:
        if field in body and body[field] is not None:
            setattr(row, field, body[field])
    if body.get("status") == "completed" and row.completed_at is None:
        row.completed_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return _task_out(row)


@router.post("/{task_id}/complete")
@router.patch("/{task_id}/complete")
def complete_task(task_id: int, db: Session = Depends(get_db)) -> dict:
    row = db.query(DailyActionPlan).filter(DailyActionPlan.id == task_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Task not found")
    row.status = "completed"
    row.completed_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return _task_out(row)


@router.delete("/{task_id}", status_code=204)
def delete_task(task_id: int, db: Session = Depends(get_db)):
    row = db.query(DailyActionPlan).filter(DailyActionPlan.id == task_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Task not found")
    db.delete(row)
    db.commit()
    return None

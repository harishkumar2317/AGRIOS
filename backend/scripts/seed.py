"""AgriOS demo seed script.

Creates a fully populated, demonstrable dataset:
  * 3 farms (one default) in Tamil Nadu
  * crops (tomato-led), crop cycles, soil records
  * ~90 days of *clearly labelled sample* market prices
  * expenses, harvests and sales
  * irrigation logs, fertilizer plans, demo disease scans
  * today's action plan and notifications

Idempotent: re-running upserts instead of duplicating.

Usage:
    python scripts/seed.py
    python scripts/seed.py --reset     # wipe application tables first
"""
from __future__ import annotations

import argparse
import datetime as dt
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, select  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.models import (  # noqa: E402
    AIConversation,
    Crop,
    CropCycle,
    DailyActionPlan,
    DiseaseScan,
    Expense,
    Farm,
    FertilizerPlan,
    HarvestRecord,
    IrrigationLog,
    MarketPrice,
    Notification,
    SalesRecord,
    SoilRecord,
)

TODAY = dt.date.today()

SAMPLE_SOURCE = "Sample dataset (AGMARKNET API key not configured)"

FARMS = [
    dict(
        name="Sri Lakshmi Farm",
        location="Pollachi, Coimbatore, Tamil Nadu",
        village="Pollachi",
        district="Coimbatore",
        state="Tamil Nadu",
        area_acres=5.0,
        soil_type="Red loam",
        irrigation_method="Drip",
        latitude=10.6580,
        longitude=77.0085,
        is_default=True,
        notes="Primary demonstration farm. Tomato – onion rotation under drip irrigation.",
    ),
    dict(
        name="Vaigai Field Plot",
        location="Melur, Madurai, Tamil Nadu",
        village="Melur",
        district="Madurai",
        state="Tamil Nadu",
        area_acres=3.0,
        soil_type="Black cotton soil",
        irrigation_method="Sprinkler",
        latitude=9.9185,
        longitude=78.4680,
        is_default=False,
        notes="Rain-fed supplemented with sprinkler during dry spells.",
    ),
    dict(
        name="Kaveri Riverside Patch",
        location="Thiruvarur, Tamil Nadu",
        village="Thiruvarur",
        district="Thiruvarur",
        state="Tamil Nadu",
        area_acres=2.5,
        soil_type="Alluvial",
        irrigation_method="Canal",
        latitude=10.7730,
        longitude=79.6400,
        is_default=False,
        notes="Canal command area, short-duration brinjal.",
    ),
]

CROPS = [
    dict(
        name="Tomato",
        variety="PKM 1",
        planting_offset_days=-96,
        harvest_offset_days=14,
        growth_stage="fruiting",
        area_acres=2.0,
        health_status="good",
        status="active",
        notes="Kharif crop, staked and drip fertigated.",
    ),
    dict(
        name="Tomato",
        variety="Coorg Local",
        planting_offset_days=-46,
        harvest_offset_days=58,
        growth_stage="flowering",
        area_acres=1.0,
        health_status="attention",
        status="active",
        notes="Second sowing, slight leaf curl observed on lower leaves.",
    ),
    dict(
        name="Onion",
        variety="CO 3",
        planting_offset_days=-70,
        harvest_offset_days=32,
        growth_stage="vegetative",
        area_acres=1.5,
        health_status="good",
        status="active",
        notes=None,
    ),
    dict(
        name="Brinjal",
        variety="PLR 1",
        planting_offset_days=-30,
        harvest_offset_days=75,
        growth_stage="seedling",
        area_acres=2.5,
        health_status="good",
        status="active",
        notes="Madurai plot.",
        farm_index=1,
    ),
]

SOIL_RECORDS = [
    dict(offset_days=-60, ph=6.4, n=286, p=18, k=212, moisture=None,
         source="manual", label="Soil test – Krishi Vigyan Kendra, Coimbatore",
         notes="Baseline fertility test before sowing."),
    dict(offset_days=-12, ph=6.6, n=262, p=17, k=205, moisture=34.0,
         source="manual", label="Manual probe reading (5 points averaged)",
         notes="Moisture read at 15 cm depth, 07:30 hrs."),
    dict(offset_days=-3, ph=6.6, n=262, p=17, k=205, moisture=41.0,
         source="manual", label="Manual probe reading (5 points averaged)",
         notes="After drip cycle."),
]

EXPENSE_SEED = [
    ("seeds", -100, 18500, "Tomato PKM 1 seed + raised nursery"),
    ("seeds", -72, 6200, "Onion CO 3 setts"),
    ("fertilizer", -95, 9800, "DAP, MOP and FYM for basal dose"),
    ("fertilizer", -60, 7400, "Water soluble fertiliser (19:19:19) for drip"),
    ("fertilizer", -25, 5600, "Calcium nitrate + potassium nitrate flush"),
    ("labour", -90, 12000, "Land preparation and bed making (12 man-days)"),
    ("labour", -60, 9000, "Staking and tying"),
    ("labour", -20, 8500, "Weeding and de-leafing"),
    ("labour", -5, 7200, "Spraying and harvesting support"),
    ("irrigation", -88, 6800, "Drip filtration and fertigation tank rental"),
    ("irrigation", -30, 4300, "Borewell electricity recharge"),
    ("pesticide", -45, 3900, "Neem oil + permitted insecticide (as per label)"),
    ("pesticide", -12, 2850, "Fungicide spray for early blight prevention"),
    ("equipment", -98, 15500, "Drip lateral replacement and fittings"),
    ("transport", -18, 3400, "Cartage to Coimbatore market"),
    ("transport", -4, 2100, "Packaging crates and transport"),
    ("other", -40, 1800, "Crop insurance premium share"),
]

SALES_SEED = [
    ("Tomato", -45, 620, 21.5, "Coimbatore Market"),
    ("Tomato", -32, 780, 24.0, "Pollachi Mandi"),
    ("Tomato", -19, 640, 27.5, "Coimbatore Market"),
    ("Tomato", -9, 710, 31.0, "Bangalore (AOCC)"),
    ("Onion", -28, 480, 22.0, "Madurai Mandi"),
    ("Brinjal", -14, 300, 28.0, "Madurai Mandi"),
]

HARVEST_SEED = [
    (-45, 620, "Grade A"),
    (-32, 780, "Grade A"),
    (-19, 640, "Grade B"),
    (-9, 710, "Grade A"),
    (-14, 300, "Grade A"),
]

# --- Sample market data (clearly labelled as SAMPLE) -----------------------
MARKET_COMMODITIES = {
    "Tomato": (1150, 2350),
    "Onion": (1450, 2650),
    "Brinjal": (1300, 2500),
    "Okra": (1600, 2900),
    "Chilli": (6800, 11500),
}
MARKET_CENTRES = [
    ("Coimbatore", "Coimbatore Market", 0.00),
    ("Madurai", "Madurai Mandi", -0.04),
    ("Chennai", "Chennai Koyambedu", 0.07),
    ("Salem", "Salem Market", -0.02),
    ("Trichy", "Trichy Market", 0.03),
    ("Thanjavur", "Thanjavur Market", -0.01),
]

DEMO_DISEASE_SCANS = [
    dict(offset_days=-21, prediction="Tomato with Early Blight", confidence=0.931,
         is_healthy=False, crop_index=0,
         note="Lower leaves showing concentric rings."),
    dict(offset_days=-14, prediction="Healthy Tomato Plant", confidence=0.967,
         is_healthy=True, crop_index=0, note="Routine scouting."),
    dict(offset_days=-7, prediction="Tomato with Septoria Leaf Spot", confidence=0.884,
         is_healthy=False, crop_index=1,
         note="Small dark-bordered spots on mid-canopy leaves."),
]

IRRIGATION_SEED = [
    dict(offset_days=-6, rec="irrigate", moisture=31.0, src="manual", rain=0.10,
         note="Pre-dawn drip cycle completed."),
    dict(offset_days=-4, rec="skip", moisture=44.0, src="manual", rain=0.75,
         note="Postponed – rain expected."),
    dict(offset_days=-2, rec="irrigate", moisture=33.0, src="manual", rain=0.20,
         note="Irrigated 06:15–07:40."),
]


# --------------------------------------------------------------------------
def _day(offset: int) -> dt.date:
    return TODAY + dt.timedelta(days=offset)


def _upsert_farm(db, data: dict) -> Farm:
    existing = db.scalar(select(Farm).where(Farm.name == data["name"]))
    if existing:
        for key, value in data.items():
            setattr(existing, key, value)
        return existing
    farm = Farm(**data)
    db.add(farm)
    db.flush()
    return farm


def _ensure_crop(db, farm: Farm, data: dict) -> Crop:
    existing = db.scalar(
        select(Crop).where(
            Crop.farm_id == farm.id,
            Crop.name == data["name"],
            Crop.variety == data["variety"],
            Crop.planting_date == _day(data["planting_offset_days"]),
        )
    )
    if existing:
        return existing
    payload = {k: v for k, v in data.items() if k not in
               ("planting_offset_days", "harvest_offset_days", "farm_index")}
    payload["planting_date"] = _day(data["planting_offset_days"])
    payload["expected_harvest_date"] = _day(data["harvest_offset_days"])
    crop = Crop(farm_id=farm.id, **payload)
    db.add(crop)
    db.flush()
    return crop


def seed_market_prices(db) -> int:
    """Deterministic sample price series, always flagged is_sample=True."""
    existing = db.scalar(
        select(MarketPrice.id).where(MarketPrice.source == SAMPLE_SOURCE).limit(1)
    )
    if existing:
        return 0

    rng = random.Random(20261214)
    count = 0
    for commodity, (low, high) in MARKET_COMMODITIES.items():
        for district, market, bias in MARKET_CENTRES:
            base = low + (high - low) * 0.5
            price = base * (1 + bias)
            for back in range(89, -1, -1):
                price += rng.uniform(-0.03, 0.032) * base
                price = max(low, min(high, price))
                spread = price * 0.16
                row_date = _day(-back)
                db.add(
                    MarketPrice(
                        commodity=commodity,
                        state="Tamil Nadu",
                        district=district,
                        market=market,
                        price_date=row_date,
                        min_price=round(price - spread * 0.5, 0),
                        max_price=round(price + spread * 0.5, 0),
                        modal_price=round(price, 0),
                        unit="Quintal",
                        source=SAMPLE_SOURCE,
                        is_sample=True,
                    )
                )
                count += 1
    return count


def seed(db) -> dict:
    stats: dict[str, int] = {}

    farms = [_upsert_farm(db, f) for f in FARMS]
    db.flush()
    default_farm = next(f for f in farms if f.is_default)
    stats["farms"] = len(farms)

    crops: list[Crop] = []
    for data in CROPS:
        farm = farms[data.get("farm_index", 0)]
        crop = _ensure_crop(db, farm, data)
        crops.append(crop)
        if not crop.cycles:
            db.add(
                CropCycle(
                    crop_id=crop.id,
                    cycle_number=1,
                    planting_date=crop.planting_date,
                    harvest_date=crop.expected_harvest_date,
                    area_acres=crop.area_acres,
                    notes="Current cycle",
                )
            )
    db.flush()
    stats["crops"] = len(crops)

    # --- soil records ------------------------------------------------------
    for farm in farms[:2]:
        for rec in SOIL_RECORDS:
            exists = db.scalar(
                select(SoilRecord.id).where(
                    SoilRecord.farm_id == farm.id,
                    SoilRecord.recorded_on == _day(rec["offset_days"]),
                )
            )
            if exists:
                continue
            db.add(
                SoilRecord(
                    farm_id=farm.id,
                    recorded_on=_day(rec["offset_days"]),
                    ph=rec["ph"],
                    nitrogen=rec["n"],
                    phosphorus=rec["p"],
                    potassium=rec["k"],
                    moisture_percent=rec["moisture"],
                    moisture_source=rec["source"],
                    source_label=rec["label"],
                    notes=rec["notes"],
                )
            )
    stats["soil_records"] = len(SOIL_RECORDS) * 2

    # --- expenses ----------------------------------------------------------
    for category, offset, amount, desc in EXPENSE_SEED:
        exists = db.scalar(
            select(Expense.id).where(
                Expense.farm_id == default_farm.id,
                Expense.description == desc,
            )
        )
        if exists:
            continue
        db.add(
            Expense(
                farm_id=default_farm.id,
                category=category,
                amount=float(amount),
                expense_date=_day(offset),
                description=desc,
            )
        )
    # secondary farms get a lighter expense trail
    for idx, farm in enumerate(farms[1:], start=1):
        for category, offset, amount, desc in EXPENSE_SEED[:6]:
            exists = db.scalar(
                select(Expense.id).where(
                    Expense.farm_id == farm.id, Expense.description == desc
                )
            )
            if exists:
                continue
            db.add(
                Expense(
                    farm_id=farm.id,
                    category=category,
                    amount=float(round(amount * 0.6, 0)),
                    expense_date=_day(offset + idx * 3),
                    description=desc,
                )
            )
    stats["expenses"] = db.scalar(
        select(Expense.id).select_from(Expense).order_by(Expense.id.desc()).limit(1)
    ) or 0

    # --- sales + harvests --------------------------------------------------
    for commodity, offset, qty, price, market in SALES_SEED:
        exists = db.scalar(
            select(SalesRecord.id).where(
                SalesRecord.farm_id == default_farm.id,
                SalesRecord.sale_date == _day(offset),
                SalesRecord.quantity == qty,
            )
        )
        if exists:
            continue
        crop = next((c for c in crops if c.name == commodity), None)
        db.add(
            SalesRecord(
                farm_id=default_farm.id,
                crop_id=crop.id if crop else None,
                commodity=commodity,
                quantity=float(qty),
                unit="kg",
                price_per_unit=float(price),
                total_amount=round(qty * price, 2),
                sale_date=_day(offset),
                market=market,
                buyer=None,
                notes="Demo record",
            )
        )
        db.add(
            HarvestRecord(
                farm_id=default_farm.id,
                crop_id=crop.id if crop else None,
                harvest_date=_day(offset),
                quantity=float(qty),
                unit="kg",
                quality=next((h[2] for h in HARVEST_SEED if h[1] == offset), "Grade A"),
                notes="Demo record",
            )
        )

    # --- market sample data ------------------------------------------------
    stats["market_rows"] = seed_market_prices(db)

    # --- irrigation history ------------------------------------------------
    for rec in IRRIGATION_SEED:
        exists = db.scalar(
            select(IrrigationLog.id).where(
                IrrigationLog.farm_id == default_farm.id,
                IrrigationLog.created_at >= dt.datetime.combine(_day(rec["offset_days"]), dt.time.min),
                IrrigationLog.created_at < dt.datetime.combine(_day(rec["offset_days"] + 1), dt.time.min),
            )
        )
        if exists:
            continue
        db.add(
            IrrigationLog(
                farm_id=default_farm.id,
                crop_id=crops[0].id,
                recommendation=rec["rec"],
                reason="Seeded demonstration record derived from soil moisture and forecast.",
                suggested_time="06:00–08:00",
                water_requirement_liters=1450.0,
                water_estimate_basis="Estimated from crop stage and area (not a measured flow rate).",
                soil_moisture_percent=rec["moisture"],
                soil_moisture_source=rec["src"],
                rain_probability=rec["rain"],
                recent_rainfall_mm=0.0,
                weather_source="Open-Meteo",
                status="completed",
                performed_at=dt.datetime.combine(_day(rec["offset_days"]), dt.time(6, 30)),
                notes=rec["note"],
            )
        )

    # --- fertilizer plan (demo) -------------------------------------------
    if not db.scalar(select(FertilizerPlan.id).limit(1)):
        db.add(
            FertilizerPlan(
                farm_id=default_farm.id,
                crop_id=crops[0].id,
                crop_name="Tomato",
                growth_stage="fruiting",
                soil_ph=6.6,
                nitrogen=262,
                phosphorus=17,
                potassium=205,
                nutrient_status={
                    "ph": {"value": 6.6, "status": "optimal",
                           "advice": "Slightly acidic – suitable for tomato."},
                    "n": {"value": 262, "unit": "kg/ha", "status": "medium",
                          "advice": "Adequate for current stage; split doses advised."},
                    "p": {"value": 17, "unit": "ppm", "status": "medium",
                          "advice": "Near sufficiency; maintain with basal P."},
                    "k": {"value": 205, "unit": "ppm", "status": "medium",
                          "advice": "Sufficient; increase during fruiting."},
                },
                guidance=[
                    {"stage": "Basal (at transplanting)",
                     "recommendation": "Apply FYM 25 t/ha + full dose of phosphorus and potassium.",
                     "products": "FYM + DAP + MOP",
                     "dosage": "As per TNAU baseline for tomato (100:50:50 kg NPK/ha equivalent)",
                     "notes": "Incorporate well before transplanting."},
                    {"stage": "Vegetative (25–35 DAT)",
                     "recommendation": "First nitrogen top-dress.",
                     "products": "Neem cake-coated urea or equivalent",
                     "dosage": "One third of the total N allowance",
                     "notes": "Irrigate immediately after application."},
                    {"stage": "Flowering & fruit set",
                     "recommendation": "Second and third nitrogen splits with potassium.",
                     "products": "Calcium nitrate + potassium nitrate (fertigation)",
                     "dosage": "Remaining two thirds of total N, split",
                     "notes": "Maintain even moisture to prevent blossom end rot."},
                ],
                source="TNAU Agritech Portal – Tomato (Solanum lycopersicum) nutrient "
                       "recommendation, bundled reference data",
                missing_fields=[],
                notes="Seeded demonstration plan based on the bundled TNAU reference table.",
            )
        )

    # --- demo disease scans ------------------------------------------------
    for scan in DEMO_DISEASE_SCANS:
        exists = db.scalar(
            select(DiseaseScan.id).where(
                DiseaseScan.filename == f"demo-scan-{scan['offset_days']}.jpg"
            )
        )
        if exists:
            continue
        crop = crops[scan["crop_index"]]
        healthy = scan["is_healthy"]
        db.add(
            DiseaseScan(
                farm_id=default_farm.id,
                crop_id=crop.id,
                filename=f"demo-scan-{scan['offset_days']}.jpg",
                stored_path=None,
                model_status="ready",
                model_name="MobileNetV2 – PlantVillage (seeded demo record)",
                prediction=scan["prediction"],
                prediction_key=scan["prediction"].lower().replace(" ", "_").replace("-", "_"),
                confidence=scan["confidence"],
                is_healthy=healthy,
                crop_name_detected=crop.name,
                symptoms=None if healthy else "Visible leaf lesions during scouting.",
                causes=None if healthy else "See knowledge base for detail.",
                recommendations=(
                    "No action needed – plant looks healthy."
                    if healthy else
                    "Remove affected leaves, avoid overhead irrigation, monitor daily and "
                    "consult a local agronomist before any spray."
                ),
                warning="Seeded demo history row – not produced by a live scan on this device.",
                payload={"demo": True, "note": scan["note"]},
                created_at=dt.datetime.combine(_day(scan["offset_days"]), dt.time(9, 15)),
            )
        )

    # --- today's action plan ----------------------------------------------
    tasks = [
        ("Inspect tomato block for early blight symptoms", "inspection", "high",
         "Check lower canopy leaves on the PKM 1 plot; remove and bag affected leaves."),
        ("Irrigate onion plot if soil moisture is below 40%", "irrigation", "medium",
         "Confirm with a manual probe first – the last reading was 41% and is a manual value."),
        ("Scout for leaf curl virus in the second tomato sowing", "disease", "high",
         "Check 20 random plants; uproot and destroy any showing typical curl symptoms."),
        ("Prepare market plan for the next harvest window", "market", "low",
         "Compare modal prices across Coimbatore, Chennai and Salem before committing."),
        ("Record this week's labour and input expenses", "finance", "medium",
         "Keeps the profit report accurate for the month-end review."),
    ]
    for title, category, priority, details in tasks:
        exists = db.scalar(
            select(DailyActionPlan.id).where(
                DailyActionPlan.farm_id == default_farm.id,
                DailyActionPlan.title == title,
                DailyActionPlan.task_date == TODAY,
            )
        )
        if exists:
            continue
        db.add(
            DailyActionPlan(
                farm_id=default_farm.id,
                crop_id=crops[0].id if category in {"inspection", "disease", "irrigation"} else None,
                task_date=TODAY,
                due_date=TODAY,
                title=title,
                category=category,
                priority=priority,
                status="pending",
                details=details,
                source="Seeded demo plan (regenerate from the planner for live data)",
            )
        )

    # --- notifications ------------------------------------------------------
    notes = [
        ("Heavy rain expected in 2 days", "Postpone the scheduled irrigation; 18–22 mm forecast.",
         "weather", "warning", "/weather"),
        ("Tomato harvest window opens soon", "PKM 1 plot reaches expected harvest in about 2 weeks.",
         "harvest", "info", "/crops"),
        ("Soil test older than 60 days", "Schedule a fresh NPK test before the next cropping cycle.",
         "soil", "info", "/fertilizer"),
    ]
    for title, body, ntype, severity, link in notes:
        exists = db.scalar(select(Notification.id).where(Notification.title == title))
        if exists:
            continue
        db.add(Notification(farm_id=default_farm.id, title=title, body=body,
                            type=ntype, severity=severity, link=link))

    # --- demo conversation ---------------------------------------------------
    if not db.scalar(select(AIConversation.id).limit(1)):
        db.add(AIConversation(
            session_id="demo-session",
            farm_id=default_farm.id,
            role="user",
            message="Should I irrigate the tomato plot today?",
            language="en",
        ))
        db.add(AIConversation(
            session_id="demo-session",
            farm_id=default_farm.id,
            role="assistant",
            message="Based on your last manual moisture reading of 41% and the current "
                    "forecast, irrigation can wait. Re-check tomorrow morning.",
            language="en",
            intent="irrigation",
            agents_used=["weather_agent", "irrigation_agent"],
            data_references=[{"label": "Soil moisture", "value": "41% (manual)",
                              "source": "soil_records"}],
            engine="rules",
        ))

    db.commit()
    return stats


def reset(db) -> None:
    for table in reversed(Base.metadata.sorted_tables):
        db.execute(delete(table))
    db.commit()


def main() -> int:
    parser = argparse.ArgumentParser(description="Seed AgriOS demo data")
    parser.add_argument("--reset", action="store_true",
                        help="Delete all application rows before seeding")
    args = parser.parse_args()

    Base.metadata.create_all(engine)
    db = SessionLocal()
    try:
        if args.reset:
            reset(db)
            print("Database reset.")
        stats = seed(db)
        farm = db.scalar(select(Farm).where(Farm.is_default.is_(True)))
        print("Seed complete:")
        for key, value in stats.items():
            print(f"  {key}: {value}")
        print(f"  default farm: {farm.name if farm else 'NONE'} (id={farm.id if farm else '-'})")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())

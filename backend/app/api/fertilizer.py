"""Fertilizer recommendation planner.

Guidance is based on a bundled reference derived from Tamil Nadu Agricultural
University (TNAU) crop production guides and general ICAR soil-fertility
classes. Values are planning guidance — not a substitute for a site-specific
soil test report or a local extension officer's recommendation.

Source citation is returned with every plan.
"""
from __future__ import annotations

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.entities import Crop, Farm, FertilizerPlan

router = APIRouter(prefix='/fertilizer')

SOURCE = (
    "TNAU Agritech Portal crop production guides (agritech.tnau.ac.in) and "
    "ICAR/TNAU soil fertility classification (N/P/K in kg/ha; pH classes). "
    "Simplified for demonstration; confirm with a local soil test and extension officer."
)

# Simplified nutrient targets by crop (kg/acre, N/P2O5/K2O) for a normal-yield field.
# Real TNAU recommendations vary by variety/zone; these are representative.
_CROP_TARGETS: dict[str, dict[str, float]] = {
    "tomato":   {"N": 60, "P": 30, "K": 30},
    "onion":    {"N": 24, "P": 24, "K": 24},
    "brinjal":  {"N": 40, "P": 24, "K": 20},
    "chilli":   {"N": 48, "P": 24, "K": 12},
    "rice":     {"N": 60, "P": 24, "K": 24},
    "paddy":    {"N": 60, "P": 24, "K": 24},
    "banana":   {"N": 110,"P": 35, "K": 330},
    "sugarcane":{"N": 110,"P": 40, "K": 60},
    "groundnut":{"N": 10, "P": 20, "K": 30},
    "cotton":   {"N": 48, "P": 24, "K": 24},
    "maize":    {"N": 60, "P": 30, "K": 20},
    "turmeric": {"N": 50, "P": 25, "K": 45},
    "coconut":  {"N": 56, "P": 32, "K": 120},
    "default":  {"N": 40, "P": 20, "K": 20},
}

_STAGE_FACTOR = {"seedling": 0.4, "vegetative": 1.0, "flowering": 0.8, "fruiting": 0.7, "maturity": 0.3, "harvest": 0.0}


def _targets(crop_name: str) -> dict[str, float]:
    n = (crop_name or "").lower()
    for k, v in _CROP_TARGETS.items():
        if k != "default" and k in n:
            return v
    return _CROP_TARGETS["default"]


def _classify(name: str, value: Optional[float]) -> dict[str, Any]:
    # Soil fertility classes (simplified, kg/ha-style bands mapped to common test units).
    # N/P/K expected as kg/ha (common soil card unit). pH is unitless.
    if value is None:
        return {"name": name, "value": None, "unit": "" if name == "pH" else "kg/ha", "status": "unknown", "advice": "No value provided; a soil test is needed."}
    if name == "pH":
        if value < 5.5:
            status, advice = "low", "Acidic soil. Consider liming based on a soil test; avoid acid-forming fertilizers."
        elif value < 6.5:
            status, advice = "medium", "Slightly acidic — acceptable for most crops; monitor."
        elif value <= 7.5:
            status, advice = "optimal", "Near-neutral pH — good for nutrient availability."
        elif value <= 8.5:
            status, advice = "high", "Alkaline soil. Prefer acid-forming nitrogen sources; check micronutrients."
        else:
            status, advice = "high", "Strongly alkaline. Needs soil reclamation advice from an extension officer."
        return {"name": "pH", "value": value, "unit": "pH", "status": status, "advice": advice}
    # N/P/K (kg/ha)
    bands = {
        "Nitrogen":   [(280, "low", "Low N — apply the recommended nitrogen dose in splits."),
                       (560, "medium", "Medium N — apply a moderate nitrogen dose."),
                       (10**9, "high", "High N — reduce nitrogen to avoid lodging/lush growth.")],
        "Phosphorus": [(11, "low", "Low P — apply full basal phosphorus."),
                       (22, "medium", "Medium P — apply a moderate phosphorus dose."),
                       (10**9, "high", "High P — maintenance dose only.")],
        "Potassium":  [(110, "low", "Low K — apply the recommended potassium dose."),
                       (280, "medium", "Medium K — apply a moderate potassium dose."),
                       (10**9, "high", "High K — maintenance dose only.")],
    }
    for limit, status, advice in bands[name]:
        if value < limit:
            return {"name": name, "value": value, "unit": "kg/ha", "status": status, "advice": advice}
    return {"name": name, "value": value, "unit": "kg/ha", "status": "unknown", "advice": "Could not classify."}


def _dose(target: float, measured: Optional[float], nutrient: str) -> float:
    """Very simple adjustment: low -> 100% target, medium -> 75%, high -> 50%."""
    if measured is None:
        return target
    status = _classify(nutrient, measured)["status"]
    factor = {"low": 1.0, "medium": 0.75, "high": 0.5, "optimal": 0.75, "unknown": 1.0}.get(status, 1.0)
    return round(target * factor, 1)


def _products_for(n: float, p: float, k: float) -> list[dict[str, Any]]:
    # A transparent, common product combination (not a prescription).
    # Urea 46%N, DAP 18%N+46%P2O5, MOP 60%K2O.
    dap = round((p / 0.46) if p > 0 else 0, 1)
    n_from_dap = round(dap * 0.18, 1)
    urea = round(max(n - n_from_dap, 0) / 0.46, 1) if n > 0 else 0
    mop = round((k / 0.60) if k > 0 else 0, 1)
    return [
        {"product": "Urea (46% N)", "quantity_kg_per_acre": urea, "nutrient": "Nitrogen"},
        {"product": "DAP (18% N, 46% P2O5)", "quantity_kg_per_acre": dap, "nutrient": "Phosphorus + some Nitrogen"},
        {"product": "MOP (60% K2O)", "quantity_kg_per_acre": mop, "nutrient": "Potassium"},
    ]


@router.post("/plan")
def plan(body: dict[str, Any], db: Session = Depends(get_db)) -> dict:
    farm_id = body.get("farm_id")
    crop_id = body.get("crop_id")
    crop_name = (body.get("crop_name") or "").strip()
    growth_stage = (body.get("growth_stage") or "vegetative").strip().lower()
    ph = body.get("soil_ph")
    n = body.get("nitrogen")
    p = body.get("phosphorus")
    k = body.get("potassium")

    farm = None
    if farm_id is not None:
        farm = db.query(Farm).filter(Farm.id == farm_id).first()
        if not farm:
            raise HTTPException(status_code=404, detail="Farm not found")
    crop = None
    if crop_id is not None:
        crop = db.query(Crop).filter(Crop.id == crop_id).first()
        if not crop:
            raise HTTPException(status_code=404, detail="Crop not found")
        if not crop_name:
            crop_name = crop.name
        if farm and crop.farm_id != farm.id:
            raise HTTPException(status_code=400, detail="crop_id does not belong to farm_id")

    if not crop_name:
        crop_name = "Crop"

    # If soil values missing, try latest soil record for the farm.
    missing_fields = []
    if farm:
        soil = db.query(SoilRecord).filter(SoilRecord.farm_id == farm.id).order_by(desc(SoilRecord.recorded_on)).first() if False else (
            db.query(__import__("app.models.entities", fromlist=["SoilRecord"]).SoilRecord)
            .filter(__import__("app.models.entities", fromlist=["SoilRecord"]).SoilRecord.farm_id == farm.id)
            .order_by(desc(__import__("app.models.entities", fromlist=["SoilRecord"]).SoilRecord.recorded_on))
            .first()
        )
    else:
        soil = None

    # simpler: look up soil directly
    from app.models.entities import SoilRecord
    if farm and any(v is None for v in [ph, n, p, k]):
        soil = (
            db.query(SoilRecord)
            .filter(SoilRecord.farm_id == farm.id)
            .order_by(desc(SoilRecord.recorded_on), desc(SoilRecord.created_at))
            .first()
        )
        if soil:
            if ph is None: ph = soil.ph
            if n is None: n = soil.nitrogen
            if p is None: p = soil.phosphorus
            if k is None: k = soil.potassium

    for field, val in [("soil_ph", ph), ("nitrogen", n), ("phosphorus", p), ("potassium", k)]:
        if val is None:
            missing_fields.append(field)

    if missing_fields:
        # Return a helpful 400 instead of guessing.
        raise HTTPException(
            status_code=400,
            detail={
                "message": "Missing soil values. Provide soil_ph, nitrogen, phosphorus, potassium (or add a soil record for the farm).",
                "missing_fields": missing_fields,
            },
        )

    ph = float(ph); n = float(n); p = float(p); k = float(k)

    nutrient_status = [
        _classify("pH", ph),
        _classify("Nitrogen", n),
        _classify("Phosphorus", p),
        _classify("Potassium", k),
    ]

    tgt = _targets(crop_name)
    stage_factor = _STAGE_FACTOR.get(growth_stage, 1.0)
    n_dose = _dose(tgt["N"] * stage_factor, n, "Nitrogen")
    p_dose = _dose(tgt["P"] * stage_factor, p, "Phosphorus")
    k_dose = _dose(tgt["K"] * stage_factor, k, "Potassium")
    products = _products_for(n_dose, p_dose, k_dose)

    guidance = [
        {
            "stage": growth_stage,
            "recommendation": f"Apply adjusted N-P2O5-K2O dose for {crop_name} ({growth_stage} stage).",
            "products": ", ".join(f"{x['product']} {x['quantity_kg_per_acre']} kg/acre" for x in products),
            "dosage": f"N {n_dose} / P2O5 {p_dose} / K2O {k_dose} kg per acre (stage-adjusted).",
            "notes": "Split nitrogen into 2-3 applications; apply phosphorus & potassium as basal where suitable. Adjust to local soil test report.",
        },
        {
            "stage": "general",
            "recommendation": "Soil health and safety",
            "products": "Organic manure / compost (as available)",
            "dosage": "2-5 tonnes/acre organic matter when feasible",
            "notes": "Use soil-test-based rates where available. Avoid over-application. Confirm product choice and dose with your local extension officer.",
        },
    ]

    notes = (
        "Rates are indicative planning values derived from TNAU/ICAR reference classes and a simplified crop target table. "
        "Real doses depend on variety, soil test, irrigation, and local recommendations."
    )

    row = FertilizerPlan(
        farm_id=farm.id if farm else None,
        crop_id=crop.id if crop else None,
        crop_name=crop_name,
        growth_stage=growth_stage,
        soil_ph=ph,
        nitrogen=n,
        phosphorus=p,
        potassium=k,
        nutrient_status=nutrient_status,
        guidance=guidance,
        source=SOURCE,
        notes=notes,
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    return {
        "id": row.id,
        "farm_id": row.farm_id,
        "crop_id": row.crop_id,
        "crop_name": row.crop_name,
        "growth_stage": row.growth_stage,
        "soil_ph": row.soil_ph,
        "nitrogen": row.nitrogen,
        "phosphorus": row.phosphorus,
        "potassium": row.potassium,
        "nutrient_status": nutrient_status,
        "guidance": guidance,
        "source": SOURCE,
        "notes": notes,
        "missing_fields": [],
        "created_at": row.created_at,
        "updated_at": row.updated_at,
    }


@router.get("/plans")
def plans(
    farm_id: Optional[int] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[dict]:
    q = db.query(FertilizerPlan).order_by(desc(FertilizerPlan.created_at))
    if farm_id is not None:
        q = q.filter(FertilizerPlan.farm_id == farm_id)
    rows = q.limit(limit).all()
    return [
        {
            "id": r.id,
            "farm_id": r.farm_id,
            "crop_id": r.crop_id,
            "crop_name": r.crop_name,
            "growth_stage": r.growth_stage,
            "soil_ph": r.soil_ph,
            "nitrogen": r.nitrogen,
            "phosphorus": r.phosphorus,
            "potassium": r.potassium,
            "nutrient_status": r.nutrient_status or [],
            "guidance": r.guidance or [],
            "source": r.source or SOURCE,
            "notes": r.notes,
            "missing_fields": [],
            "created_at": r.created_at,
            "updated_at": r.updated_at,
        }
        for r in rows
    ]


@router.get("/reference")
def reference(crop: str = Query(default="")) -> dict:
    targets = _targets(crop)
    name = crop or "default"
    return {
        "crop": name,
        "source": SOURCE,
        "targets_kg_per_acre": targets,
        "stage_factors": _STAGE_FACTOR,
        "notes": "Representative targets (kg/acre of N, P2O5, K2O). Confirm against the TNAU guide for your specific variety and district.",
    }


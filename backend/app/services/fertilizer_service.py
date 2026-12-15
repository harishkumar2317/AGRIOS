"""Fertilizer planning service.

* Builds a ``FertilizerPlan`` from the bundled **TNAU Agritech** reference
  tables (``app.services.knowledge``) plus the supplied soil-test values.
* Classifies N / P / K / pH status with documented, unit-aware bands and
  plain-language ``advice`` strings.
* Required inputs (soil pH, crop) missing -> a clear ``ApiError(400)``;
  optional nutrient values missing -> a ``missing_fields`` array and an
  honest note (never a guessed number).
* Every plan carries ``requires_human_confirmation=True`` and the TNAU
  citation in ``source``.
"""
from __future__ import annotations

from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Crop, FertilizerPlan
from app.services import knowledge as kn
from app.utils.errors import bad_request, not_found

MISSING_VALUE_ADVICE = (
    "Not supplied - run a soil test (N, P, K and pH) at your nearest soil "
    "testing laboratory / KVK to get a status for this nutrient."
)


def _nutrient_item(
    value: Optional[float], kind: str, label: str
) -> dict[str, Any]:
    if value is None:
        return {
            "value": None,
            "unit": kn.NUTRIENT_BANDS[kind]["unit"],
            "status": "unknown",
            "advice": MISSING_VALUE_ADVICE,
        }
    status, unit, advice = kn.classify_nutrient(kind, float(value))
    return {"value": float(value), "unit": unit, "status": status, "advice": advice}


def classify_soil(
    soil_ph: Optional[float],
    nitrogen: Optional[float],
    phosphorus: Optional[float],
    potassium: Optional[float],
) -> tuple[dict[str, Any], list[str]]:
    """Return ``(nutrient_status, missing_fields)`` for supplied soil values."""
    missing: list[str] = []
    if soil_ph is None:
        ph_item = {
            "value": None,
            "unit": "pH",
            "status": "unknown",
            "advice": MISSING_VALUE_ADVICE,
        }
        missing.append("soil_ph")
    else:
        status, advice = kn.classify_ph(float(soil_ph))
        ph_item = {"value": float(soil_ph), "unit": "pH", "status": status,
                   "advice": advice}

    n_item = _nutrient_item(nitrogen, "n", "nitrogen")
    p_item = _nutrient_item(phosphorus, "p", "phosphorus")
    k_item = _nutrient_item(potassium, "k", "potassium")
    if nitrogen is None:
        missing.append("nitrogen")
    if phosphorus is None:
        missing.append("phosphorus")
    if potassium is None:
        missing.append("potassium")

    return {
        "ph": ph_item,
        "n": n_item,
        "p": p_item,
        "k": k_item,
    }, missing


def _guidance_for(crop_name: str) -> tuple[list[dict[str, str]], str, bool]:
    """Return ``(guidance_rows, source, known_crop)`` for a crop name."""
    entry = kn.fertilizer_reference(crop_name)
    if entry is None:
        return (
            [dict(r) for r in kn.NO_CROP_REFERENCE_ROWS],
            (
                f"No bundled TNAU reference for '{crop_name}' - a soil test is "
                "required instead of a guessed recommendation"
            ),
            False,
        )
    return [dict(r) for r in entry["stages"]], entry["source"], True


def create_plan(
    db: Session,
    farm_id: int,
    crop_id: Optional[int] = None,
    crop_name: Optional[str] = None,
    growth_stage: Optional[str] = None,
    soil_ph: Optional[float] = None,
    nitrogen: Optional[float] = None,
    phosphorus: Optional[float] = None,
    potassium: Optional[float] = None,
) -> FertilizerPlan:
    """Validate inputs, build and persist a fertilizer plan."""
    if soil_ph is None:
        raise bad_request(
            "Soil pH is required to build a fertilizer plan. Please supply "
            "`soil_ph` from a soil test result (you can also store it on a "
            "SoilRecord first)."
        )

    crop: Optional[Crop] = None
    if crop_id is not None:
        crop = db.get(Crop, crop_id)
        if crop is None:
            raise not_found("Crop")
        crop_name = crop_name or crop.name
    if not crop_name or not str(crop_name).strip():
        raise bad_request(
            "A crop is required to build a fertilizer plan: supply `crop_name` "
            "or `crop_id`."
        )
    crop_name = str(crop_name).strip()
    stage = (growth_stage or (crop.growth_stage if crop else None) or "vegetative")

    nutrient_status, missing_fields = classify_soil(soil_ph, nitrogen, phosphorus, potassium)
    guidance, source, known_crop = _guidance_for(crop_name)

    notes_parts: list[str] = []
    if missing_fields:
        pretty = ", ".join(m.replace("soil_ph", "soil pH") for m in missing_fields)
        notes_parts.append(
            f"{pretty} value(s) were not supplied - the recommendation uses the "
            "published baseline and should be re-checked after a soil test."
        )
    if not known_crop:
        notes_parts.append(
            f"No published TNAU schedule is bundled for '{crop_name}', so no "
            "fertilizer dose is being guessed - please run a soil test."
        )
    notes = " ".join(notes_parts) or None

    plan = FertilizerPlan(
        farm_id=farm_id,
        crop_id=crop.id if crop else None,
        crop_name=crop_name,
        growth_stage=stage,
        soil_ph=float(soil_ph),
        nitrogen=float(nitrogen) if nitrogen is not None else None,
        phosphorus=float(phosphorus) if phosphorus is not None else None,
        potassium=float(potassium) if potassium is not None else None,
        nutrient_status=nutrient_status,
        guidance=guidance,
        source=source,
        missing_fields=missing_fields,
        notes=notes,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return plan


def list_plans(
    db: Session, farm_id: Optional[int] = None, limit: int = 100, offset: int = 0
) -> list[FertilizerPlan]:
    stmt = select(FertilizerPlan).order_by(
        FertilizerPlan.created_at.desc(), FertilizerPlan.id.desc()
    )
    if farm_id is not None:
        stmt = stmt.where(FertilizerPlan.farm_id == farm_id)
    return list(db.scalars(stmt.limit(limit).offset(offset)).all())


def reference(crop: Optional[str]) -> dict[str, Any]:
    """Bundled TNAU reference tables for ``GET /api/fertilizer/reference``."""
    available = kn.all_reference_crops()
    if not crop or not str(crop).strip():
        return {
            "crop": None,
            "available_crops": available,
            "source": None,
            "npk_total": None,
            "stages": [],
            "message": (
                "Pass ?crop=<name> for a specific schedule. Bundled crops: "
                + ", ".join(available)
            ),
        }
    entry = kn.fertilizer_reference(str(crop).strip())
    if entry is None:
        return {
            "crop": str(crop).strip(),
            "available_crops": available,
            "source": None,
            "npk_total": None,
            "stages": [],
            "message": (
                f"No bundled TNAU reference for '{crop}'. Bundled crops: "
                + ", ".join(available)
                + ". For any other crop, run a soil test and use the "
                "soil-test-based recommendation instead of guessing."
            ),
        }
    return {
        "crop": entry["crop_name"],
        "available_crops": available,
        "source": entry["source"],
        "npk_total": entry["npk_total"],
        "stages": entry["stages"],
        "message": None,
    }

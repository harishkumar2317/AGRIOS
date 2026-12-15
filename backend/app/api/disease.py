"""Crop disease detection - real MobileNetV2 (PlantVillage, 38 classes).

The model is loaded lazily. When it is unavailable the endpoint returns a
clear `model_status: "not_configured"` response (503 for /predict, 200 for
/model-status) and never fabricates a prediction.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import resolve_farm_id
from app.config import settings
from app.database import get_db
from app.ml.disease_knowledge import knowledge_for_prediction
from app.ml.predictor import predictor
from app.models.entities import Crop, DiseaseScan, Farm
from app.utils.errors import ApiError
from app.utils.validators import validate_image_upload

log = logging.getLogger("agrios.disease")
router = APIRouter(prefix='/disease')


def _farm_or_404(db: Session, farm_id: Optional[int]) -> Optional[Farm]:
    if farm_id is None:
        return None
    farm = db.query(Farm).filter(Farm.id == farm_id).first()
    if farm is None:
        raise HTTPException(status_code=404, detail="Farm not found")
    return farm


def _crop_or_404(db: Session, crop_id: Optional[int]) -> Optional[Crop]:
    if crop_id is None:
        return None
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if crop is None:
        raise HTTPException(status_code=404, detail="Crop not found")
    return crop


def _scan_out(row: DiseaseScan) -> dict:
    payload = row.payload or {}
    return {
        "id": row.id,
        "farm_id": row.farm_id,
        "crop_id": row.crop_id,
        "filename": row.filename,
        "stored_path": row.stored_path,
        "model_status": row.model_status or "not_configured",
        "model_name": row.model_name or predictor.model_name,
        "prediction": row.prediction,
        "prediction_key": row.prediction_key,
        "confidence": row.confidence,
        "is_healthy": row.is_healthy,
        "crop_name_detected": row.crop_name_detected,
        "symptoms": row.symptoms,
        "possible_causes": row.causes,
        "recommended_next_steps": row.recommendations,
        "warning": row.warning,
        "payload": payload,
        "created_at": row.created_at,
        
    }


@router.get("/model-status")
def model_status() -> dict:
    """Return model metadata and readiness. Never triggers a blocking load."""
    meta = predictor.metadata()
    meta["model_name"] = predictor.model_name
    meta["num_classes"] = predictor.num_classes
    return meta


@router.post("/predict")
async def predict(
    image: Optional[UploadFile] = File(default=None),
    file: Optional[UploadFile] = File(default=None),
    farm_id: Optional[int] = Form(default=None),
    crop_id: Optional[int] = Form(default=None),
    db: Session = Depends(get_db),
) -> dict:
    """Classify a leaf image. Returns 503 when the model is not available."""
    # Accept both multipart field names: `image` (current) and `file` (older clients).
    upload = image or file
    if upload is None:
        raise HTTPException(status_code=422, detail=[{"loc": ["body", "image"], "msg": "Field required", "type": "value_error.missing"}])

    farm = _farm_or_404(db, farm_id)
    crop = _crop_or_404(db, crop_id)
    if crop and farm and crop.farm_id != farm.id:
        raise HTTPException(status_code=400, detail="crop_id does not belong to farm_id")

    raw = validate_image_upload(upload)
    filename = upload.filename or "upload.jpg"

    # Persist the uploaded file (best effort).
    stored_path = None
    try:
        upload_dir = Path(settings.upload_dir)
        upload_dir.mkdir(parents=True, exist_ok=True)
        safe_name = f"{uuid.uuid4().hex}_{Path(filename).name}"
        dest = upload_dir / safe_name
        dest.write_bytes(raw)
        stored_path = str(dest)
    except Exception as exc:
        log.warning("Could not store uploaded image: %s", exc)

    # Ensure model is loaded (blocks on first call; returns 503 if unavailable).
    if not predictor.is_ready:
        # try to load now (may take ~20s on first use)
        predictor.ensure_loaded()
    if not predictor.is_ready:
        scan = DiseaseScan(
            farm_id=farm.id if farm else None,
            crop_id=crop.id if crop else None,
            filename=filename,
            stored_path=stored_path,
            model_status="not_configured",
            model_name=predictor.model_name,
            prediction=None,
            prediction_key=None,
            confidence=None,
            is_healthy=None,
            crop_name_detected=None,
            symptoms=None,
            causes=None,
            recommendations="Configure the disease model (python scripts/download_model.py) and retry.",
            warning="Disease model is not configured on this server. No prediction was made.",
            payload={"model_status": "not_configured", "error": predictor.last_error},
        )
        db.add(scan)
        db.commit()
        db.refresh(scan)
        raise HTTPException(
            status_code=503,
            detail={
                "error": "model_not_configured",
                "message": "Disease detection model is not configured. No prediction was invented.",
                "model_status": predictor.metadata(),
                "scan_id": scan.id,
            },
        )

    try:
        result = predictor.predict(raw)
    except ApiError:
        raise
    except Exception as exc:
        log.exception("Prediction failed")
        raise HTTPException(status_code=500, detail="Prediction failed. Please try a different image.") from exc

    label = result["prediction"]
    knowledge = knowledge_for_prediction(label) or {}
    warning = (
        "AI screening only - not a confirmed diagnosis. "
        "Confidence reflects model output on the uploaded image; field conditions may differ. "
        "Confirm with a local agronomist or plant clinic before applying treatments."
    )

    scan = DiseaseScan(
        farm_id=farm.id if farm else None,
        crop_id=crop.id if crop else None,
        filename=filename,
        stored_path=stored_path,
        model_status="ready",
        model_name=predictor.model_name,
        prediction=label,
        prediction_key=result["prediction_key"],
        confidence=result["confidence"],
        is_healthy=result["is_healthy"],
        crop_name_detected=result["crop_name_detected"],
        symptoms=knowledge.get("symptoms"),
        causes=knowledge.get("possible_causes") or knowledge.get("causes"),
        recommendations=knowledge.get("recommended_next_steps") or knowledge.get("recommendations"),
        warning=warning,
        payload={"top3": result.get("top3", []), "source": "huggingface_model"},
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)
    return _scan_out(scan)


@router.get("/history")
def history(
    farm_id: Optional[int] = Query(default=None),
    crop_id: Optional[int] = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[dict]:
    q = db.query(DiseaseScan).order_by(DiseaseScan.created_at.desc())
    if farm_id is not None:
        q = q.filter(DiseaseScan.farm_id == farm_id)
    if crop_id is not None:
        q = q.filter(DiseaseScan.crop_id == crop_id)
    return [_scan_out(r) for r in q.limit(limit).all()]


def _knowledge_lookup(name: str) -> dict:
    item = knowledge_for_prediction(name)
    if not item:
        # try loose lookup
        from app.ml.disease_knowledge import get_knowledge

        item = get_knowledge(name)
    if not item:
        raise HTTPException(status_code=404, detail="No knowledge entry for this disease")
    return item


@router.get("/knowledge")
def knowledge_query(name: str = Query(..., description="Disease label or prediction key")) -> dict:
    """Query-param form used by the web client: /knowledge?name=..."""
    return _knowledge_lookup(name)


@router.get("/knowledge/{name}")
def knowledge(name: str) -> dict:
    """Path form: /knowledge/tomato_leaf_mold."""
    return _knowledge_lookup(name)

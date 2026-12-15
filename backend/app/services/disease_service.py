"""Disease detection service.

Runs the bundled MobileNetV2 model on an uploaded leaf photo, enriches the
prediction with the bundled knowledge base, persists a ``DiseaseScan`` row
and exposes the history / model-status / knowledge helpers used by
``app/api/disease.py``.

Honesty rules implemented here:

* If the model cannot be loaded, the scan is stored with
  ``model_status="not_configured"`` and ``prediction=None`` - a prediction is
  **never** invented (contract §4).
* Every successful prediction carries an explicit ``warning`` string.
"""
from __future__ import annotations

import logging
import uuid
from pathlib import Path
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.ml import disease_knowledge
from app.ml.predictor import (
    ARCHITECTURE,
    LIMITATIONS,
    MODEL_NAME,
    NUM_CLASSES,
    REPORTED_ACCURACY,
    RAW_LABELS,
    TRAINED_ON,
    predictor,
)
from app.models import Crop, DiseaseScan
from app.utils.errors import ApiError, bad_request, not_found
from app.api.deps import resolve_farm_id

log = logging.getLogger("agrios.disease")

_EXTENSION_BY_FORMAT = {
    "jpeg": ".jpg",
    "png": ".png",
    "webp": ".webp",
    "bmp": ".bmp",
}

MODEL_UNAVAILABLE_WARNING = (
    "The disease detection model is not configured on this server, so no "
    "prediction was produced. Run `python scripts/download_model.py` and "
    "retry; until then AgriOS will not guess a diagnosis."
)


def _save_upload(data: bytes, original_name: Optional[str]) -> tuple[str, str]:
    """Persist the upload under ``settings.upload_dir`` with a random name."""
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    suffix = Path(original_name or "").suffix.lower()
    if suffix not in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
        suffix = ".jpg"
    stored_name = f"{uuid.uuid4().hex}{suffix}"
    stored_path = settings.upload_dir / stored_name
    stored_path.write_bytes(data)
    return stored_name, str(stored_path)


def predict_and_store(
    db: Session,
    image_bytes: bytes,
    original_filename: Optional[str],
    crop_id: Optional[int] = None,
    farm_id: Optional[int] = None,
) -> DiseaseScan:
    """Validate context, run the model, enrich, persist and return the scan."""
    farm_pk = resolve_farm_id(db, farm_id)

    crop: Optional[Crop] = None
    if crop_id is not None:
        crop = db.get(Crop, crop_id)
        if crop is None:
            raise not_found("Crop")
        if crop.farm_id != farm_pk:
            raise bad_request("crop_id does not belong to the given farm.")

    stored_name, stored_path = _save_upload(image_bytes, original_filename)

    prediction: Optional[str] = None
    prediction_key: Optional[str] = None
    confidence: Optional[float] = None
    is_healthy: Optional[bool] = None
    crop_detected: Optional[str] = None
    symptoms: Optional[str] = None
    causes: Optional[str] = None
    recommendations: Optional[str] = None
    payload: dict[str, Any] = {}
    warning: str
    model_status: str

    try:
        result = predictor.predict(image_bytes)
    except ApiError as exc:
        if exc.status_code == 503:
            # Model unavailable -> honest "not_configured" row (contract §4).
            model_status = "not_configured"
            prediction = None
            warning = MODEL_UNAVAILABLE_WARNING
            payload = {"model_error": exc.detail}
            log.info("Disease predict skipped (model unavailable): %s", exc.detail)
        else:
            raise
    else:
        model_status = "ready"
        prediction = result["prediction"]
        prediction_key = result["prediction_key"]
        confidence = result["confidence"]
        is_healthy = result["is_healthy"]
        crop_detected = result["crop_name_detected"]
        payload = {"top3": result["top3"]}

        knowledge = disease_knowledge.knowledge_for_prediction(prediction)
        if knowledge:
            symptoms = knowledge.get("symptoms")
            causes = knowledge.get("causes")
            recommendations = knowledge.get("recommendations")
        warning = (
            f"AI screening only (confidence {round((confidence or 0) * 100)}%). "
            "Confirm with a local agronomist before applying any pesticide."
        )

    scan = DiseaseScan(
        farm_id=farm_pk,
        crop_id=crop.id if crop else None,
        filename=original_filename,
        stored_path=stored_path,
        model_status=model_status,
        model_name=MODEL_NAME if model_status == "ready" else None,
        prediction=prediction,
        prediction_key=prediction_key,
        confidence=confidence,
        is_healthy=is_healthy,
        crop_name_detected=crop_detected,
        symptoms=symptoms,
        causes=causes,
        recommendations=recommendations,
        warning=warning,
        payload=payload,
    )
    db.add(scan)
    db.commit()
    db.refresh(scan)
    return scan


def history(
    db: Session,
    farm_id: Optional[int] = None,
    limit: int = 50,
    offset: int = 0,
) -> list[DiseaseScan]:
    """Newest-first disease scan history, optionally filtered by farm."""
    stmt = select(DiseaseScan).order_by(DiseaseScan.created_at.desc(), DiseaseScan.id.desc())
    if farm_id is not None:
        stmt = stmt.where(DiseaseScan.farm_id == farm_id)
    stmt = stmt.limit(limit).offset(offset)
    return list(db.scalars(stmt).all())


def model_status() -> dict[str, Any]:
    """Contract §4 model-status payload; attempts a (blocking) model load."""
    predictor.ensure_loaded()
    return {
        "status": predictor.status,
        "model_name": MODEL_NAME,
        "architecture": ARCHITECTURE,
        "trained_on": TRAINED_ON,
        "num_classes": NUM_CLASSES,
        "reported_accuracy": REPORTED_ACCURACY,
        "labels": list(RAW_LABELS),
        "limitations": LIMITATIONS,
    }


def knowledge(name: Optional[str]) -> dict[str, Any]:
    """Bundled knowledge lookup for ``GET /api/disease/knowledge?name=``."""
    if not name or not str(name).strip():
        raise bad_request(
            "Query parameter `name` is required (a prediction label or key)."
        )
    entry = disease_knowledge.get_knowledge(str(name).strip())
    if entry is None:  # pragma: no cover - get_knowledge always returns something
        raise not_found("Knowledge entry")
    return {
        "name": entry.get("name") or str(name),
        "symptoms": entry.get("symptoms", ""),
        "causes": entry.get("causes", ""),
        "recommendations": entry.get("recommendations", ""),
        "key": entry.get("key"),
    }

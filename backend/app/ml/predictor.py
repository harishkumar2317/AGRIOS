"""Lazy, thread-safe singleton around the Hugging Face disease model.

Design goals:

* **Never block FastAPI startup.**  The model (~9 MB weights, ~19 s first
  load) is loaded on first use - either by an explicit blocking call
  (``ensure_loaded()``, used by ``GET /api/disease/model-status``) or by a
  background thread kicked off by ``is_ready`` / ``warmup()``.
* **Degrade gracefully.**  If torch, transformers, the network or the model
  itself fail, ``is_ready`` stays ``False``, ``status`` reports
  ``"not_configured"`` and ``predict()`` raises a clear
  :class:`~app.utils.errors.ApiError(503)`.  A prediction is *never* invented.
* **Single load attempt per process** guarded by a ``threading.Lock``; all
  callers wait on one ``threading.Event``.
"""
from __future__ import annotations

import logging
import os
import threading
from typing import Any

from app.config import settings
from app.ml.labels import (
    RAW_LABELS,
    crop_name_detected,
    is_healthy,
    prediction_key,
)
from app.utils.errors import ApiError

log = logging.getLogger("agrios.ml")

# --- Static metadata (contract section 4) ----------------------------------
MODEL_NAME = (
    "MobileNetV2 – PlantVillage "
    "(linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification)"
)
SHORT_MODEL_NAME = "MobileNetV2 – PlantVillage"
ARCHITECTURE = "MobileNetV2"
TRAINED_ON = "PlantVillage / New Plant Diseases Dataset"
NUM_CLASSES = 38
REPORTED_ACCURACY = 0.9541
LIMITATIONS = (
    "Trained on lab-quality PlantVillage leaf images. Field images with complex "
    "backgrounds, mixed lighting or overlapping leaves can reduce accuracy. "
    "This is a screening aid, not a replacement for an agronomist diagnosis."
)
UNAVAILABLE_DETAIL = (
    "The disease detection model is not available on this server "
    "(torch/transformers failed to import, or the model could not be loaded). "
    "Run `python scripts/download_model.py` and check HF_MODEL_ID / network "
    "access. No prediction will be invented."
)

_LOAD_TIMEOUT_S = 240.0


class DiseasePredictor:
    """Process-wide singleton wrapping the fine-tuned MobileNetV2 model."""

    def __init__(self) -> None:
        self._load_lock = threading.Lock()
        self._loaded_event = threading.Event()
        self._started = False
        self._model: Any = None
        self._labels: list[str] = list(RAW_LABELS)
        self._error: str | None = None

    # -- state ------------------------------------------------------------
    @property
    def status(self) -> str:
        """``"ready"`` once the model is in memory, else ``"not_configured"``."""
        return "ready" if self._model is not None else "not_configured"

    @property
    def is_ready(self) -> bool:
        """True when the model is loaded successfully.

        Triggers a non-blocking background load on first access so warm-up
        never stalls a request (and never blocks startup).
        """
        if self._model is not None:
            return True
        if self._error is not None:
            return False
        self.warmup()
        return False

    @property
    def labels(self) -> list[str]:
        return list(self._labels)

    @property
    def num_classes(self) -> int:
        return len(self._labels) if self._model is not None else NUM_CLASSES

    @property
    def model_name(self) -> str:
        return MODEL_NAME

    @property
    def reported_accuracy(self) -> float:
        return REPORTED_ACCURACY

    @property
    def last_error(self) -> str | None:
        return self._error

    # -- loading ----------------------------------------------------------
    def warmup(self) -> bool:
        """Kick off a background load if it has not started yet (never blocks)."""
        if self._model is not None or self._error is not None:
            return self._model is not None
        self._start_load()
        return False

    def ensure_loaded(self, timeout: float = _LOAD_TIMEOUT_S) -> bool:
        """Block until a load attempt finishes. True when the model is ready."""
        if self._model is not None:
            return True
        if self._error is not None:
            return False
        self._start_load()
        self._loaded_event.wait(timeout)
        return self._model is not None

    def _start_load(self) -> None:
        """Start the single background load thread (idempotent, lock-guarded)."""
        with self._load_lock:
            if self._started:
                return
            self._started = True
            threading.Thread(
                target=self._load_in_thread, name="disease-model-load", daemon=True
            ).start()

    def _load_in_thread(self) -> None:
        try:
            self._load_once()
        finally:
            self._loaded_event.set()

    def _load_once(self) -> None:
        """Single load attempt. Records ``self._error`` on any failure."""
        if self._model is not None:
            return
        try:
            import torch
            from transformers import AutoModelForImageClassification

            # Keep the API responsive while the model runs inference.
            torch.set_num_threads(max(1, min(4, (os.cpu_count() or 2) // 2)))

            model = None
            try:  # prefer the local cache - works fully offline
                model = AutoModelForImageClassification.from_pretrained(
                    settings.hf_model_id, local_files_only=True
                )
            except Exception:
                model = AutoModelForImageClassification.from_pretrained(
                    settings.hf_model_id
                )
            model.eval()

            labels = self._labels_from_config(model)
            self._labels = labels
            self._model = model
            self._error = None
            log.info(
                "Disease model loaded: %s (%d classes)",
                settings.hf_model_id,
                len(labels),
            )
        except Exception as exc:  # torch/transformers/network/cache problems
            self._model = None
            self._error = f"{type(exc).__name__}: {exc}"
            log.warning("Disease model unavailable: %s", self._error)

    @staticmethod
    def _labels_from_config(model: Any) -> list[str]:
        try:
            id2label = model.config.id2label
            pairs = sorted(
                (int(idx), str(name)) for idx, name in id2label.items()
            )
            names = [name for _, name in pairs]
            if len(names) == NUM_CLASSES:
                return names
        except Exception:  # pragma: no cover - config quirks
            pass
        return list(RAW_LABELS)

    def _require_model(self) -> Any:
        if self._model is not None:
            return self._model
        if not self.ensure_loaded() or self._model is None:
            detail = UNAVAILABLE_DETAIL
            if self._error:
                detail += f" (load error: {self._error})"
            raise ApiError(503, detail)
        return self._model

    # -- inference --------------------------------------------------------
    def predict(self, image_bytes: bytes) -> dict[str, Any]:
        """Run disease classification on raw image bytes.

        Returns a dict with ``prediction``, ``prediction_key``,
        ``confidence``, ``is_healthy``, ``crop_name_detected`` and ``top3``.

        Raises:
            ApiError(503): the model is not available - never fabricates a
                prediction.
            ApiError(400): the bytes cannot be decoded / processed.
        """
        model = self._require_model()

        try:
            from app.ml import preprocess
            import torch

            tensor = preprocess.preprocess_image(image_bytes)
            with torch.inference_mode():
                outputs = model(tensor)
                logits = getattr(outputs, "logits", outputs)
                probs = torch.softmax(logits, dim=1)[0]
        except ApiError:
            raise
        except Exception as exc:
            raise ApiError(
                400, f"The image could not be processed: {type(exc).__name__}: {exc}"
            ) from exc

        probabilities = probs.detach().cpu().tolist()
        labels = self._labels
        ranked = sorted(
            range(len(probabilities)), key=lambda i: probabilities[i], reverse=True
        )[:3]

        best = ranked[0]
        top3 = [
            {
                "label": labels[i],
                "confidence": round(float(probabilities[i]), 4),
            }
            for i in ranked
        ]
        label = labels[best]
        return {
            "prediction": label,
            "prediction_key": prediction_key(label),
            "confidence": round(float(probabilities[best]), 4),
            "is_healthy": is_healthy(label),
            "crop_name_detected": crop_name_detected(label),
            "top3": top3,
        }

    def metadata(self) -> dict[str, Any]:
        """Contract-shaped model status payload (works even when not loaded)."""
        return {
            "status": self.status,
            "model_name": MODEL_NAME,
            "architecture": ARCHITECTURE,
            "trained_on": TRAINED_ON,
            "num_classes": NUM_CLASSES,
            "reported_accuracy": REPORTED_ACCURACY,
            "labels": list(RAW_LABELS),
            "limitations": LIMITATIONS,
        }


# Module-level singleton (imported by the API layer and /api/health).
predictor = DiseasePredictor()

if settings.model_load_on_startup:  # explicit opt-in, still non-blocking
    predictor.warmup()

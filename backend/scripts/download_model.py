"""Download / verify the Hugging Face plant-disease model used by AgriOS.

Usage:
    python scripts/download_model.py

Exits with code 0 when the model (config + weights) is present and can be
loaded by ``transformers``; non-zero otherwise.
"""
from __future__ import annotations

import sys
from pathlib import Path

# Allow running the script from anywhere: make `backend/` importable.
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


def main() -> int:
    from app.config import settings

    model_id = settings.hf_model_id
    print(f"Model id      : {model_id}")
    print(f"Cache dir     : {settings.model_cache_dir}")

    try:
        from huggingface_hub import snapshot_download
    except Exception as exc:
        print(f"[FAIL] huggingface_hub is not available: {exc}")
        return 1

    try:
        path = snapshot_download(repo_id=model_id)
        print(f"[OK]   Snapshot cached at: {path}")
    except Exception as exc:
        print(f"[FAIL] Could not download the model: {type(exc).__name__}: {exc}")
        print("       Check your network, or pre-populate the HF cache.")
        return 1

    try:
        from transformers import AutoConfig, AutoModelForImageClassification
    except Exception as exc:
        print(f"[FAIL] transformers is not available: {exc}")
        return 1

    try:
        config = AutoConfig.from_pretrained(model_id, local_files_only=True)
        print(f"[OK]   Config loaded: {config.__class__.__name__}, "
              f"{config.num_labels} classes")
    except Exception as exc:
        print(f"[FAIL] Config could not be loaded: {type(exc).__name__}: {exc}")
        return 1

    try:
        model = AutoModelForImageClassification.from_pretrained(
            model_id, local_files_only=True
        )
        model.eval()
        n_params = sum(p.numel() for p in model.parameters())
        print(f"[OK]   Weights loaded: {n_params:,} parameters")
    except Exception as exc:
        print(f"[FAIL] Weights could not be loaded: {type(exc).__name__}: {exc}")
        return 1

    print("Disease model is ready. /api/disease/model-status should report 'ready'.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

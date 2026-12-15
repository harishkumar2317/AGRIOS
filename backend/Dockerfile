# AgriOS API — production image for Render (or any Docker host).
#
# Build context is the REPO ROOT (render.yaml leaves dockerContext at the
# default), so paths below are relative to the repository root.
FROM python:3.12-slim

# PYTHONUNBUFFERED: log lines reach Render immediately.
# Thread caps: the free instance has 0.1 CPU / 512 MB — single-threaded BLAS
# keeps the PyTorch model inside the memory budget.
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HF_HOME=/app/ml_artifacts \
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    TOKENIZERS_PARALLELISM=false

WORKDIR /app

# CPU-only PyTorch (~200 MB) instead of the multi-GB CUDA build. The wheel
# index hosts the full dependency closure (filelock, sympy, …), so --index-url
# alone is enough and no NVIDIA packages are ever pulled in.
RUN pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu

# Requirements first (cached layer): everything else, torch already satisfies
# the torch>=2.2 / torchvision>=0.17 pins.
COPY backend/requirements.txt ./requirements.txt
RUN pip install -r requirements.txt

# Application code. backend/.env is excluded by .dockerignore — on Render all
# configuration arrives as environment variables (DATABASE_URL, CORS_ORIGINS…).
COPY backend/ ./

RUN mkdir -p uploads ml_artifacts

# Render assigns $PORT and runs the image CMD (no pre-deploy command on the
# free plan), so migrations + idempotent demo seed run here before uvicorn.
# seed.py upserts, so restarts never duplicate data.
EXPOSE 10000
CMD ["/bin/sh", "-c", "alembic upgrade head && python scripts/seed.py && exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1"]

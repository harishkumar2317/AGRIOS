"""Minimal in-process sliding-window rate limiter (per client IP).

Kept dependency-free on purpose; good enough for a demo deployment without auth.
"""
from __future__ import annotations

import threading
import time
from collections import deque

from fastapi import Request

from app.config import settings
from app.utils.errors import ApiError

_lock = threading.Lock()
_hits: dict[str, deque[float]] = {}


def client_key(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    if request.client:
        return request.client.host
    return "unknown"


def check_rate_limit(request: Request) -> None:
    now = time.monotonic()
    window = float(settings.rate_limit_window)
    limit = settings.rate_limit_requests
    key = client_key(request)

    with _lock:
        bucket = _hits.setdefault(key, deque())
        while bucket and now - bucket[0] > window:
            bucket.popleft()
        if len(bucket) >= limit:
            retry_in = int(window - (now - bucket[0])) + 1
            raise ApiError(
                429,
                f"Too many requests. Try again in {retry_in} seconds.",
            )
        bucket.append(now)

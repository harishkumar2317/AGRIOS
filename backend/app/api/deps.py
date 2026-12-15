"""Shared FastAPI dependencies for all routers."""
from __future__ import annotations

from fastapi import Query
from sqlalchemy.orm import Session

from app.database import get_db  # re-exported for convenience
from app.models import Farm
from app.utils.errors import not_found

__all__ = ["get_db", "resolve_farm_id", "Pagination"]


def resolve_farm_id(db: Session, farm_id: int | None) -> int:
    """Return the requested farm id, or the default demo farm when omitted.

    Every endpoint accepts `farm_id` optionally so the app is usable without
    any configuration. If no farm exists at all, a clear 404 is raised rather
    than silently inventing data.
    """
    if farm_id is not None:
        farm = db.get(Farm, farm_id)
        if farm is None:
            raise not_found("Farm")
        return farm.id

    farm = (
        db.query(Farm)
        .order_by(Farm.is_default.desc(), Farm.id.asc())
        .first()
    )
    if farm is None:
        raise not_found("Farm (run `python scripts/seed.py` to create the demo farm)")
    return farm.id


class Pagination:
    """Reusable limit/offset query parameters."""

    def __init__(
        self,
        limit: int = Query(100, ge=1, le=500, description="Max rows to return"),
        offset: int = Query(0, ge=0, description="Rows to skip"),
    ) -> None:
        self.limit = limit
        self.offset = offset

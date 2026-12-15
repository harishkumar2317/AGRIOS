"""Input / upload validation helpers."""
from __future__ import annotations

import datetime as dt
import io
from typing import Any

from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError

from app.config import settings
from app.utils.errors import ApiError, bad_request


class ApiErrorPayloadTooLarge(ApiError):
    def __init__(self) -> None:
        super().__init__(413, "File exceeds the 5 MB upload limit.")

MAX_IMAGE_PIXELS = 40_000_000  # ~40 MP, guards decompression bombs


def validate_image_upload(file: UploadFile) -> bytes:
    """Validate type + size of an uploaded image and return its bytes.

    Raises ApiError(400/413/415). Never trusts the client-supplied content type.
    """
    if file is None:
        raise bad_request("No file was uploaded.")

    content_type = (file.content_type or "").lower()
    if content_type not in settings.allowed_image_types:
        raise bad_request(
            "Unsupported file type. Allowed: "
            + ", ".join(settings.allowed_image_types)
        )

    # Stream-read with a hard cap so a huge body never lands in memory.
    max_bytes = settings.max_upload_bytes
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = file.file.read(64 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise ApiErrorPayloadTooLarge()
        chunks.append(chunk)
    data = b"".join(chunks)

    if total == 0:
        raise bad_request("The uploaded file is empty.")

    # The declared MIME type can lie — verify it really decodes as an image.
    try:
        with Image.open(io.BytesIO(data)) as img:
            img.verify()
        with Image.open(io.BytesIO(data)) as img:
            width, height = img.size
            fmt = (img.format or "").lower()
    except (UnidentifiedImageError, OSError, ValueError):
        raise bad_request("The uploaded file is not a valid image.")

    if width * height > MAX_IMAGE_PIXELS:
        raise bad_request("Image resolution is too high.")

    allowed_formats = {"jpeg", "png", "webp", "bmp"}
    if fmt not in allowed_formats:
        raise bad_request(f"Unsupported image format '{fmt}'.")

    return data


def parse_date(value: Any, field: str) -> dt.date:
    if value in (None, ""):
        raise bad_request(f"{field} is required.")
    if isinstance(value, dt.datetime):
        return value.date()
    if isinstance(value, dt.date):
        return value
    try:
        return dt.date.fromisoformat(str(value)[:10])
    except ValueError:
        raise bad_request(f"{field} must be an ISO date (YYYY-MM-DD).")


def clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))

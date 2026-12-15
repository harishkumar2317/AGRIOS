"""Manual image preprocessing for the PlantVillage MobileNetV2 model.

``AutoImageProcessor`` fails on this repository (it ships a legacy
``MobileNetV2FeatureExtractor`` config), so the exact preprocessing the
model expects is implemented here by hand:

1. convert to RGB
2. resize the shortest edge to 256 px (bicubic, aspect ratio kept)
3. centre-crop 224 x 224
4. scale to [0, 1]
5. normalise to [-1, 1]  ((x - 0.5) / 0.5)
6. HWC -> CHW with a batch dimension

The result is a float32 tensor of shape ``(1, 3, 224, 224)`` whose values
all lie in ``[-1, 1]``.
"""
from __future__ import annotations

import io

import numpy as np
from PIL import Image

INPUT_SIZE = 224
RESIZE_SHORT_EDGE = 256

try:  # torch is a hard dependency at predict time, but keep import soft so
    import torch  # the package can be imported (and status reported) without it.
except Exception:  # pragma: no cover - torch is installed in this environment
    torch = None  # type: ignore[assignment]


def load_rgb(image_bytes: bytes) -> Image.Image:
    """Decode raw bytes into an RGB PIL image."""
    with Image.open(io.BytesIO(image_bytes)) as img:
        return img.convert("RGB")


def resize_shortest_edge(img: Image.Image, size: int = RESIZE_SHORT_EDGE) -> Image.Image:
    """Resize so the shortest edge is ``size`` px, keeping the aspect ratio."""
    width, height = img.size
    if width <= 0 or height <= 0:
        raise ValueError("Image has zero dimension.")
    if width < height:
        new_width = size
        new_height = max(size, int(round(height * size / width)))
    else:
        new_height = size
        new_width = max(size, int(round(width * size / height)))
    return img.resize((new_width, new_height), Image.BICUBIC)


def centre_crop(img: Image.Image, size: int = INPUT_SIZE) -> Image.Image:
    """Centre crop a ``size`` x ``size`` square (images are already >= size)."""
    width, height = img.size
    left = max(0, (width - size) // 2)
    top = max(0, (height - size) // 2)
    return img.crop((left, top, left + size, top + size))


def to_chw_tensor(img: Image.Image) -> "torch.Tensor":
    """HWC uint8 image -> normalised (1, 3, 224, 224) float32 tensor in [-1, 1]."""
    if torch is None:  # pragma: no cover
        raise RuntimeError("torch is not available")
    arr = np.asarray(img, dtype=np.float32) / 255.0          # [0, 1]
    arr = (arr - 0.5) / 0.5                                   # [-1, 1]
    arr = np.ascontiguousarray(arr.transpose(2, 0, 1))        # HWC -> CHW
    return torch.from_numpy(arr).unsqueeze(0)


def preprocess_image(image_bytes: bytes) -> "torch.Tensor":
    """Full pipeline: raw upload bytes -> model-ready tensor (1, 3, 224, 224)."""
    img = load_rgb(image_bytes)
    img = resize_shortest_edge(img, RESIZE_SHORT_EDGE)
    img = centre_crop(img, INPUT_SIZE)
    tensor = to_chw_tensor(img)
    # Sanity checks: shape and value range are part of the model contract.
    assert tuple(tensor.shape) == (1, 3, INPUT_SIZE, INPUT_SIZE)
    assert float(tensor.min()) >= -1.0 and float(tensor.max()) <= 1.0
    return tensor

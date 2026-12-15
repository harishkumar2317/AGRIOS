"""Stable label metadata for the PlantVillage MobileNetV2 disease model.

The Hugging Face model exposes 38 raw string labels (e.g.
``"Tomato with Late Blight"``).  The rest of AgriOS (database rows, the
frontend, the knowledge base) keys off deterministic *prediction keys*
(``"tomato_late_blight"``) instead of the raw strings, so that label
wording changes can never break stored data.

Everything in this module is pure data + pure functions: no torch, no
network, no I/O.
"""
from __future__ import annotations

# The 38 classes of `linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification`
# in index order (matches the model's ``config.id2label``).
RAW_LABELS: list[str] = [
    "Apple Scab",
    "Apple with Black Rot",
    "Cedar Apple Rust",
    "Healthy Apple",
    "Healthy Blueberry Plant",
    "Cherry with Powdery Mildew",
    "Healthy Cherry Plant",
    "Corn (Maize) with Cercospora and Gray Leaf Spot",
    "Corn (Maize) with Common Rust",
    "Corn (Maize) with Northern Leaf Blight",
    "Healthy Corn (Maize) Plant",
    "Grape with Black Rot",
    "Grape with Esca (Black Measles)",
    "Grape with Isariopsis Leaf Spot",
    "Healthy Grape Plant",
    "Orange with Citrus Greening",
    "Peach with Bacterial Spot",
    "Healthy Peach Plant",
    "Bell Pepper with Bacterial Spot",
    "Healthy Bell Pepper Plant",
    "Potato with Early Blight",
    "Potato with Late Blight",
    "Healthy Potato Plant",
    "Healthy Raspberry Plant",
    "Healthy Soybean Plant",
    "Squash with Powdery Mildew",
    "Strawberry with Leaf Scorch",
    "Healthy Strawberry Plant",
    "Tomato with Bacterial Spot",
    "Tomato with Early Blight",
    "Tomato with Late Blight",
    "Tomato with Leaf Mold",
    "Tomato with Septoria Leaf Spot",
    "Tomato with Spider Mites or Two-spotted Spider Mite",
    "Tomato with Target Spot",
    "Tomato Yellow Leaf Curl Virus",
    "Tomato Mosaic Virus",
    "Healthy Tomato Plant",
]

# Raw label -> stable snake_case prediction key.
LABEL_TO_KEY: dict[str, str] = {
    "Apple Scab": "apple_scab",
    "Apple with Black Rot": "apple_black_rot",
    "Cedar Apple Rust": "cedar_apple_rust",
    "Healthy Apple": "apple_healthy",
    "Healthy Blueberry Plant": "blueberry_healthy",
    "Cherry with Powdery Mildew": "cherry_powdery_mildew",
    "Healthy Cherry Plant": "cherry_healthy",
    "Corn (Maize) with Cercospora and Gray Leaf Spot": "corn_cercospora_gray_leaf_spot",
    "Corn (Maize) with Common Rust": "corn_common_rust",
    "Corn (Maize) with Northern Leaf Blight": "corn_northern_leaf_blight",
    "Healthy Corn (Maize) Plant": "corn_healthy",
    "Grape with Black Rot": "grape_black_rot",
    "Grape with Esca (Black Measles)": "grape_esca",
    "Grape with Isariopsis Leaf Spot": "grape_isariopsis_leaf_spot",
    "Healthy Grape Plant": "grape_healthy",
    "Orange with Citrus Greening": "orange_citrus_greening",
    "Peach with Bacterial Spot": "peach_bacterial_spot",
    "Healthy Peach Plant": "peach_healthy",
    "Bell Pepper with Bacterial Spot": "bell_pepper_bacterial_spot",
    "Healthy Bell Pepper Plant": "bell_pepper_healthy",
    "Potato with Early Blight": "potato_early_blight",
    "Potato with Late Blight": "potato_late_blight",
    "Healthy Potato Plant": "potato_healthy",
    "Healthy Raspberry Plant": "raspberry_healthy",
    "Healthy Soybean Plant": "soybean_healthy",
    "Squash with Powdery Mildew": "squash_powdery_mildew",
    "Strawberry with Leaf Scorch": "strawberry_leaf_scorch",
    "Healthy Strawberry Plant": "strawberry_healthy",
    "Tomato with Bacterial Spot": "tomato_bacterial_spot",
    "Tomato with Early Blight": "tomato_early_blight",
    "Tomato with Late Blight": "tomato_late_blight",
    "Tomato with Leaf Mold": "tomato_leaf_mold",
    "Tomato with Septoria Leaf Spot": "tomato_septoria_leaf_spot",
    "Tomato with Spider Mites or Two-spotted Spider Mite": "tomato_spider_mites",
    "Tomato with Target Spot": "tomato_target_spot",
    "Tomato Yellow Leaf Curl Virus": "tomato_yellow_leaf_curl_virus",
    "Tomato Mosaic Virus": "tomato_mosaic_virus",
    "Healthy Tomato Plant": "tomato_healthy",
}

KEY_TO_LABEL: dict[str, str] = {v: k for k, v in LABEL_TO_KEY.items()}

# Labels that carry no "X with Y" structure - crop name needs a special case.
_CROP_OVERRIDES: dict[str, str] = {
    "Apple Scab": "Apple",
    "Cedar Apple Rust": "Apple",
    "Tomato Yellow Leaf Curl Virus": "Tomato",
    "Tomato Mosaic Virus": "Tomato",
}

# "Healthy <Crop> Plant" variants whose crop name differs from the plain word.
_HEALTHY_CROP_NAMES: dict[str, str] = {
    "Healthy Apple": "Apple",
    "Healthy Blueberry Plant": "Blueberry",
    "Healthy Cherry Plant": "Cherry",
    "Healthy Corn (Maize) Plant": "Corn (Maize)",
    "Healthy Grape Plant": "Grape",
    "Healthy Peach Plant": "Peach",
    "Healthy Bell Pepper Plant": "Bell Pepper",
    "Healthy Potato Plant": "Potato",
    "Healthy Raspberry Plant": "Raspberry",
    "Healthy Soybean Plant": "Soybean",
    "Healthy Strawberry Plant": "Strawberry",
    "Healthy Tomato Plant": "Tomato",
}


def prediction_key(label: str) -> str:
    """Map a raw model label to its stable snake_case key.

    Falls back to a deterministic slug for unknown labels so a model swap
    with new classes still produces usable keys.
    """
    if label in LABEL_TO_KEY:
        return LABEL_TO_KEY[label]
    slug = label.lower()
    for ch in "()[]{}.,/'":
        slug = slug.replace(ch, " ")
    slug = slug.replace(" with ", " ")
    slug = "_".join(w for w in slug.split() if w not in {"or", "and", "the", "of"})
    return slug.strip("_") or "unknown"


def is_healthy(label: str) -> bool:
    """True when the label denotes a healthy plant."""
    return label.startswith("Healthy ")


def crop_name_detected(label: str) -> str:
    """Extract the crop from a raw label.

    "Tomato with Late Blight" -> "Tomato"
    "Healthy Corn (Maize) Plant" -> "Corn (Maize)"
    "Tomato Yellow Leaf Curl Virus" -> "Tomato"
    """
    if label in _HEALTHY_CROP_NAMES:
        return _HEALTHY_CROP_NAMES[label]
    if label in _CROP_OVERRIDES:
        return _CROP_OVERRIDES[label]
    if " with " in label:
        return label.split(" with ", 1)[0].strip()
    if label.startswith("Healthy "):
        name = label[len("Healthy "):].strip()
        if name.endswith(" Plant"):
            name = name[: -len(" Plant")]
        return name
    return label.split()[0] if label.split() else label


def all_labels() -> list[str]:
    """The 38 raw labels in model index order."""
    return list(RAW_LABELS)

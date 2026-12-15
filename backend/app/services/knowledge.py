"""Bundled agronomic reference data for AgriOS (no network required).

Contents
--------
1. **Crop water need** – FAO-56 style crop coefficients (Kc) per growth
   stage, used by the irrigation estimator together with a typical
   reference evapotranspiration (ETo).
2. **Irrigation decision thresholds** – explicit, auditable rule inputs.
3. **TNAU fertilizer reference** – published Tamil Nadu Agricultural
   University Agritech recommendations for Tomato, Onion, Brinjal, Okra,
   Maize, Cotton, Rice, Chilli and Groundnut, transcribed per growth stage
   with the citation attached to every entry.

The fertilizer rows are *published recommendations*, not calculations:
they are transcribed from the TNAU Agritech Portal (agritech.tnau.ac.in,
including archived captures of pages since removed) so no number in this
module is invented.  Crops without a bundled entry must never be guessed –
the service returns a clear "run a soil test" message instead.
"""
from __future__ import annotations

# ---------------------------------------------------------------------------
# 1. Crop water need (FAO-56 style Kc by growth stage)
# ---------------------------------------------------------------------------
# Reference ETo used when no local weather is available.  Typical dry-season
# ETo for Tamil Nadu plains is 4–6 mm/day; 5.0 is used as a transparent
# reference and is always named in the `water_estimate_basis` string.
DEFAULT_ETO_MM = 5.0

# Liters of water covering 1 mm over 1 acre (1 acre = 4046.86 m²).
LITERS_PER_ACRE_MM = 4046.86

# Growth stages used by the Crop model.
GROWTH_STAGES = ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"]

# Kc per stage.  Values follow FAO-56 crop coefficient ranges
# (initial / development / mid / late season) mapped onto AgriOS stages.
CROP_WATER_NEED: dict[str, dict[str, float]] = {
    "tomato": {"seedling": 0.4, "vegetative": 0.7, "flowering": 1.0,
               "fruiting": 1.15, "maturity": 0.9, "harvested": 0.7},
    "onion": {"seedling": 0.6, "vegetative": 0.9, "flowering": 1.05,
              "fruiting": 1.05, "maturity": 0.8, "harvested": 0.6},
    "brinjal": {"seedling": 0.4, "vegetative": 0.7, "flowering": 1.0,
                "fruiting": 1.1, "maturity": 0.9, "harvested": 0.7},
    "okra": {"seedling": 0.4, "vegetative": 0.7, "flowering": 1.0,
             "fruiting": 1.1, "maturity": 0.9, "harvested": 0.7},
    "chilli": {"seedling": 0.4, "vegetative": 0.7, "flowering": 1.0,
               "fruiting": 1.1, "maturity": 0.9, "harvested": 0.7},
    "corn": {"seedling": 0.3, "vegetative": 0.7, "flowering": 1.15,
             "fruiting": 1.2, "maturity": 0.7, "harvested": 0.5},
    "maize": {"seedling": 0.3, "vegetative": 0.7, "flowering": 1.15,
              "fruiting": 1.2, "maturity": 0.7, "harvested": 0.5},
    "cotton": {"seedling": 0.4, "vegetative": 0.8, "flowering": 1.1,
               "fruiting": 1.2, "maturity": 0.8, "harvested": 0.6},
    "rice": {"seedling": 1.05, "vegetative": 1.1, "flowering": 1.2,
             "fruiting": 1.2, "maturity": 0.9, "harvested": 0.8},
    "groundnut": {"seedling": 0.5, "vegetative": 0.8, "flowering": 1.0,
                  "fruiting": 1.15, "maturity": 0.75, "harvested": 0.6},
}

# Conservative fallback when the crop is unknown (medium-season vegetables).
DEFAULT_STAGE_KC: dict[str, float] = {
    "seedling": 0.5,
    "vegetative": 0.7,
    "flowering": 1.0,
    "fruiting": 1.1,
    "maturity": 0.85,
    "harvested": 0.6,
}

# ---------------------------------------------------------------------------
# 2. Irrigation decision thresholds (explicit rule inputs)
# ---------------------------------------------------------------------------
IRRIGATION_THRESHOLDS = {
    "moisture_low_percent": 40.0,     # below this the root zone is dry
    "moisture_high_percent": 70.0,    # at/above this the soil is wet enough
    "rain_probability_high": 0.65,    # 24 h rain probability that defers irrigation
    "rain_probability_moderate": 0.45,
    "recent_rainfall_mm": 10.0,       # last-7-day rainfall that counts as "recent rain"
    "rainfall_lookback_days": 7,
}

# ---------------------------------------------------------------------------
# 3. TNAU Agritech fertilizer reference
# ---------------------------------------------------------------------------
TNAU_SOURCE_PREFIX = "TNAU Agritech Portal"
BUNDLED_VERSION = "bundled reference data (v2024)"

# Common alias -> canonical crop key used by the API.
CROP_ALIASES: dict[str, str] = {
    "tomato": "Tomato", "thakkali": "Tomato",
    "onion": "Onion", "vengayam": "Onion", "big onion": "Onion",
    "bellary onion": "Onion", "small onion": "Onion", "shallot": "Onion",
    "brinjal": "Brinjal", "eggplant": "Brinjal", "aubergine": "Brinjal",
    "kathirikai": "Brinjal",
    "okra": "Okra", "bhendi": "Okra", "bhindi": "Okra", "ladies finger": "Okra",
    "chilli": "Chilli", "chili": "Chilli", "red chilli": "Chilli",
    "capsicum": "Chilli", "milagai": "Chilli",
    "corn": "Corn (Maize)", "maize": "Corn (Maize)", "sweet corn": "Corn (Maize)",
    "cotton": "Cotton", "karanam": "Cotton",
    "rice": "Rice", "paddy": "Rice", "ponni": "Rice",
    "groundnut": "Groundnut", "nilakadalai": "Groundnut", "peanut": "Groundnut",
}


def _tnau_source(crop_key: str, scientific_name: str) -> str:
    return (
        f"{TNAU_SOURCE_PREFIX} – {crop_key} ({scientific_name}) nutrient "
        f"recommendation, {BUNDLED_VERSION}"
    )


def _row(stage: str, recommendation: str, products: str, dosage: str,
         notes: str = "") -> dict[str, str]:
    return {
        "stage": stage,
        "recommendation": recommendation,
        "products": products,
        "dosage": dosage,
        "notes": notes,
    }


TNAU_FERTILIZER: dict[str, dict] = {
    # ------------------------------------------------------------------ #
    "Tomato": {
        "scientific_name": "Solanum lycopersicum",
        "npk_total": "100:50:50 kg N:P:K per hectare + 25 t FYM/ha",
        "source": _tnau_source("Tomato", "Solanum lycopersicum"),
        "stages": [
            _row(
                "Basal (at transplanting)",
                "Incorporate FYM and apply one third of N with the full dose of "
                "P and K before transplanting.",
                "FYM (25 t/ha) + DAP or SSP for P + MOP or SOP for K + urea for N",
                "FYM 25 t/ha; N 33 kg + P 50 kg + K 50 kg/ha (of the 100:50:50 total)",
                "Mix biofertilizers (Azospirillum + Phosphobacteria, 2 kg/ha each) "
                "with the FYM if available. Apply lime only if the soil test says so.",
            ),
            _row(
                "Vegetative (30 DAT)",
                "Top-dress the second third of N to support canopy growth and "
                "keep the plant stress-free before flowering.",
                "Urea (or ammonium sulphate on acidic soils)",
                "N 33 kg/ha",
                "Irrigate immediately after application; do not place urea against "
                "the stem.",
            ),
            _row(
                "Flowering / first fruit set",
                "Apply the final third of N at first flower/fruit set to support "
                "fruit loading; ensure K is available for fruit quality.",
                "Urea + MOP (if K was not fully applied at basal)",
                "N 34 kg/ha (+ balance of K if soil test indicates)",
                "Do not increase N after fruit set – excess N delays ripening and "
                "increases pest/disease risk. Foliar micronutrients (boron, calcium) "
                "only per soil/leaf test and local advice.",
            ),
            _row(
                "Maintenance (harvest period)",
                "Continue split N only if the canopy pales; keep irrigation even "
                "to avoid blossom-end rot and cracking.",
                "Urea (fertilizer solution / drip)",
                "As per crop vigour and soil test – not a fixed dose",
                "Stop nitrogen 2–3 weeks before the final harvest.",
            ),
        ],
    },
    "Onion": {
        "scientific_name": "Allium cepa",
        "npk_total": "100:150:75 kg N:P:K per hectare (Bellary onion schedule) + 25 t FYM/ha",
        "source": _tnau_source("Onion", "Allium cepa"),
        "stages": [
            _row(
                "Basal (at sowing/transplanting)",
                "Incorporate FYM and apply the full basal dose of N, P and K "
                "together with biofertilizers.",
                "FYM (25 t/ha) + DAP/SSP for P + MOP for K + urea for N + ZnSO4",
                "FYM 25 t/ha; N 50 kg + P 150 kg + K 75 kg/ha; ZnSO4 50 kg/ha; "
                "Azospirillum 2 kg/ha + Phosphobacteria 2 kg/ha (as published by TNAU)",
                "For small onion (shallot) the published schedule is N 30 + P 60 + "
                "K 30 kg/ha basal with FYM 25 t/ha.",
            ),
            _row(
                "Top-dressing (30 DAP)",
                "Apply the remaining half of N as a top-dress to drive bulb "
                "development.",
                "Urea",
                "N 50 kg/ha at 30 days after planting",
                "Split irrigations around bulb formation; avoid excess N which "
                "delays maturity.",
            ),
        ],
    },
    "Brinjal": {
        "scientific_name": "Solanum melongena",
        "npk_total": "100:50:30 kg N:P:K per hectare",
        "source": _tnau_source("Brinjal", "Solanum melongena"),
        "stages": [
            _row(
                "Basal (at transplanting)",
                "Apply half of N and the full doses of P and K at transplanting "
                "with biofertilizers.",
                "Urea + DAP/SSP + MOP; Azospirillum + Phosphobacteria",
                "N 50 kg + P 50 kg + K 30 kg/ha; Azospirillum 2 kg/ha + "
                "Phosphobacteria 2 kg/ha at planting",
                "Add FYM 20–25 t/ha at incorporation where available (general "
                "TNAU vegetable practice).",
            ),
            _row(
                "Vegetative (30 DAT)",
                "Top-dress the balance of N after the plants are established.",
                "Urea",
                "N 50 kg/ha at 30 days after transplanting",
                "Basal application may be delayed to the 25th day if transplanting "
                "work was missed, as per TNAU note.",
            ),
            _row(
                "Flowering / fruiting",
                "Maintain even moisture and nutrition; do not add extra N unless "
                "the canopy is pale.",
                "Fertilizer solution through drip if used",
                "As per soil test / crop vigour",
                "Micronutrient mixture 12.5 kg/ha enriched in FYM where the soil "
                "is deficient (TNAU micronutrient note).",
            ),
        ],
    },
    "Okra": {
        "scientific_name": "Abelmoschus esculentus",
        "npk_total": "40:50:30 kg N:P:K per hectare + 25 t FYM/ha",
        "source": _tnau_source("Okra", "Abelmoschus esculentus"),
        "stages": [
            _row(
                "Basal (at sowing)",
                "Incorporate FYM and apply the basal N, P and K with biofertilizers "
                "mixed in FYM before sowing.",
                "FYM (25 t/ha) + DAP/SSP + MOP + urea; Azospirillum + "
                "Phosphobacterium",
                "FYM 25 t/ha; N 20 kg + P 50 kg + K 30 kg/ha; Azospirillum and "
                "Phosphobacterium 2 kg/ha each mixed with 100 kg FYM",
                "Published TNAU schedule (horticulture fertilizer schedule).",
            ),
            _row(
                "Vegetative (30 DAS)",
                "Top-dress the balance of N after emergence/establishment.",
                "Urea",
                "N 20 kg/ha at 30 days after sowing",
                "Keep the phosphobacteria/Azospirillum inoculation undisturbed.",
            ),
            _row(
                "Flowering / fruiting",
                "Maintain steady moisture; light top-dressings only if the crop "
                "is pale and growing slowly.",
                "Urea / water-soluble fertilizer through drip",
                "As per soil test – no fixed published dose",
                "Excess N increases leaf growth at the cost of pods.",
            ),
        ],
    },
    "Chilli": {
        "scientific_name": "Capsicum annuum",
        "npk_total": "120:60:30 kg N:P:K per hectare + 25 t FYM/ha",
        "source": _tnau_source("Chilli", "Capsicum annuum"),
        "stages": [
            _row(
                "Basal (at transplanting)",
                "Incorporate FYM and apply basal N, P and K at planting.",
                "FYM (25 t/ha) + DAP/SSP + MOP + urea",
                "FYM 25 t/ha; N 30 kg + P 60 kg + K 30 kg/ha",
                "Azospirillum + Phosphobacteria 2 kg/ha each with FYM where used.",
            ),
            _row(
                "Vegetative (30 DAT)",
                "First top-dressing of N to build the frame of the plant.",
                "Urea",
                "N 30 kg/ha at 30 days",
                "Apply near the root zone and irrigate.",
            ),
            _row(
                "Flowering (60 DAT)",
                "Second top-dressing of N at flowering.",
                "Urea",
                "N 30 kg/ha at 60 days",
                "Potassium as potassium sulphate improves pod quality "
                "(TNAU note).",
            ),
            _row(
                "Fruit set / pickling (90 DAT)",
                "Third top-dressing to sustain successive pickings.",
                "Urea",
                "N 30 kg/ha at 90 days",
                "Stop N if the crop is already lush or pest pressure is high.",
            ),
        ],
    },
    "Corn (Maize)": {
        "scientific_name": "Zea mays",
        "npk_total": "135:62.5:50 kg N:P:K per hectare (irrigated blanket) + 12.5 t FYM/ha",
        "source": _tnau_source("Maize", "Zea mays"),
        "stages": [
            _row(
                "Basal (before sowing)",
                "Incorporate FYM/compost with biofertilizers, then apply a quarter "
                "of N with the full doses of P2O5 and K2O in the furrow.",
                "FYM (12.5 t/ha) + DAP/SSP + MOP + urea; Azospirillum + "
                "Phosphobacteria (or Azophos 4 kg/ha)",
                "FYM 12.5 t/ha; N 34 kg + P2O5 62.5 kg + K2O 50 kg/ha of the "
                "135:62.5:50 total; ZnSO4 37.5 kg/ha",
                "Soil-test based dose (STCR) overrides this blanket dose wherever "
                "a soil test is available.",
            ),
            _row(
                "Vegetative (25 DAS)",
                "Apply half of the total N as the first top-dressing.",
                "Urea",
                "N 67.5 kg/ha at 25 days after sowing",
                "Place along the furrows and cover with soil.",
            ),
            _row(
                "Vegetative (45 DAS)",
                "Apply the remaining quarter of N before tasseling.",
                "Urea",
                "N 34 kg/ha at 45 days after sowing",
                "When Azospirillum seed/soil treatment is used, TNAU notes the "
                "N dose can be reduced to 100 kg/ha total.",
            ),
            _row(
                "Variants (reference)",
                "Rainfed maize: 60:30:30 NPK on Alfisols, 40:20:0 on Vertisols "
                "(half N + full P + K basal, remaining N at tasseling). "
                "Hybrid maize: 150:75:75 NPK.",
                "As above, adjusted to the situation",
                "Per the TNAU variant schedule",
                "Choose the variant that matches irrigated/rainfed and "
                "variety/hybrid before applying.",
            ),
        ],
    },
    "Cotton": {
        "scientific_name": "Gossypium spp.",
        "npk_total": "120:60:60 kg N:P:K per hectare for high-yielding varieties "
                     "(80:40:40 for MCU 5 group, 60:30:30 for MCU 7 / SVPR 3) + 12.5 t FYM/ha",
        "source": _tnau_source("Cotton", "Gossypium spp."),
        "stages": [
            _row(
                "Basal (at sowing)",
                "Incorporate FYM/compost with biofertilizers; apply half of N and "
                "half of K with the full dose of P2O5 as basal.",
                "FYM (12.5 t/ha) + DAP/SSP + MOP + urea; Azospirillum + "
                "Phosphobacteria (Azophos 2 kg/ha)",
                "FYM 12.5 t/ha; for TCHB 213-type high yielders: N 60 kg + "
                "P2O5 60 kg + K2O 60 kg/ha of the 120:60:60 total",
                "Pick the blanket dose that matches the variety: MCU 7/SVPR 3 = "
                "60:30:30, MCU 5 group = 80:40:40, TCHB 213 = 120:60:60. "
                "If basal was missed, apply on the 25th day.",
            ),
            _row(
                "Vegetative (40–45 DAS)",
                "Top-dress the remaining half of N and K for varieties.",
                "Urea + MOP",
                "Remaining ½ N and ½ K at 40–45 days after sowing",
                "Foliar 2% DAP + 1% KCl may be sprayed to improve kapas yield "
                "(TNAU note).",
            ),
            _row(
                "Flowering (hybrids: 45 & 65 DAS)",
                "For hybrids apply N in three splits – basal, 45 and 65 DAS.",
                "Urea",
                "1/3 N at basal, 1/3 at 45 DAS, 1/3 at 65 DAS",
                "Rainfed cotton has its own lower blankets (K 11 = 20:0:0, "
                "SVPR 2 / KC 2 = 40:20:40).",
            ),
        ],
    },
    "Rice": {
        "scientific_name": "Oryza sativa",
        "npk_total": "120:40:40 kg N:P2O5:K2O per hectare (short duration, "
                     "other tracts); 150:50:50 in Cauvery delta/Coimbatore and "
                     "for medium-long duration; 175:60:60 hybrid",
        "source": _tnau_source("Rice", "Oryza sativa"),
        "stages": [
            _row(
                "Basal (at transplanting)",
                "Apply one fourth of N and K with the full dose of P; incorporate "
                "the basal dose at transplanting.",
                "DAP or SSP for P + MOP for K + urea for N",
                "Short duration (other tracts): N 30 kg + P2O5 40 kg + K2O 40 kg/ha "
                "of the 120:40:40 total",
                "ZnSO4 25 kg/ha (or 12.5 kg/ha with green manure/FYM) and gypsum "
                "500 kg/ha at last ploughing per TNAU micronutrient note.",
            ),
            _row(
                "Active tillering (35–60 DAT)",
                "Second split of N and K to build tillers.",
                "Urea + MOP",
                "1/4 of total N and K",
                "Tillering and panicle initiation are the crucial splits – do not "
                "reduce them.",
            ),
            _row(
                "Panicle initiation",
                "Third split of N and K at panicle initiation.",
                "Urea + MOP",
                "1/4 of total N and K",
                "Leaf Colour Chart (LCC) can be used to time N where available.",
            ),
            _row(
                "Heading",
                "Final split of N and K at heading for grain filling.",
                "Urea + MOP",
                "1/4 of total N and K",
                "Foliar 1% urea + 2% MAP + 1% KCl at PI improves grain filling "
                "(TNAU note).",
            ),
        ],
    },
    "Groundnut": {
        "scientific_name": "Arachis hypogaea",
        "npk_total": "25:50:75 kg N:P:K per hectare (irrigated blanket, as "
                     "published by TNAU) + 60 kg sulphur sludge/ha",
        "source": _tnau_source("Groundnut", "Arachis hypogaea"),
        "stages": [
            _row(
                "Basal (at sowing)",
                "Broadcast the micronutrient mixture after sowing and apply the "
                "blanket NPK where a soil test has not been done.",
                "N + P + K fertilizers per blanket dose; TNAU micronutrient mixture",
                "N 25 kg + P 50 kg + K 75 kg/ha; sulphur sludge 60 kg/ha; "
                "micronutrient mixture 12.5 kg/ha broadcast (do not incorporate)",
                "Rhizobium + Azospirillum + Phosphobacteria seed treatment "
                "(3 packets/600 g per ha each) is a standard TNAU practice.",
            ),
            _row(
                "Pod development (40–70 DAS)",
                "Side-dress gypsum to encourage pod formation and better pod "
                "filling.",
                "Gypsum (calcium sulphate)",
                "Gypsum 400 kg/ha between the 40th and 70th day, depending on "
                "soil moisture",
                "Avoid gypsum on calcareous soils. 50% basal gypsum also helps "
                "reduce Khadhasty malady (TNAU note).",
            ),
            _row(
                "Seed production (reference)",
                "Higher N and K for seed production plots.",
                "NPK fertilizer + borax + gypsum",
                "NPK 40:40:60 kg/ha basal; borax 10 kg/ha basal; gypsum "
                "200 kg/ha at peg formation",
                "Only for seed-production plots.",
            ),
        ],
    },
}

# Guidance rows shown when no bundled reference exists for the crop.
NO_CROP_REFERENCE_ROWS = [
    {
        "stage": "No bundled recommendation",
        "recommendation": (
            "No published TNAU schedule is bundled for this crop, so AgriOS will "
            "not guess a dose. Please run a soil test (N, P, K and pH) at your "
            "nearest soil testing laboratory / KVK and apply the soil-test-based "
            "(STCR) recommendation, or consult the TNAU Agritech Portal."
        ),
        "products": "-",
        "dosage": "- (soil test required)",
        "notes": "Guessing fertilizer dosages without a soil test wastes money "
                 "and can damage the soil.",
    },
]

# ---------------------------------------------------------------------------
# 3b. Crop lookup helpers
# ---------------------------------------------------------------------------
def resolve_crop_key(name: str | None) -> str | None:
    """Map free text (``tomato``, ``Thakkali`` …) to a bundled crop key."""
    if not name:
        return None
    token = str(name).strip().lower()
    if token in {k.lower() for k in TNAU_FERTILIZER}:
        for key in TNAU_FERTILIZER:
            if key.lower() == token:
                return key
    canonical = CROP_ALIASES.get(token)
    if canonical in TNAU_FERTILIZER:
        return canonical
    # tolerate plural/simple variations
    for alias, key in CROP_ALIASES.items():
        if token.startswith(alias) or alias.startswith(token):
            if key in TNAU_FERTILIZER:
                return key
    return None


def fertilizer_reference(crop: str | None) -> dict | None:
    """Return the bundled TNAU entry for a crop, or ``None`` when unknown."""
    key = resolve_crop_key(crop)
    if key is None:
        return None
    entry = dict(TNAU_FERTILIZER[key])
    entry["crop_name"] = key
    return entry


def all_reference_crops() -> list[str]:
    return sorted(TNAU_FERTILIZER.keys())


# ---------------------------------------------------------------------------
# 4. Nutrient status classification (documented, unit-aware bands)
# ---------------------------------------------------------------------------
# Soil-test interpretation bands used by AgriOS.  Units follow the API
# contract: N in kg/ha, available P and exchangeable K in ppm.
NUTRIENT_BANDS = {
    "n": {"unit": "kg/ha", "bands": [(250.0, "low"), (500.0, "medium")],
          "low": "Low nitrogen – the crop will need the full recommended N dose, "
                 "preferably split.",
          "medium": "Medium nitrogen – the published baseline dose is usually "
                    "adequate; split applications reduce losses.",
          "high": "High nitrogen – reduce or skip the basal N dose to avoid "
                  "lodging, delayed maturity and pest build-up."},
    "p": {"unit": "ppm", "bands": [(20.0, "low"), (40.0, "medium")],
          "low": "Low available phosphorus – apply the full recommended P dose "
                 "basally (placed near the root zone).",
          "medium": "Medium available phosphorus – the baseline P dose should "
                    "suffice; re-test after this crop.",
          "high": "High available phosphorus – reduce the P dose; excess P can "
                  "lock up zinc and iron."},
    "k": {"unit": "ppm", "bands": [(120.0, "low"), (280.0, "medium")],
          "low": "Low exchangeable potassium – apply the full recommended K "
                 "dose; split K where fruit quality matters.",
          "medium": "Medium exchangeable potassium – the baseline K dose is "
                    "normally sufficient.",
          "high": "High exchangeable potassium – reduce or skip the K dose; "
                  "check magnesium balance on sandy soils."},
}

# pH bands (status values: low / medium / optimal / high).
PH_BANDS = [
    (5.5, "low", "Strongly acidic – aluminium/manganese toxicity risk; apply "
                 "lime as per a soil test before the next crop."),
    (6.5, "medium", "Slightly acidic – suitable for most crops, but below the "
                    "ideal band for tomato and chilli; consider lime only if a "
                    "soil test recommends it."),
    (7.5, "optimal", "Near-neutral and suitable for most field and vegetable "
                     "crops; keep organic matter up to hold this range."),
    (8.5, "medium", "Slightly alkaline – micronutrient availability (iron, zinc) "
                    "starts dropping; use organic matter and acidifying "
                    "fertilizers where appropriate."),
    (999.0, "high", "Alkaline/sodic – get a soil test (ESP) before applying "
                    "gypsum or other amendments; follow local recommendations."),
]


def classify_ph(value: float) -> tuple[str, str]:
    """Return ``(status, advice)`` for a soil pH value."""
    for limit, status, advice in PH_BANDS:
        if value < limit:
            return status, advice
    return "high", PH_BANDS[-1][2]


def classify_nutrient(kind: str, value: float) -> tuple[str, str, str]:
    """Return ``(status, unit, advice)`` for N/P/K soil-test values."""
    spec = NUTRIENT_BANDS[kind]
    status = "high"
    for limit, label in spec["bands"]:
        if value < limit:
            status = label
            break
    return status, spec["unit"], spec[status]

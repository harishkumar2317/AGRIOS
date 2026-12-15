"""Bundled agronomy knowledge base for plant-disease predictions.

Keyed by the stable ``prediction_key`` produced by :mod:`app.ml.labels`
(e.g. ``tomato_late_blight``) with the raw label as a secondary alias.
Content is deliberately IPM-oriented and free of invented chemical dosages:
it describes symptoms, conditions that favour the problem, and generally
accepted management steps. Anything requiring a pesticide is deferred to
"per the local label / ICAR or state recommendations, after confirming the
diagnosis with an agronomist".
"""
from __future__ import annotations

from app.ml.labels import LABEL_TO_KEY, crop_name_detected, prediction_key

_GENERIC_WARNING_HINT = (
    "Confirm the diagnosis with a local agronomist or the plant protection "
    "laboratory before any spray; follow the product label and local/"
    "ICAR/state recommendations."
)

# --------------------------------------------------------------------------
# Knowledge entries, keyed by prediction_key
# --------------------------------------------------------------------------
KNOWLEDGE: dict[str, dict[str, str]] = {
    # ---------------- Tomato: the nine disease classes --------------------
    "tomato_bacterial_spot": {
        "name": "Tomato bacterial spot",
        "symptoms": (
            "Small, dark, water-soaked leaf spots that turn brown and may be "
            "surrounded by a yellow halo; spots can merge and leaves yellow "
            "and drop. Fruit shows small, raised, scab-like lesions that stay "
            "on the surface and can crack."
        ),
        "causes": (
            "Caused by Xanthomonas bacteria spread by splashing water, "
            "contaminated seed/transplants, tools and handling. Warm, humid "
            "weather and overhead irrigation favour outbreaks."
        ),
        "recommendations": (
            "Remove and destroy infected plant debris; avoid working with wet "
            "foliage and irrigate by drip or furrow instead of overhead "
            "sprinklers; rotate with non-host crops for 1-2 years; use "
            "certified disease-free seed and transplants; disinfect tools and "
            "stakes between fields. Copper-based bactericides can be used as "
            "a protectant only per the local label and after agronomist "
            "confirmation - rotate actives to avoid resistance."
        ),
    },
    "tomato_early_blight": {
        "name": "Tomato early blight",
        "symptoms": (
            "Older, lower leaves develop dark spots with concentric rings "
            "(target-like pattern) often surrounded by yellowing; the disease "
            "moves up the plant, defoliates it and can also cause sunken "
            "lesions on stems and fruit at the stem end."
        ),
        "causes": (
            "Caused by the fungus Alternaria solani. It favours alternating "
            "warm days and dewy nights, moderate temperatures, poor leaf "
            "drying, nutrient stress (especially nitrogen) and long "
            "humid periods."
        ),
        "recommendations": (
            "Remove heavily infected lower leaves and destroy crop residue; "
            "mulch to prevent soil splashing onto leaves; ensure balanced "
            "nutrition and adequate plant spacing for airflow; rotate with "
            "non-solanaceous crops for 2-3 years; irrigate in the morning by "
            "drip. Fungicides (e.g. chlorothalonil, mancozeb, azoxystrobin "
            "groups) only as per the local label, rotated to manage resistance."
        ),
    },
    "tomato_late_blight": {
        "name": "Tomato late blight",
        "symptoms": (
            "Rapidly expanding greasy-looking dark-green to brown blotches on "
            "leaves and stems, often starting at leaf margins, with a pale "
            "water-soaked halo; white fuzzy spores may appear on leaf "
            "undersides in humid weather. Fruit shows firm, greasy, "
            "marbled-brown lesions."
        ),
        "causes": (
            "Caused by the oomycete Phytophthora infestans - the same pathogen "
            "as potato late blight. Cool, wet, humid weather (15-25 C, >90% "
            "humidity, leaf wetness >6 h) triggers explosive epidemics; "
            "volunteer potatoes and infected seed are common sources."
        ),
        "recommendations": (
            "Act fast: remove and bag infected foliage/plants, do not compost; "
            "destroy volunteer potatoes and nightshade weeds; avoid overhead "
            "irrigation and keep foliage dry; apply protective fungicides "
            "(metalaxyl/mefenoxam, copper, chlorothalonil groups) as per local "
            "label only after confirmation - spray intervals must follow the "
            "label; rotate away from solanaceous crops for 2+ years; source "
            "certified seed and monitor weather for blight-favouring periods."
        ),
    },
    "tomato_leaf_mold": {
        "name": "Tomato leaf mold",
        "symptoms": (
            "Pale-green to yellowish spots on the upper leaf surface with "
            "olive-green to brown velvety mould on the underside; heavily "
            "affected leaves curl, yellow and drop, reducing fruit set."
        ),
        "causes": (
            "Caused by the fungus Passalora fulva (Cladosporium fulvum). "
            "Thrives in high humidity (>85%) with moderate temperatures - "
            "typical of polyhouses and densely planted fields with poor "
            "airflow. Spread by wind-borne spores and handling."
        ),
        "recommendations": (
            "Improve ventilation: space plants, prune lower leaves and vent "
            "the canopy; reduce humidity by drip irrigation and morning "
            "watering; remove and destroy infected leaves; rotate with "
            "non-host crops for 1-2 years; use resistant varieties where "
            "available; protective fungicides (e.g. chlorothalonil, azoxystrobin "
            "groups) per local label if the outbreak progresses."
        ),
    },
    "tomato_septoria_leaf_spot": {
        "name": "Tomato septoria leaf spot",
        "symptoms": (
            "Numerous small, circular leaf spots with dark borders and "
            "grey/tan centres, each containing tiny black specks "
            "(fruiting bodies); leaves yellow and drop from the bottom up, "
            "severe cases defoliate the plant."
        ),
        "causes": (
            "Caused by the fungus Septoria lycopersici. Splash-dispersed "
            "spores from infected debris and weeds; warm, humid weather, "
            "overhead irrigation and dense canopies favour it."
        ),
        "recommendations": (
            "Remove infected lower leaves and destroy all crop residue; "
            "rotate with non-host crops for 2-3 years; mulch to block soil "
            "splash; water at the root in the morning; avoid handling wet "
            "foliage; balanced fertilisation to keep canopy vigorous. "
            "Protectant fungicides (chlorothalonil, mancozeb groups) per "
            "local label when scouting shows spread."
        ),
    },
    "tomato_spider_mites": {
        "name": "Tomato spider mite infestation",
        "symptoms": (
            "Fine yellow/bronze stippling on the upper leaf surface, "
            "bronzing and webbing on the underside and between leaflets; "
            "leaves dry up and drop. Two-spotted spider mites (Tetranychus "
            "urticae) thrive in hot, dusty, dry conditions."
        ),
        "causes": (
            "Infestation by two-spotted spider mites. Hot, dry weather, "
            "dust, water stress and broad-spectrum insecticide use that "
            "kills natural predators allow populations to explode."
        ),
        "recommendations": (
            "Manage water stress - mites flare on dry plants; hose or "
            "blast foliage periodically to reduce dust; conserve predators "
            "and pollinators by avoiding broad-spectrum sprays; monitor the "
            "underside of leaves weekly; use selective acaricides/insecticides "
            "(e.g. abamectin, spiromesifen groups) only per the local label "
            "and below economic threshold, rotating modes of action; remove "
            "badly infested leaves."
        ),
    },
    "tomato_target_spot": {
        "name": "Tomato target spot",
        "symptoms": (
            "Brown, irregular leaf spots that enlarge rapidly, often with "
            "concentric rings and yellow halos; severe defoliation of the "
            "mid-canopy, plus sunken brown lesions on stems and fruit."
        ),
        "causes": (
            "A fungal leaf-spot complex favoured by frequent rain, high "
            "humidity, warm temperatures and splashing water. Spores survive "
            "in crop debris and are spread by wind and irrigation splash."
        ),
        "recommendations": (
            "Remove and destroy infected leaves and residue; improve airflow "
            "through pruning and spacing; avoid overhead irrigation and "
            "work on wet plants; rotate with non-host crops for 1-2 years; "
            "mulch against soil splash; protective fungicides per local "
            "label only after the diagnosis is confirmed."
        ),
    },
    "tomato_yellow_leaf_curl_virus": {
        "name": "Tomato yellow leaf curl virus (TYLCV)",
        "symptoms": (
            "Upward curling, yellowing and shrinking of young leaves; "
            "stunted growth with shortened internodes; reduced flowering and "
            "small, poor-quality fruit. Symptoms are most severe on new "
            "growth."
        ),
        "causes": (
            "Begomovirus transmitted by the silverleaf whitefly Bemisia "
            "tabaci. Whiteflies pick up the virus from infected hosts "
            "(including weeds such as Datura and some weeds of the "
            "Solanaceae) and inoculate healthy plants."
        ),
        "recommendations": (
            "There is no cure once a plant is infected - rogue and destroy "
            "infected plants immediately; control whiteflies with sticky "
            "yellow traps, reflective mulch, fine insect netting in "
            "nurseries, and balanced selective sprays per local label; "
            "remove alternative weed hosts around the field; use resistant "
            "hybrids where available; avoid planting next to infected "
            "fields and monitor the nursery weekly."
        ),
    },
    "tomato_mosaic_virus": {
        "name": "Tomato mosaic virus",
        "symptoms": (
            "Mosaic/mottling of light and dark green on leaves, sometimes "
            "with fern-like or shoestring distortion, blistering and "
            "browning; fruit may show uneven ripening with internal browning. "
            "Symptoms vary with strain and temperature."
        ),
        "causes": (
            "Tobamovirus (ToMV) that is extremely stable and mechanically "
            "transmitted - by handling, tools, stakes, clothing, seed and "
            "soil-borne debris; formerly spread widely through infected "
            "seed."
        ),
        "recommendations": (
            "Remove and destroy infected plants; disinfect hands, tools, "
            "stakes and equipment in mild detergent or disinfectant between "
            "work in infected and healthy blocks; use certified virus-free "
            "seed and resistant varieties (Tm-2 or Tm-2a resistance); do not "
            "smoke or handle plants immediately after handling tobacco "
            "products; control weeds that act as virus reservoirs."
        ),
    },
    # ---------------- Healthy -------------------------------------------
    "tomato_healthy": {
        "name": "Healthy tomato plant",
        "symptoms": (
            "No disease symptoms detected: leaves show normal green colour "
            "and uniform canopy without spotting, curling, mould or mosaic "
            "patterns."
        ),
        "causes": "Not applicable - the model found no disease signature.",
        "recommendations": (
            "Keep up preventive agronomy: scout the field weekly (especially "
            "leaf undersides), irrigate by drip and keep foliage dry, remove "
            "weeds and crop debris, rotate crops, and use certified seed/"
            "transplants. Re-scan any plant that shows spotting or yellowing "
            "early so problems are caught before they spread."
        ),
    },
    # ---------------- Other crops (a representative set) ------------------
    "potato_early_blight": {
        "name": "Potato early blight",
        "symptoms": (
            "Dark, target-spotted lesions on older leaves with concentric "
            "rings; leaf yellowing and progressive defoliation; tubers show "
            "sunken, dark, corky patches."
        ),
        "causes": (
            "Caused by Alternaria solani surviving in soil and crop debris; "
            "favoured by alternating wet/dry periods, ageing or stressed "
            "plants and moderate temperatures."
        ),
        "recommendations": (
            "Destroy infected residue, rotate with non-host crops (3+ years "
            "for cereals), ensure balanced nutrition and irrigation, plant "
            "certified seed, and use registered fungicides per local label "
            "on a scouting-based schedule."
        ),
    },
    "potato_late_blight": {
        "name": "Potato late blight",
        "symptoms": (
            "Dark, water-soaked lesions on leaves and stems with white "
            "fungal growth on undersides during humid nights; tubers develop "
            "firm reddish-brown rot."
        ),
        "causes": (
            "Phytophthora infestans - survives in volunteer plants and "
            "infected tubers; cool, wet weather and long leaf wetness cause "
            "fast epidemics."
        ),
        "recommendations": (
            "Eliminate volunteers and infected tubers, destroy haulm before "
            "harvest in infected fields, avoid overhead irrigation, plant "
            "certified seed, monitor weather alerts, and apply per-label "
            "protectant/systemic fungicides (metalaxyl/mefenoxam and copper "
            "groups) preventively during blight-favouring weather."
        ),
    },
    "apple_scab": {
        "name": "Apple scab",
        "symptoms": (
            "Olive-green, velvety spots on leaves and fruit that become "
            "cracked and corky; infected fruit is misshapen and drops early."
        ),
        "causes": (
            "Venturia inaequalis - overwinters in fallen leaves and releases "
            "spores during cool, wet spring weather; repeated wetting drives "
            "secondary spread."
        ),
        "recommendations": (
            "Rake and destroy fallen leaves; prune for an open canopy so the "
            "orchard dries quickly; apply resistant varieties where possible; "
            "use a scab-warning (disease prediction) model for spray timing "
            "and apply registered fungicides per local label from green tip "
            "through petal fall, then based on scouting and rain events."
        ),
    },
    "corn_common_rust": {
        "name": "Corn common rust",
        "symptoms": (
            "Small, cinnamon-brown pustules in rows on both leaf surfaces; "
            "older leaves are affected first; severe infections cause leaf "
            "yellowing and drying."
        ),
        "causes": (
            "Puccinia sorghi - spores travel on wind over long distances; "
            "cool (16-25 C), humid weather with frequent light rain favours "
            "it; the disease is usually later and less damaging than southern "
            "rust."
        ),
        "recommendations": (
            "Usually tolerate low levels - resistant hybrids are the best "
            "control; remove alternative hosts around the field; scout "
            "weekly; if pustules cover a large leaf area during grain fill, "
            "apply a registered foliar fungicide per local label after "
            "agronomist advice."
        ),
    },
    "orange_citrus_greening": {
        "name": "Citrus greening (HLB)",
        "symptoms": (
            "Asymmetric blotchy mottling of leaves, yellowing of veins, "
            "small, lopsided fruit that stays green at the bottom and bitter, "
            "misshapen fruit; dieback of twigs; tree declines over time."
        ),
        "causes": (
            "Caused by the bacterium Candidatus Liberibacter asiaticus, "
            "spread by the Asian citrus psyllid vector. There is no cure - "
            "infection is systemic."
        ),
        "recommendations": (
            "Rogue and destroy infected trees to protect the block; control "
            "psyllid populations with the locally registered insecticides "
            "per label and by pruning new flush; use only certified "
            "disease-free nursery stock; remove alternate hosts; manage "
            "ants and other psyllid-affecting factors; consult the horticulture "
            "department for block-level management plans."
        ),
    },
    "bell_pepper_bacterial_spot": {
        "name": "Bell pepper bacterial spot",
        "symptoms": (
            "Small, dark, water-soaked leaf spots that become brown and "
            "papery; defoliation under severe infection; fruit shows small "
            "raised lesions that remain on the skin."
        ),
        "causes": (
            "Xanthomonas bacteria spread by splashing water, contaminated "
            "transplants and handling; warm, humid weather favours it."
        ),
        "recommendations": (
            "Use certified seed/transplants, rotate with non-host crops for "
            "1-2 years, irrigate by drip, remove crop debris, avoid working "
            "with wet foliage, disinfect tools, and use copper-based "
            "bactericides per local label only after confirmation."
        ),
    },
    "grape_black_rot": {
        "name": "Grape black rot",
        "symptoms": (
            "Circular tan leaf spots with dark borders that later turn "
            "brown; berries shrivel into hard, black mummies; tendrils and "
            "shoots show dark lesions."
        ),
        "causes": (
            "Guignardia bidwellii - overwinters in mummified berries and "
            "cane lesions; warm, humid weather with frequent rain during "
            "bloom causes fruit infection."
        ),
        "recommendations": (
            "Remove and destroy mummies and infected canes in winter; "
            "improve canopy airflow through pruning and training; apply "
            "registered protective fungicides (mancozeb, captan groups) "
            "per local label from bloom through fruit set based on scouting "
            "and weather."
        ),
    },
    # ---------------- Generic fallback -----------------------------------
    "_generic": {
        "name": "Plant health issue",
        "symptoms": (
            "The model detected symptoms consistent with a plant disease, but "
            "this class does not have a dedicated entry bundled yet."
        ),
        "causes": (
            "Diseases spread through infected seed/seedlings, splashing "
            "water, wind, insects and contaminated tools; weather that keeps "
            "foliage wet increases risk."
        ),
        "recommendations": (
            "Scout and photograph affected plants, remove badly infected "
            "material, avoid overhead irrigation, keep the field clean of "
            "weeds and debris, and consult a local agronomist for a "
            "confirmed diagnosis before any spray. " + _GENERIC_WARNING_HINT
        ),
    },
}

# Secondary lookup: raw label -> entry key (built from the label table).
_LABEL_TO_ENTRY: dict[str, str] = {
    label: key for label, key in LABEL_TO_KEY.items() if key in KNOWLEDGE
}


def get_knowledge(name: str | None) -> dict[str, str] | None:
    """Look up knowledge by prediction key, raw label or fuzzy slug.

    Returns ``None`` only when ``name`` is empty; unknown names fall back to
    the ``_generic`` entry so the API always has something honest to show.
    """
    if not name:
        return None
    token = str(name).strip()
    key: str | None = None
    if token in KNOWLEDGE:
        key = token
    elif token in _LABEL_TO_ENTRY:
        key = _LABEL_TO_ENTRY[token]
    else:
        slug = prediction_key(token)
        if slug in KNOWLEDGE:
            key = slug
    if key is None:
        key = "_generic"
    entry = dict(KNOWLEDGE[key])
    entry["key"] = key
    entry.setdefault("crop_name", crop_name_detected(entry.get("name", token)))
    return entry


def knowledge_for_prediction(label: str) -> dict[str, str] | None:
    """Knowledge entry for a raw model label (used to enrich DiseaseScan rows)."""
    if not label:
        return None
    return get_knowledge(prediction_key(label))


def known_keys() -> list[str]:
    """All non-fallback knowledge keys, sorted."""
    return sorted(k for k in KNOWLEDGE if k != "_generic")

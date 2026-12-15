# AgriOS API Contract (v1)

> Single source of truth for frontend and backend. Every endpoint returns JSON unless
> noted. Errors use FastAPI's default `{"detail": "<message>"}` with proper HTTP status.
> All dates are ISO-8601 (`YYYY-MM-DD`), all datetimes ISO-8601 without timezone (`YYYY-MM-DDTHH:MM:SS`).
> Currency is INR. **No authentication is required for any endpoint.**

Base URL (dev): `http://localhost:8000`

---

## 0. Cross-cutting

### Error shape
```json
{ "detail": "Human readable message" }
```
Status codes: `400` validation, `404` not found, `413` file too large, `415` bad media type, `429` rate limited, `500` server.

### Rate limiting
`X-RateLimit-*` headers on all `/api/**`. Exceeding returns `429`.

### Common query params
- `farm_id` – optional; when omitted the **default demo farm** is used.
- `limit`, `offset` – pagination where lists can grow.

### `source` / `is_live` honesty rule
Any endpoint that proxies an external API returns:
```json
{ "source": "Open-Meteo", "is_live": true, "fetched_at": "2026-12-14T09:00:00" }
```
If the upstream is unavailable and bundled/sample data is served, `is_live` must be `false`
and `source` must say so (e.g. `"Sample dataset (Open-Meteo unreachable)"`).

---

## 1. System

### `GET /api/health`
```json
{
  "status": "ok",
  "database": "ok",
  "version": "1.0.0",
  "disease_model": "ready | not_configured",
  "gemini_configured": true,
  "market_source": "live | sample",
  "weather_source": "live | unavailable"
}
```

### `GET /api/meta/languages` → `{"languages":[{"code":"en","label":"English"},{"code":"ta","label":"தமிழ்"}]}`

---

## 2. Farms — `app/api/farms.py`

### `GET /api/farms` → `Farm[]`
### `GET /api/farms/{id}` → `Farm` (with detail aggregates)
### `POST /api/farms` (body `FarmCreate`) → `Farm`
### `PUT /api/farms/{id}` (body `FarmUpdate`) → `Farm`
### `DELETE /api/farms/{id}` → `{"ok": true}`
### `GET /api/farms/{id}/history` →
```json
{ "farm": Farm, "crops": Crop[], "soil_records": SoilRecord[],
  "expenses_by_month": [{"month":"2026-11","amount":4200.0}],
  "events": [{"date":"2026-12-01","type":"crop_planted","title":"Tomato planted","detail":"PKM 1"}] }
```

**Farm**
```json
{ "id":1, "name":"Sri Lakshmi Farm", "location":"Pollachi, Coimbatore",
  "village":"Pollachi", "district":"Coimbatore", "state":"Tamil Nadu",
  "area_acres":5.0, "soil_type":"Red loam", "irrigation_method":"Drip",
  "latitude":10.6580, "longitude":77.0085, "is_default":true, "notes":null,
  "created_at":"...", "updated_at":"...",
  "crop_count":3, "active_crop_count":2,
  "total_expenses":124500.0, "total_income":286000.0, "net_profit":161500.0 }
```
`FarmCreate` / `FarmUpdate`: `name` (required, 2–120 chars), `location`, `village`, `district`,
`state`, `area_acres` (>0), `soil_type`, `irrigation_method`, `latitude` (-90..90),
`longitude` (-180..180), `is_default`, `notes`. `FarmUpdate` = all optional.

### Soil records
- `GET /api/soil?farm_id=` → `SoilRecord[]`
- `POST /api/soil` → `SoilRecord`

```json
{ "id":1, "farm_id":1, "recorded_on":"2026-12-01", "ph":6.5,
  "nitrogen":280, "phosphorus":18, "potassium":210, "moisture_percent":34.0,
  "moisture_source":"manual", "source_label":"Lab test (Krishi Vigyan Kendra)",
  "notes":null, "created_at":"..." }
```
`moisture_source` ∈ `sensor | manual | estimated`.

---

## 3. Crops — `app/api/farms.py`

- `GET /api/crops?farm_id=&status=&search=` → `Crop[]`
- `GET /api/crops/{id}` → `Crop`
- `POST /api/crops` → `Crop`
- `PUT /api/crops/{id}` → `Crop`
- `DELETE /api/crops/{id}` → `{"ok": true}`
- `GET /api/crops/{id}/history` →
```json
{ "crop": Crop, "cycles": CropCycle[], "scans": DiseaseScan[],
  "irrigations": IrrigationLog[], "fertilizer_plans": FertilizerPlan[],
  "harvests": HarvestRecord[], "tasks": Task[] }
```

**Crop**
```json
{ "id":1, "farm_id":1, "farm_name":"Sri Lakshmi Farm", "name":"Tomato",
  "variety":"PKM 1", "planting_date":"2026-09-01", "expected_harvest_date":"2026-12-20",
  "growth_stage":"flowering", "area_acres":2.0, "health_status":"good",
  "status":"active", "notes":null,
  "days_since_planting":104, "days_to_harvest":6, "progress_percent":87,
  "created_at":"...", "updated_at":"..." }
```
- `growth_stage` ∈ `seedling | vegetative | flowering | fruiting | maturity | harvested`
  (crop-specific stage lists may be returned by `GET /api/crops/meta/stages?crop=`).
- `health_status` ∈ `good | attention | critical | unknown`
- `status` ∈ `active | harvested | failed`
`CropCreate`: `name` (required), `farm_id` (optional → default farm), `variety`,
`planting_date`, `expected_harvest_date`, `growth_stage`, `area_acres`, `health_status`,
`status`, `notes`. Validation: `expected_harvest_date` must be ≥ `planting_date`.

- `GET /api/crops/meta` →
```json
{ "common_crops":[{"name":"Tomato","default_variety":"PKM 1","stages":[...]}],
  "stages":[...], "health_statuses":[...] }
```

---

## 4. Disease detection — `app/api/disease.py`

### `GET /api/disease/model-status`
```json
{ "status":"ready | not_configured",
  "model_name":"MobileNetV2 – PlantVillage (linkanjarad/mobilenet_v2_1.0_224-plant-disease-identification)",
  "architecture":"MobileNetV2", "trained_on":"PlantVillage / New Plant Diseases Dataset",
  "num_classes":38, "reported_accuracy":0.9541,
  "labels":["Apple Scab", "..."],
  "limitations":"Trained on lab-quality PlantVillage leaf images. Field images with complex "
    "backgrounds, mixed lighting or overlapping leaves can reduce accuracy. This is a screening "
    "aid, not a replacement for an agronomist diagnosis." }
```

### `POST /api/disease/predict`
`multipart/form-data`: `file` (required, ≤5 MB, `image/jpeg|png|webp|bmp`),
optional `crop_id`, optional `farm_id`.
→ `DiseaseScan`
```json
{ "id":1, "farm_id":1, "crop_id":1, "filename":"leaf.png", "model_status":"ready",
  "model_name":"MobileNetV2 – PlantVillage", "prediction":"Tomato with Late Blight",
  "prediction_key":"tomato_late_blight", "confidence":0.964, "is_healthy":false,
  "crop_name_detected":"Tomato",
  "symptoms":"...", "causes":"...", "recommendations":"...",
  "warning":"AI screening only (confidence 96%). Confirm with a local agronomist before "
            "applying any pesticide.",
  "payload": { "top3":[{"label":"...","confidence":0.96}] },
  "created_at":"..." }
```
If model unavailable → `200` with `model_status:"not_configured"`, `prediction:null`,
and `warning` explaining the model is not configured. **Never invent a prediction.**

### `GET /api/disease/history?limit=&farm_id=` → `DiseaseScan[]`
### `GET /api/disease/knowledge?name=` → `{"name","symptoms","causes","recommendations"}`

---

## 5. Irrigation — `app/api/irrigation.py`

### `POST /api/irrigation/recommend`
```json
{ "farm_id":1, "crop_id":1, "soil_moisture_percent":34.0,
  "soil_moisture_source":"manual" }
```
→
```json
{ "log_id":5, "recommendation":"irrigate | skip | monitor",
  "reason":"Soil moisture 34% is below the 45% threshold for tomato at flowering stage, "
           "and 65% rain probability in the next 24 h means irrigation can be deferred only "
           "if moisture recovers.",
  "suggested_time":"Tomorrow 06:00 – 08:00 (avoid midday evaporation)",
  "water_requirement_liters":1450.0,
  "water_estimate_basis":"Estimated: 4.5 mm × 2.0 acres × 10 047 L/acre·mm / 63.5 "
                          "(not a measured flow rate)",
  "soil_moisture_percent":34.0, "soil_moisture_source":"manual",
  "rain_probability":0.65, "recent_rainfall_mm":12.4,
  "weather_source":"Open-Meteo", "weather_fetched_at":"...",
  "weather_is_live":true,
  "factors":[{"factor":"soil_moisture","value":"34%","impact":"irrigate","detail":"..."}],
  "requires_human_confirmation":true,
  "created_at":"..." }
```
`soil_moisture_source` ∈ `sensor | manual | estimated | unavailable` — **the API must never
present an estimate as a sensor reading.**

### `GET /api/irrigation/history?farm_id=&limit=` → `IrrigationLog[]`
### `PATCH /api/irrigation/{id}` body `{"status":"completed|skipped|recommended", "notes":?}` → `IrrigationLog`

---

## 6. Fertilizer — `app/api/fertilizer.py`

### `POST /api/fertilizer/plan`
```json
{ "farm_id":1, "crop_id":1, "crop_name":"Tomato", "growth_stage":"flowering",
  "soil_ph":6.5, "nitrogen":280, "phosphorus":18, "potassium":210 }
```
→
```json
{ "id":3, "crop_name":"Tomato", "growth_stage":"flowering", "soil_ph":6.5,
  "nutrient_status": {
    "ph":  {"value":6.5,  "status":"optimal", "advice":"Slightly acidic – suitable for tomato."},
    "n":   {"value":280,  "unit":"kg/ha", "status":"medium", "advice":"..."},
    "p":   {"value":18,   "unit":"ppm",  "status":"low",     "advice":"..."},
    "k":   {"value":210,  "unit":"ppm",  "status":"medium",  "advice":"..."} },
  "guidance": [ { "stage":"Basal (at transplanting)", "recommendation":"...",
                  "products":"...", "dosage":"...", "notes":"..." } ],
  "source":"TNAU Agritech Portal – Tomato (Solanum lycopersicum) nutrient recommendation, "
           "bundled reference data (v2024)",
  "missing_fields":["potassium"],
  "notes":"Potassium value was not supplied – recommendation uses the published baseline "
          "and should be re-checked after a soil test.",
  "created_at":"..." }
```
If required inputs are missing → `400 {"detail":"Soil pH is required to build a fertilizer plan..."}`.

### `GET /api/fertilizer/plans?farm_id=` → `FertilizerPlan[]`
### `GET /api/fertilizer/reference?crop=Tomato` → bundled TNAU reference tables.

---

## 7. Weather — `app/api/weather.py` (Open-Meteo)

### `GET /api/weather/current?farm_id=`
```json
{ "farm_id":1, "latitude":10.658, "longitude":77.0085, "location_label":"Pollachi, Coimbatore",
  "temperature_c":29.4, "feels_like_c":31.2, "humidity_percent":68,
  "rain_probability":0.40, "precipitation_mm":0.0, "wind_speed_kmh":11.0,
  "wind_direction":"NE", "pressure_hpa":1009.0, "cloud_cover_percent":40,
  "uv_index":7.0, "weather_code":2, "weather_description":"Partly cloudy",
  "is_day":true, "source":"Open-Meteo", "is_live":true, "fetched_at":"..." }
```
### `GET /api/weather/forecast?farm_id=&days=7`
```json
{ "farm_id":1, "latitude":.., "longitude":.., "days":[
    {"date":"2026-12-14","temp_max_c":31.0,"temp_min_c":23.4,"rain_probability":0.40,
     "precipitation_mm":2.5,"wind_speed_kmh":12.0,"humidity_percent":70,
     "weather_code":2,"description":"Partly cloudy"} ],
  "total_precipitation_mm":14.2, "max_rain_day":"2026-12-16",
  "source":"Open-Meteo", "is_live":true, "fetched_at":"..." }
```
### `GET /api/weather/alerts?farm_id=`
```json
{ "alerts":[{"type":"heavy_rain|heat_wave|strong_wind|dry_spell","severity":"info|warning|danger",
   "message":"...","date":"2026-12-16"}],
  "source":"Open-Meteo", "is_live":true, "fetched_at":"..." }
```
Server caches responses in `weather_records` for `WEATHER_CACHE_TTL` (30 min).

---

## 8. Market — `app/api/market.py`

### `GET /api/market/meta`
```json
{ "commodities":["Tomato","Onion","..."], "states":["Tamil Nadu","..."],
  "districts":{"Tamil Nadu":["Coimbatore","..."]},
  "markets":{"Coimbatore":["Market 1","..."]},
  "units":{"Tomato":"Quintal"} }
```
### `GET /api/market/prices?commodity=&state=&district=&market=&days=30`
```json
{ "commodity":"Tomato", "state":"Tamil Nadu",
  "source":"data.gov.in / AGMARKNET" | "Sample dataset (AGMARKNET API key not configured)",
  "is_sample":true, "is_live":false, "updated_at":"2026-12-13",
  "prices":[ MarketPrice... ],
  "summary":{"min":1200,"max":2100,"modal_avg":1648,"change_percent":4.2,"count":24} }
```
```json
MarketPrice = { "commodity":"Tomato","state":"Tamil Nadu","district":"Coimbatore",
  "market":"Coimbatore Market","price_date":"2026-12-13","min_price":1200,
  "max_price":2100,"modal_price":1650,"unit":"Quintal",
  "source":"...","is_sample":true }
```
### `GET /api/market/compare?commodity=&state=&days=7`
```json
{ "commodity":"Tomato", "state":"Tamil Nadu", "is_sample":true, "source":"...",
  "markets":[{"market":"...","district":"...","modal_price":1650,"min_price":1200,
    "max_price":2100,"price_date":"2026-12-13","vs_average_percent":3.1}],
  "average_modal_price":1600,
  "best_market":{"market":"...","modal_price":1750,"potential_gain_percent":9.4},
  "updated_at":"..." }
```
### `GET /api/market/history?commodity=&market=&days=90`
```json
{ "commodity":"Tomato","market":"Coimbatore Market","is_sample":true,"source":"...",
  "points":[{"date":"2026-10-01","modal_price":1420,"min_price":1200,"max_price":1650}] }
```

**Live source:** when `DATAGOVIN_API_KEY` is set the service queries the data.gov.in
"Current Daily Price of Various Commodities" resource. Otherwise it serves a clearly
labelled `is_sample: true` dataset (static reference rows marked `is_sample=true`,
`source="Sample dataset (AGMARKNET API key not configured)"`).

---

## 9. Finance — `app/api/finance.py`

### `GET /api/finance/summary?farm_id=&from=&to=`
```json
{ "total_expenses":124500.0, "total_income":286000.0, "net_profit":161500.0,
  "currency":"INR", "expense_count":18, "income_count":7,
  "expense_by_category":[{"category":"seeds","amount":18000.0,"percent":14.5}],
  "income_by_crop":[{"crop":"Tomato","amount":286000.0}],
  "monthly":[{"month":"2026-10","expenses":42000.0,"income":0.0,"profit":-42000.0}],
  "from":"2026-01-01","to":"2026-12-31" }
```
`expense` categories ∈ `seeds | fertilizer | labour | irrigation | pesticide | equipment | transport | other`.

### `GET /api/finance/expenses?farm_id=&category=&from=&to=` → `Expense[]`
### `POST /api/finance/expenses` (body: `farm_id, category, amount>0, expense_date, description?`) → `Expense`
### `DELETE /api/finance/expenses/{id}` → `{"ok":true}`
### `GET /api/finance/income?farm_id=&from=&to=` → `SalesRecord[]`
### `POST /api/finance/income` (body: `farm_id, commodity, quantity>0, unit, price_per_unit>0, sale_date, crop_id?, market?, buyer?, notes?`) → `SalesRecord`
  (`total_amount` computed server-side)
### `DELETE /api/finance/income/{id}` → `{"ok":true}`
### `GET /api/finance/harvests?farm_id=` / `POST /api/finance/harvests`

```json
Expense = {"id":1,"farm_id":1,"category":"fertilizer","amount":8500.0,
  "expense_date":"2026-11-05","description":"DAP + MOP","created_at":"..."}
SalesRecord = {"id":1,"farm_id":1,"crop_id":1,"commodity":"Tomato","quantity":1200,
  "unit":"kg","price_per_unit":28.5,"total_amount":34200.0,"sale_date":"2026-12-10",
  "market":"Coimbatore Market","buyer":null,"notes":null,"created_at":"..."}
```

---

## 10. Dashboard — `GET /api/reports/dashboard?farm_id=`

```json
{
  "farm": Farm,
  "totals": { "farm_area_acres":5.0, "active_crops":3, "total_expenses":124500.0,
              "total_income":286000.0, "net_profit":161500.0, "currency":"INR" },
  "weather": { ...current weather object... },
  "rainfall_forecast_mm": 14.2,
  "soil_moisture": {"percent":34.0,"source":"manual","recorded_on":"2026-12-01",
                    "soil_type":"Red loam"},
  "crop_health_summary": {"good":2,"attention":1,"critical":0,"unknown":0},
  "recent_scans": [DiseaseScan...],
  "market_overview": [{"commodity":"Tomato","modal_price":1650,"unit":"Quintal",
                       "market":"Coimbatore Market","change_percent":4.2,
                       "is_sample":true,"price_date":"2026-12-13"}],
  "today_activities": [Task...],
  "notifications": [Notification...],
  "weather_is_live": true,
  "market_is_sample": true,
  "generated_at": "..."
}
```

---

## 11. AI assistant — `app/api/assistant.py` (LangGraph + Gemini)

### `POST /api/assistant/chat`
```json
{ "message":"...", "session_id":"abc123", "farm_id":1, "language":"ta" }
```
→
```json
{ "session_id":"abc123", "conversation_id":42,
  "reply":"...", "language":"ta",
  "intent":"irrigation_advice",
  "engine":"gemini | rules",
  "agents_used":[{"name":"weather_agent","status":"ok","summary":"Rain probability 65% next 24 h"}],
  "data_references":[{"label":"Soil moisture","value":"34% (manual)","source":"soil_records"}],
  "suggested_actions":[{"label":"Open irrigation planner","href":"/irrigation"}],
  "requires_human_confirmation":true }
```
- `engine:"rules"` when `GEMINI_API_KEY` is absent → reply is composed **only** from real
  backend data + validated agronomic rules, and the response must say so.
- Intents: `crop_health | weather | irrigation | fertilizer | market | finance | greeting | general`
- LangGraph flow: `detect_intent → route → (selected agent nodes) → validate → combine → explain`.

### `GET /api/assistant/history?session_id=` →
```json
{ "session_id":"abc123", "messages":[{"id":1,"role":"user","message":"...","language":"en",
   "intent":null,"agents_used":[],"data_references":[],"engine":null,"created_at":"..."}] }
```
### `GET /api/assistant/sessions` → `[{"session_id":"...","last_message_at":"...","message_count":12}]`
### `DELETE /api/assistant/sessions/{session_id}` → `{"ok":true}`
### `POST /api/assistant/action-plan` body `{"farm_id":1,"date":"2026-12-14"}` →
```json
{ "tasks":[Task...], "count":6, "generated_at":"...",
  "sources":["Open-Meteo forecast","crop growth stages","TNAU reference"] }
```

Agents available: `crop_health_agent, weather_agent, irrigation_agent, fertilizer_agent,
market_agent, finance_agent`.

---

## 12. Tasks / Daily action planner — `app/api/tasks.py`

- `GET /api/tasks?farm_id=&date=&status=&category=` → `Task[]`
- `POST /api/tasks` (body `TaskCreate`) → `Task`
- `PUT /api/tasks/{id}` → `Task`
- `PATCH /api/tasks/{id}/complete` → `Task`
- `DELETE /api/tasks/{id}` → `{"ok":true}`
- `POST /api/tasks/generate` body `{"farm_id":1,"date":"2026-12-14"}` →
  `{"tasks":[Task...],"count":6,"source":"...","generated_at":"..."}`

```json
Task = { "id":1,"farm_id":1,"crop_id":1,"task_date":"2026-12-14","due_date":"2026-12-14",
  "title":"Irrigate tomato block before 08:00","category":"irrigation","priority":"high",
  "status":"pending","details":"...","source":"Weather + crop stage rule",
  "completed_at":null,"created_at":"...","updated_at":"..." }
```
`category` ∈ `irrigation | inspection | fertilizer | disease | harvest | market | finance | general`
`priority` ∈ `low | medium | high | urgent`
`status` ∈ `pending | completed | skipped`

---

## 13. Reports — `app/api/reports.py`

- `GET /api/reports/farm?farm_id=` → farm performance
- `GET /api/reports/finance?farm_id=&from=&to=` → finance report
- `GET /api/reports/crop-health?farm_id=` → per-crop health + scans
- `GET /api/reports/disease?farm_id=&limit=` → disease detection history
- `GET /api/reports/irrigation?farm_id=` → irrigation history + stats
- `GET /api/reports/fertilizer?farm_id=` → fertilizer plans + usage
- `GET /api/reports/market?commodity=&state=` → market trends
- `GET /api/reports/export?report=finance&farm_id=&format=csv|pdf` → **file download**
  (`text/csv` or `application/pdf`, `Content-Disposition: attachment`).

### Notifications
- `GET /api/notifications?unread_only=&limit=` → `Notification[]`
- `POST /api/notifications/{id}/read` → `{"ok":true}`
- `POST /api/notifications/read-all` → `{"ok":true}`

```json
Notification = {"id":1,"farm_id":1,"title":"Heavy rain expected","body":"...",
  "type":"weather","severity":"warning","link":"/weather","is_read":false,"created_at":"..."}
```

---

## 14. Health / readiness contract for the frontend

Frontend should treat these as the source of truth for demo labels:
- `weather.is_live === false` → badge **"Demo / cached data"**
- `market.is_sample === true` → badge **"Sample data"**
- `disease_model.status === "not_configured"` → show model-not-configured state
- `engine === "rules"` → show **"Local rules engine (Gemini not configured)"** chip

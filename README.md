# AgriOS — Autonomous AI Operating System for Farmers

A complete, demonstrable full-stack agricultural AI platform: **Next.js 16 + TypeScript +
Tailwind CSS v4** frontend, **Python FastAPI + SQLAlchemy + Alembic + PostgreSQL** backend,
**LangGraph** multi-agent assistant with **Google Gemini**, **PyTorch** crop-disease
classification, live **Open-Meteo** weather and **data.gov.in / AGMARKNET** market prices.

> **No login is required.** Every module is open and runs against a seeded demo farm in
> Tamil Nadu. Authentication is deliberately *not* implemented yet — see
> [Future work](#future-work).

---

## 1. What is implemented

| # | Module | Route | Status |
|---|--------|-------|--------|
| 1 | Landing page | `/` | ✅ hero, features, how-it-works, agents, benefits, footer |
| 2 | Main dashboard | `/dashboard` | ✅ area, crops, weather, rainfall, soil moisture, health, scans, market, expenses, income, profit, today's tasks |
| 3 | Farm management | `/farms`, `/farms/[id]` | ✅ CRUD, soil records, history timeline, Leaflet map |
| 4 | Crop management | `/crops` | ✅ CRUD, growth stage, health, progress, full crop history |
| 5 | AI disease detection | `/disease` | ✅ real MobileNetV2 (PlantVillage, 38 classes), confidence, symptoms, causes, next steps, scan history |
| 6 | Smart irrigation | `/irrigation` | ✅ crop + stage + soil moisture + forecast → recommendation, factors, water estimate, history |
| 7 | Fertilizer planner | `/fertilizer` | ✅ crop/stage/pH/NPK → nutrient status + TNAU-based guidance, saved plans |
| 8 | Weather | `/weather` | ✅ Open-Meteo current, 7-day forecast, rule-based alerts, source + last-updated |
| 9 | Market intelligence | `/market` | ✅ commodity/state/district/market filters, min/max/modal, history chart, market comparison |
| 10 | Farm finance | `/finance` | ✅ expenses, income, harvests, server-side totals, monthly charts, CSV/PDF export |
| 11 | Multi-agent AI assistant | `/assistant` | ✅ LangGraph: intent → agent selection → tools → validation → Gemini explanation |
| 12 | Daily action planner | `/planner` | ✅ rule-based generation from real farm data, priorities, CRUD, history |
| 13 | Reports & analytics | `/reports` | ✅ 7 report types, charts, CSV + PDF export |

Also included: bilingual **English / Tamil** UI, sidebar + top-bar navigation, notifications,
search/filters, loading/error/empty states on every page, input validation, upload limits,
rate limiting, and API docs at **`/docs`** (Swagger).

### Data honesty policy

AgriOS never presents invented values as real-time information:

| Data | Source | Label shown when not live |
|------|--------|---------------------------|
| Weather | Open-Meteo (live) | `Cached` + source + timestamp |
| Market prices | data.gov.in / AGMARKNET when `DATAGOVIN_API_KEY` is set | **`Sample data`** badge, source string says so |
| Disease prediction | Trained PyTorch/transformers model | confidence + limitations + "confirm with an agronomist"; **model-not-configured state if weights are absent** |
| Soil moisture | sensor / manual / estimated | badge distinguishing each |
| Water requirement | calculated estimate | "Estimated" + basis string |
| AI reply | Gemini when configured | `Gemini` chip, otherwise **`Local rules engine`** chip |

---

## 2. Repository layout

```
AgriOS/
├── docs/
│   └── API_CONTRACT.md          # single source of truth for frontend ↔ backend
├── frontend/                    # Next.js 16 (App Router, TypeScript, Tailwind v4)
│   ├── app/
│   │   ├── page.tsx             # landing page
│   │   ├── layout.tsx           # providers (i18n, toasts)
│   │   └── (app)/               # authenticated-free app shell
│   │       ├── layout.tsx       # sidebar + top bar + farm picker
│   │       └── dashboard|farms|crops|disease|irrigation|fertilizer|
│   │                 weather|market|finance|assistant|planner|reports/
│   ├── components/
│   │   ├── ui/                  # shadcn/ui-style primitives (Button, Card, …)
│   │   ├── app-shell.tsx        # sidebar, top bar, language switch, notifications
│   │   ├── data-states.tsx      # loading / error / empty states
│   │   ├── source-badge.tsx     # live / sample / estimated honesty labels
│   │   └── <module>/            # per-module components
│   ├── lib/                     # api client, types, i18n, farm context, utils
│   └── hooks/                   # useApi, useMutation, useDebounced
└── backend/
    ├── app/
    │   ├── main.py              # FastAPI app, CORS, rate limit, error handlers
    │   ├── config.py            # pydantic-settings (all secrets from env)
    │   ├── database.py          # engine / session / Base
    │   ├── models/entities.py   # 16 tables
    │   ├── schemas/             # Pydantic request/response models
    │   ├── api/                 # routers (farms, weather, market, finance,
    │   │                        #  disease, irrigation, fertilizer, assistant,
    │   │                        #  tasks, reports)
    │   ├── services/            # business logic + external integrations
    │   ├── agents/              # LangGraph graph, nodes, tools, prompts, Gemini
    │   ├── ml/                  # MobileNetV2 predictor, preprocessing, knowledge,
    │   │                        #  training script
    │   └── utils/               # errors, validation, rate limiting
    ├── alembic/                 # migrations
    ├── scripts/seed.py          # demo data seeder
    ├── tests/                   # pytest suite
    └── .env.example
```

---

## 3. Prerequisites

* **Node.js 20.9+** (Node 22 tested)
* **Python 3.12**
* **PostgreSQL 14+** (17 tested)

---

## 4. Database setup

```powershell
# 1. Create the database (adjust user/password as needed)
psql -U postgres -c "CREATE DATABASE agrios;"

# 2. Configure the backend
cd backend
copy .env.example .env
#    then edit DATABASE_URL in .env, e.g.
#    DATABASE_URL=postgresql+psycopg2://postgres:password@localhost:5432/agrios

# 3. Create tables + load demo data  (either path works)
python scripts/seed.py            # create_all + seed (fastest for a demo)
# — or —
python -m alembic upgrade head    # create tables via migration
python scripts/seed.py            # then seed
```

`scripts/seed.py` is **idempotent** — run it as often as you like. Use
`python scripts/seed.py --reset` to wipe and re-seed.

**Seeded demo data:** 3 farms (default *Sri Lakshmi Farm*, Pollachi, Coimbatore),
4 crops (Tomato ×2, Onion, Brinjal), soil tests, 2 700+ labelled sample market rows over
90 days, expenses/sales/harvests, irrigation logs, a fertilizer plan, demo disease scans,
today's tasks and notifications.

---

## 5. Running the application

### Backend (port 8000)

```powershell
cd backend
python -m uvicorn app.main:app --reload --port 8000
```

Swagger UI: <http://localhost:8000/docs> · health check: <http://localhost:8000/api/health>

### Frontend (port 3000)

```powershell
cd frontend
copy .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev
```

Open <http://localhost:3000>.

### Production build

```powershell
cd frontend ; npm run build ; npm start
cd backend  ; python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

---

## 6. Deployment (Vercel + Render)

The repo ships with everything needed to host the two halves separately:

| Piece | Where | Config in repo |
|-------|-------|----------------|
| Next.js frontend | **Vercel** (Root Directory = `frontend`) | `frontend/.env.example` |
| FastAPI backend + PostgreSQL | **Render Blueprint** | `render.yaml`, `backend/Dockerfile`, `.dockerignore` |

### Backend on Render

1. Render Dashboard → **New → Blueprint** → connect
   <https://github.com/harishkumar2317/AGRIOS> (branch `master`).
2. Render reads [`render.yaml`](render.yaml) and provisions:
   * **`agrios-api`** — Docker web service, Singapore, health check `/api/health`
   * **`agrios-db`** — free Postgres 17, injected as `DATABASE_URL`
3. On every start the container runs `alembic upgrade head` + `scripts/seed.py`
   (idempotent upserts), so the demo farm exists on the very first boot.
4. Note the service URL: `https://agrios-api.onrender.com`.

Optional later (Dashboard → agrios-api → Environment): `GEMINI_API_KEY`,
`DATAGOVIN_API_KEY`.

### Frontend on Vercel

1. Vercel → **New Project** → import the repo.
2. **Root Directory**: `frontend` · Framework preset: **Next.js**.
3. Environment variable — either name works:
   * `NEXT_PUBLIC_API_URL` **or** `NEXT_PUBLIC_API_BASE_URL`
     = `https://agrios-api.onrender.com`
4. **Deploy**.

> `NEXT_PUBLIC_*` values are inlined at **build** time — change them only by
> redeploying. With neither set, the UI falls back to `http://localhost:8000`.

### Free-plan notes

* Render free web services sleep after ~15 min idle; the first request after
  idle takes 30–60 s (cold start), then everything is fast again.
* The disease model loads lazily on the first scan. The free instance has
  512 MB RAM — if a scan ever gets killed, upgrade `agrios-api` to `1c-2g`
  in the dashboard (one click, no code change). Everything else is unaffected.
* Market prices stay labelled **Sample** until `DATAGOVIN_API_KEY` is set;
  the assistant shows **Local rules engine** until `GEMINI_API_KEY` is set.

---

## 7. Optional API keys

Everything works without keys; each one just upgrades a labelled fallback to live data.

| Variable | Where | Enables | Without it |
|----------|-------|---------|-----------|
| `GEMINI_API_KEY` | `backend/.env` | Natural-language answers from Google Gemini in the assistant | Local rules engine, reply chip says **"Local rules engine"** |
| `DATAGOVIN_API_KEY` | `backend/.env` | Live AGMARKNET daily prices via data.gov.in | Clearly labelled **sample** price dataset |
| `HF_MODEL_ID` | `backend/.env` | Which Hugging Face disease model to load | — (default model is public, no token needed) |

Get keys: Gemini → <https://aistudio.google.com/apikey> · data.gov.in → open the resource
*"Current Daily Price of Various Commodities from Various Markets (Mandis)"* and click
**Request API**.

**Secrets never reach the browser.** Only `NEXT_PUBLIC_API_URL` is exposed to the frontend;
all other configuration stays in `backend/.env`, which is git-ignored.

### Disease model

The model is a **real trained network**: MobileNetV2 fine-tuned on PlantVillage / the New
Plant Diseases Dataset — 38 classes, reported accuracy **95.4 %**, including 10 tomato
classes. It loads lazily on first use (~20 s) and is cached by `huggingface_hub`.

```powershell
cd backend
python scripts/download_model.py     # pre-download & verify the weights
```

If the weights cannot be fetched, `/api/disease/model-status` returns `not_configured` and
the UI shows a **model-not-configured** state instead of inventing a prediction.

---

## 8. Tests

```powershell
cd backend
python -m pytest -q                 # full suite
python -m pytest tests/test_farms.py -q
```

```powershell
cd frontend
npx tsc --noEmit                    # type-check
npm run lint                        # eslint
npm run build                       # production build
```

---

## 9. API overview

Base URL `http://localhost:8000`, full interactive docs at `/docs`, machine-readable schema
at `/openapi.json`. The complete endpoint contract lives in
[`docs/API_CONTRACT.md`](docs/API_CONTRACT.md).

```
GET    /api/health
GET    /api/farms                 POST /api/farms        PUT /api/farms/{id}   DELETE /api/farms/{id}
GET    /api/crops                 POST /api/crops        PUT /api/crops/{id}   DELETE /api/crops/{id}
POST   /api/disease/predict       GET  /api/disease/history      GET /api/disease/model-status
POST   /api/irrigation/recommend  GET  /api/irrigation/history   PATCH /api/irrigation/{id}
POST   /api/fertilizer/plan       GET  /api/fertilizer/plans     GET /api/fertilizer/reference
GET    /api/weather/current       GET  /api/weather/forecast     GET /api/weather/alerts
GET    /api/market/prices         GET  /api/market/compare       GET /api/market/history
GET    /api/finance/summary       POST /api/finance/expenses     POST /api/finance/income
POST   /api/assistant/chat        GET  /api/assistant/history    POST /api/assistant/action-plan
GET    /api/tasks                 POST /api/tasks/generate       PATCH /api/tasks/{id}/complete
GET    /api/reports/dashboard     GET  /api/reports/{name}       GET /api/reports/export?format=csv|pdf
```

All inputs are validated with Pydantic; uploads are restricted to ≤ 5 MB
`jpeg/png/webp/bmp` and verified to decode as a real image; API calls are rate limited per
IP; responses carry `nosniff` / `X-Frame-Options` / `Referrer-Policy` headers.

---

## 10. How the multi-agent assistant works

```
question → intent detection (keyword/regex, EN+TA, optional Gemini refinement)
         → route to the relevant agent(s) only
         → agent node reads REAL backend data (soil, scans, weather, prices, finance…)
         → validation node drops agents with no data
         → combine → Gemini explanation (or deterministic local reply)
         → persist AIConversation + AgentResult
```

Agents: `crop_health`, `weather`, `irrigation`, `fertilizer`, `market`, `finance`.
Every response lists the agents used and the exact data references it relied on.

---

## 11. Security notes

* No auth yet — **every endpoint is intentionally public** for demonstration.
* All secrets read from environment variables; nothing sensitive is bundled into the client.
* Parameterised SQLAlchemy queries only; no string-built SQL.
* Upload type/size/content validation; decompression-bomb guard.
* Per-IP rate limiting (`RATE_LIMIT_REQUESTS` / `RATE_LIMIT_WINDOW`).
* Generic 500 responses — internal details stay in server logs.
* Clear warnings on AI predictions; **human confirmation is required** before any real
  irrigation or fertilizer action (the UI states this explicitly).

---

## Future work

* **Authentication & multi-tenancy** — the data model already carries `farm_id` on every
  table and `is_default` on farms, so adding `users` / `sessions` / row-level scoping
  (e.g. FastAPI JWT dependencies + Next.js middleware) does not require a rebuild.
* Real soil-moisture sensor ingestion (MQTT/HTTP) — the `moisture_source = 'sensor'` path
  already exists end-to-end.
* Push notifications / e-mail digests.
* Field-image validation set for the disease model (PlantVillage is lab imagery).
* Scheduled Open-Meteo + AGMARKNET refresh jobs.

## Known limitations

* Market data is **sample** until `DATAGOVIN_API_KEY` is supplied; rows are explicitly
  flagged `is_sample`.
* Assistant replies fall back to a deterministic local engine (still grounded in real data)
  when no Gemini key is set; Tamil phrasing in that mode comes from a bundled phrase bank.
* The disease model was trained on PlantVillage laboratory leaf images — accuracy on
  field photos with cluttered backgrounds is typically lower. The UI states this.
* Water-requirement figures are calculated estimates, not measured flow rates.
* Rate limiting and sessions are in-process (single uvicorn worker).

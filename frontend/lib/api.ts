/**
 * AgriOS API client.
 *
 * All backend calls go through here so that error handling, timeouts and the
 * base URL are defined in exactly one place. No secrets live in this file —
 * only the public API base URL (see .env.example).
 */
import type {
  ActionPlanResponse,
  ChatResponse,
  ConversationMessage,
  Crop,
  CropCreate,
  CropHistory,
  CropMeta,
  CurrentWeather,
  DashboardPayload,
  DiseaseScan,
  Expense,
  ExpenseCreate,
  Farm,
  FarmCreate,
  FarmHistory,
  Forecast,
  FertilizerPlan,
  HealthStatus,
  HarvestRecord,
  IncomeCreate,
  IrrigationLog,
  IrrigationRecommendation,
  IrrigationRecommendationRequest,
  MarketCompareResponse,
  MarketHistoryResponse,
  MarketMeta,
  MarketPriceResponse,
  ModelStatus,
  Notification,
  SalesRecord,
  SoilRecord,
  Task,
  WeatherAlerts,
} from "./types";

// Base URL of the FastAPI backend. Both names are accepted so the same build
// works locally (`NEXT_PUBLIC_API_URL`) and on Vercel (`NEXT_PUBLIC_API_BASE_URL`).
// Inlined at build time by Next.js (NEXT_PUBLIC_* prefix).
const rawApiBase =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  "http://localhost:8000";

export const API_BASE = rawApiBase.replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type QueryValue = string | number | boolean | undefined | null;

function buildQuery(params?: Record<string, QueryValue>): string {
  if (!params) return "";
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

async function parseError(res: Response): Promise<ApiError> {
  let message = `Request failed (${res.status})`;
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") message = data.detail;
    else if (Array.isArray(data?.detail)) {
      message = data.detail
        .map((d: { msg?: string; loc?: (string | number)[] }) =>
          d?.loc ? `${d.loc.join(".")}: ${d.msg}` : (d?.msg ?? "Invalid value"),
        )
        .join("; ");
    }
  } catch {
    /* body was not JSON */
  }
  return new ApiError(res.status, message);
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  timeoutMs = 45_000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        ...(options.body && !(options.body instanceof FormData)
          ? { "Content-Type": "application/json" }
          : {}),
        ...(options.headers || {}),
      },
      cache: "no-store",
    });
    if (!res.ok) throw await parseError(res);
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(408, "The request timed out. Is the backend running?");
    }
    throw new ApiError(
      0,
      "Cannot reach the AgriOS API. Start the backend with `uvicorn app.main:app --reload`.",
    );
  } finally {
    clearTimeout(timer);
  }
}

const get = <T>(path: string, timeoutMs?: number) => request<T>(path, {}, timeoutMs);
const post = <T>(path: string, body?: unknown, timeoutMs?: number) =>
  request<T>(
    path,
    { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) },
    timeoutMs,
  );
const put = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "PUT", body: JSON.stringify(body ?? {}) });
const patch = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: "PATCH", body: JSON.stringify(body ?? {}) });
const del = <T>(path: string) => request<T>(path, { method: "DELETE" });

function qs(params?: Record<string, QueryValue>) {
  return buildQuery(params);
}

/* ------------------------------ system ------------------------------ */
export const systemApi = {
  health: () => get<HealthStatus>("/api/health"),
};

/* ------------------------------- farms ------------------------------ */
export const farmApi = {
  list: () => get<Farm[]>("/api/farms"),
  get: (id: number) => get<Farm>(`/api/farms/${id}`),
  create: (body: FarmCreate) => post<Farm>("/api/farms", body),
  update: (id: number, body: Partial<FarmCreate>) => put<Farm>(`/api/farms/${id}`, body),
  remove: (id: number) => del<{ ok: boolean }>(`/api/farms/${id}`),
  history: (id: number) => get<FarmHistory>(`/api/farms/${id}/history`),

  lookupPincode: (pincode: string) =>
    get<any>(`/api/farms/pincode/${encodeURIComponent(pincode)}`),
  soil: (farmId?: number) => get<SoilRecord[]>(`/api/soil${qs({ farm_id: farmId })}`),
  addSoil: (body: Partial<SoilRecord>) => post<SoilRecord>("/api/soil", body),
};

/* ------------------------------- crops ------------------------------ */
export const cropApi = {
  list: (params?: { farm_id?: number; status?: string; search?: string }) =>
    get<Crop[]>(`/api/crops${qs(params)}`),
  get: (id: number) => get<Crop>(`/api/crops/${id}`),
  create: (body: CropCreate) => post<Crop>("/api/crops", body),
  update: (id: number, body: Partial<CropCreate>) => put<Crop>(`/api/crops/${id}`, body),
  remove: (id: number) => del<{ ok: boolean }>(`/api/crops/${id}`),
  history: (id: number) => get<CropHistory>(`/api/crops/${id}/history`),
  meta: () => get<CropMeta>("/api/crops/meta"),
};

/* ------------------------------ disease ----------------------------- */
export const diseaseApi = {
  modelStatus: () => get<ModelStatus>("/api/disease/model-status"),
  history: (params?: { limit?: number; farm_id?: number }) =>
    get<DiseaseScan[]>(`/api/disease/history${qs(params)}`),
  knowledge: (name: string) =>
    get<{ name: string; symptoms?: string; causes?: string; recommendations?: string }>(
      `/api/disease/knowledge${qs({ name })}`,
    ),
  predict: async (file: File, opts?: { crop_id?: number; farm_id?: number }) => {
    const form = new FormData();
    form.append("image", file);
    if (opts?.crop_id) form.append("crop_id", String(opts.crop_id));
    if (opts?.farm_id) form.append("farm_id", String(opts.farm_id));
    return request<DiseaseScan>("/api/disease/predict", {
      method: "POST",
      body: form,
    }, 120_000);
  },
};

/* ---------------------------- irrigation ---------------------------- */
export const irrigationApi = {
  recommend: (body: IrrigationRecommendationRequest) =>
    post<IrrigationRecommendation>("/api/irrigation/recommend", body),
  history: (params?: { farm_id?: number; limit?: number }) =>
    get<IrrigationLog[]>(`/api/irrigation/history${qs(params)}`),
  update: (id: number, body: { status?: string; notes?: string }) =>
    patch<IrrigationLog>(`/api/irrigation/${id}`, body),
};

/* ---------------------------- fertilizer ----------------------------- */
export const fertilizerApi = {
  plan: (body: {
    farm_id?: number;
    crop_id?: number;
    crop_name: string;
    growth_stage: string;
    soil_ph?: number;
    nitrogen?: number;
    phosphorus?: number;
    potassium?: number;
  }) => post<FertilizerPlan>("/api/fertilizer/plan", body),
  list: (farmId?: number) => get<FertilizerPlan[]>(`/api/fertilizer/plans${qs({ farm_id: farmId })}`),
  reference: (crop?: string) =>
    get<Record<string, unknown>>(`/api/fertilizer/reference${qs({ crop })}`),
};

/* ------------------------------ weather ----------------------------- */
export const weatherApi = {
  current: (farmId?: number, opts?: { lat?: number; lon?: number; name?: string }) =>
    get<CurrentWeather>(`/api/weather/current${qs({ farm_id: opts?.lat == null ? farmId : undefined, lat: opts?.lat, lon: opts?.lon, name: opts?.name })}`),
  forecast: (farmId?: number, days = 7, opts?: { lat?: number; lon?: number; name?: string }) =>
    get<Forecast>(`/api/weather/forecast${qs({ farm_id: opts?.lat == null ? farmId : undefined, days, lat: opts?.lat, lon: opts?.lon, name: opts?.name })}`),
  alerts: (farmId?: number, opts?: { lat?: number; lon?: number; name?: string }) =>
    get<WeatherAlerts>(`/api/weather/alerts${qs({ farm_id: opts?.lat == null ? farmId : undefined, lat: opts?.lat, lon: opts?.lon, name: opts?.name })}`),
  geocode: (q: string) =>
    get<{ query: string; results: Array<{ name: string; admin1?: string; country?: string; latitude: number; longitude: number; display_name: string }> }>(`/api/weather/geocode${qs({ q })}`),
};

/* ------------------------------ market ------------------------------ */
export const marketApi = {
  meta: () => get<MarketMeta>("/api/market/meta"),
  prices: (params: {
    commodity: string;
    state?: string;
    district?: string;
    market?: string;
    days?: number;
  }) => get<MarketPriceResponse>(`/api/market/prices${qs(params)}`),
  compare: (params: { commodity: string; state?: string; days?: number }) =>
    get<MarketCompareResponse>(`/api/market/compare${qs(params)}`),
  history: (params: { commodity: string; market?: string; days?: number }) =>
    get<MarketHistoryResponse>(`/api/market/history${qs(params)}`),
};

/* ------------------------------ finance ----------------------------- */
export const financeApi = {
  summary: (params?: { farm_id?: number; from?: string; to?: string }) =>
    get<import("./types").FinanceSummary>(`/api/finance/summary${qs(params)}`),
  expenses: (params?: { farm_id?: number; category?: string; from?: string; to?: string }) =>
    get<Expense[]>(`/api/finance/expenses${qs(params)}`),
  addExpense: (body: ExpenseCreate) => post<Expense>("/api/finance/expenses", body),
  removeExpense: (id: number) => del<{ ok: boolean }>(`/api/finance/expenses/${id}`),
  income: (params?: { farm_id?: number; from?: string; to?: string }) =>
    get<SalesRecord[]>(`/api/finance/income${qs(params)}`),
  addIncome: (body: IncomeCreate) => post<SalesRecord>("/api/finance/income", body),
  removeIncome: (id: number) => del<{ ok: boolean }>(`/api/finance/income/${id}`),
  harvests: (params?: { farm_id?: number }) =>
    get<HarvestRecord[]>(`/api/finance/harvests${qs(params)}`),
  addHarvest: (body: Partial<HarvestRecord>) => post<HarvestRecord>("/api/finance/harvests", body),
};

/* ----------------------------- dashboard ---------------------------- */
export const reportApi = {
  dashboard: (farmId?: number) => get<DashboardPayload>(`/api/reports/dashboard${qs({ farm_id: farmId })}`),
  farm: (farmId?: number) => get<Record<string, unknown>>(`/api/reports/farm${qs({ farm_id: farmId })}`),
  finance: (params?: { farm_id?: number; from?: string; to?: string }) =>
    get<Record<string, unknown>>(`/api/reports/finance${qs(params)}`),
  cropHealth: (farmId?: number) =>
    get<Record<string, unknown>>(`/api/reports/crop-health${qs({ farm_id: farmId })}`),
  disease: (params?: { farm_id?: number; limit?: number }) =>
    get<Record<string, unknown>>(`/api/reports/disease${qs(params)}`),
  irrigation: (farmId?: number) =>
    get<Record<string, unknown>>(`/api/reports/irrigation${qs({ farm_id: farmId })}`),
  fertilizer: (farmId?: number) =>
    get<Record<string, unknown>>(`/api/reports/fertilizer${qs({ farm_id: farmId })}`),
  market: (params?: { commodity?: string; state?: string }) =>
    get<Record<string, unknown>>(`/api/reports/market${qs(params)}`),
};

/** Build a URL for a downloadable report (CSV / PDF). */
export function reportExportUrl(report: string, format: "csv" | "pdf", farmId?: number) {
  return `${API_BASE}/api/reports/export${buildQuery({ report, format, farm_id: farmId })}`;
}

/* --------------------------- notifications -------------------------- */
export const notificationApi = {
  list: (params?: { unread_only?: boolean; limit?: number }) =>
    get<Notification[]>(`/api/notifications${qs(params)}`),
  markRead: (id: number) => post<{ ok: boolean }>(`/api/notifications/${id}/read`),
  markAllRead: () => post<{ ok: boolean }>("/api/notifications/read-all"),
};

/* ------------------------------ tasks ------------------------------- */
export const taskApi = {
  list: (params?: { farm_id?: number; date?: string; status?: string; category?: string }) =>
    get<Task[]>(`/api/tasks${qs(params)}`),
  create: (body: Partial<Task>) => post<Task>("/api/tasks", body),
  update: (id: number, body: Partial<Task>) => put<Task>(`/api/tasks/${id}`, body),
  complete: (id: number) => patch<Task>(`/api/tasks/${id}/complete`),
  remove: (id: number) => del<{ ok: boolean }>(`/api/tasks/${id}`),
  generate: (body: { farm_id?: number; date?: string }) =>
    post<ActionPlanResponse>("/api/tasks/generate", body),
};

/* ---------------------------- assistant ----------------------------- */
export const assistantApi = {
  chat: (body: {
    message: string;
    session_id?: string;
    farm_id?: number;
    language?: string;
  }) => post<ChatResponse>("/api/assistant/chat", body, 90_000),
  history: (sessionId: string) =>
    get<{ session_id: string; messages: ConversationMessage[] }>(
      `/api/assistant/history${qs({ session_id: sessionId })}`,
    ),
  sessions: () =>
    get<{ session_id: string; last_message_at?: string; message_count: number }[]>(
      "/api/assistant/sessions",
    ),
  deleteSession: (sessionId: string) =>
    del<{ ok: boolean }>(`/api/assistant/sessions/${sessionId}`),
  actionPlan: (body: { farm_id?: number; date?: string }) =>
    post<ActionPlanResponse>("/api/assistant/action-plan", body, 90_000),
};

export const api = {
  system: systemApi,
  farm: farmApi,
  crop: cropApi,
  disease: diseaseApi,
  irrigation: irrigationApi,
  fertilizer: fertilizerApi,
  weather: weatherApi,
  market: marketApi,
  finance: financeApi,
  report: reportApi,
  notification: notificationApi,
  task: taskApi,
  assistant: assistantApi,
};

export default api;

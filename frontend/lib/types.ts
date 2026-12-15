/**
 * AgriOS API types — mirrors docs/API_CONTRACT.md exactly.
 * Keep this file in sync with the backend contract.
 */

export type Language = "en" | "ta";

/* ------------------------------ system ------------------------------ */
export interface HealthStatus {
  status: "ok" | "degraded";
  database: string;
  version: string;
  disease_model: "ready" | "not_configured";
  gemini_configured: boolean;
  market_source: "live" | "sample";
  weather_source: "live" | "unavailable";
  rate_limit?: { requests: number; window_seconds: number };
}

/* ------------------------------ farms ------------------------------- */
export interface Farm {
  id: number;
  name: string;
  location: string;
  village?: string | null;
  district?: string | null;
  state?: string | null;
  area_acres: number;
  soil_type?: string | null;
  irrigation_method?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  is_default: boolean;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  crop_count?: number;
  active_crop_count?: number;
  total_expenses?: number;
  total_income?: number;
  net_profit?: number;
}

export interface FarmCreate {
  name: string;
  location?: string;
  village?: string;
  district?: string;
  state?: string;
  area_acres: number;
  soil_type?: string;
  irrigation_method?: string;
  latitude?: number;
  longitude?: number;
  is_default?: boolean;
  notes?: string;
}

export interface SoilRecord {
  id: number;
  farm_id: number;
  recorded_on: string;
  ph?: number | null;
  nitrogen?: number | null;
  phosphorus?: number | null;
  potassium?: number | null;
  moisture_percent?: number | null;
  moisture_source: "sensor" | "manual" | "estimated";
  source_label?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface FarmHistory {
  farm: Farm;
  crops: Crop[];
  soil_records: SoilRecord[];
  expenses_by_month: { month: string; amount: number }[];
  events: { date: string; type: string; title: string; detail?: string }[];
}

/* ------------------------------ crops ------------------------------- */
export type GrowthStage =
  | "seedling"
  | "vegetative"
  | "flowering"
  | "fruiting"
  | "maturity"
  | "harvested";

export type HealthStatusValue = "good" | "attention" | "critical" | "unknown";
export type CropStatus = "active" | "harvested" | "failed";

export interface Crop {
  id: number;
  farm_id: number;
  farm_name?: string;
  name: string;
  variety?: string | null;
  planting_date?: string | null;
  expected_harvest_date?: string | null;
  growth_stage: GrowthStage | string;
  area_acres: number;
  health_status: HealthStatusValue | string;
  status: CropStatus | string;
  notes?: string | null;
  days_since_planting?: number | null;
  days_to_harvest?: number | null;
  progress_percent?: number | null;
  created_at: string;
  updated_at: string;
}

export interface CropCreate {
  name: string;
  farm_id?: number;
  variety?: string;
  planting_date?: string;
  expected_harvest_date?: string;
  growth_stage?: string;
  area_acres?: number;
  health_status?: string;
  status?: string;
  notes?: string;
}

export interface CropHistory {
  crop: Crop;
  cycles: CropCycle[];
  scans: DiseaseScan[];
  irrigations: IrrigationLog[];
  fertilizer_plans: FertilizerPlan[];
  harvests: HarvestRecord[];
  tasks: Task[];
}

export interface CropCycle {
  id: number;
  crop_id: number;
  cycle_number: number;
  planting_date?: string | null;
  harvest_date?: string | null;
  area_acres?: number | null;
  yield_observed?: number | null;
  yield_unit?: string | null;
  revenue?: number | null;
  notes?: string | null;
}

export interface CropMeta {
  common_crops: { name: string; default_variety?: string; stages: string[] }[];
  stages: string[];
  health_statuses: string[];
}

/* ----------------------------- disease ------------------------------ */
export interface ModelStatus {
  status: "ready" | "not_configured";
  model_name: string;
  architecture?: string;
  trained_on?: string;
  num_classes?: number;
  reported_accuracy?: number;
  labels: string[];
  limitations: string;
}

export interface DiseaseScan {
  id: number;
  farm_id?: number | null;
  crop_id?: number | null;
  filename?: string | null;
  model_status: "ready" | "not_configured";
  model_name?: string | null;
  prediction?: string | null;
  prediction_key?: string | null;
  confidence?: number | null;
  is_healthy?: boolean | null;
  crop_name_detected?: string | null;
  symptoms?: string | null;
  causes?: string | null;
  recommendations?: string | null;
  warning?: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

/* --------------------------- irrigation ----------------------------- */
export type SoilMoistureSource = "sensor" | "manual" | "estimated" | "unavailable";

export interface IrrigationLog {
  id: number;
  farm_id: number;
  crop_id?: number | null;
  recommendation: "irrigate" | "skip" | "monitor" | string;
  reason?: string | null;
  suggested_time?: string | null;
  water_requirement_liters?: number | null;
  water_estimate_basis?: string | null;
  soil_moisture_percent?: number | null;
  soil_moisture_source: SoilMoistureSource;
  rain_probability?: number | null;
  recent_rainfall_mm?: number | null;
  weather_source?: string | null;
  status: "recommended" | "completed" | "skipped" | string;
  performed_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IrrigationRecommendation extends IrrigationLog {
  log_id: number;
  factors: {
    factor: string;
    value: string;
    impact: string;
    detail?: string;
  }[];
  weather_fetched_at?: string | null;
  weather_is_live?: boolean;
  requires_human_confirmation: boolean;
}

/* --------------------------- fertilizer ----------------------------- */
export interface NutrientStatus {
  value: number | string;
  unit?: string;
  status: "low" | "medium" | "high" | "optimal" | string;
  advice: string;
}

export interface FertilizerGuidance {
  stage: string;
  recommendation: string;
  products?: string;
  dosage?: string;
  notes?: string;
}

export interface FertilizerPlan {
  id: number;
  farm_id: number;
  crop_id?: number | null;
  crop_name: string;
  growth_stage: string;
  soil_ph?: number | null;
  nitrogen?: number | null;
  phosphorus?: number | null;
  potassium?: number | null;
  nutrient_status: Record<string, NutrientStatus>;
  guidance: FertilizerGuidance[];
  source: string;
  missing_fields: string[];
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

/* ----------------------------- weather ------------------------------ */
export interface CurrentWeather {
  farm_id?: number | null;
  latitude: number;
  longitude: number;
  location_label?: string | null;
  temperature_c: number;
  feels_like_c?: number | null;
  humidity_percent: number;
  rain_probability: number;
  precipitation_mm: number;
  wind_speed_kmh: number;
  wind_direction?: string | null;
  pressure_hpa?: number | null;
  cloud_cover_percent?: number | null;
  uv_index?: number | null;
  weather_code: number;
  weather_description: string;
  is_day?: boolean;
  source: string;
  is_live: boolean;
  fetched_at: string;
}

export interface ForecastDay {
  date: string;
  temp_max_c: number;
  temp_min_c: number;
  rain_probability: number;
  precipitation_mm: number;
  wind_speed_kmh: number;
  humidity_percent?: number | null;
  weather_code: number;
  description: string;
}

export interface Forecast {
  farm_id?: number | null;
  latitude: number;
  longitude: number;
  days: ForecastDay[];
  total_precipitation_mm: number;
  max_rain_day?: string | null;
  source: string;
  is_live: boolean;
  fetched_at: string;
}

export interface WeatherAlert {
  type: "heavy_rain" | "heat_wave" | "strong_wind" | "dry_spell" | string;
  severity: "info" | "warning" | "danger" | string;
  message: string;
  date?: string | null;
}

export interface WeatherAlerts {
  alerts: WeatherAlert[];
  source: string;
  is_live: boolean;
  fetched_at: string;
}

/* ------------------------------ market ------------------------------ */
export interface MarketPrice {
  id?: number;
  commodity: string;
  state?: string | null;
  district?: string | null;
  market?: string | null;
  price_date: string;
  min_price?: number | null;
  max_price?: number | null;
  modal_price?: number | null;
  unit: string;
  source: string;
  is_sample: boolean;
}

export interface MarketMeta {
  commodities: string[];
  states: string[];
  districts: Record<string, string[]>;
  markets: Record<string, string[]>;
  units?: Record<string, string>;
}

export interface MarketPriceResponse {
  commodity: string;
  state?: string | null;
  source: string;
  is_sample: boolean;
  is_live: boolean;
  updated_at?: string | null;
  prices: MarketPrice[];
  summary: {
    min: number | null;
    max: number | null;
    modal_avg: number | null;
    change_percent: number | null;
    count: number;
  };
}

export interface MarketCompareRow {
  market: string;
  district?: string | null;
  modal_price: number | null;
  min_price?: number | null;
  max_price?: number | null;
  price_date: string;
  vs_average_percent: number | null;
}

export interface MarketCompareResponse {
  commodity: string;
  state?: string | null;
  is_sample: boolean;
  source: string;
  markets: MarketCompareRow[];
  average_modal_price: number | null;
  best_market?: {
    market: string;
    modal_price: number | null;
    potential_gain_percent: number | null;
  } | null;
  updated_at?: string | null;
}

export interface MarketHistoryResponse {
  commodity: string;
  market?: string | null;
  is_sample: boolean;
  source: string;
  points: {
    date: string;
    modal_price: number | null;
    min_price?: number | null;
    max_price?: number | null;
  }[];
}

/* ------------------------------ finance ----------------------------- */
export type ExpenseCategory =
  | "seeds"
  | "fertilizer"
  | "labour"
  | "irrigation"
  | "pesticide"
  | "equipment"
  | "transport"
  | "other";

export interface Expense {
  id: number;
  farm_id: number;
  category: ExpenseCategory | string;
  amount: number;
  expense_date: string;
  description?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExpenseCreate {
  farm_id?: number;
  category: string;
  amount: number;
  expense_date: string;
  description?: string;
}

export interface SalesRecord {
  id: number;
  farm_id: number;
  crop_id?: number | null;
  commodity: string;
  quantity: number;
  unit: string;
  price_per_unit: number;
  total_amount: number;
  sale_date: string;
  market?: string | null;
  buyer?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncomeCreate {
  farm_id?: number;
  commodity: string;
  quantity: number;
  unit?: string;
  price_per_unit: number;
  sale_date: string;
  crop_id?: number;
  market?: string;
  buyer?: string;
  notes?: string;
}

export interface HarvestRecord {
  id: number;
  farm_id: number;
  crop_id?: number | null;
  harvest_date: string;
  quantity: number;
  unit: string;
  quality?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FinanceSummary {
  total_expenses: number;
  total_income: number;
  net_profit: number;
  currency: string;
  expense_count: number;
  income_count: number;
  expense_by_category: { category: string; amount: number; percent: number }[];
  income_by_crop: { crop: string; amount: number }[];
  monthly: { month: string; expenses: number; income: number; profit: number }[];
  from?: string | null;
  to?: string | null;
}

/* ---------------------------- dashboard ----------------------------- */
export interface Task {
  id: number;
  farm_id: number;
  crop_id?: number | null;
  task_date: string;
  due_date?: string | null;
  title: string;
  category: string;
  priority: "low" | "medium" | "high" | "urgent" | string;
  status: "pending" | "completed" | "skipped" | string;
  details?: string | null;
  source?: string | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: number;
  farm_id?: number | null;
  title: string;
  body?: string | null;
  type: string;
  severity: "info" | "warning" | "danger" | string;
  link?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface DashboardPayload {
  farm: Farm;
  totals: {
    farm_area_acres: number;
    active_crops: number;
    total_expenses: number;
    total_income: number;
    net_profit: number;
    currency: string;
  };
  weather: CurrentWeather | null;
  rainfall_forecast_mm: number | null;
  soil_moisture: {
    percent: number | null;
    source: string;
    recorded_on?: string | null;
    soil_type?: string | null;
  } | null;
  crop_health_summary: {
    good: number;
    attention: number;
    critical: number;
    unknown: number;
  };
  recent_scans: DiseaseScan[];
  market_overview: {
    commodity: string;
    modal_price: number | null;
    unit: string;
    market?: string | null;
    change_percent?: number | null;
    is_sample: boolean;
    price_date: string;
  }[];
  today_activities: Task[];
  notifications: Notification[];
  weather_is_live: boolean;
  market_is_sample: boolean;
  generated_at: string;
}

/* --------------------------- assistant ------------------------------ */
export type AssistantIntent =
  | "crop_health"
  | "weather"
  | "irrigation"
  | "fertilizer"
  | "market"
  | "finance"
  | "greeting"
  | "general";

export interface AgentUsage {
  name: string;
  status: string;
  summary: string;
}

export interface DataReference {
  label: string;
  value: string;
  source: string;
}

export interface ChatResponse {
  session_id: string;
  conversation_id: number;
  reply: string;
  language: Language;
  intent: AssistantIntent | string;
  engine: "gemini" | "rules" | string;
  agents_used: AgentUsage[];
  data_references: DataReference[];
  suggested_actions: { label: string; href: string }[];
  requires_human_confirmation: boolean;
}

export interface ConversationMessage {
  id: number;
  role: "user" | "assistant";
  message: string;
  language: string;
  intent?: string | null;
  agents_used: AgentUsage[] | string[];
  data_references: DataReference[] | string[];
  engine?: string | null;
  created_at: string;
}

export interface ActionPlanResponse {
  tasks: Task[];
  count: number;
  generated_at: string;
  sources: string[];
}

/* ----------------------------- reports ------------------------------ */
export interface ReportEnvelope<T> {
  generated_at: string;
  farm_id?: number;
  [key: string]: unknown;
}

export interface IrrigationRecommendationRequest {
  farm_id?: number;
  crop_id?: number;
  soil_moisture_percent?: number;
  soil_moisture_source?: SoilMoistureSource;
}

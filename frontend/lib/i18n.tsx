"use client";

/**
 * Lightweight bilingual (English / Tamil) i18n.
 *
 * The dictionary lives client-side so language switching is instant and needs
 * no backend round-trip. Keys are grouped by module; missing keys fall back to
 * English and finally to the key itself (so nothing ever renders as blank).
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Language } from "./types";

type Dict = Record<string, string>;

const en: Dict = {
  "app.name": "AgriOS",
  "app.tagline": "Autonomous AI Operating System for Farmers",

  // navigation
  "nav.home": "Home",
  "nav.dashboard": "Dashboard",
  "nav.farms": "Farms",
  "nav.crops": "Crops",
  "nav.disease": "Disease Detection",
  "nav.irrigation": "Smart Irrigation",
  "nav.fertilizer": "Fertilizer Planner",
  "nav.weather": "Weather",
  "nav.market": "Market Intelligence",
  "nav.finance": "Farm Finance",
  "nav.assistant": "AI Assistant",
  "nav.planner": "Daily Planner",
  "nav.reports": "Reports",
  "nav.section.farm": "Farm",
  "nav.section.intelligence": "Intelligence",
  "nav.section.operations": "Operations",
  "nav.section.insights": "Insights",

  // common
  "common.loading": "Loading…",
  "common.save": "Save",
  "common.cancel": "Cancel",
  "common.delete": "Delete",
  "common.edit": "Edit",
  "common.add": "Add",
  "common.close": "Close",
  "common.search": "Search",
  "common.filter": "Filter",
  "common.refresh": "Refresh",
  "common.back": "Back",
  "common.next": "Next",
  "common.submit": "Submit",
  "common.confirm": "Confirm",
  "common.error": "Something went wrong",
  "common.empty": "Nothing here yet",
  "common.emptyHint": "Add your first record to get started.",
  "common.retry": "Try again",
  "common.all": "All",
  "common.none": "None",
  "common.yes": "Yes",
  "common.no": "No",
  "common.total": "Total",
  "common.date": "Date",
  "common.amount": "Amount",
  "common.status": "Status",
  "common.actions": "Actions",
  "common.details": "Details",
  "common.source": "Source",
  "common.updated": "Last updated",
  "common.demo": "Demo data",
  "common.sample": "Sample data",
  "common.live": "Live",
  "common.cached": "Cached",
  "common.estimated": "Estimated",
  "common.measured": "Measured",
  "common.manual": "Manual entry",
  "common.sensor": "Sensor",
  "common.unavailable": "Unavailable",
  "common.inr": "₹",
  "common.language": "Language",
  "common.notifications": "Notifications",
  "common.markAllRead": "Mark all read",
  "common.noNotifications": "No notifications",
  "common.required": "Required",
  "common.optional": "Optional",

  // dashboard
  "dashboard.title": "Farm Dashboard",
  "dashboard.subtitle": "Live overview of your farms, crops and finances",
  "dashboard.area": "Total farm area",
  "dashboard.activeCrops": "Active crops",
  "dashboard.weather": "Current weather",
  "dashboard.rainfall": "Rainfall forecast (7 days)",
  "dashboard.soilMoisture": "Soil moisture",
  "dashboard.cropHealth": "Crop health",
  "dashboard.recentScans": "Recent disease scans",
  "dashboard.market": "Market prices",
  "dashboard.expenses": "Total expenses",
  "dashboard.income": "Farm income",
  "dashboard.profit": "Estimated profit",
  "dashboard.activities": "Today's recommended activities",
  "dashboard.acres": "acres",

  // units / statuses
  "status.good": "Healthy",
  "status.attention": "Needs attention",
  "status.critical": "Critical",
  "status.unknown": "Unknown",
  "status.active": "Active",
  "status.harvested": "Harvested",
  "status.failed": "Failed",
  "status.pending": "Pending",
  "status.completed": "Completed",
  "status.skipped": "Skipped",
  "priority.low": "Low",
  "priority.medium": "Medium",
  "priority.high": "High",
  "priority.urgent": "Urgent",

  // stages
  "stage.seedling": "Seedling",
  "stage.vegetative": "Vegetative",
  "stage.flowering": "Flowering",
  "stage.fruiting": "Fruiting",
  "stage.maturity": "Maturity",
  "stage.harvested": "Harvested",

  // categories
  "category.irrigation": "Irrigation",
  "category.inspection": "Inspection",
  "category.fertilizer": "Fertilizer",
  "category.disease": "Disease monitoring",
  "category.harvest": "Harvest",
  "category.market": "Market",
  "category.finance": "Finance",
  "category.general": "General",
  "expense.seeds": "Seeds",
  "expense.fertilizer": "Fertilizer",
  "expense.labour": "Labour",
  "expense.irrigation": "Irrigation",
  "expense.pesticide": "Pesticide",
  "expense.equipment": "Equipment",
  "expense.transport": "Transport",
  "expense.other": "Other",

  // assistant
  "assistant.title": "AI Farm Assistant",
  "assistant.placeholder": "Ask about your crops, weather, irrigation or prices…",
  "assistant.send": "Send",
  "assistant.empty": "Start a conversation",
  "assistant.emptyHint":
    "Ask a question — the assistant reads your real farm data before answering.",
  "assistant.engineGemini": "Gemini",
  "assistant.engineRules": "Local rules engine (Gemini not configured)",
  "assistant.agents": "Agents used",
  "assistant.references": "Data used",
  "assistant.suggested": "Suggested actions",

  // errors
  "error.offline":
    "Cannot reach the AgriOS API. Make sure the backend is running on port 8000.",
  "error.notFound": "Not found",
};

const ta: Dict = {
  "app.name": "Ag்ரிஓஎஸ்",
  "app.tagline": "விவசாயிகளுக்கான தானியங்கி AI இயக்க முறைமை",

  "nav.home": "முகப்பு",
  "nav.dashboard": "முகப்புப் பலகை",
  "nav.farms": "பண்ணைகள்",
  "nav.crops": "பயிர்கள்",
  "nav.disease": "நோய் கண்டறிதல்",
  "nav.irrigation": "புத்திசாலி நீர்ப்பாசனம்",
  "nav.fertilizer": "உரத் திட்டம்",
  "nav.weather": "வானிலை",
  "nav.market": "சந்தை நுண்ணறிவு",
  "nav.finance": "பண்ணை நிதி",
  "nav.assistant": "AI உதவியாளர்",
  "nav.planner": "தினசரித் திட்டம்",
  "nav.reports": "அறிக்கைகள்",
  "nav.section.farm": "பண்ணை",
  "nav.section.intelligence": "நுண்ணறிவு",
  "nav.section.operations": "செயல்பாடுகள்",
  "nav.section.insights": "பகுப்பாய்வு",

  "common.loading": "ஏற்றுகிறது…",
  "common.save": "சேமி",
  "common.cancel": "ரத்து",
  "common.delete": "நீக்கு",
  "common.edit": "திருத்து",
  "common.add": "சேர்",
  "common.close": "மூடு",
  "common.search": "தேடு",
  "common.filter": "வடிகட்டு",
  "common.refresh": "புதுப்பி",
  "common.back": "பின்",
  "common.next": "அடுத்து",
  "common.submit": "சமர்ப்பி",
  "common.confirm": "உறுதிப்படுத்து",
  "common.error": "ஏதோ தவறு நடந்தது",
  "common.empty": "இங்கு இன்னும் எதுவும் இல்லை",
  "common.emptyHint": "தொடங்க உங்கள் முதல் பதிவைச் சேர்க்கவும்.",
  "common.retry": "மீண்டும் முயற்சிக்கவும்",
  "common.all": "அனைத்தும்",
  "common.none": "எதுவும் இல்லை",
  "common.yes": "ஆம்",
  "common.no": "இல்லை",
  "common.total": "மொத்தம்",
  "common.date": "தேதி",
  "common.amount": "தொகை",
  "common.status": "நிலை",
  "common.actions": "செயல்கள்",
  "common.details": "விவரங்கள்",
  "common.source": "மூலம்",
  "common.updated": "கடைசியாகப் புதுப்பிக்கப்பட்டது",
  "common.demo": "மாதிரி தரவு",
  "common.sample": "மாதிரித் தரவு",
  "common.live": "நேரடி",
  "common.cached": "சேமிக்கப்பட்டது",
  "common.estimated": "மதிப்பீடு",
  "common.measured": "அளக்கப்பட்டது",
  "common.manual": "கைமுறையாக உள்ளிட்டது",
  "common.sensor": "சென்சர்",
  "common.unavailable": "கிடைக்கவில்லை",
  "common.language": "மொழி",
  "common.notifications": "அறிவிப்புகள்",
  "common.markAllRead": "அனைத்தையும் படித்ததாகக் குறி",
  "common.noNotifications": "அறிவிப்புகள் இல்லை",
  "common.required": "தேவை",
  "common.optional": "விருப்பம்",

  "dashboard.title": "பண்ணை முகப்புப் பலகை",
  "dashboard.subtitle": "உங்கள் பண்ணை, பயிர்கள் மற்றும் நிதியின் நேரடிக் காட்சி",
  "dashboard.area": "மொத்த பண்ணை பரப்பு",
  "dashboard.activeCrops": "செயலில் உள்ள பயிர்கள்",
  "dashboard.weather": "தற்போதைய வானிலை",
  "dashboard.rainfall": "மழை முன்னறிவிப்பு (7 நாட்கள்)",
  "dashboard.soilMoisture": "மண் ஈரப்பதம்",
  "dashboard.cropHealth": "பயிர் ஆரோக்கியம்",
  "dashboard.recentScans": "சமீபத்திய நோய் ஸ்கேன்கள்",
  "dashboard.market": "சந்தை விலைகள்",
  "dashboard.expenses": "மொத்த செலவுகள்",
  "dashboard.income": "பண்ணை வருமானம்",
  "dashboard.profit": "மதிப்பிடப்பட்ட லாபம்",
  "dashboard.activities": "இன்றைய பரிந்துரை செயல்கள்",
  "dashboard.acres": "ஏக்கர்",

  "status.good": "ஆரோக்கியம்",
  "status.attention": "கவனம் தேவை",
  "status.critical": "மோசம்",
  "status.unknown": "தெரியவில்லை",
  "status.active": "செயலில்",
  "status.harvested": "அறுவடை முடிந்தது",
  "status.failed": "தோல்வி",
  "status.pending": "நிலுவையில்",
  "status.completed": "முடிந்தது",
  "status.skipped": "தவிர்க்கப்பட்டது",
  "priority.low": "குறைந்த",
  "priority.medium": "நடுத்தர",
  "priority.high": "உயர்ந்த",
  "priority.urgent": "அவசரம்",

  "stage.seedling": "நாற்று",
  "stage.vegetative": "இலைவளர்ச்சி",
  "stage.flowering": "பூக்குதல்",
  "stage.fruiting": "கனிவளர்ச்சி",
  "stage.maturity": "முதிர்ச்சி",
  "stage.harvested": "அறுவடை",

  "category.irrigation": "நீர்ப்பாசனம்",
  "category.inspection": "சோதனை",
  "category.fertilizer": "உரம்",
  "category.disease": "நோய் கண்காணிப்பு",
  "category.harvest": "அறுவடை",
  "category.market": "சந்தை",
  "category.finance": "நிதி",
  "category.general": "பொது",
  "expense.seeds": "விதைகள்",
  "expense.fertilizer": "உரம்",
  "expense.labour": "கூலி",
  "expense.irrigation": "நீர்ப்பாசனம்",
  "expense.pesticide": "பூச்சிக்கொல்லி",
  "expense.equipment": "உபகரணங்கள்",
  "expense.transport": "போக்குவரத்து",
  "expense.other": "மற்றவை",

  "assistant.title": "AI பண்ணை உதவியாளர்",
  "assistant.placeholder": "உங்கள் பயிர்கள், வானிலை, நீர்ப்பாசனம் அல்லது விலைகள் பற்றி கேளுங்கள்…",
  "assistant.send": "அனுப்பு",
  "assistant.empty": "ஒரு உரையாடலைத் தொடங்குங்கள்",
  "assistant.emptyHint": "ஒரு கேள்வியைக் கேளுங்கள் — பதில் அளிப்பதற்கு முன் உண்மையான தரவைப் படிக்கிறது.",
  "assistant.engineGemini": "ஜெமினி",
  "assistant.engineRules": "உள்ளூர் விதிக் இயந்திரம் (Gemini கட்டமைக்கப்படவில்லை)",
  "assistant.agents": "பயன்படுத்திய ஏஜெண்டுகள்",
  "assistant.references": "பயன்படுத்திய தரவு",
  "assistant.suggested": "பரிந்துரை செயல்கள்",

  "error.offline":
    "AgriOS API உடன் இணைய முடியவில்லை. பின்தளத்தில் 8000 போர்ட்டில் இயங்குகிறதா என சரிபார்க்கவும்.",
  "error.notFound": "கிடைக்கவில்லை",
};

const dictionaries: Record<Language, Dict> = { en, ta };

interface I18nContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string, fallback?: string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = "agrios.language";

function readStoredLanguage(): Language {
  if (typeof window === "undefined") return "en";
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === "en" || stored === "ta") return stored;
  } catch {
    /* storage unavailable */
  }
  return "en";
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");

  useEffect(() => {
    setLanguageState(readStoredLanguage());
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang;
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      const value = dictionaries[language][key] ?? en[key] ?? fallback ?? key;
      return value;
    },
    [language],
  );

  const value = useMemo(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside <I18nProvider>");
  }
  return ctx;
}

/** Convenience hook: `const t = useT()` */
export function useT() {
  return useI18n().t;
}

export { en as englishDictionary, ta as tamilDictionary };

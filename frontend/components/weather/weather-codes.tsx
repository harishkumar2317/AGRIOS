import type { ComponentType } from "react";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from "lucide-react";

/** WMO weather interpretation codes → lucide icon + human readable label. */
interface CodeEntry {
  day: ComponentType<{ className?: string }>;
  night: ComponentType<{ className?: string }>;
  label: string;
}

const CODES: Record<number, CodeEntry> = {
  0: { day: Sun, night: Moon, label: "Clear sky" },
  1: { day: CloudSun, night: Moon, label: "Mainly clear" },
  2: { day: CloudSun, night: Cloud, label: "Partly cloudy" },
  3: { day: Cloud, night: Cloud, label: "Overcast" },
  45: { day: CloudFog, night: CloudFog, label: "Fog" },
  48: { day: CloudFog, night: CloudFog, label: "Rime fog" },
  51: { day: CloudDrizzle, night: CloudDrizzle, label: "Light drizzle" },
  53: { day: CloudDrizzle, night: CloudDrizzle, label: "Drizzle" },
  55: { day: CloudDrizzle, night: CloudDrizzle, label: "Dense drizzle" },
  56: { day: CloudDrizzle, night: CloudDrizzle, label: "Freezing drizzle" },
  57: { day: CloudDrizzle, night: CloudDrizzle, label: "Freezing drizzle" },
  61: { day: CloudRain, night: CloudRain, label: "Light rain" },
  63: { day: CloudRain, night: CloudRain, label: "Rain" },
  65: { day: CloudRain, night: CloudRain, label: "Heavy rain" },
  66: { day: CloudRain, night: CloudRain, label: "Freezing rain" },
  67: { day: CloudRain, night: CloudRain, label: "Freezing rain" },
  71: { day: CloudSnow, night: CloudSnow, label: "Light snow" },
  73: { day: CloudSnow, night: CloudSnow, label: "Snow" },
  75: { day: CloudSnow, night: CloudSnow, label: "Heavy snow" },
  77: { day: CloudSnow, night: CloudSnow, label: "Snow grains" },
  80: { day: CloudRain, night: CloudRain, label: "Rain showers" },
  81: { day: CloudRain, night: CloudRain, label: "Rain showers" },
  82: { day: CloudRain, night: CloudRain, label: "Violent showers" },
  85: { day: CloudSnow, night: CloudSnow, label: "Snow showers" },
  86: { day: CloudSnow, night: CloudSnow, label: "Snow showers" },
  95: { day: CloudLightning, night: CloudLightning, label: "Thunderstorm" },
  96: {
    day: CloudLightning,
    night: CloudLightning,
    label: "Thunderstorm with hail",
  },
  99: {
    day: CloudLightning,
    night: CloudLightning,
    label: "Thunderstorm with hail",
  },
};

const FALLBACK: CodeEntry = { day: CloudSun, night: Cloud, label: "Cloudy" };

export interface WeatherCodeInfo {
  icon: ComponentType<{ className?: string }>;
  label: string;
}

export function weatherCodeInfo(
  code: number,
  isDay = true,
): WeatherCodeInfo {
  const entry = CODES[code] ?? FALLBACK;
  return { icon: isDay ? entry.day : entry.night, label: entry.label };
}

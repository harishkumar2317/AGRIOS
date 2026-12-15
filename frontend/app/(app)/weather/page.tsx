import type { Metadata } from "next";
import { WeatherView } from "@/components/weather/weather-view";

export const metadata: Metadata = {
  title: "Weather",
  description:
    "Current conditions, 7-day forecast, rainfall outlook and weather alerts for the selected farm.",
};

/**
 * Weather module — Open-Meteo data for the selected farm's coordinates.
 * All fetching happens on the client (cacheComponents: true), via `useApi`.
 */
export default function WeatherPage() {
  return <WeatherView />;
}

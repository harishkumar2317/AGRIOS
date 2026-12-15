"use client";

import type { ComponentType } from "react";
import {
  Cloud,
  Droplets,
  Gauge,
  Moon,
  Sun,
  Thermometer,
  Umbrella,
  Wind,
} from "lucide-react";
import type { CurrentWeather } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { cn, formatDateTime, formatNumber, percent } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DataOriginNote } from "@/components/source-badge";
import { weatherLabels } from "./labels";
import { weatherCodeInfo } from "./weather-codes";

function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: ComponentIcon;
  label: string;
  value: string;
  tone?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-background/70 p-3">
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </p>
      <p className={cn("mt-1 truncate text-sm font-semibold tabular-nums", tone)}>
        {value}
      </p>
    </div>
  );
}

type ComponentIcon = ComponentType<{ className?: string }>;

export function CurrentCard({
  weather,
  locationLabel,
}: {
  weather: CurrentWeather;
  locationLabel?: string;
}) {
  const L = useLabels(weatherLabels);
  const info = weatherCodeInfo(weather.weather_code, weather.is_day !== false);
  const Icon = info.icon;
  const uv = weather.uv_index ?? 0;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle>{L.currentTitle}</CardTitle>
          <CardDescription className="truncate">
            {locationLabel ?? weather.location_label ?? "—"} ·{" "}
            {formatDateTime(weather.fetched_at)}
          </CardDescription>
        </div>
        <Badge variant={weather.is_day === false ? "secondary" : "info"}>
          {weather.is_day === false ? (
            <Moon className="size-3" aria-hidden />
          ) : (
            <Sun className="size-3" aria-hidden />
          )}
          {weather.is_day === false ? L.night : L.day}
        </Badge>
      </CardHeader>

      <CardContent>
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center">
          <div className="flex items-center gap-4">
            <span className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-accent">
              <Icon className="size-11 text-primary" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-5xl font-bold leading-none tracking-tight">
                {formatNumber(weather.temperature_c, 1)}
                <span className="text-2xl font-semibold">°C</span>
              </p>
              <p className="mt-2 truncate text-sm text-muted-foreground">
                {weather.weather_description || info.label}
              </p>
            </div>
          </div>

          <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
            <Stat
              icon={Thermometer}
              label={L.feelsLike}
              value={`${formatNumber(weather.feels_like_c, 1)} °C`}
            />
            <Stat
              icon={Droplets}
              label={L.humidity}
              value={`${formatNumber(weather.humidity_percent, 0)}%`}
            />
            <Stat
              icon={Umbrella}
              label={L.rainChance}
              value={percent((weather.rain_probability ?? 0) * 100, 0)}
            />
            <Stat
              icon={Cloud}
              label={L.precipitation}
              value={`${formatNumber(weather.precipitation_mm, 1)} mm`}
            />
            <Stat
              icon={Wind}
              label={L.wind}
              value={`${formatNumber(weather.wind_speed_kmh, 1)} km/h${
                weather.wind_direction ? ` ${weather.wind_direction}` : ""
              }`}
            />
            <Stat
              icon={Gauge}
              label={L.pressure}
              value={`${formatNumber(weather.pressure_hpa, 0)} hPa`}
            />
            <Stat
              icon={Cloud}
              label={L.cloudCover}
              value={`${formatNumber(weather.cloud_cover_percent, 0)}%`}
            />
            <Stat
              icon={Sun}
              label={L.uvIndex}
              value={formatNumber(weather.uv_index, 1)}
              tone={uv >= 8 ? "text-destructive" : uv >= 6 ? "text-warning" : undefined}
            />
          </div>
        </div>

        <DataOriginNote
          className="mt-4"
          source={weather.source}
          updatedAt={formatDateTime(weather.fetched_at)}
          isLive={weather.is_live}
        />
      </CardContent>
    </Card>
  );
}

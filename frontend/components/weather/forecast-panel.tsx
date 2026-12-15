"use client";

import * as React from "react";

import {
  CartesianGrid,
  Bar,
  BarChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CloudRain, Umbrella, Wind } from "lucide-react";
import type { AsyncState } from "@/hooks/use-api";
import type { Forecast } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { cn, formatDate, formatNumber, percent, todayISO } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { weatherLabels } from "./labels";
import { weatherCodeInfo } from "./weather-codes";

function weekdayLabel(date: string) {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", { weekday: "short" });
}

function ForecastDayCard({
  date,
  tempMax,
  tempMin,
  rainProbability,
  precipitation,
  wind,
  description,
  weatherCode,
  isToday,
}: {
  date: string;
  tempMax: number;
  tempMin: number;
  rainProbability: number;
  precipitation: number;
  wind: number;
  description: string;
  weatherCode: number;
  isToday: boolean;
}) {
  const L = useLabels(weatherLabels);
  const info = weatherCodeInfo(weatherCode, true);
  const Icon = info.icon;

  return (
    <div
      className={cn(
        "min-w-[10.5rem] flex-1 rounded-xl border p-3 md:min-w-0",
        isToday
          ? "border-primary bg-accent/70 shadow-sm"
          : "border-border bg-card",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs font-semibold">
          {isToday ? L.today : weekdayLabel(date)}
        </p>
        <Icon className="size-5 shrink-0 text-primary" aria-hidden />
      </div>
      <p className="mt-0.5 text-[10px] text-muted-foreground">{formatDate(date)}</p>

      <p className="mt-2 text-sm font-bold tabular-nums">
        {formatNumber(tempMax, 0)}°{" "}
        <span className="font-medium text-muted-foreground">
          {formatNumber(tempMin, 0)}°
        </span>
      </p>
      <p
        className="mt-0.5 truncate text-[11px] text-muted-foreground"
        title={description}
      >
        {description || info.label}
      </p>

      <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <Umbrella className="size-3 shrink-0" aria-hidden />
          {percent(rainProbability * 100, 0)}
        </li>
        <li className="flex items-center gap-1.5">
          <CloudRain className="size-3 shrink-0" aria-hidden />
          {formatNumber(precipitation, 1)} mm
        </li>
        <li className="flex items-center gap-1.5">
          <Wind className="size-3 shrink-0" aria-hidden />
          {formatNumber(wind, 1)} km/h
        </li>
      </ul>
    </div>
  );
}

export function ForecastPanel({ forecast }: { forecast: AsyncState<Forecast> }) {
  const L = useLabels(weatherLabels);
  const [today, setToday] = React.useState("");
  React.useEffect(() => { setToday(todayISO()); }, []);

  const chartData = (forecast.data?.days ?? []).map((day) => ({
    day: weekdayLabel(day.date),
    date: day.date,
    precipitation_mm: Number(day.precipitation_mm ?? 0),
    rain_probability: Math.round((day.rain_probability ?? 0) * 100),
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.forecastTitle}</CardTitle>
        <CardDescription>{L.forecastSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <AsyncSection
          loading={forecast.loading}
          error={forecast.error}
          data={forecast.data}
          onRetry={forecast.reload}
          label={L.loading}
          isEmpty={(data) => data.days.length === 0}
          empty={
            <EmptyState
              title="No forecast available"
              description="The forecast service returned no days for this location."
            />
          }
        >
          {(data) => (
            <>
              <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0 md:pb-0 lg:grid-cols-7">
                {data.days.map((day) => (
                  <ForecastDayCard
                    key={day.date}
                    date={day.date}
                    tempMax={day.temp_max_c}
                    tempMin={day.temp_min_c}
                    rainProbability={day.rain_probability ?? 0}
                    precipitation={day.precipitation_mm ?? 0}
                    wind={day.wind_speed_kmh ?? 0}
                    description={day.description}
                    weatherCode={day.weather_code}
                    isToday={day.date === today}
                  />
                ))}
              </div>

              <div className="rounded-lg border border-border bg-background/60 p-3">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold">{L.chartTitle}</p>
                  <p className="text-[11px] text-muted-foreground">
                    Total {formatNumber(data.total_precipitation_mm, 1)} mm
                    {data.max_rain_day ? ` · wettest day ${formatDate(data.max_rain_day)}` : ""}
                  </p>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="day"
                        tick={{ fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        yAxisId="l"
                        tick={{ fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                      />
                      <YAxis
                        yAxisId="r"
                        orientation="right"
                        domain={[0, 100]}
                        tick={{ fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        width={34}
                      />
                      <Tooltip
                        cursor={{ fill: "var(--muted)" }}
                        formatter={(value, name) => [
                          typeof value === "number"
                            ? formatNumber(value, 1)
                            : String(value ?? ""),
                          String(name ?? ""),
                        ]}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        yAxisId="l"
                        dataKey="precipitation_mm"
                        name={L.rainfallMm}
                        fill="var(--chart-5)"
                        radius={[4, 4, 0, 0]}
                      />
                      <Line
                        yAxisId="r"
                        type="monotone"
                        dataKey="rain_probability"
                        name={L.rainProbability}
                        stroke="var(--chart-4)"
                        strokeWidth={2}
                        dot={{ r: 3, fill: "var(--chart-4)" }}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}
        </AsyncSection>
      </CardContent>
    </Card>
  );
}

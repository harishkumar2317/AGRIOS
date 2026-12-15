"use client";

/**
 * Dashboard stat cards: area, crops, weather, rainfall, soil moisture,
 * crop health, expenses, income and profit.
 * Every non-measured value carries its honesty badge.
 */
import * as React from "react";
import {
  CloudRain,
  Droplets,
  HeartPulse,
  IndianRupee,
  LandPlot,
  Sprout,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import type { DashboardPayload } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EstimateBadge, SourceBadge } from "@/components/source-badge";
import { useLabels } from "@/lib/use-labels";
import { useT } from "@/lib/i18n";
import { cn, formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/utils";
import { dashboardLabels } from "./labels";
import { HEALTH_COLORS, HEALTH_KEYS, type HealthKey } from "./charts";

function StatCard({
  title,
  icon,
  value,
  sub,
  badge,
  className,
  valueClassName,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  value?: React.ReactNode;
  sub?: React.ReactNode;
  badge?: React.ReactNode;
  className?: string;
  valueClassName?: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className={cn("flex flex-col", className)}>
      <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{title}</CardTitle>
        <span className="text-muted-foreground" aria-hidden>
          {icon}
        </span>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-1.5 pt-0">
        {value !== undefined ? (
          <p className={cn("text-2xl font-semibold tracking-tight tabular-nums", valueClassName)}>
            {value}
          </p>
        ) : null}
        {children}
        {badge}
        {sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null}
      </CardContent>
    </Card>
  );
}

function HealthSegments({
  summary,
  labels,
}: {
  summary: DashboardPayload["crop_health_summary"];
  labels: Record<HealthKey, string>;
}) {
  const total = HEALTH_KEYS.reduce((sum, key) => sum + (summary[key] ?? 0), 0);
  if (total === 0) return null;
  return (
    <div className="space-y-2">
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={HEALTH_KEYS.map((key) => `${labels[key]} ${summary[key]}`).join(", ")}
      >
        {HEALTH_KEYS.map((key) => {
          const value = summary[key] ?? 0;
          if (value <= 0) return null;
          return (
            <span
              key={key}
              className="h-full"
              style={{
                width: `${(value / total) * 100}%`,
                backgroundColor: HEALTH_COLORS[key],
              }}
            />
          );
        })}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {HEALTH_KEYS.map((key) => (
          <li key={key} className="flex items-center gap-1.5">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: HEALTH_COLORS[key] }}
              aria-hidden
            />
            {labels[key]} <span className="font-semibold text-foreground">{summary[key] ?? 0}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function StatCards({ data }: { data: DashboardPayload }) {
  const L = useLabels(dashboardLabels);
  const t = useT();
  const { totals, weather, soil_moisture: soil } = data;
  const profit = totals.net_profit ?? 0;
  const healthLabels: Record<HealthKey, string> = {
    good: t("status.good"),
    attention: t("status.attention"),
    critical: t("status.critical"),
    unknown: t("status.unknown"),
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <StatCard
        title={t("dashboard.area")}
        icon={<LandPlot className="size-4" />}
        value={formatNumber(totals.farm_area_acres, 2)}
        sub={data.farm.location || data.farm.name}
      >
        <p className="-mt-1 text-[11px] uppercase tracking-wide text-muted-foreground">
          {t("dashboard.acres")}
        </p>
      </StatCard>

      <StatCard
        title={t("dashboard.activeCrops")}
        icon={<Sprout className="size-4" />}
        value={formatNumber(totals.active_crops, 0)}
        sub={
          data.farm.crop_count !== undefined
            ? `${data.farm.crop_count} total`
            : t("dashboard.activeCrops")
        }
      />

      {weather ? (
        <Card className="sm:col-span-2">
          <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("dashboard.weather")}
            </CardTitle>
            <div className="flex items-center gap-2">
              <SourceBadge isLive={data.weather_is_live} source={weather.source} />
              <CloudRain className="size-4 text-muted-foreground" aria-hidden />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-3xl font-semibold tabular-nums">
                {formatNumber(weather.temperature_c, 1)}°C
              </span>
              <span className="text-sm text-muted-foreground">{weather.weather_description}</span>
              {weather.feels_like_c !== null && weather.feels_like_c !== undefined ? (
                <span className="text-xs text-muted-foreground">
                  {L.feelsLike} {formatNumber(weather.feels_like_c, 1)}°C
                </span>
              ) : null}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg bg-muted/60 px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {L.humidity}
                </dt>
                <dd className="text-sm font-medium tabular-nums">{weather.humidity_percent}%</dd>
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {L.rainChance}
                </dt>
                <dd className="text-sm font-medium tabular-nums">
                  {Math.round(weather.rain_probability * 100)}%
                </dd>
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {L.wind}
                </dt>
                <dd className="text-sm font-medium tabular-nums">
                  {formatNumber(weather.wind_speed_kmh, 1)} km/h
                  {weather.wind_direction ? ` ${weather.wind_direction}` : ""}
                </dd>
              </div>
              <div className="rounded-lg bg-muted/60 px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                  {L.recordedOn}
                </dt>
                <dd className="text-sm font-medium">{formatDateTime(weather.fetched_at)}</dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      ) : (
        <Card className="sm:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {t("dashboard.weather")}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-sm text-muted-foreground">
            {L.weatherUnavailable}
          </CardContent>
        </Card>
      )}

      <StatCard
        title={t("dashboard.rainfall")}
        icon={<CloudRain className="size-4" />}
        value={
          <>
            {formatNumber(data.rainfall_forecast_mm, 1)}{" "}
            <span className="text-sm font-normal text-muted-foreground">mm</span>
          </>
        }
        sub={L.rainfallHint}
        badge={
          weather ? (
            <SourceBadge isLive={data.weather_is_live} source={weather.source} />
          ) : undefined
        }
      />

      <StatCard
        title={t("dashboard.soilMoisture")}
        icon={<Droplets className="size-4" />}
        value={
          soil ? (
            <>
              {formatNumber(soil.percent, 1)}%
              <span className="ml-2 align-middle">
                <EstimateBadge source={soil.source} />
              </span>
            </>
          ) : (
            "—"
          )
        }
        sub={
          soil
            ? [
                soil.recorded_on ? `${L.recordedOn} ${formatDate(soil.recorded_on)}` : null,
                soil.soil_type ? `${L.soilType} ${soil.soil_type}` : null,
              ]
                .filter(Boolean)
                .join(" · ") || null
            : t("common.unavailable")
        }
      />

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="text-xs font-medium text-muted-foreground">
            {t("dashboard.cropHealth")}
          </CardTitle>
          <HeartPulse className="size-4 text-muted-foreground" aria-hidden />
        </CardHeader>
        <CardContent className="pt-0">
          <HealthSegments summary={data.crop_health_summary} labels={healthLabels} />
          <p className="mt-2 text-xs text-muted-foreground">
            {L.totalLabel}:{" "}
            <span className="font-semibold text-foreground">
              {HEALTH_KEYS.reduce((sum, key) => sum + (data.crop_health_summary[key] ?? 0), 0)}
            </span>
          </p>
        </CardContent>
      </Card>

      <StatCard
        title={t("dashboard.expenses")}
        icon={<Wallet className="size-4" />}
        value={formatCurrency(totals.total_expenses, totals.currency)}
        valueClassName="text-destructive"
        sub={`${L.perAcre}: ${formatCurrency(
          totals.total_expenses / Math.max(totals.farm_area_acres, 0.01),
          totals.currency,
        )}`}
      />

      <StatCard
        title={t("dashboard.income")}
        icon={<IndianRupee className="size-4" />}
        value={formatCurrency(totals.total_income, totals.currency)}
        valueClassName="text-success"
        sub={L.incomeShort}
      />

      <StatCard
        title={t("dashboard.profit")}
        icon={profit >= 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
        value={formatCurrency(profit, totals.currency)}
        valueClassName={profit >= 0 ? "text-success" : "text-destructive"}
        badge={
          <Badge variant={profit >= 0 ? "success" : "danger"}>
            {profit >= 0 ? "↑" : "↓"} {profit >= 0 ? L.profitBadge : L.lossBadge}
          </Badge>
        }
        sub={`${data.farm.name} · ${formatDate(data.farm.updated_at)}`}
      />
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CalendarClock, CloudRain, Droplets, ThermometerSun } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/data-states";
import { EstimateBadge, SourceBadge } from "@/components/source-badge";
import { useLabels } from "@/lib/use-labels";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { IrrigationRecommendation } from "@/lib/types";
import { FactorsTable } from "./factors-table";
import { RecommendationBadge, recommendationVariant } from "./recommendation-badge";
import { irrigationLabels } from "./labels";

function percent(value?: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const pct = value <= 1 ? value * 100 : value;
  return `${formatNumber(pct, 0)}%`;
}

function Stat({
  icon,
  label,
  value,
  badge,
  hint,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  badge?: ReactNode;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 p-3">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </p>
      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-lg font-semibold tabular-nums">
        {value}
        {badge}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** The recommendation itself: decision, reasoning, water estimate and weather inputs. */
export function IrrigationResult({ rec }: { rec: IrrigationRecommendation | null }) {
  const L = useLabels(irrigationLabels);

  if (!rec) {
    return (
      <Card>
        <CardContent className="pt-5">
          <EmptyState
            title={L.resultEmpty}
            description={L.resultEmptyHint}
            icon={<Droplets className="size-6" />}
          />
        </CardContent>
      </Card>
    );
  }

  const tone = recommendationVariant(rec.recommendation);
  const toneBox =
    tone === "success"
      ? "border-success/40 bg-success/10"
      : tone === "info"
        ? "border-info/40 bg-info/10"
        : tone === "warning"
          ? "border-warning/40 bg-warning/10"
          : "border-border bg-muted/40";

  const water =
    rec.water_requirement_liters === null || rec.water_requirement_liters === undefined
      ? null
      : formatNumber(rec.water_requirement_liters, 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardDescription>{formatDateTime(rec.created_at)}</CardDescription>
          <div className={`flex flex-wrap items-center gap-3 rounded-lg border px-4 py-3 ${toneBox}`}>
            <RecommendationBadge value={rec.recommendation} className="text-sm" />
            <p className="text-lg font-semibold capitalize">{rec.recommendation}</p>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {rec.requires_human_confirmation ? (
            <Alert variant="warning">
              <p className="flex gap-1.5">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                <span>{L.confirmRequired}</span>
              </p>
            </Alert>
          ) : null}

          <div className="space-y-1">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {L.reason}
            </h3>
            <p className="text-[13px] leading-relaxed">{rec.reason ?? "—"}</p>
          </div>

          {rec.suggested_time ? (
            <p className="flex items-start gap-2 text-[13px]">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-primary" />
              <span>
                <span className="font-medium">{L.suggestedTime}: </span>
                {rec.suggested_time}
              </span>
            </p>
          ) : null}

          <div className={`rounded-lg border p-4 ${toneBox}`}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {L.water}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-2">
              <span className="text-3xl font-semibold tabular-nums">
                {water === null ? "—" : water}
              </span>
              <span className="text-sm text-muted-foreground">litres</span>
              <EstimateBadge source="estimated" />
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              {L.waterEstimated}
              {rec.water_estimate_basis ? ` — ${rec.water_estimate_basis}` : ""}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Stat
              icon={<ThermometerSun className="size-3" />}
              label="Soil moisture"
              value={
                rec.soil_moisture_percent === null || rec.soil_moisture_percent === undefined
                  ? "—"
                  : `${formatNumber(rec.soil_moisture_percent, 1)}%`
              }
              badge={<EstimateBadge source={rec.soil_moisture_source} />}
            />
            <Stat
              icon={<CloudRain className="size-3" />}
              label={L.rainProbability}
              value={percent(rec.rain_probability)}
              hint={
                rec.recent_rainfall_mm === null || rec.recent_rainfall_mm === undefined
                  ? undefined
                  : `${L.rainfall}: ${formatNumber(rec.recent_rainfall_mm, 1)} mm`
              }
            />
            <Stat
              icon={<Droplets className="size-3" />}
              label={L.weather}
              value={rec.weather_source ?? "—"}
              badge={
                rec.weather_is_live === undefined ? null : (
                  <SourceBadge isLive={rec.weather_is_live} source={rec.weather_source} />
                )
              }
              hint={
                rec.weather_fetched_at
                  ? `Fetched ${formatDateTime(rec.weather_fetched_at)}`
                  : undefined
              }
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-5">
          <FactorsTable factors={rec.factors ?? []} />
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { CheckCircle2 } from "lucide-react";
import type { AsyncState } from "@/hooks/use-api";
import type { WeatherAlert, WeatherAlerts } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { formatDate } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { weatherLabels } from "./labels";

const TYPE_LABELS: Record<string, string> = {
  heavy_rain: "Heavy rain",
  heat_wave: "Heat wave",
  strong_wind: "Strong wind",
  dry_spell: "Dry spell",
};

function alertVariant(severity: string): "destructive" | "warning" | "info" {
  if (severity === "danger") return "destructive";
  if (severity === "warning") return "warning";
  return "info";
}

function AlertRow({ alert }: { alert: WeatherAlert }) {
  return (
    <Alert variant={alertVariant(alert.severity)}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge
          variant={
            alert.severity === "danger"
              ? "danger"
              : alert.severity === "warning"
                ? "warning"
                : "info"
          }
        >
          {TYPE_LABELS[alert.type] ?? alert.type.replace(/_/g, " ")}
        </Badge>
        <span className="text-[11px] uppercase tracking-wide opacity-80">
          {alert.severity}
        </span>
        {alert.date ? (
          <span className="text-[11px] opacity-80">{formatDate(alert.date)}</span>
        ) : null}
      </div>
      <p className="mt-1.5">{alert.message}</p>
    </Alert>
  );
}

export function AlertsPanel({ alerts }: { alerts: AsyncState<WeatherAlerts> }) {
  const L = useLabels(weatherLabels);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.alertsTitle}</CardTitle>
        <CardDescription>
          Severe conditions detected from the forecast for this location
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AsyncSection
          loading={alerts.loading}
          error={alerts.error}
          data={alerts.data}
          onRetry={alerts.reload}
          label={L.loading}
          isEmpty={(data) => data.alerts.length === 0}
          empty={
            <EmptyState
              icon={<CheckCircle2 className="size-6" />}
              title={L.noAlerts}
              description={L.noAlertsHint}
            />
          }
        >
          {(data) => (
            <ul className="space-y-3">
              {data.alerts.map((alert, index) => (
                <li key={`${alert.type}-${alert.date ?? ""}-${index}`}>
                  <AlertRow alert={alert} />
                </li>
              ))}
            </ul>
          )}
        </AsyncSection>
      </CardContent>
    </Card>
  );
}

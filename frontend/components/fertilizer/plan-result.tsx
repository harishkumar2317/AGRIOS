"use client";

import { AlertTriangle, Info } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLabels } from "@/lib/use-labels";
import { useT } from "@/lib/i18n";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { FertilizerPlan, NutrientStatus } from "@/lib/types";
import { fertilizerLabels } from "./labels";

const STATUS_VARIANT: Record<string, "danger" | "warning" | "info" | "success" | "outline"> = {
  low: "danger",
  medium: "warning",
  high: "info",
  optimal: "success",
};

const KEY_ORDER = ["ph", "n", "p", "k"];

function prettify(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

function NutrientCard({ label, data }: { label: string; data: NutrientStatus }) {
  const variant = STATUS_VARIANT[data.status] ?? "outline";
  const isNumber = typeof data.value === "number";
  const shown = isNumber
    ? formatNumber(data.value as number, data.unit === "kg/ha" ? 0 : 1)
    : String(data.value ?? "—");

  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        <Badge variant={variant} className="capitalize">
          {data.status}
        </Badge>
      </div>
      <p className="mt-1.5 text-2xl font-semibold tabular-nums">
        {shown}
        {data.unit ? (
          <span className="ml-1 text-sm font-normal text-muted-foreground">{data.unit}</span>
        ) : null}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{data.advice}</p>
    </div>
  );
}

/** Plan output: nutrient status cards, stage-wise guidance and the citation. */
export function PlanResult({ plan }: { plan: FertilizerPlan }) {
  const L = useLabels(fertilizerLabels);
  const t = useT();

  const entries = Object.entries(plan.nutrient_status ?? {});
  const ordered = [
    ...KEY_ORDER.filter((key) => entries.some(([entryKey]) => entryKey === key)).map(
      (key) => entries.find(([entryKey]) => entryKey === key)!,
    ),
    ...entries.filter(([key]) => !KEY_ORDER.includes(key)),
  ];

  const stageLabel = t(`stage.${plan.growth_stage}`, prettify(plan.growth_stage));

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default">{plan.crop_name}</Badge>
            <Badge variant="secondary">{stageLabel}</Badge>
            <Badge variant="outline">{formatDateTime(plan.created_at)}</Badge>
          </div>
          <CardTitle className="mt-1">{L.nutrientStatus}</CardTitle>
          <CardDescription>{L.nutrientStatusHint}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {ordered.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ordered.map(([key, data]) => (
                <NutrientCard
                  key={key}
                  label={
                    key === "ph"
                      ? L.phLabel
                      : key === "n"
                        ? L.nLabel
                        : key === "p"
                          ? L.pLabel
                          : key === "k"
                            ? L.kLabel
                            : prettify(key)
                  }
                  data={data}
                />
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              The plan came back without nutrient status values.
            </p>
          )}

          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold">{L.guidance}</h3>
              <p className="text-xs text-muted-foreground">{L.guidanceHint}</p>
            </div>
            {plan.guidance && plan.guidance.length > 0 ? (
              <div className="rounded-lg border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Stage</TableHead>
                      <TableHead>Recommendation</TableHead>
                      <TableHead>Products</TableHead>
                      <TableHead>Dosage</TableHead>
                      <TableHead>Notes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plan.guidance.map((row, index) => (
                      <TableRow key={`${row.stage}-${index}`}>
                        <TableCell className="whitespace-nowrap text-[13px] font-medium">
                          {row.stage}
                        </TableCell>
                        <TableCell className="min-w-[14rem] text-[13px]">
                          {row.recommendation}
                        </TableCell>
                        <TableCell className="min-w-[9rem] text-[13px]">
                          {row.products ?? "—"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-[13px]">
                          {row.dosage ?? "—"}
                        </TableCell>
                        <TableCell className="min-w-[10rem] text-[13px] text-muted-foreground">
                          {row.notes ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No stage-wise guidance was returned for this crop.
              </p>
            )}
          </div>

          {plan.missing_fields && plan.missing_fields.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {L.missingFields}:
              </span>
              {plan.missing_fields.map((field) => (
                <Badge key={field} variant="warning">
                  {prettify(field)}
                </Badge>
              ))}
            </div>
          ) : null}

          {plan.notes ? (
            <div className="rounded-lg border border-border bg-muted/30 p-3">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {L.notes}
              </p>
              <p className="text-xs leading-relaxed">{plan.notes}</p>
            </div>
          ) : null}

          {/* Citation shown verbatim, exactly as the reference data reports it. */}
          <p className="border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
            <span className="font-semibold">{L.source}: </span>
            <span className="italic">{plan.source}</span>
          </p>
        </CardContent>
      </Card>

      <Alert variant="warning">
        <p className="flex gap-1.5">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
          <span>{L.disclaimer}</span>
        </p>
      </Alert>
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Info className="size-3.5" /> {L.soilTestNote}
      </p>
    </div>
  );
}

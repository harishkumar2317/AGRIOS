"use client";

import * as React from "react";
import { BookOpen, Bug, CheckCircle2, Sparkles, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/data-states";
import { useLabels } from "@/lib/use-labels";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { DiseaseScan } from "@/lib/types";
import { NotConfiguredAlert } from "./model-banner";
import { diseaseLabels } from "./labels";

interface Top3Entry {
  label?: unknown;
  confidence?: unknown;
}

function confidencePercent(value?: number | null): number {
  if (value === null || value === undefined || Number.isNaN(value)) return 0;
  return value <= 1 ? value * 100 : value;
}

function TextBlock({ title, body }: { title: string; body?: string | null }) {
  if (!body) return null;
  return (
    <div>
      <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h4>
      <p className="whitespace-pre-line text-[13px] leading-relaxed text-foreground">{body}</p>
    </div>
  );
}

/** Screening result: prediction, confidence, details and the mandatory warning. */
export function ResultCard({
  scan,
  onOpenKnowledge,
}: {
  scan: DiseaseScan | null;
  onOpenKnowledge?: () => void;
}) {
  const L = useLabels(diseaseLabels);

  if (!scan) {
    return (
      <Card>
        <CardContent className="pt-5">
          <EmptyState
            title={L.resultEmpty}
            description={L.resultEmptyHint}
            icon={<Bug className="size-6" />}
          />
        </CardContent>
      </Card>
    );
  }

  // The API returns 200 with model_status "not_configured" instead of a
  // prediction. Render the honest state — never a fabricated result.
  if (scan.model_status === "not_configured") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{scan.filename ?? "Scan"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <NotConfiguredAlert />
          {scan.warning ? <p className="text-xs text-muted-foreground">{scan.warning}</p> : null}
        </CardContent>
      </Card>
    );
  }

  const confidence = confidencePercent(scan.confidence);
  const top3 = (Array.isArray(scan.payload?.top3) ? (scan.payload.top3 as Top3Entry[]) : []).filter(
    (entry) => entry && typeof entry === "object",
  );

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">
              <Sparkles className="size-3" /> {L.aiScreening}
            </Badge>
            {scan.is_healthy ? (
              <Badge variant="success">
                <CheckCircle2 className="size-3" /> {L.healthy}
              </Badge>
            ) : (
              <Badge variant="danger">{L.notHealthy}</Badge>
            )}
            {scan.model_name ? <Badge variant="outline">{scan.model_name}</Badge> : null}
          </div>
          <CardTitle className="text-base leading-snug">
            {scan.prediction ?? "No prediction returned"}
          </CardTitle>
          {scan.filename ? (
            <p className="truncate text-xs text-muted-foreground">{scan.filename}</p>
          ) : null}
        </div>
        {onOpenKnowledge ? (
          <Button type="button" variant="outline" size="sm" onClick={onOpenKnowledge}>
            <BookOpen /> {L.tabKnowledge}
          </Button>
        ) : null}
      </CardHeader>

      <CardContent className="space-y-4">
        {scan.confidence !== null && scan.confidence !== undefined ? (
          <div>
            <Progress value={confidence} label={`${L.confidence} · AI estimate`} />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Model score only — it is not a measure of how certain an agronomist would be.
            </p>
          </div>
        ) : null}

        <div className="grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {L.detectedCrop}
            </span>
            <p>{scan.crop_name_detected ?? "—"}</p>
          </div>
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Scanned
            </span>
            <p>{formatDateTime(scan.created_at)}</p>
          </div>
        </div>

        <TextBlock title={L.symptoms} body={scan.symptoms} />
        <TextBlock title={L.causes} body={scan.causes} />
        <TextBlock title={L.nextSteps} body={scan.recommendations} />

        {top3.length > 0 ? (
          <div>
            <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {L.top3}
            </h4>
            <ul className="space-y-1.5">
              {top3.map((entry, index) => {
                const pct =
                  typeof entry.confidence === "number" ? confidencePercent(entry.confidence) : null;
                const label =
                  typeof entry.label === "string" ? entry.label : `Prediction ${index + 1}`;
                return (
                  <li key={`${label}-${index}`}>
                    <div className="flex items-center justify-between gap-3 text-[13px]">
                      <span className="truncate">{label}</span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        {pct === null ? "—" : `${formatNumber(pct, 1)}%`}
                      </span>
                    </div>
                    <Progress value={pct ?? 0} className="h-1.5" />
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <Alert variant="warning">
          <p className="flex gap-1.5">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            <span>{scan.warning ?? "AI screening only — confirm with a local agronomist."}</span>
          </p>
        </Alert>
      </CardContent>
    </Card>
  );
}

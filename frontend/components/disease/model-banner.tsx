"use client";

import * as React from "react";
import { ChevronDown, CircleCheck, TriangleAlert } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState } from "@/components/data-states";
import { useLabels } from "@/lib/use-labels";
import type { ModelStatus } from "@/lib/types";
import type { AsyncState } from "@/hooks/use-api";
import { diseaseLabels } from "./labels";

/** The API reports accuracy as 0–1; some deployments send 0–100. Normalise. */
function accuracyPercent(value?: number | null): string | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const pct = value <= 1 ? value * 100 : value;
  return `${pct.toFixed(1)}%`;
}

/**
 * The model-not-configured state. Used both by the status banner and by a
 * predict response that came back without a model — never shows a prediction.
 */
export function NotConfiguredAlert({ className }: { className?: string }) {
  const L = useLabels(diseaseLabels);
  return (
    <Alert variant="warning" className={className}>
      <p className="font-semibold">{L.notConfiguredTitle}</p>
      <p className="mt-1">{L.notConfiguredBody}</p>
      <p className="mt-2">
        {L.notConfiguredHow.split("python scripts/download_model.py")[0]}
        <code className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[12px]">
          python scripts/download_model.py
        </code>
        {L.notConfiguredHow.split("python scripts/download_model.py")[1]}
      </p>
    </Alert>
  );
}

/** Top-of-page banner describing the detection model that is (or is not) loaded. */
export function ModelStatusBanner({ state }: { state: AsyncState<ModelStatus> }) {
  const L = useLabels(diseaseLabels);
  const [open, setOpen] = React.useState(false);

  if (state.loading && !state.data) {
    return (
      <Card>
        <LoadingState label="Checking the detection model…" rows={2} />
      </Card>
    );
  }
  if (state.error && !state.data) {
    return <ErrorState error={state.error} onRetry={state.reload} />;
  }

  const model = state.data;
  if (!model) {
    return (
      <Card>
        <LoadingState label="Checking the detection model…" rows={2} />
      </Card>
    );
  }

  if (model.status === "not_configured") {
    return <NotConfiguredAlert />;
  }

  const accuracy = accuracyPercent(model.reported_accuracy);

  return (
    <Alert variant="success">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">{L.modelReady}</p>
        {model.architecture ? <Badge variant="outline">{model.architecture}</Badge> : null}
        {model.num_classes ? (
          <Badge variant="outline">
            {model.num_classes} {L.modelClasses}
          </Badge>
        ) : null}
        {accuracy ? (
          <Badge variant="info">
            {L.modelAccuracy} {accuracy}
          </Badge>
        ) : null}
      </div>

      <dl className="mt-2 grid gap-x-6 gap-y-1 text-[12px] sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="inline font-medium">Model: </dt>
          <dd className="inline">{model.model_name}</dd>
        </div>
        {model.trained_on ? (
          <div className="sm:col-span-2">
            <dt className="inline font-medium">{L.modelTrainedOn}: </dt>
            <dd className="inline">{model.trained_on}</dd>
          </div>
        ) : null}
        {accuracy ? (
          <div>
            <dt className="inline font-medium">{L.modelAccuracy}: </dt>
            <dd className="inline">{accuracy}</dd>
          </div>
        ) : null}
        {model.num_classes ? (
          <div>
            <dt className="inline font-medium">{L.modelClasses}: </dt>
            <dd className="inline">{model.num_classes}</dd>
          </div>
        ) : null}
      </dl>

      {model.limitations ? (
        <div className="mt-2 border-t border-warning/25 pt-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
            className="-ml-2 h-7 px-2 text-xs"
          >
            <ChevronDown
              className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
            />
            {open ? L.hideLimitations : `${L.limitations} · ${L.showLimitations}`}
          </Button>
          {open ? (
            <p className="mt-1 flex gap-1.5 text-[12px] leading-relaxed">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span>{model.limitations}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {state.error ? (
        <p className="mt-2 text-[11px] opacity-80">
          <CircleCheck className="mr-1 inline size-3" />
          Showing the last known model status ({state.error}).
        </p>
      ) : null}
    </Alert>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3 shadow-sm">
      {children}
    </div>
  );
}

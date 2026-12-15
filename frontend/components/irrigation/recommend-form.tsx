"use client";

import * as React from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { EstimateBadge } from "@/components/source-badge";
import { InlineError } from "@/components/data-states";
import { useLabels } from "@/lib/use-labels";
import type { Crop, SoilMoistureSource } from "@/lib/types";
import { irrigationLabels } from "./labels";

const SOURCES: SoilMoistureSource[] = ["sensor", "manual", "estimated"];

export interface RecommendValues {
  cropId: number;
  soilMoisturePercent?: number;
  soilMoistureSource: SoilMoistureSource;
}

/** Crop + soil moisture inputs. The source of the moisture value is always explicit. */
export function RecommendForm({
  crops,
  cropsLoading,
  running,
  error,
  onSubmit,
}: {
  crops: Crop[];
  cropsLoading: boolean;
  running: boolean;
  error?: string | null;
  onSubmit: (values: RecommendValues) => void;
}) {
  const L = useLabels(irrigationLabels);
  const [cropId, setCropId] = React.useState("");
  const [moisture, setMoisture] = React.useState("");
  const [source, setSource] = React.useState<SoilMoistureSource>("manual");
  const [cropError, setCropError] = React.useState<string | null>(null);
  const [moistureError, setMoistureError] = React.useState<string | null>(null);

  const activeCrops = crops.filter((crop) => crop.status === "active");
  const cropOptions = activeCrops.map((crop) => ({
    value: String(crop.id),
    label: crop.variety ? `${crop.name} · ${crop.variety} — ${crop.growth_stage}` : `${crop.name} — ${crop.growth_stage}`,
  }));

  const moistureLabel =
    source === "sensor"
      ? L.moistureSensor
      : source === "estimated"
        ? L.moistureEstimated
        : L.moistureManual;
  const sourceHelp =
    source === "sensor" ? L.helpSensor : source === "estimated" ? L.helpEstimated : L.helpManual;

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    let valid = true;

    if (!cropId) {
      setCropError("Select the crop to plan irrigation for.");
      valid = false;
    } else {
      setCropError(null);
    }

    const trimmed = moisture.trim();
    if (trimmed === "") {
      setMoistureError(null);
    } else {
      const value = Number(trimmed);
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        setMoistureError("Enter a percentage between 0 and 100, or leave it blank.");
        valid = false;
      } else {
        setMoistureError(null);
      }
    }

    if (!valid) return;

    onSubmit({
      cropId: Number(cropId),
      soilMoisturePercent: trimmed === "" ? undefined : Number(trimmed),
      soilMoistureSource: source,
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.formTitle}</CardTitle>
        <CardDescription>{L.formHint}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="irr-crop" required>
              {L.cropLabel}
            </Label>
            <Select
              id="irr-crop"
              value={cropId}
              disabled={cropsLoading}
              onChange={(event) => {
                setCropId(event.target.value);
                if (event.target.value) setCropError(null);
              }}
              placeholder={cropsLoading ? "Loading crops…" : L.cropPlaceholder}
              options={cropOptions}
              aria-invalid={cropError ? true : undefined}
            />
            {cropError ? <InlineError message={cropError} /> : null}
            {!cropsLoading && activeCrops.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">
                No active crops found — add one on the Crops page first.
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="irr-source">{L.sourceLabel}</Label>
            <div className="flex items-center gap-2">
              <Select
                id="irr-source"
                value={source}
                onChange={(event) => setSource(event.target.value as SoilMoistureSource)}
                options={SOURCES.map((value) => ({
                  value,
                  label:
                    value === "sensor"
                      ? L.sourceSensor
                      : value === "estimated"
                        ? L.sourceEstimated
                        : L.sourceManual,
                }))}
              />
              <EstimateBadge source={source} className="shrink-0" />
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{sourceHelp}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="irr-moisture">{moistureLabel}</Label>
            <Input
              id="irr-moisture"
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              step="0.1"
              value={moisture}
              placeholder={L.moisturePlaceholder}
              disabled={source === "estimated"}
              aria-invalid={moistureError ? true : undefined}
              onChange={(event) => {
                setMoisture(event.target.value);
                if (moistureError) setMoistureError(null);
              }}
            />
            {source === "estimated" ? (
              <p className="text-[11px] text-muted-foreground">
                No value is entered for an estimate — AgriOS derives it from soil type and weather.
              </p>
            ) : null}
            {moistureError ? <InlineError message={moistureError} /> : null}
          </div>

          {error ? <InlineError message={error} /> : null}

          <Button type="submit" className="w-full" disabled={running}>
            {running ? <Loader2 className="animate-spin" /> : <Sparkles />}
            {running ? L.running : L.run}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

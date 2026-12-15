"use client";

import { Droplets, MapPin, Sprout } from "lucide-react";
import type { Farm } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { formatNumber } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/data-states";
import { weatherLabels } from "./labels";

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="rounded-lg border border-border bg-background/70 p-3">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-sm font-semibold" title={value ?? undefined}>
        {value && value.trim() ? value : "—"}
      </p>
    </div>
  );
}

export function FarmLocationCard({ farm }: { farm: Farm | null }) {
  const L = useLabels(weatherLabels);

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="flex items-center gap-1.5">
          <MapPin className="size-4 text-primary" aria-hidden />
          {L.farmLocation}
        </CardTitle>
        <CardDescription>{L.locationNote}</CardDescription>
      </CardHeader>
      <CardContent>
        {farm ? (
          <div className="space-y-3">
            <div>
              <p className="text-base font-semibold leading-tight">{farm.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {[farm.village, farm.district, farm.state, farm.location]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Field
                label={L.coordinates}
                value={
                  farm.latitude != null && farm.longitude != null
                    ? `${formatNumber(farm.latitude, 4)}, ${formatNumber(farm.longitude, 4)}`
                    : null
                }
              />
              <Field
                label={L.area}
                value={`${formatNumber(farm.area_acres, 2)} acres`}
              />
              <Field label={L.soilType} value={farm.soil_type} />
              <Field label={L.irrigation} value={farm.irrigation_method} />
            </div>

            <p className="flex items-start gap-1.5 rounded-lg bg-accent/60 p-2.5 text-[11px] text-accent-foreground">
              <Sprout className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
              Weather readings are fetched for the coordinates above, not for a
              generic location.
            </p>
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Droplets className="size-3.5 shrink-0" aria-hidden />
              Soil and irrigation context comes from your farm record.
            </p>
          </div>
        ) : (
          <EmptyState title={L.noFarm} description={L.noFarmHint} />
        )}
      </CardContent>
    </Card>
  );
}

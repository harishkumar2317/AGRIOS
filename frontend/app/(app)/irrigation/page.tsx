"use client";

import * as React from "react";
import { Droplets } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { IrrigationHistory } from "@/components/irrigation/history-table";
import { IrrigationResult } from "@/components/irrigation/result-card";
import { RecommendForm, type RecommendValues } from "@/components/irrigation/recommend-form";
import { irrigationLabels } from "@/components/irrigation/labels";
import { useApi, useMutation } from "@/hooks/use-api";
import { ApiError, api } from "@/lib/api";
import { useFarm } from "@/lib/farm-context";
import { useLabels } from "@/lib/use-labels";
import type { Crop, IrrigationLog, IrrigationRecommendation } from "@/lib/types";

/** Smart irrigation: recommendation form, explainability panel and history. */
export default function IrrigationPage() {
  const L = useLabels(irrigationLabels);
  const toast = useToast();
  const { selectedFarmId } = useFarm();

  const crops = useApi<Crop[]>(() => api.crop.list(), []);
  const history = useApi<IrrigationLog[]>(
    () => api.irrigation.history({ farm_id: selectedFarmId ?? undefined, limit: 50 }),
    [selectedFarmId],
  );

  const [result, setResult] = React.useState<IrrigationRecommendation | null>(null);
  const [updatingId, setUpdatingId] = React.useState<number | null>(null);

  const recommend = useMutation((values: RecommendValues) =>
    api.irrigation.recommend({
      farm_id: selectedFarmId ?? undefined,
      crop_id: values.cropId,
      soil_moisture_percent: values.soilMoisturePercent,
      soil_moisture_source: values.soilMoistureSource,
    }),
  );

  const handleSubmit = async (values: RecommendValues) => {
    const rec = await recommend.run(values);
    if (!rec) return;
    setResult(rec);
    history.reload();
    toast.success(
      `Recommendation: ${rec.recommendation}`,
      rec.requires_human_confirmation
        ? "Confirm manually before irrigating — AgriOS does not operate valves."
        : rec.suggested_time ?? undefined,
    );
  };

  const handleSetStatus = async (
    log: IrrigationLog,
    status: "completed" | "skipped",
  ) => {
    setUpdatingId(log.id);
    try {
      await api.irrigation.update(log.id, { status });
      toast.success(status === "completed" ? "Marked completed" : "Marked skipped");
      history.reload();
    } catch (err) {
      toast.error(
        "Could not update the record",
        err instanceof ApiError ? err.message : "Unexpected error",
      );
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Droplets className="size-5 text-primary" /> {L.title}
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{L.subtitle}</p>
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <RecommendForm
          crops={crops.data ?? []}
          cropsLoading={crops.loading}
          running={recommend.pending}
          error={recommend.error}
          onSubmit={handleSubmit}
        />
        <IrrigationResult rec={result} />
      </div>

      <IrrigationHistory
        state={history}
        onSetStatus={handleSetStatus}
        updatingId={updatingId}
      />
    </div>
  );
}

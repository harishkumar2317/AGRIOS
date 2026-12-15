"use client";

import * as React from "react";
import { Cpu } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { DiseaseHistory } from "@/components/disease/history-table";
import { KnowledgePanel } from "@/components/disease/knowledge-panel";
import { ModelStatusBanner } from "@/components/disease/model-banner";
import { ResultCard } from "@/components/disease/result-card";
import { UploadCard } from "@/components/disease/upload-card";
import { diseaseLabels } from "@/components/disease/labels";
import { useApi, useMutation } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { useFarm } from "@/lib/farm-context";
import { useLabels } from "@/lib/use-labels";
import type { Crop, DiseaseScan, ModelStatus } from "@/lib/types";

/**
 * AI crop disease detection.
 * Everything is fetched client-side (cacheComponents): model status, crops,
 * history — plus the one-off predict call the user triggers.
 */
export default function DiseasePage() {
  const L = useLabels(diseaseLabels);
  const toast = useToast();
  const { selectedFarmId } = useFarm();

  const model = useApi<ModelStatus>(() => api.disease.modelStatus(), []);
  const crops = useApi<Crop[]>(() => api.crop.list(), []);
  const history = useApi<DiseaseScan[]>(() => api.disease.history({ limit: 20 }), []);

  const [tab, setTab] = React.useState("scan");
  const [result, setResult] = React.useState<DiseaseScan | null>(null);

  const predict = useMutation(
    (file: File, opts?: { crop_id?: number; farm_id?: number }) =>
      api.disease.predict(file, opts),
  );

  const modelMissing = model.data?.status === "not_configured";

  const handleRun = async (file: File, cropId?: number) => {
    const scan = await predict.run(file, {
      crop_id: cropId,
      farm_id: selectedFarmId ?? undefined,
    });
    if (!scan) return;
    setResult(scan);
    history.reload();
    if (scan.model_status === "not_configured") {
      toast.warning(
        "Model not configured",
        "No prediction was produced — AgriOS never invents one.",
      );
      return;
    }
    toast.success("Analysis complete", scan.prediction ?? undefined);
  };

  const knowledgeName = result?.prediction ?? result?.prediction_key ?? null;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Cpu className="size-5 text-primary" /> {L.title}
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{L.subtitle}</p>
      </header>

      <ModelStatusBanner state={model} />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="scan">{L.tabScan}</TabsTrigger>
          <TabsTrigger value="history">{L.tabHistory}</TabsTrigger>
          <TabsTrigger value="knowledge">{L.tabKnowledge}</TabsTrigger>
        </TabsList>

        <TabsContent value="scan">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <h2 className="mb-3 text-sm font-semibold">{L.uploadTitle}</h2>
              <UploadCard
                disabled={modelMissing}
                running={predict.pending}
                runError={predict.error}
                crops={crops.data ?? []}
                cropsLoading={crops.loading}
                onRun={handleRun}
              />
              {modelMissing ? (
                <p className="mt-3 text-center text-[11px] text-muted-foreground">
                  {L.notConfiguredTitle}
                </p>
              ) : null}
            </div>

            <ResultCard scan={result} onOpenKnowledge={() => setTab("knowledge")} />
          </div>
        </TabsContent>

        <TabsContent value="history">
          <DiseaseHistory state={history} />
        </TabsContent>

        <TabsContent value="knowledge">
          <KnowledgePanel name={knowledgeName} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

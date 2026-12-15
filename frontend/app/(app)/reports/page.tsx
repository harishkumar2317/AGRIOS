"use client";

/**
 * Reports & analytics: seven report types rendered by a generic payload
 * renderer (stats + tables + charts + JSON fallback) with CSV/PDF export.
 */
import * as React from "react";
import { BarChart3 } from "lucide-react";
import { useFarm } from "@/lib/farm-context";
import { useLabels } from "@/lib/use-labels";
import { ExportBar } from "@/components/reports/export-bar";
import {
  CropHealthReport,
  DiseaseReport,
  FarmReport,
  FinanceReport,
  FertilizerReport,
  IrrigationReport,
  MarketReport,
} from "@/components/reports/report-sections";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const REPORT_KEYS = [
  "farm",
  "crop-health",
  "disease",
  "irrigation",
  "fertilizer",
  "market",
  "finance",
] as const;
type ReportKey = (typeof REPORT_KEYS)[number];

export default function ReportsPage() {
  const { selectedFarmId, selectedFarm } = useFarm();
  const [active, setActive] = React.useState<ReportKey>("farm");
  const L = useLabels({
    en: {
      title: "Reports & Analytics",
      subtitle: "Everything your farm has recorded, in one place",
      farm: "Farm performance",
      cropHealth: "Crop health",
      disease: "Disease detection",
      irrigation: "Irrigation",
      fertilizer: "Fertilizer",
      market: "Market trends",
      finance: "Income & expenses",
      farmNote: "Report for",
    },
    ta: {
      title: "அறிக்கைகள் & பகுப்பாய்வு",
      subtitle: "உங்கள் பண்ணைப் பதிவுகள் அனைத்தும் ஒரே இடத்தில்",
      farm: "பண்ணை செயல்திறன்",
      cropHealth: "பயிர் ஆரோக்கியம்",
      disease: "நோய் கண்டறிதல்",
      irrigation: "நீர்ப்பாசனம்",
      fertilizer: "உரம்",
      market: "சந்தைப் போக்குகள்",
      finance: "வருமானம் & செலவுகள்",
      farmNote: "அறிக்கை",
    },
  });

  const labels: Record<ReportKey, string> = {
    farm: L.farm,
    "crop-health": L.cropHealth,
    disease: L.disease,
    irrigation: L.irrigation,
    fertilizer: L.fertilizer,
    market: L.market,
    finance: L.finance,
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <BarChart3 className="size-5 text-primary" /> {L.title}
          </h1>
          <p className="text-xs text-muted-foreground">
            {L.subtitle}
            {selectedFarm ? ` · ${selectedFarm.name}` : ""}
          </p>
        </div>
      </div>

      <Tabs
        value={active}
        onValueChange={(value) => setActive(value as ReportKey)}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="h-auto flex-wrap justify-start gap-1 p-1">
            {REPORT_KEYS.map((key) => (
              <TabsTrigger key={key} value={key}>
                {labels[key]}
              </TabsTrigger>
            ))}
          </TabsList>
          <ExportBar reportKey={active} farmId={selectedFarmId} />
        </div>

        <TabsContent value="farm">
          <FarmReport farmId={selectedFarmId} />
        </TabsContent>
        <TabsContent value="crop-health">
          <CropHealthReport farmId={selectedFarmId} />
        </TabsContent>
        <TabsContent value="disease">
          <DiseaseReport farmId={selectedFarmId} />
        </TabsContent>
        <TabsContent value="irrigation">
          <IrrigationReport farmId={selectedFarmId} />
        </TabsContent>
        <TabsContent value="fertilizer">
          <FertilizerReport farmId={selectedFarmId} />
        </TabsContent>
        <TabsContent value="market">
          <MarketReport />
        </TabsContent>
        <TabsContent value="finance">
          <FinanceReport farmId={selectedFarmId} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

"use client";

/**
 * One component per report endpoint. Each fetches its own data with `useApi`
 * (client-side only) and renders it through the generic ReportPane.
 */
import * as React from "react";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { SourceBadge } from "@/components/source-badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { useLabels } from "@/lib/use-labels";
import { todayISO } from "@/lib/utils";
import { ReportPane } from "./report-view";

function useEmptyLabels() {
  return useLabels({
    en: {
      empty: "No data for this report",
      emptyHint:
        "Nothing was returned for the selected farm — add some records or switch farms.",
    },
    ta: {
      empty: "இந்த அறிக்கைக்கு தரவு இல்லை",
      emptyHint:
        "தேர்ந்தெடுத்த பண்ணைக்கு எதுவும் திரும்பவில்லை — பதிவுகளைச் சேர்க்கவும் அல்லது பண்ணையை மாற்றவும்.",
    },
  });
}

/* ----------------------------- farm ---------------------------------- */

export function FarmReport({ farmId }: { farmId: number | null }) {
  const L = useEmptyLabels();
  const state = useApi(() => api.report.farm(farmId ?? undefined), [farmId]);
  return (
    <ReportPane state={state} emptyTitle={L.empty} emptyHint={L.emptyHint} />
  );
}

/* --------------------------- crop health ----------------------------- */

export function CropHealthReport({ farmId }: { farmId: number | null }) {
  const L = useEmptyLabels();
  const state = useApi(() => api.report.cropHealth(farmId ?? undefined), [farmId]);
  return (
    <ReportPane state={state} emptyTitle={L.empty} emptyHint={L.emptyHint} />
  );
}

/* --------------------------- disease -------------------------------- */

export function DiseaseReport({ farmId }: { farmId: number | null }) {
  const L = useEmptyLabels();
  const state = useApi(
    () => api.report.disease({ farm_id: farmId ?? undefined, limit: 50 }),
    [farmId],
  );
  return (
    <ReportPane state={state} emptyTitle={L.empty} emptyHint={L.emptyHint} />
  );
}

/* --------------------------- irrigation ----------------------------- */

export function IrrigationReport({ farmId }: { farmId: number | null }) {
  const L = useEmptyLabels();
  const state = useApi(() => api.report.irrigation(farmId ?? undefined), [farmId]);
  return (
    <ReportPane state={state} emptyTitle={L.empty} emptyHint={L.emptyHint} />
  );
}

/* --------------------------- fertilizer ----------------------------- */

export function FertilizerReport({ farmId }: { farmId: number | null }) {
  const L = useEmptyLabels();
  const state = useApi(() => api.report.fertilizer(farmId ?? undefined), [farmId]);
  return (
    <ReportPane state={state} emptyTitle={L.empty} emptyHint={L.emptyHint} />
  );
}

/* ----------------------------- market ------------------------------- */

const FALLBACK_COMMODITIES = ["Tomato", "Onion", "Brinjal", "Chilli", "Maize"];
const FALLBACK_STATES = ["Tamil Nadu", "Karnataka", "Andhra Pradesh"];

export function MarketReport() {
  const L = useEmptyLabels();
  const M = useLabels({
    en: { commodity: "Commodity", state: "State" },
    ta: { commodity: "பொருள்", state: "மாநிலம்" },
  });

  const meta = useApi(() => api.market.meta(), []);
  const [commodity, setCommodity] = React.useState("Tomato");
  const [stateName, setStateName] = React.useState("Tamil Nadu");

  const state = useApi(
    () => api.report.market({ commodity, state: stateName }),
    [commodity, stateName],
  );

  const commodities = meta.data?.commodities?.length
    ? meta.data.commodities
    : FALLBACK_COMMODITIES;
  const states = meta.data?.states?.length ? meta.data.states : FALLBACK_STATES;
  const isSample = state.data?.is_sample === true;
  const sampleSource =
    typeof state.data?.source === "string" ? state.data.source : undefined;

  return (
    <ReportPane state={state} emptyTitle={L.empty} emptyHint={L.emptyHint}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48 space-y-1.5">
          <Label htmlFor="market-commodity">{M.commodity}</Label>
          <Select
            id="market-commodity"
            value={commodity}
            onChange={(event) => setCommodity(event.target.value)}
            options={commodities.map((name) => ({ value: name, label: name }))}
          />
        </div>
        <div className="w-48 space-y-1.5">
          <Label htmlFor="market-state">{M.state}</Label>
          <Select
            id="market-state"
            value={stateName}
            onChange={(event) => setStateName(event.target.value)}
            options={states.map((name) => ({ value: name, label: name }))}
          />
        </div>
        {isSample ? <SourceBadge isSample source={sampleSource} /> : null}
      </div>
    </ReportPane>
  );
}

/* ----------------------------- finance ------------------------------ */

export function FinanceReport({ farmId }: { farmId: number | null }) {
  const L = useEmptyLabels();
  const F = useLabels({
    en: { from: "From", to: "To" },
    ta: { from: "இருந்து", to: "வரை" },
  });

  const [from, setFrom] = React.useState(() => todayISO(-365));
  const [to, setTo] = React.useState(() => todayISO());

  const state = useApi(
    () => api.report.finance({ farm_id: farmId ?? undefined, from, to }),
    [farmId, from, to],
  );

  return (
    <ReportPane state={state} emptyTitle={L.empty} emptyHint={L.emptyHint}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="finance-from">{F.from}</Label>
          <Input
            id="finance-from"
            type="date"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
            className="w-40"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="finance-to">{F.to}</Label>
          <Input
            id="finance-to"
            type="date"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
            className="w-40"
          />
        </div>
      </div>
    </ReportPane>
  );
}

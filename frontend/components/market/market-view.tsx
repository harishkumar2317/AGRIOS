"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import api from "@/lib/api";
import { useLabels } from "@/lib/use-labels";
import { useApi } from "@/hooks/use-api";
import { cn, formatDateTime } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AsyncSection, ErrorState, LoadingState } from "@/components/data-states";
import { DataOriginNote, SourceBadge } from "@/components/source-badge";
import { ComparePanel } from "./compare-panel";
import { HistoryChartCard } from "./history-chart";
import { marketLabels } from "./labels";
import { MarketFiltersPanel, type MarketFilters } from "./market-filters";
import { MarketSummaryCards } from "./market-summary";
import { PriceTableCard } from "./price-table";

export function MarketView() {
  const L = useLabels(marketLabels);
  const meta = useApi(() => api.market.meta(), []);

  const [filters, setFilters] = useState<MarketFilters>({
    commodity: "",
    state: "",
    district: "",
    market: "",
    days: 30,
  });

  const commodities = meta.data?.commodities ?? [];

  // default to the first commodity once metadata arrives so the page is useful
  // immediately while keeping the field required and user-changeable.
  useEffect(() => {
    if (meta.data && filters.commodity === "" && commodities.length > 0) {
      setFilters((prev) =>
        prev.commodity === "" ? { ...prev, commodity: commodities[0] } : prev,
      );
    }
  }, [meta.data, filters.commodity, commodities]);

  /** Cascade: changing a parent resets the children. */
  const update = (patch: Partial<MarketFilters>) => {
    setFilters((prev) => {
      const next = { ...prev, ...patch };
      if (patch.state !== undefined && patch.state !== prev.state) {
        next.district = "";
        next.market = "";
      }
      if (patch.district !== undefined && patch.district !== prev.district) {
        next.market = "";
      }
      return next;
    });
  };

  const enabled = filters.commodity !== "";
  const query = {
    commodity: filters.commodity,
    state: filters.state || undefined,
    district: filters.district || undefined,
    market: filters.market || undefined,
    days: filters.days,
  };
  const deps = [
    filters.commodity,
    filters.state,
    filters.district,
    filters.market,
    filters.days,
  ];

  const prices = useApi(() => api.market.prices(query), deps, { enabled });
  const history = useApi(
    () =>
      api.market.history({
        commodity: filters.commodity,
        market: filters.market || undefined,
        days: filters.days,
      }),
    deps,
    { enabled },
  );
  const compare = useApi(
    () =>
      api.market.compare({
        commodity: filters.commodity,
        state: filters.state || undefined,
        days: filters.days,
      }),
    deps,
    { enabled },
  );

  const refresh = () => {
    prices.reload();
    history.reload();
    compare.reload();
  };
  const anyLoading = meta.loading || prices.loading || history.loading || compare.loading;
  const lastUpdated = prices.data?.updated_at
    ? formatDateTime(prices.data.updated_at)
    : null;

  if (meta.loading && !meta.data) {
    return (
      <div className="space-y-4">
        <PageHeader L={L} anyLoading={anyLoading} onRefresh={refresh} lastUpdated={null} />
        <LoadingState rows={5} label={L.title} />
      </div>
    );
  }

  if (meta.error && !meta.data) {
    return (
      <div className="space-y-4">
        <PageHeader L={L} anyLoading={anyLoading} onRefresh={refresh} lastUpdated={null} />
        <ErrorState error={meta.error} onRetry={meta.reload} />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        L={L}
        anyLoading={anyLoading}
        onRefresh={refresh}
        lastUpdated={lastUpdated}
      />

      <MarketFiltersPanel meta={meta.data!} values={filters} onChange={update} />

      {prices.data?.is_sample ? (
        <Alert variant="warning">
          <p className="font-semibold">{L.sampleTitle}</p>
          <p className="mt-1">{L.sampleBody}</p>
        </Alert>
      ) : null}

      <AsyncSection
        loading={prices.loading}
        error={prices.error}
        data={prices.data}
        onRetry={prices.reload}
        label={L.title}
        isEmpty={(data) => data.prices.length === 0}
        empty={
          <div className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm font-semibold">{L.noPrices}</p>
            <p className="mt-1 text-xs text-muted-foreground">{L.noPricesHint}</p>
          </div>
        }
      >
        {(data) => (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-sm font-semibold">{L.summaryTitle}</h2>
              <SourceBadge isSample={data.is_sample} isLive={data.is_live} source={data.source} />
              <DataOriginNote
                source={data.source}
                updatedAt={data.updated_at ? formatDateTime(data.updated_at) : null}
                isLive={data.is_live}
                isSample={data.is_sample}
              />
            </div>
            <MarketSummaryCards data={data} />
            <PriceTableCard prices={data.prices} />
          </div>
        )}
      </AsyncSection>

      <div className="grid gap-5 xl:grid-cols-2">
        <HistoryChartCard history={history} />
        <ComparePanel compare={compare} />
      </div>
    </div>
  );
}

function PageHeader({
  L,
  anyLoading,
  onRefresh,
  lastUpdated,
}: {
  L: Record<string, string>;
  anyLoading: boolean;
  onRefresh: () => void;
  lastUpdated: string | null;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{L.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{L.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {lastUpdated ? (
          <span className="text-xs text-muted-foreground">
            {lastUpdated}
          </span>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={anyLoading}
          aria-label={L.refresh}
        >
          <RefreshCw className={cn(anyLoading && "animate-spin")} aria-hidden />
          {L.refresh}
        </Button>
      </div>
    </div>
  );
}

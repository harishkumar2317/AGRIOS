"use client";

/**
 * Main dashboard view: header, stat cards, charts and info panels.
 * All data is fetched on the client with useApi (cacheComponents safe).
 */
import { Activity, MapPinned, RefreshCw, Sprout } from "lucide-react";
import api from "@/lib/api";
import { useApi } from "@/hooks/use-api";
import { useFarm } from "@/lib/farm-context";
import type { DashboardPayload, FinanceSummary } from "@/lib/types";
import { EmptyState, ErrorState, LinkButton } from "@/components/data-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLabels } from "@/lib/use-labels";
import { useT } from "@/lib/i18n";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { ChartCard, CropHealthPie, MarketPriceChart, MonthlyFinanceChart } from "./charts";
import { dashboardLabels } from "./labels";
import {
  ActivitiesPanel,
  MarketOverviewPanel,
  NotificationsPanel,
  QuickActions,
  RecentScansPanel,
} from "./panels";
import { StatCards } from "./stat-cards";

function DashboardSkeleton() {
  return (
    <div className="space-y-4" aria-busy aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-5 w-40" />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 9 }).map((_, index) => (
          <Skeleton key={index} className="h-32 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
      <span className="sr-only">Loading dashboard…</span>
    </div>
  );
}

export function DashboardView() {
  const { farms, loading: farmsLoading, selectedFarmId } = useFarm();
  const dashboard = useApi<DashboardPayload>(
    () => api.report.dashboard(selectedFarmId ?? undefined),
    [selectedFarmId],
  );
  const finance = useApi<FinanceSummary>(
    () => api.finance.summary({ farm_id: selectedFarmId ?? undefined }),
    [selectedFarmId],
  );
  const L = useLabels(dashboardLabels);
  const t = useT();

  const refresh = () => {
    dashboard.reload();
    finance.reload();
  };

  if (farms.length === 0 && !farmsLoading) {
    return (
      <div className="space-y-4">
        <PageHeading title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
        <EmptyState
          title={L.noFarmsTitle}
          description={L.noFarmsHint}
          action={<LinkButton href="/farms">{L.addFarm}</LinkButton>}
        />
      </div>
    );
  }

  if (dashboard.loading && !dashboard.data) return <DashboardSkeleton />;

  if (dashboard.error && !dashboard.data) {
    return (
      <div className="space-y-4">
        <PageHeading title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
        <ErrorState error={dashboard.error} onRetry={dashboard.reload} />
      </div>
    );
  }

  const data = dashboard.data;
  if (!data) {
    return (
      <div className="space-y-4">
        <PageHeading title={t("dashboard.title")} subtitle={t("dashboard.subtitle")} />
        <EmptyState
          title={L.noFarmsTitle}
          description={L.noFarmsHint}
          action={<LinkButton href="/farms">{L.addFarm}</LinkButton>}
        />
      </div>
    );
  }

  const healthLabels = {
    good: t("status.good"),
    attention: t("status.attention"),
    critical: t("status.critical"),
    unknown: t("status.unknown"),
  };

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{data.farm.name}</h1>
            {data.farm.is_default ? <Badge variant="secondary">★</Badge> : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <MapPinned className="size-3.5" aria-hidden />
              {data.farm.location || t("common.none")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sprout className="size-3.5" aria-hidden />
              {formatNumber(data.totals.farm_area_acres, 2)} {t("dashboard.acres")} ·{" "}
              {data.totals.active_crops} {t("dashboard.activeCrops").toLowerCase()}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Activity className="size-3.5" aria-hidden />
              {L.generated} {formatDateTime(data.generated_at)}
            </span>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={dashboard.loading}>
          <RefreshCw className={dashboard.loading ? "animate-spin" : undefined} />
          {L.refresh}
        </Button>
      </div>

      {dashboard.error ? <ErrorState error={dashboard.error} onRetry={dashboard.reload} /> : null}

      <StatCards data={data} />

      {/* charts */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ChartCard title={L.monthlyChart} description={L.monthlyChartDesc}>
            {finance.loading && !finance.data ? (
              <Skeleton className="h-72 w-full" />
            ) : finance.error && !finance.data ? (
              <ErrorState error={finance.error} onRetry={finance.reload} />
            ) : finance.data ? (
              <MonthlyFinanceChart
                rows={finance.data.monthly}
                emptyLabel={L.noMonthly}
                emptyHint={L.noMonthlyHint}
              />
            ) : (
              <EmptyState title={L.noMonthly} description={L.noMonthlyHint} />
            )}
          </ChartCard>
        </div>
        <ChartCard title={L.healthChart} description={L.healthChartDesc}>
          <CropHealthPie
            summary={data.crop_health_summary}
            emptyLabel={L.noHealth}
            labels={healthLabels}
          />
        </ChartCard>
      </div>

      <ChartCard title={L.marketChart} description={L.marketChartDesc}>
        <MarketPriceChart
          rows={data.market_overview}
          emptyLabel={L.noMarket}
          emptyHint={L.noMarketHint}
        />
      </ChartCard>

      {/* info panels */}
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <RecentScansPanel
          scans={data.recent_scans}
          loading={dashboard.loading}
          error={dashboard.error}
          onRetry={dashboard.reload}
        />
        <ActivitiesPanel
          tasks={data.today_activities}
          loading={dashboard.loading}
          error={dashboard.error}
          onRetry={dashboard.reload}
        />
        <NotificationsPanel notifications={data.notifications} />
      </div>

      <MarketOverviewPanel
        rows={data.market_overview}
        isSample={data.market_is_sample}
        loading={dashboard.loading}
        error={dashboard.error}
        onRetry={dashboard.reload}
      />

      <QuickActions />
    </div>
  );
}

function PageHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div>
      <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
    </div>
  );
}

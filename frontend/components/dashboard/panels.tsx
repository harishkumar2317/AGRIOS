"use client";

/**
 * Dashboard panels: disease scans, market table, today's activities,
 * notifications and quick actions.
 */
import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Bot,
  CalendarCheck,
  CloudSun,
  Cpu,
  Droplets,
  FlaskConical,
  LandPlot,
  LayoutDashboard,
  Store,
  Wallet,
  BarChart3,
  Sprout,
} from "lucide-react";
import type { DiseaseScan, Notification, Task } from "@/lib/types";
import { AsyncSection, EmptyState, LinkButton } from "@/components/data-states";
import { SourceBadge } from "@/components/source-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useT } from "@/lib/i18n";
import { useLabels } from "@/lib/use-labels";
import { cn, formatDate, formatDateTime, formatNumber } from "@/lib/utils";
import { dashboardLabels } from "./labels";

function Panel({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription className="mt-1">{description}</CardDescription> : null}
        </div>
        {action}
      </CardHeader>
      <CardContent className="flex-1 pt-1">{children}</CardContent>
    </Card>
  );
}

/* --------------------------- recent disease scans --------------------------- */

export function RecentScansPanel({
  scans,
  loading,
  error,
  onRetry,
}: {
  scans: DiseaseScan[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const L = useLabels(dashboardLabels);
  const t = useT();

  return (
    <Panel
      title={t("dashboard.recentScans")}
      description={L.scanDate}
      action={
        <LinkButton href="/disease" variant="outline" size="sm">
          {L.viewAll}
        </LinkButton>
      }
    >
      <AsyncSection
        loading={loading}
        error={error}
        data={scans}
        onRetry={onRetry}
        loadingRows={4}
        isEmpty={(rows) => rows.length === 0}
        empty={<EmptyState title={L.noScans} description={L.noScansHint} />}
      >
        {(rows) => (
          <ul className="space-y-2">
            {rows.slice(0, 6).map((scan) => (
              <li
                key={scan.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {scan.prediction ?? t("common.unavailable")}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(scan.created_at)} · {L.confidence}{" "}
                    {scan.confidence !== null && scan.confidence !== undefined
                      ? `${Math.round(scan.confidence * 100)}%`
                      : "—"}
                  </p>
                </div>
                <Badge
                  variant={
                    scan.is_healthy === null || scan.is_healthy === undefined
                      ? "outline"
                      : scan.is_healthy
                        ? "success"
                        : "danger"
                  }
                >
                  {scan.is_healthy === null || scan.is_healthy === undefined
                    ? "—"
                    : scan.is_healthy
                      ? L.healthy
                      : L.unhealthy}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </AsyncSection>
    </Panel>
  );
}

/* ------------------------------ market table ------------------------------- */

interface MarketOverviewRow {
  commodity: string;
  modal_price: number | null;
  unit: string;
  market?: string | null;
  change_percent?: number | null;
  is_sample: boolean;
  price_date: string;
}

export function MarketOverviewPanel({
  rows,
  isSample,
  loading,
  error,
  onRetry,
}: {
  rows: MarketOverviewRow[];
  isSample: boolean;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const L = useLabels(dashboardLabels);

  return (
    <Panel
      title={L.marketTable}
      description={L.marketChartDesc}
      action={
        <LinkButton href="/market" variant="outline" size="sm">
          {L.viewAll}
        </LinkButton>
      }
    >
      <AsyncSection
        loading={loading}
        error={error}
        data={rows}
        onRetry={onRetry}
        loadingRows={4}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState title={L.noMarket} description={L.noMarketHint} />}
      >
        {(list) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{L.commodity}</TableHead>
                <TableHead>{L.market}</TableHead>
                <TableHead className="text-right">{L.modalPrice}</TableHead>
                <TableHead className="text-right">{L.change}</TableHead>
                <TableHead>{L.priceDate}</TableHead>
                <TableHead>{L.source}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((row) => {
                const change = row.change_percent;
                return (
                  <TableRow key={`${row.commodity}-${row.market ?? row.price_date}`}>
                    <TableCell className="font-medium">{row.commodity}</TableCell>
                    <TableCell className="text-muted-foreground">{row.market ?? "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(row.modal_price, 0)}
                      <span className="ml-1 text-[11px] text-muted-foreground">{row.unit}</span>
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        change === null || change === undefined
                          ? "text-muted-foreground"
                          : change >= 0
                            ? "text-success"
                            : "text-destructive",
                      )}
                    >
                      {change === null || change === undefined
                        ? "—"
                        : `${change >= 0 ? "+" : ""}${formatNumber(change, 1)}%`}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(row.price_date)}
                    </TableCell>
                    <TableCell>
                      <SourceBadge isSample={row.is_sample ?? isSample} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </AsyncSection>
    </Panel>
  );
}

/* --------------------------- today's activities ---------------------------- */

const PRIORITY_VARIANT: Record<string, "success" | "warning" | "danger" | "info"> = {
  low: "info",
  medium: "warning",
  high: "danger",
  urgent: "danger",
};

export function ActivitiesPanel({
  tasks,
  loading,
  error,
  onRetry,
}: {
  tasks: Task[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  const L = useLabels(dashboardLabels);
  const t = useT();

  return (
    <Panel
      title={t("dashboard.activities")}
      description={formatDate(new Date().toISOString().slice(0, 10))}
      action={
        <LinkButton href="/planner" variant="outline" size="sm">
          {L.viewAll}
        </LinkButton>
      }
    >
      <AsyncSection
        loading={loading}
        error={error}
        data={tasks}
        onRetry={onRetry}
        loadingRows={4}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState title={L.noActivities} description={L.noActivitiesHint} />}
      >
        {(list) => (
          <ul className="space-y-2">
            {list.slice(0, 7).map((task) => (
              <li key={task.id}>
                <Link
                  href="/planner"
                  className="flex items-start justify-between gap-3 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{task.title}</p>
                    {task.details ? (
                      <p className="line-clamp-2 text-[11px] text-muted-foreground">
                        {task.details}
                      </p>
                    ) : null}
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Badge variant="secondary">{t(`category.${task.category}`, task.category)}</Badge>
                      <Badge variant={PRIORITY_VARIANT[task.priority] ?? "outline"}>
                        {t(`priority.${task.priority}`, task.priority)}
                      </Badge>
                    </div>
                  </div>
                  <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncSection>
    </Panel>
  );
}

/* ------------------------------ notifications ------------------------------ */

export function NotificationsPanel({
  notifications,
}: {
  notifications: Notification[];
}) {
  const L = useLabels(dashboardLabels);
  const t = useT();

  return (
    <Panel title={t("common.notifications")} description={L.allCaughtUp}>
      <AsyncSection
        loading={false}
        data={notifications}
        isEmpty={(list) => list.length === 0}
        empty={<EmptyState title={L.noNotifications} />}
      >
        {(list) => (
          <ul className="space-y-2">
            {list.slice(0, 6).map((item) => (
              <li key={item.id}>
                <Link
                  href={item.link ?? "/dashboard"}
                  className="block rounded-lg border border-border px-3 py-2 transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex items-center gap-2">
                    <Badge
                      variant={
                        item.severity === "danger"
                          ? "danger"
                          : item.severity === "warning"
                            ? "warning"
                            : "info"
                      }
                    >
                      {item.type}
                    </Badge>
                    <span className="text-[11px] text-muted-foreground">
                      {formatDateTime(item.created_at)}
                    </span>
                  </span>
                  <span className="mt-1 block text-sm font-medium leading-snug">{item.title}</span>
                  {item.body ? (
                    <span className="mt-0.5 block text-xs text-muted-foreground">{item.body}</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AsyncSection>
    </Panel>
  );
}

/* ------------------------------ quick actions ------------------------------ */

const QUICK_ACTIONS: { href: string; labelKey: string; icon: React.ComponentType<{ className?: string }> }[] =
  [
    { href: "/farms", labelKey: "nav.farms", icon: LandPlot },
    { href: "/crops", labelKey: "nav.crops", icon: Sprout },
    { href: "/disease", labelKey: "nav.disease", icon: Cpu },
    { href: "/weather", labelKey: "nav.weather", icon: CloudSun },
    { href: "/irrigation", labelKey: "nav.irrigation", icon: Droplets },
    { href: "/fertilizer", labelKey: "nav.fertilizer", icon: FlaskConical },
    { href: "/market", labelKey: "nav.market", icon: Store },
    { href: "/finance", labelKey: "nav.finance", icon: Wallet },
    { href: "/planner", labelKey: "nav.planner", icon: CalendarCheck },
    { href: "/assistant", labelKey: "nav.assistant", icon: Bot },
    { href: "/reports", labelKey: "nav.reports", icon: BarChart3 },
    { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
  ];

export function QuickActions() {
  const t = useT();
  const L = useLabels(dashboardLabels);

  return (
    <Panel title={L.quickActions}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {QUICK_ACTIONS.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.href}
              href={action.href}
              className="flex flex-col items-start gap-1.5 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="size-4 text-primary" aria-hidden />
              <span className="text-xs leading-tight">{t(action.labelKey)}</span>
            </Link>
          );
        })}
      </div>
    </Panel>
  );
}

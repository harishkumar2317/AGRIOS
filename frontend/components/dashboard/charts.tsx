"use client";

/**
 * Recharts visualisations used by the dashboard.
 * All colours come from design tokens (chart-1…chart-5, destructive…).
 */
import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/data-states";
import { formatCurrency, formatNumber } from "@/lib/utils";

const TOOLTIP_STYLE: React.CSSProperties = {
  background: "var(--card)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 12,
  color: "var(--foreground)",
};

export const HEALTH_KEYS = ["good", "attention", "critical", "unknown"] as const;
export type HealthKey = (typeof HEALTH_KEYS)[number];

export const HEALTH_COLORS: Record<HealthKey, string> = {
  good: "var(--chart-2)",
  attention: "var(--chart-4)",
  critical: "var(--destructive)",
  unknown: "var(--muted-foreground)",
};

interface MonthlyRow {
  month: string;
  expenses: number;
  income: number;
  profit: number;
}

function shortMonth(month: string) {
  const date = new Date(`${month}-01T00:00:00`);
  if (Number.isNaN(date.getTime())) return month;
  return date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
}

/** Income vs expenses per month (finance summary). */
export function MonthlyFinanceChart({
  rows,
  emptyLabel,
  emptyHint,
}: {
  rows: MonthlyRow[];
  emptyLabel?: string;
  emptyHint?: string;
}) {
  if (rows.length === 0) {
    return <EmptyState title={emptyLabel} description={emptyHint} />;
  }
  const data = rows.map((row) => ({ ...row, label: shortMonth(row.month) }));
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) =>
              value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
            }
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value) => formatCurrency(Number(value))}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="income" name="Income" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="expenses" name="Expenses" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface HealthRow {
  name: string;
  key: HealthKey;
  value: number;
}

/** Crop health distribution pie. */
export function CropHealthPie({
  summary,
  emptyLabel,
  labels,
}: {
  summary: { good: number; attention: number; critical: number; unknown: number };
  emptyLabel?: string;
  labels: Record<HealthKey, string>;
}) {
  const data: HealthRow[] = HEALTH_KEYS.map((key) => ({
    key,
    name: labels[key],
    value: summary[key],
  })).filter((row) => row.value > 0);

  if (data.length === 0) {
    return <EmptyState title={emptyLabel} />;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={54}
            outerRadius={84}
            paddingAngle={3}
          >
            {data.map((row) => (
              <Cell key={row.key} fill={HEALTH_COLORS[row.key]} stroke="var(--card)" />
            ))}
          </Pie>
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value, name) => [formatNumber(Number(value), 0), name]}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

interface MarketRow {
  commodity: string;
  modal_price: number | null;
  unit: string;
  change_percent?: number | null;
}

/** Modal price per commodity (dashboard market overview). */
export function MarketPriceChart({
  rows,
  emptyLabel,
  emptyHint,
}: {
  rows: MarketRow[];
  emptyLabel?: string;
  emptyHint?: string;
}) {
  const data = rows
    .filter((row) => typeof row.modal_price === "number")
    .map((row) => ({
      commodity: row.commodity,
      modal_price: row.modal_price as number,
      unit: row.unit,
      change_percent: row.change_percent ?? null,
    }));

  if (data.length === 0) {
    return <EmptyState title={emptyLabel} description={emptyHint} />;
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="commodity"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value, name) =>
              name === "Modal price"
                ? [formatNumber(Number(value), 0), name]
                : [formatNumber(Number(value), 0), name]
            }
          />
          <Bar dataKey="modal_price" name="Modal price" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Expenses per month (farm history tab). */
export function ExpensesBarChart({
  rows,
  emptyLabel,
}: {
  rows: { month: string; amount: number }[];
  emptyLabel?: string;
}) {
  if (rows.length === 0) return <EmptyState title={emptyLabel} />;
  const data = rows.map((row) => ({ ...row, label: shortMonth(row.month) }));
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) =>
              value >= 1000 ? `${Math.round(value / 1000)}k` : String(value)
            }
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value) => formatCurrency(Number(value))}
          />
          <Bar dataKey="amount" name="Expenses" fill="var(--chart-4)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Section wrapper with a title + optional description. */
export function ChartCard({
  title,
  description,
  children,
  action,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle>{title}</CardTitle>
          {description ? <CardDescription className="mt-1">{description}</CardDescription> : null}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

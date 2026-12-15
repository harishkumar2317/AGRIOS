"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AsyncState } from "@/hooks/use-api";
import type { MarketHistoryResponse } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { marketLabels } from "./labels";

function shortDate(date: string) {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

function money(value: unknown) {
  return formatCurrency(typeof value === "number" ? value : null);
}

export function HistoryChartCard({
  history,
}: {
  history: AsyncState<MarketHistoryResponse>;
}) {
  const L = useLabels(marketLabels);

  const chartData = (history.data?.points ?? []).map((point) => ({
    label: shortDate(point.date),
    date: point.date,
    modal_price: point.modal_price ?? null,
    min_price: point.min_price ?? null,
    max_price: point.max_price ?? null,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.historyTitle}</CardTitle>
        <CardDescription>
          {L.historyDesc}
          {history.data?.market ? ` · ${history.data.market}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AsyncSection
          loading={history.loading}
          error={history.error}
          data={history.data}
          onRetry={history.reload}
          label={L.title}
          isEmpty={(data) => data.points.length === 0}
          empty={
            <EmptyState title={L.noHistory} description={L.noHistoryHint} />
          }
        >
          {(data) => (
            <>
              <p className="mb-1 text-[11px] text-muted-foreground">
                {data.points.length} points · ₹ per unit ·{" "}
                {formatDate(data.points[0].date)} —{" "}
                {formatDate(data.points[data.points.length - 1].date)}
              </p>
              <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 8, right: 8, left: -6, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="modalFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={28}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                    tickFormatter={(value: number) =>
                      value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value)
                    }
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--muted-foreground)", strokeDasharray: "3 3" }}
                    formatter={(value, name) => [
                      money(value),
                      String(name ?? ""),
                    ]}
                    labelFormatter={(label) => String(label)}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area
                    type="monotone"
                    dataKey="max_price"
                    name="Max"
                    stroke="var(--chart-5)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    fill="none"
                    dot={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="min_price"
                    name="Min"
                    stroke="var(--chart-3)"
                    strokeWidth={1}
                    strokeDasharray="4 4"
                    fill="none"
                    dot={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="modal_price"
                    name="Modal"
                    stroke="var(--chart-1)"
                    strokeWidth={2.5}
                    fill="url(#modalFill)"
                    dot={chartData.length <= 30 ? { r: 2.5 } : false}
                  />
                </AreaChart>
              </ResponsiveContainer>
              </div>
            </>
          )}
        </AsyncSection>
      </CardContent>
    </Card>
  );
}

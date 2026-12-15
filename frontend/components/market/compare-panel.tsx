"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Trophy, TrendingUp } from "lucide-react";
import type { AsyncState } from "@/hooks/use-api";
import type { MarketCompareResponse } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { cn, formatCurrency, formatDate, formatNumber } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { PercentChange } from "./market-summary";
import { marketLabels } from "./labels";

export function ComparePanel({
  compare,
}: {
  compare: AsyncState<MarketCompareResponse>;
}) {
  const L = useLabels(marketLabels);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.compareTitle}</CardTitle>
        <CardDescription>{L.compareDesc}</CardDescription>
      </CardHeader>
      <CardContent>
        <AsyncSection
          loading={compare.loading}
          error={compare.error}
          data={compare.data}
          onRetry={compare.reload}
          label={L.title}
          isEmpty={(data) => data.markets.length === 0}
          empty={<EmptyState title={L.noMarkets} description={L.noMarketsHint} />}
        >
          {(data) => {
            const best = data.best_market;
            const gain = best?.potential_gain_percent;
            const chartData = data.markets.map((row) => ({
              market: row.market,
              modal_price: row.modal_price ?? 0,
            }));

            return (
              <div className="space-y-5">
                {best && gain != null && gain > 0 ? (
                  <div className="rounded-xl border border-success/40 bg-success/5 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="success">
                        <Trophy className="size-3" aria-hidden />
                        {L.bestMarket}
                      </Badge>
                      <Badge variant="outline">
                        <TrendingUp className="size-3" aria-hidden />
                        {L.potentialGain} {formatNumber(gain, 1)}%
                      </Badge>
                    </div>
                    <p className="mt-2 text-lg font-bold">{best.market}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {L.sellingHint
                        .replace("{market}", best.market)
                        .replace("{gain}", formatNumber(gain, 1))}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {L.averageModal}: {formatCurrency(data.average_modal_price)} ·{" "}
                      {L.bestMarket} modal: {formatCurrency(best.modal_price)}
                    </p>
                  </div>
                ) : null}

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="market"
                        tick={{ fontSize: 10 }}
                        axisLine={false}
                        tickLine={false}
                        interval={0}
                        angle={chartData.length > 4 ? -20 : 0}
                        textAnchor={chartData.length > 4 ? "end" : "middle"}
                        height={chartData.length > 4 ? 60 : 30}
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
                        cursor={{ fill: "var(--muted)" }}
                        formatter={(value, name) => [
                          formatCurrency(typeof value === "number" ? value : null),
                          String(name ?? ""),
                        ]}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        dataKey="modal_price"
                        name={L.averageModal}
                        fill="var(--chart-2)"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={56}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{L.marketColumn}</TableHead>
                        <TableHead>{L.districtColumn}</TableHead>
                        <TableHead className="text-right">{L.modalColumn}</TableHead>
                        <TableHead className="text-right">{L.vsAverage}</TableHead>
                        <TableHead className="text-right">{L.dateColumn}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.markets.map((row) => (
                        <TableRow key={`${row.market}-${row.price_date}`}>
                          <TableCell className="text-xs font-medium">{row.market}</TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {row.district ?? "—"}
                          </TableCell>
                          <TableCell className="text-right text-xs font-semibold tabular-nums">
                            {formatCurrency(row.modal_price)}
                          </TableCell>
                          <TableCell className="text-right text-xs">
                            <PercentChange value={row.vs_average_percent} />
                          </TableCell>
                          <TableCell className="text-right text-xs text-muted-foreground">
                            {formatDate(row.price_date)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <p
                    className={cn(
                      "border-t border-border px-3 py-2 text-[11px] text-muted-foreground",
                    )}
                  >
                    {data.average_modal_price != null
                      ? `${L.averageModal}: ${formatCurrency(data.average_modal_price)}`
                      : null}
                    {data.updated_at ? ` · updated ${formatDate(data.updated_at)}` : ""}
                  </p>
                </div>
              </div>
            );
          }}
        </AsyncSection>
      </CardContent>
    </Card>
  );
}

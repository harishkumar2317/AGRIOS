"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { MarketPrice } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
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
import { EmptyState } from "@/components/data-states";
import { marketLabels } from "./labels";

type SortKey =
  | "price_date"
  | "market"
  | "district"
  | "min_price"
  | "max_price"
  | "modal_price";

const COLUMNS: { key: SortKey; labelKey: "dateColumn" | "marketColumn" | "districtColumn" | "minColumn" | "maxColumn" | "modalColumn"; numeric: boolean }[] = [
  { key: "price_date", labelKey: "dateColumn", numeric: false },
  { key: "market", labelKey: "marketColumn", numeric: false },
  { key: "district", labelKey: "districtColumn", numeric: false },
  { key: "min_price", labelKey: "minColumn", numeric: true },
  { key: "max_price", labelKey: "maxColumn", numeric: true },
  { key: "modal_price", labelKey: "modalColumn", numeric: true },
];

export function PriceTable({ prices }: { prices: MarketPrice[] }) {
  const L = useLabels(marketLabels);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "price_date",
    dir: "desc",
  });

  const rows = useMemo(() => {
    const copy = [...prices];
    const direction = sort.dir === "asc" ? 1 : -1;
    copy.sort((a, b) => {
      const av = a[sort.key];
      const bv = b[sort.key];
      // missing values always sink to the bottom, whatever the direction
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      let cmp: number;
      if (typeof av === "number" && typeof bv === "number") {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return cmp * direction;
    });
    return copy;
  }, [prices, sort]);

  const unit = prices[0]?.unit;

  const toggle = (key: SortKey) => {
    setSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "price_date" || key === "market" || key === "district" ? "asc" : "desc" },
    );
  };

  if (prices.length === 0) {
    return (
      <EmptyState title={L.noPrices} description={L.noPricesHint} />
    );
  }

  return (
    <div className="rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            {COLUMNS.map((column) => {
              const active = sort.key === column.key;
              const ariaSort = active
                ? sort.dir === "asc"
                  ? "ascending"
                  : "descending"
                : "none";
              return (
                <TableHead
                  key={column.key}
                  aria-sort={ariaSort}
                  className={column.numeric ? "text-right" : undefined}
                >
                  <button
                    type="button"
                    onClick={() => toggle(column.key)}
                    aria-label={`${L.sortBy}: ${L[column.labelKey]}`}
                    className={cn(
                      "flex w-full items-center gap-1 rounded-sm uppercase tracking-wide",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                      column.numeric ? "justify-end" : "justify-start",
                      active ? "text-foreground" : "hover:text-foreground",
                    )}
                  >
                    {L[column.labelKey]}
                    {active ? (
                      sort.dir === "asc" ? (
                        <ArrowUp className="size-3" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3" aria-hidden />
                      )
                    ) : (
                      <ArrowUpDown className="size-3 opacity-40" aria-hidden />
                    )}
                  </button>
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={`${row.price_date}-${row.market ?? ""}-${index}`}>
              <TableCell className="whitespace-nowrap text-xs">
                {formatDate(row.price_date)}
              </TableCell>
              <TableCell className="text-xs font-medium">{row.market ?? "—"}</TableCell>
              <TableCell className="text-xs text-muted-foreground">
                {row.district ?? "—"}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">
                {formatCurrency(row.min_price)}
              </TableCell>
              <TableCell className="text-right text-xs tabular-nums">
                {formatCurrency(row.max_price)}
              </TableCell>
              <TableCell className="text-right text-xs font-semibold tabular-nums">
                {formatCurrency(row.modal_price)}
                {row.is_sample ? (
                  <Badge variant="warning" className="ml-1.5 hidden sm:inline-flex">
                    sample
                  </Badge>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
        {rows.length} quote{rows.length === 1 ? "" : "s"}
        {unit ? ` · prices in ₹ per ${unit}` : ""}
      </p>
    </div>
  );
}

export function PriceTableCard({ prices }: { prices: MarketPrice[] }) {
  const L = useLabels(marketLabels);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.priceTable}</CardTitle>
        <CardDescription>
          Click a column header to sort — newest quotes first by default.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PriceTable prices={prices} />
      </CardContent>
    </Card>
  );
}

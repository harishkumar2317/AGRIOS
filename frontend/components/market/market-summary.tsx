"use client";

import type { ComponentType } from "react";
import { ArrowDownRight, ArrowUpRight, Minus, Quote } from "lucide-react";
import type { MarketPriceResponse } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { cn, formatCurrency, formatNumber, percent } from "@/lib/utils";
import { marketLabels } from "./labels";

function SummaryTile({
  label,
  value,
  hint,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
  icon?: ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
        {label}
      </p>
      <p className={cn("mt-1.5 text-xl font-bold tabular-nums", tone)}>{value}</p>
      {hint ? (
        <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function MarketSummaryCards({ data }: { data: MarketPriceResponse }) {
  const L = useLabels(marketLabels);
  const { summary } = data;
  const unit = data.prices[0]?.unit;
  const change = summary.change_percent;
  const changeTone =
    change == null
      ? undefined
      : change > 0
        ? "text-success"
        : change < 0
          ? "text-destructive"
          : undefined;
  const ChangeIcon =
    change == null ? Minus : change > 0 ? ArrowUpRight : change < 0 ? ArrowDownRight : Minus;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
      <SummaryTile
        label={L.minPrice}
        value={formatCurrency(summary.min)}
        hint={unit ? `per ${unit}` : undefined}
      />
      <SummaryTile
        label={L.maxPrice}
        value={formatCurrency(summary.max)}
        hint={unit ? `per ${unit}` : undefined}
      />
      <SummaryTile
        label={L.avgModal}
        value={formatCurrency(summary.modal_avg)}
        hint={unit ? `per ${unit}` : undefined}
      />
      <SummaryTile
        label={L.change}
        value={change == null ? "—" : `${change > 0 ? "+" : ""}${formatNumber(change, 1)}%`}
        tone={changeTone}
        icon={ChangeIcon}
      />
      <SummaryTile
        label={L.quotes}
        value={formatNumber(summary.count, 0)}
        icon={Quote}
        hint={`${data.commodity}${data.state ? ` · ${data.state}` : ""}`}
      />
    </div>
  );
}

/** Small helper reused by the compare view. */
export function PercentChange({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="tabular-nums">—</span>;
  return (
    <span
      className={cn(
        "tabular-nums",
        value > 0 ? "text-success" : value < 0 ? "text-destructive" : "text-muted-foreground",
      )}
    >
      {value > 0 ? "+" : ""}
      {percent(value, 1)}
    </span>
  );
}

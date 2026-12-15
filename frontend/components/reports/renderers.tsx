"use client";

/**
 * Generic renderers for the open-ended report payloads.
 *
 * The `/api/reports/*` endpoints return plain JSON of varying shape, so these
 * components derive stats, tables, charts and a JSON fallback from whatever
 * arrives — every report is visible without bespoke code per endpoint.
 */
import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/utils";

/* ------------------------------- helpers ------------------------------- */

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function humanize(key: string): string {
  return key
    .replace(/[._-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

const NON_CURRENCY =
  /percent|_mm|liters?|litres?|kg|tonne?|count|area|acre|days?|hours?|minutes?|score|confidence|temperature|humidity|wind|_id$|_no$|ph|uv|stage|days/i;
const CURRENCY =
  /amount|expense|income|profit|price|revenue|cost|budget|salary|wage|earning|turnover|worth/i;
const PERCENT = /percent|probability|_rate$|^rate$|ratio|change/i;

export function formatNumeric(key: string, value: number): string {
  if (PERCENT.test(key)) {
    if (/probability/i.test(key) && Math.abs(value) <= 1) {
      return `${Math.round(value * 100)}%`;
    }
    return `${formatNumber(value, 2)}%`;
  }
  if (!NON_CURRENCY.test(key) && CURRENCY.test(key)) return formatCurrency(value);
  return formatNumber(value, 2);
}

/** Render any scalar (or shallow object) as a display string. */
export function formatScalar(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return formatNumeric(key, value);
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatDate(value);
    if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(value)) return formatDateTime(value);
    return value;
  }
  if (Array.isArray(value)) return value.length > 0 ? `${value.length} items` : "—";
  try {
    const text = JSON.stringify(value);
    return text.length > 90 ? `${text.slice(0, 90)}…` : text;
  } catch {
    return String(value);
  }
}

function deriveColumns(rows: Record<string, unknown>[]): string[] {
  const columns: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!columns.includes(key)) columns.push(key);
    }
    if (columns.length >= 14) break;
  }
  return columns;
}

/* ------------------------------- StatGrid ------------------------------ */

export interface Stat {
  key: string;
  label: string;
  value: number;
}

export function StatGrid({ stats }: { stats: Stat[] }) {
  if (stats.length === 0) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {stats.map((stat) => (
        <Card key={stat.key}>
          <CardContent className="p-4">
            <p
              className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground"
              title={stat.label}
            >
              {stat.label}
            </p>
            <p
              className="mt-1 truncate text-xl font-semibold tabular-nums text-foreground"
              title={formatScalar(stat.key, stat.value)}
            >
              {formatScalar(stat.key, stat.value)}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/* ------------------------------ DataTable ------------------------------ */

export function DataTable({
  title,
  rows,
  maxRows = 50,
}: {
  title: string;
  rows: Record<string, unknown>[];
  maxRows?: number;
}) {
  if (rows.length === 0) return null;
  const columns = deriveColumns(rows);
  const shown = rows.slice(0, maxRows);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column}>{humanize(column)}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((row, index) => (
              <TableRow key={index}>
                {columns.map((column) => {
                  const raw = row[column];
                  const text = formatScalar(column, raw);
                  return (
                    <TableCell
                      key={column}
                      className="max-w-[16rem] truncate text-xs"
                      title={typeof raw === "string" ? raw : text}
                    >
                      {text}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length > shown.length ? (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Showing {shown.length} of {rows.length} rows
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ SeriesChart ---------------------------- */

const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const DATE_KEY =
  /^(date|month|day|week|period|price_date|sale_date|task_date|expense_date|recorded_on|created_at|harvest_date|updated_at|due_date)$/i;

export interface SeriesSpec {
  xKey: string;
  seriesKeys: string[];
  kind: "line" | "bar";
}

/** Detect a chartable series: an array of objects with a date/month key + numerics. */
export function detectSeries(
  rows: Record<string, unknown>[],
): SeriesSpec | null {
  if (rows.length < 2) return null;
  const keys = Object.keys(rows[0]);
  const sample = rows[0];

  const xKey = keys.find((key) => {
    const value = sample[key];
    if (typeof value !== "string") return false;
    if (DATE_KEY.test(key)) return true;
    return /^\d{4}-\d{2}(-\d{2})?$/.test(value);
  });
  if (!xKey) return null;

  const seriesKeys = keys
    .filter(
      (key) =>
        key !== xKey &&
        rows.slice(0, 10).every((row) => typeof row[key] === "number" || row[key] === null),
    )
    .filter((key) => rows.some((row) => typeof row[key] === "number"))
    .slice(0, 5);
  if (seriesKeys.length === 0) return null;

  const firstX = String(sample[xKey] ?? "");
  const kind: SeriesSpec["kind"] = /^\d{4}-\d{2}$/.test(firstX) ? "bar" : "line";
  return { xKey, seriesKeys, kind };
}

export function SeriesChart({
  title,
  rows,
  spec,
}: {
  title: string;
  rows: Record<string, unknown>[];
  spec: SeriesSpec;
}) {
  const margin = { top: 8, right: 8, left: -14, bottom: 0 };
  const tooltipStyle: React.CSSProperties = {
    background: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 12,
    color: "var(--foreground)",
  };
  const axes = (
    <>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
      <XAxis
        dataKey={spec.xKey}
        tick={{ fontSize: 10 }}
        stroke="var(--muted-foreground)"
        tickLine={false}
      />
      <YAxis tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" tickLine={false} />
      <Tooltip contentStyle={tooltipStyle} />
      {spec.seriesKeys.length > 1 ? (
        <Legend wrapperStyle={{ fontSize: 11 }} />
      ) : null}
    </>
  );

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {spec.kind === "bar" ? (
              <BarChart data={rows} margin={margin}>
                {axes}
                {spec.seriesKeys.map((key, index) => (
                  <Bar
                    key={key}
                    dataKey={key}
                    fill={CHART_COLORS[index % CHART_COLORS.length]}
                    radius={[3, 3, 0, 0]}
                  />
                ))}
              </BarChart>
            ) : (
              <LineChart data={rows} margin={margin}>
                {axes}
                {spec.seriesKeys.map((key, index) => (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={CHART_COLORS[index % CHART_COLORS.length]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}

/* --------------------------- MetaList / JSON --------------------------- */

export function MetaList({ entries }: { entries: { key: string; value: unknown }[] }) {
  if (entries.length === 0) return null;
  return (
    <Card>
      <CardContent className="grid gap-x-6 gap-y-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {entries.map((entry) => (
          <div
            key={entry.key}
            className="flex min-w-0 items-baseline justify-between gap-3 border-b border-border/60 py-1 text-xs last:border-0 sm:last:border-b"
          >
            <span className="shrink-0 text-muted-foreground">{humanize(entry.key)}</span>
            <span className="min-w-0 truncate font-medium text-foreground" title={formatScalar(entry.key, entry.value)}>
              {formatScalar(entry.key, entry.value)}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export function PrimitiveList({
  label,
  values,
}: {
  label: string;
  values: unknown[];
}) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{label}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-1.5">
        {values.map((value, index) => (
          <span
            key={index}
            className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] text-foreground"
          >
            {formatScalar("value", value)}
          </span>
        ))}
      </CardContent>
    </Card>
  );
}

export function JsonBlock({ title, data }: { title: string; data: unknown }) {
  let text: string;
  try {
    text = JSON.stringify(data, null, 2);
  } catch {
    text = String(data);
  }
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <pre className="max-h-80 overflow-auto rounded-lg bg-muted/60 p-3 text-[11px] leading-relaxed text-foreground">
          {text}
        </pre>
      </CardContent>
    </Card>
  );
}

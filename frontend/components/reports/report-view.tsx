"use client";

/**
 * Turns an arbitrary report payload into visible UI: stat cards, key/value
 * meta, data tables, a chart when a time series exists, and a JSON fallback
 * so nothing is ever hidden.
 */
import * as React from "react";
import { DataOriginNote, SourceBadge } from "@/components/source-badge";
import { AsyncSection, EmptyState } from "@/components/data-states";
import type { AsyncState } from "@/hooks/use-api";
import { humanize, isPlainObject, DataTable, JsonBlock, MetaList, PrimitiveList, SeriesChart, StatGrid, detectSeries, type Stat } from "./renderers";

interface ParsedReport {
  stats: Stat[];
  tables: { key: string; rows: Record<string, unknown>[] }[];
  primitives: { key: string; values: unknown[] }[];
  metas: { key: string; value: unknown }[];
  jsons: { key: string; value: unknown }[];
}

const BARE_KEYS = /^(summary|totals|stats|total|figures)$/i;

/** Pure parser — also used for the "is this report empty?" check. */
export function parseReport(data: Record<string, unknown>): ParsedReport {
  const parsed: ParsedReport = {
    stats: [],
    tables: [],
    primitives: [],
    metas: [],
    jsons: [],
  };

  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;

    if (typeof value === "number") {
      parsed.stats.push({ key, label: humanize(key), value });
      continue;
    }

    if (Array.isArray(value)) {
      const rows = value.filter(isPlainObject) as Record<string, unknown>[];
      if (rows.length > 0) parsed.tables.push({ key, rows });
      else if (value.length > 0) parsed.primitives.push({ key, values: value });
      continue;
    }

    if (isPlainObject(value)) {
      const entries = Object.entries(value);
      const numeric = entries.filter(([, entry]) => typeof entry === "number");
      const nested = entries.some(
        ([, entry]) => Array.isArray(entry) || isPlainObject(entry),
      );
      if (numeric.length > 0 && !nested) {
        for (const [sub, entry] of entries) {
          if (typeof entry === "number") {
            parsed.stats.push({
              key: `${key}.${sub}`,
              label: BARE_KEYS.test(key)
                ? humanize(sub)
                : `${humanize(key)} · ${humanize(sub)}`,
              value: entry,
            });
          } else {
            parsed.metas.push({ key: `${key}.${sub}`, value: entry });
          }
        }
      } else {
        parsed.jsons.push({ key, value });
      }
      continue;
    }

    // string | boolean
    parsed.metas.push({ key, value });
  }

  return parsed;
}

export function reportHasContent(data: Record<string, unknown>): boolean {
  const parsed = parseReport(data);
  return (
    parsed.stats.length > 0 ||
    parsed.tables.length > 0 ||
    parsed.primitives.length > 0 ||
    parsed.metas.length > 0 ||
    parsed.jsons.length > 0
  );
}

function SourceNote({ data }: { data: Record<string, unknown> }) {
  const source = typeof data.source === "string" ? data.source : null;
  const isSample = data.is_sample === true;
  const isLive = typeof data.is_live === "boolean" ? data.is_live : undefined;
  const updatedAt =
    (typeof data.updated_at === "string" ? data.updated_at : null) ??
    (typeof data.generated_at === "string" ? data.generated_at : null);

  if (isSample && !source && !updatedAt) return <SourceBadge isSample />;
  if (!source && !updatedAt && !isSample) return null;
  return (
    <DataOriginNote
      source={source}
      updatedAt={updatedAt}
      isLive={isLive}
      isSample={isSample}
    />
  );
}

export function ReportView({ data }: { data: Record<string, unknown> }) {
  const parsed = React.useMemo(() => parseReport(data), [data]);
  const chartable = parsed.tables.find((table) => detectSeries(table.rows) !== null);

  return (
    <div className="space-y-4">
      <SourceNote data={data} />
      <StatGrid stats={parsed.stats} />
      <MetaList entries={parsed.metas} />
      {parsed.tables.map((table) => {
        const spec = detectSeries(table.rows);
        return (
          <React.Fragment key={table.key}>
            {spec && chartable?.key === table.key ? (
              <SeriesChart title={humanize(table.key)} rows={table.rows} spec={spec} />
            ) : null}
            <DataTable title={humanize(table.key)} rows={table.rows} />
          </React.Fragment>
        );
      })}
      {parsed.primitives.map((group) => (
        <PrimitiveList
          key={group.key}
          label={humanize(group.key)}
          values={group.values}
        />
      ))}
      {parsed.jsons.map((group) => (
        <JsonBlock key={group.key} title={humanize(group.key)} data={group.value} />
      ))}
    </div>
  );
}

/** Async wrapper that every report section uses for loading/error/empty. */
export function ReportPane({
  state,
  emptyTitle,
  emptyHint,
  children,
}: {
  state: AsyncState<Record<string, unknown>>;
  emptyTitle: string;
  emptyHint: string;
  /** Optional controls rendered above the report body. */
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      {children}
      <AsyncSection
        loading={state.loading}
        error={state.error}
        data={state.data}
        onRetry={state.reload}
        loadingRows={4}
        isEmpty={(data) => !reportHasContent(data)}
        empty={<EmptyState title={emptyTitle} description={emptyHint} />}
      >
        {(data) => <ReportView data={data} />}
      </AsyncSection>
    </div>
  );
}

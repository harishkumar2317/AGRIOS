"use client";

import { BookMarked } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { useLabels } from "@/lib/use-labels";
import { fertilizerLabels } from "./labels";

type ReferencePayload = Record<string, unknown>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatPrimitive(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function ArrayOfObjectsTable({ rows }: { rows: Record<string, unknown>[] }) {
  const columns: string[] = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!columns.includes(key)) columns.push(key);
    }
  }
  return (
    <div className="rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column}>{column.replace(/[_-]+/g, " ")}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, index) => (
            <TableRow key={index}>
              {columns.map((column) => (
                <TableCell key={column} className="text-[13px]">
                  {formatPrimitive(row[column])}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function Entry({ label, value }: { label: string; value: unknown }) {
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    if (value.every((item) => isPlainObject(item))) {
      return (
        <div className="space-y-1.5">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {label.replace(/[_-]+/g, " ")}
          </h4>
          <ArrayOfObjectsTable rows={value as Record<string, unknown>[]} />
        </div>
      );
    }
    return (
      <div>
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label.replace(/[_-]+/g, " ")}
        </h4>
        <ul className="mt-1 list-inside list-disc text-[13px]">
          {value.map((item, index) => (
            <li key={index}>{formatPrimitive(item)}</li>
          ))}
        </ul>
      </div>
    );
  }

  if (isPlainObject(value)) {
    const rows = Object.entries(value);
    if (rows.length === 0) return null;
    return (
      <div className="space-y-1.5">
        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label.replace(/[_-]+/g, " ")}
        </h4>
        <dl className="grid gap-x-4 gap-y-1 text-[13px] sm:grid-cols-2">
          {rows.map(([key, entry]) => (
            <div key={key} className="flex justify-between gap-2 border-b border-border/60 pb-1">
              <dt className="text-muted-foreground">{key.replace(/[_-]+/g, " ")}</dt>
              <dd className="text-right">{formatPrimitive(entry)}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  if (value === null || value === undefined) return null;
  return (
    <div>
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label.replace(/[_-]+/g, " ")}
      </h4>
      <p className="text-[13px]">{formatPrimitive(value)}</p>
    </div>
  );
}

/** The bundled reference table behind the plan, rendered as-is. */
export function ReferencePanel({ crop }: { crop: string | null }) {
  const L = useLabels(fertilizerLabels);
  const state = useApi<ReferencePayload>(
    () => api.fertilizer.reference(crop ?? undefined),
    [crop],
    { enabled: Boolean(crop) },
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BookMarked className="size-4 text-primary" /> {L.referenceTitle}
        </CardTitle>
        <CardDescription>{L.referenceHint}</CardDescription>
      </CardHeader>
      <CardContent>
        {!crop ? (
          <EmptyState
            title="Choose a crop first"
            description="The bundled reference table is loaded for the crop you are planning for."
            icon={<BookMarked className="size-6" />}
          />
        ) : (
          <AsyncSection
            loading={state.loading}
            error={state.error}
            data={state.data}
            onRetry={state.reload}
            loadingRows={3}
            isEmpty={(payload) => Object.keys(payload).length === 0}
            empty={
              <EmptyState
                title="No reference data"
                description={`Nothing is bundled for “${crop}” yet.`}
                icon={<BookMarked className="size-6" />}
              />
            }
          >
            {(payload) => (
              <div className="space-y-4">
                {Object.entries(payload).map(([key, value]) => (
                  <Entry key={key} label={key} value={value} />
                ))}
              </div>
            )}
          </AsyncSection>
        )}
      </CardContent>
    </Card>
  );
}

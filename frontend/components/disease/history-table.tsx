"use client";

import * as React from "react";
import { FileImage, ScanSearch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { useLabels } from "@/lib/use-labels";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { DiseaseScan } from "@/lib/types";
import type { AsyncState } from "@/hooks/use-api";
import { diseaseLabels } from "./labels";

function isDemo(scan: DiseaseScan): boolean {
  return Boolean(scan.payload && (scan.payload as { demo?: unknown }).demo === true);
}

function confidenceText(scan: DiseaseScan): string {
  if (scan.confidence === null || scan.confidence === undefined) return "—";
  const pct = scan.confidence <= 1 ? scan.confidence * 100 : scan.confidence;
  return `${formatNumber(pct, 1)}%`;
}

export function DiseaseHistory({ state }: { state: AsyncState<DiseaseScan[]> }) {
  const L = useLabels(diseaseLabels);
  const [selected, setSelected] = React.useState<DiseaseScan | null>(null);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div>
          <CardTitle>{L.tabHistory}</CardTitle>
          <CardDescription>Last 20 scans across your farms</CardDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={state.reload}>
          Refresh
        </Button>
      </CardHeader>
      <CardContent>
        <AsyncSection
          loading={state.loading}
          error={state.error}
          data={state.data}
          onRetry={state.reload}
          loadingRows={4}
          isEmpty={(rows) => rows.length === 0}
          empty={
            <EmptyState
              title={L.historyEmpty}
              description={L.historyEmptyHint}
              icon={<ScanSearch className="size-6" />}
            />
          }
        >
          {(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Image</TableHead>
                  <TableHead>Prediction</TableHead>
                  <TableHead>Confidence</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">{L.openDetails}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((scan) => (
                  <TableRow
                    key={scan.id}
                    className="cursor-pointer"
                    onClick={() => setSelected(scan)}
                  >
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDateTime(scan.created_at)}
                    </TableCell>
                    <TableCell className="max-w-[10rem]">
                      <span className="flex items-center gap-1.5 text-xs">
                        <FileImage className="size-3.5 shrink-0 text-muted-foreground" />
                        <span className="truncate">{scan.filename ?? `Scan #${scan.id}`}</span>
                      </span>
                    </TableCell>
                    <TableCell className="min-w-[10rem] text-[13px]">
                      <span className="flex flex-wrap items-center gap-1.5">
                        {scan.prediction ?? "—"}
                        {isDemo(scan) ? <Badge variant="outline">{L.demoRecord}</Badge> : null}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums text-[13px]">
                      {confidenceText(scan)}
                    </TableCell>
                    <TableCell>
                      {scan.is_healthy ? (
                        <Badge variant="success">{L.healthy}</Badge>
                      ) : scan.prediction ? (
                        <Badge variant="danger">{L.notHealthy}</Badge>
                      ) : (
                        <Badge variant="outline">No prediction</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelected(scan);
                        }}
                      >
                        {L.openDetails}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AsyncSection>
      </CardContent>

      <ScanDialog scan={selected} onClose={() => setSelected(null)} />
    </Card>
  );
}

function ScanDialog({ scan, onClose }: { scan: DiseaseScan | null; onClose: () => void }) {
  const L = useLabels(diseaseLabels);
  if (!scan) return null;

  const rows: { label: string; value: string }[] = [
    { label: "File", value: scan.filename ?? "—" },
    { label: "Scanned at", value: formatDateTime(scan.created_at) },
    { label: "Prediction", value: scan.prediction ?? "—" },
    { label: "Confidence", value: confidenceText(scan) },
    { label: "Detected crop", value: scan.crop_name_detected ?? "—" },
    { label: "Model", value: scan.model_name ?? "—" },
    { label: "Model status", value: scan.model_status },
    { label: "Prediction key", value: scan.prediction_key ?? "—" },
  ];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={scan.prediction ?? `Scan #${scan.id}`}
      description={`${scan.filename ?? "image"} · ${formatDateTime(scan.created_at)}`}
      className="sm:max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {scan.is_healthy ? (
            <Badge variant="success">{L.healthy}</Badge>
          ) : scan.prediction ? (
            <Badge variant="danger">{L.notHealthy}</Badge>
          ) : (
            <Badge variant="outline">No prediction</Badge>
          )}
          {isDemo(scan) ? <Badge variant="outline">{L.demoRecord}</Badge> : null}
        </div>

        <dl className="grid gap-x-4 gap-y-2 text-[13px] sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label}>
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {row.label}
              </dt>
              <dd className="break-words">{row.value}</dd>
            </div>
          ))}
        </dl>

        <div className="space-y-3 border-t border-border pt-3">
          {scan.symptoms ? (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {L.symptoms}
              </h4>
              <p className="whitespace-pre-line text-[13px]">{scan.symptoms}</p>
            </div>
          ) : null}
          {scan.causes ? (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {L.causes}
              </h4>
              <p className="whitespace-pre-line text-[13px]">{scan.causes}</p>
            </div>
          ) : null}
          {scan.recommendations ? (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {L.nextSteps}
              </h4>
              <p className="whitespace-pre-line text-[13px]">{scan.recommendations}</p>
            </div>
          ) : null}
        </div>

        {scan.warning ? (
          <p className="rounded-lg border border-warning/30 bg-warning/8 px-3 py-2 text-[12px] text-warning">
            {scan.warning}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

"use client";

import { Check, Droplets, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { EstimateBadge } from "@/components/source-badge";
import { useLabels } from "@/lib/use-labels";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { IrrigationLog } from "@/lib/types";
import type { AsyncState } from "@/hooks/use-api";
import { RecommendationBadge } from "./recommendation-badge";
import { irrigationLabels } from "./labels";

function StatusBadge({ status }: { status: string }) {
  if (status === "completed") return <Badge variant="success">Completed</Badge>;
  if (status === "skipped") return <Badge variant="secondary">Skipped</Badge>;
  return <Badge variant="outline">Recommended</Badge>;
}

export function IrrigationHistory({
  state,
  onSetStatus,
  updatingId,
}: {
  state: AsyncState<IrrigationLog[]>;
  onSetStatus: (log: IrrigationLog, status: "completed" | "skipped") => void;
  updatingId: number | null;
}) {
  const L = useLabels(irrigationLabels);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div>
          <CardTitle>{L.historyTitle}</CardTitle>
          <CardDescription>{L.historyHint}</CardDescription>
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
              icon={<Droplets className="size-6" />}
            />
          }
        >
          {(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Recommendation</TableHead>
                  <TableHead>Soil moisture</TableHead>
                  <TableHead>Rain probability</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((log) => {
                  const busy = updatingId === log.id;
                  return (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-xs">
                        {formatDateTime(log.created_at)}
                      </TableCell>
                      <TableCell>
                        <RecommendationBadge value={log.recommendation} />
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-wrap items-center gap-1.5 text-[13px] tabular-nums">
                          {log.soil_moisture_percent === null ||
                          log.soil_moisture_percent === undefined
                            ? "—"
                            : `${formatNumber(log.soil_moisture_percent, 1)}%`}
                          <EstimateBadge source={log.soil_moisture_source} />
                        </span>
                      </TableCell>
                      <TableCell className="text-[13px] tabular-nums">
                        {log.rain_probability === null || log.rain_probability === undefined
                          ? "—"
                          : `${formatNumber(log.rain_probability <= 1 ? log.rain_probability * 100 : log.rain_probability, 0)}%`}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={log.status} />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy || log.status === "completed"}
                            onClick={() => onSetStatus(log, "completed")}
                            aria-label={`${L.markCompleted} — ${log.recommendation} on ${formatDateTime(log.created_at)}`}
                          >
                            <Check /> {L.markCompleted}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={busy || log.status === "skipped"}
                            onClick={() => onSetStatus(log, "skipped")}
                            aria-label={`${L.markSkipped} — ${log.recommendation} on ${formatDateTime(log.created_at)}`}
                          >
                            <X /> {L.markSkipped}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </AsyncSection>
      </CardContent>
    </Card>
  );
}

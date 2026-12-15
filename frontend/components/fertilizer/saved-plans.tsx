"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { useT } from "@/lib/i18n";
import { formatDate, formatNumber } from "@/lib/utils";
import type { FertilizerPlan } from "@/lib/types";
import type { AsyncState } from "@/hooks/use-api";
import { fertilizerLabels } from "./labels";

function valueOrNull(value?: number | null): string {
  if (value === null || value === undefined) return "—";
  return formatNumber(value, 1);
}

/** Previously generated plans for the selected farm (the API has no delete). */
export function SavedPlans({ state }: { state: AsyncState<FertilizerPlan[]> }) {
  const L = useLabels(fertilizerLabels);
  const t = useT();

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div>
          <CardTitle>{L.savedTitle}</CardTitle>
          <CardDescription>{L.savedHint}</CardDescription>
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
          loadingRows={3}
          isEmpty={(rows) => rows.length === 0}
          empty={
            <EmptyState title={L.savedEmpty} description={L.savedEmptyHint} />
          }
        >
          {(rows) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Created</TableHead>
                  <TableHead>Crop</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>pH</TableHead>
                  <TableHead>N</TableHead>
                  <TableHead>P</TableHead>
                  <TableHead>K</TableHead>
                  <TableHead>Inputs</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((plan) => (
                  <TableRow key={plan.id}>
                    <TableCell className="whitespace-nowrap text-xs">
                      {formatDate(plan.created_at)}
                    </TableCell>
                    <TableCell className="text-[13px] font-medium">{plan.crop_name}</TableCell>
                    <TableCell className="text-[13px]">
                      {t(`stage.${plan.growth_stage}`, plan.growth_stage)}
                    </TableCell>
                    <TableCell className="tabular-nums text-[13px]">
                      {valueOrNull(plan.soil_ph)}
                    </TableCell>
                    <TableCell className="tabular-nums text-[13px]">
                      {valueOrNull(plan.nitrogen)}
                    </TableCell>
                    <TableCell className="tabular-nums text-[13px]">
                      {valueOrNull(plan.phosphorus)}
                    </TableCell>
                    <TableCell className="tabular-nums text-[13px]">
                      {valueOrNull(plan.potassium)}
                    </TableCell>
                    <TableCell>
                      {plan.missing_fields && plan.missing_fields.length > 0 ? (
                        <Badge variant="warning">
                          {plan.missing_fields.length} missing
                        </Badge>
                      ) : (
                        <Badge variant="success">Complete</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AsyncSection>
      </CardContent>
    </Card>
  );
}

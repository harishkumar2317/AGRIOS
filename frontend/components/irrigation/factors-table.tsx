"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useLabels } from "@/lib/use-labels";
import type { IrrigationRecommendation } from "@/lib/types";
import { RecommendationBadge } from "./recommendation-badge";
import { irrigationLabels } from "./labels";

function prettify(value: string) {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Explainability panel: every factor the rules engine used, with its impact. */
export function FactorsTable({ factors }: { factors: IrrigationRecommendation["factors"] }) {
  const L = useLabels(irrigationLabels);

  if (!factors || factors.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        The backend did not report any contributing factors for this recommendation.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">{L.factors}</h3>
        <p className="text-xs text-muted-foreground">{L.factorsHint}</p>
      </div>
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Factor</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Impact</TableHead>
              <TableHead>Detail</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {factors.map((factor, index) => {
              const impact = (factor.impact ?? "").toLowerCase();
              return (
                <TableRow key={`${factor.factor}-${index}`}>
                  <TableCell className="text-[13px] font-medium">
                    {prettify(factor.factor)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-[13px] tabular-nums">
                    {factor.value || "—"}
                  </TableCell>
                  <TableCell>
                    {["irrigate", "skip", "monitor"].includes(impact) ? (
                      <RecommendationBadge value={impact} />
                    ) : (
                      <Badge variant="outline">{factor.impact || "—"}</Badge>
                    )}
                  </TableCell>
                  <TableCell className="min-w-[14rem] text-[13px] text-muted-foreground">
                    {factor.detail || "—"}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

"use client";

/**
 * CSV / PDF export buttons for the selected report. The links point straight
 * at the backend export endpoint — files are produced server-side.
 */
import { FileDown, FileText, Info } from "lucide-react";
import { reportExportUrl } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

export function ExportBar({
  reportKey,
  farmId,
}: {
  reportKey: string;
  farmId: number | null;
}) {
  const t = useT();
  const base = "gap-1.5";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={reportExportUrl(reportKey, "csv", farmId ?? undefined)}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), base)}
        download
      >
        <FileDown /> {t("reports.exportCsv", "Export CSV")}
      </a>
      <a
        href={reportExportUrl(reportKey, "pdf", farmId ?? undefined)}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), base)}
        download
      >
        <FileText /> {t("reports.exportPdf", "Export PDF")}
      </a>
      <p className="flex items-start gap-1 text-[11px] text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        {t(
          "reports.exportNote",
          "Exports are generated server-side by the backend and downloaded directly.",
        )}
      </p>
    </div>
  );
}

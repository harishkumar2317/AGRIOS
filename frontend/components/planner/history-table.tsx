"use client";

/** Compact table of previously completed tasks (last 30 days). */
import { useT } from "@/lib/i18n";
import type { Task } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";
import { EmptyState } from "@/components/data-states";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PRIORITY_BADGE } from "./constants";

export function HistoryTable({ tasks }: { tasks: Task[] }) {
  const t = useT();

  if (tasks.length === 0) {
    return (
      <EmptyState
        title={t("planner.historyEmpty", "Nothing completed yet")}
        description={t(
          "planner.historyEmptyHint",
          "Tasks you complete in the last 30 days will be listed here.",
        )}
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("common.date", "Date")}</TableHead>
          <TableHead>{t("planner.title", "Task")}</TableHead>
          <TableHead>{t("common.filter", "Category")}</TableHead>
          <TableHead>{t("planner.priority", "Priority")}</TableHead>
          <TableHead>{t("planner.completedAt", "Completed")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {tasks.map((task) => (
          <TableRow key={task.id}>
            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
              {formatDate(task.task_date)}
            </TableCell>
            <TableCell className="min-w-[12rem] text-sm">{task.title}</TableCell>
            <TableCell>
              <Badge variant="info">
                {t(`category.${task.category}`, task.category)}
              </Badge>
            </TableCell>
            <TableCell>
              <Badge variant={PRIORITY_BADGE[task.priority] ?? "outline"}>
                {t(`priority.${task.priority}`, task.priority)}
              </Badge>
            </TableCell>
            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
              {formatDateTime(task.completed_at)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

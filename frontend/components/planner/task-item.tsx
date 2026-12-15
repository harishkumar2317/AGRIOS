"use client";

/**
 * One task row: completion checkbox, title, badges, due date, details and
 * the `source` line that shows which real data produced the task.
 */
import { Database, Pencil, Trash2 } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Task } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PRIORITY_BADGE, STATUS_BADGE } from "./constants";

export function TaskItem({
  task,
  busy,
  onToggle,
  onEdit,
  onDelete,
}: {
  task: Task;
  busy?: boolean;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}) {
  const t = useT();
  const completed = task.status === "completed";
  const skipped = task.status === "skipped";

  return (
    <li
      className={cn(
        "flex gap-3 rounded-lg border border-border bg-card px-3 py-3 transition-colors",
        completed && "bg-muted/40",
      )}
    >
      <input
        type="checkbox"
        checked={completed}
        disabled={completed || busy}
        onChange={() => onToggle(task)}
        aria-label={
          completed
            ? t("planner.markedComplete", "Task completed")
            : t("planner.markComplete", `Mark “${task.title}” complete`)
        }
        className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:cursor-not-allowed"
      />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <p
            className={cn(
              "min-w-0 text-sm font-medium leading-snug text-foreground",
              completed && "text-muted-foreground line-through",
            )}
          >
            {task.title}
          </p>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("common.edit", "Edit")}
              onClick={() => onEdit(task)}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("common.delete", "Delete")}
              className="text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(task)}
            >
              <Trash2 />
            </Button>
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <Badge variant="info">{t(`category.${task.category}`, task.category)}</Badge>
          <Badge variant={PRIORITY_BADGE[task.priority] ?? "outline"}>
            {t(`priority.${task.priority}`, task.priority)}
          </Badge>
          <Badge variant={STATUS_BADGE[task.status] ?? "outline"}>
            {t(`status.${task.status}`, task.status)}
          </Badge>
          {task.due_date ? (
            <span className="text-[11px] text-muted-foreground">
              {t("planner.due", "Due")} {formatDate(task.due_date)}
            </span>
          ) : null}
        </div>

        {task.details ? (
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            {task.details}
          </p>
        ) : null}

        {task.source ? (
          <p className="mt-1.5 flex items-start gap-1 text-[11px] text-muted-foreground">
            <Database className="mt-0.5 size-3 shrink-0" />
            <span>
              {t("common.source", "Source")}: {task.source}
            </span>
          </p>
        ) : null}

        {skipped ? (
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t("planner.skippedNote", "This task was skipped.")}
          </p>
        ) : null}
      </div>
    </li>
  );
}

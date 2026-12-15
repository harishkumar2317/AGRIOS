"use client";

/** Confirm dialog before deleting a task. */
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import type { Task } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";

export function DeleteTaskDialog({
  open,
  onOpenChange,
  task,
  onDeleted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  task: Task | null;
  onDeleted: () => void;
}) {
  const t = useT();
  const toast = useToast();

  const confirm = async () => {
    if (!task) return;
    try {
      await api.task.remove(task.id);
      toast.success(t("planner.deleted", "Task deleted"));
      onDeleted();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        t("planner.deleteFail", "Could not delete the task"),
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("planner.deleteTitle", "Delete this task?")}
      description={
        task
          ? t("planner.deleteBody", `“${task.title}” will be removed permanently.`)
          : undefined
      }
    >
      <DialogFooter className="px-0 pb-0">
        <Button variant="outline" onClick={() => onOpenChange(false)}>
          {t("common.cancel", "Cancel")}
        </Button>
        <Button variant="destructive" onClick={() => void confirm()}>
          {t("common.delete", "Delete")}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

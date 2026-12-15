"use client";

/**
 * Create / edit task dialog — react-hook-form + zod validation.
 * The same form handles both modes; pass `task` to edit.
 */
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import type { Task } from "@/lib/types";
import { InlineError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { CATEGORIES, PRIORITIES } from "./constants";

const taskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(150, "Title must be 150 characters or fewer"),
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  due_date: z.string().min(1, "Due date is required"),
  details: z.string().max(1000, "Details must be 1000 characters or fewer"),
});

type FormValues = z.infer<typeof taskSchema>;

export function TaskDialog({
  open,
  onOpenChange,
  task,
  defaultDate,
  farmId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set the dialog edits this task instead of creating one. */
  task?: Task | null;
  defaultDate: string;
  farmId: number | null;
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(taskSchema),
    defaultValues: {
      title: "",
      category: "general",
      priority: "medium",
      due_date: defaultDate,
      details: "",
    },
  });

  // re-seed the form whenever the dialog opens
  React.useEffect(() => {
    if (!open) return;
    reset({
      title: task?.title ?? "",
      category: (task?.category as FormValues["category"]) ?? "general",
      priority: (task?.priority as FormValues["priority"]) ?? "medium",
      due_date: task?.due_date ?? task?.task_date ?? defaultDate,
      details: task?.details ?? "",
    });
  }, [open, task, defaultDate, reset]);

  const onSubmit = async (values: FormValues) => {
    const body = {
      title: values.title.trim(),
      category: values.category,
      priority: values.priority,
      task_date: task?.task_date ?? defaultDate,
      due_date: values.due_date,
      details: values.details.trim() ? values.details.trim() : null,
    };
    try {
      if (task) {
        await api.task.update(task.id, body);
        toast.success(t("planner.updated", "Task updated"));
      } else {
        await api.task.create({ ...body, farm_id: farmId ?? undefined });
        toast.success(t("planner.created", "Task created"));
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        t("planner.saveFail", "Could not save the task"),
        err instanceof Error ? err.message : undefined,
      );
    }
  };

  const fieldError = (message?: string) =>
    message ? <InlineError message={message} /> : null;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={task ? t("planner.editTask", "Edit task") : t("planner.newTask", "New task")}
      description={
        task
          ? t("planner.editHint", "Update the details of this task.")
          : t("planner.newHint", "Add a manual task for this day.")
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="task-title" required>
            {t("planner.title", "Title")}
          </Label>
          <Input
            id="task-title"
            placeholder={t("planner.titlePlaceholder", "e.g. Irrigate tomato block")}
            aria-invalid={Boolean(errors.title)}
            {...register("title")}
          />
          {fieldError(errors.title?.message)}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="task-category">{t("common.filter", "Category")}</Label>
            <Select
              id="task-category"
              options={CATEGORIES.map((category) => ({
                value: category,
                label: t(`category.${category}`, category),
              }))}
              {...register("category")}
            />
            {fieldError(errors.category?.message)}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-priority">{t("planner.priority", "Priority")}</Label>
            <Select
              id="task-priority"
              options={PRIORITIES.map((priority) => ({
                value: priority,
                label: t(`priority.${priority}`, priority),
              }))}
              {...register("priority")}
            />
            {fieldError(errors.priority?.message)}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="task-due" required>
            {t("planner.dueDate", "Due date")}
          </Label>
          <Input id="task-due" type="date" {...register("due_date")} />
          {fieldError(errors.due_date?.message)}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="task-details">{t("common.details", "Details")}</Label>
          <Textarea
            id="task-details"
            rows={3}
            placeholder={t("planner.detailsPlaceholder", "Anything worth noting…")}
            {...register("details")}
          />
          {fieldError(errors.details?.message)}
        </div>

        <DialogFooter className="px-0 pb-0 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            {t("common.cancel", "Cancel")}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t("planner.saving", "Saving…")
              : task
                ? t("common.save", "Save")
                : t("common.add", "Add task")}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

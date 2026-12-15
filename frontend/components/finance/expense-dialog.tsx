"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2 } from "lucide-react";
import api from "@/lib/api";
import { useLabels } from "@/lib/use-labels";
import { useT } from "@/lib/i18n";
import { todayISO } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { financeLabels } from "./labels";
import { useAction } from "./use-action";

export const EXPENSE_CATEGORIES = [
  "seeds",
  "fertilizer",
  "labour",
  "irrigation",
  "pesticide",
  "equipment",
  "transport",
  "other",
] as const;

const expenseSchema = z.object({
  category: z.enum(EXPENSE_CATEGORIES, { message: "Choose a category" }),
  amount: z
    .number({ message: "Enter an amount" })
    .positive("Amount must be greater than 0"),
  expense_date: z.string().min(1, "Pick the expense date"),
  description: z
    .string()
    .max(300, "Keep the description under 300 characters")
    .optional()
    .or(z.literal("")),
});

type ExpenseFormValues = z.infer<typeof expenseSchema>;

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

export function ExpenseDialog({
  open,
  onOpenChange,
  farmId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  farmId?: number;
  onSuccess: () => void;
}) {
  const L = useLabels(financeLabels);
  const t = useT();
  const toast = useToast();
  const addExpense = useAction((body: Parameters<typeof api.finance.addExpense>[0]) =>
    api.finance.addExpense(body),
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      category: "seeds",
      amount: undefined,
      expense_date: todayISO(),
      description: "",
    },
  });

  const close = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const onSubmit = async (values: ExpenseFormValues) => {
    const result = await addExpense.run({
      farm_id: farmId,
      category: values.category,
      amount: values.amount,
      expense_date: values.expense_date,
      description: values.description?.trim() ? values.description.trim() : undefined,
    });
    if (result.ok) {
      toast.success(L.savedOk, `${t(`expense.${values.category}`)} · ₹${values.amount}`);
      reset();
      onOpenChange(false);
      onSuccess();
    } else {
      toast.error(L.saveFailed, result.error);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      title={L.expenseDialogTitle}
      description={L.expenseDialogDesc}
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="expense-category" required>
              {L.category}
            </Label>
            <Select
              id="expense-category"
              placeholder={L.chooseCategory}
              options={EXPENSE_CATEGORIES.map((category) => ({
                value: category,
                label: t(`expense.${category}`),
              }))}
              {...register("category")}
            />
            <FieldError message={errors.category?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="expense-amount" required>
              {L.amount}
            </Label>
            <Input
              id="expense-amount"
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              {...register("amount", { valueAsNumber: true })}
            />
            <FieldError message={errors.amount?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="expense-date" required>
              {L.expenseDate}
            </Label>
            <Input id="expense-date" type="date" {...register("expense_date")} />
            <FieldError message={errors.expense_date?.message} />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="expense-description">{L.description}</Label>
          <Textarea
            id="expense-description"
            rows={3}
            placeholder="DAP + MOP, drip pipes…"
            {...register("description")}
          />
          <FieldError message={errors.description?.message} />
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            {L.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting || addExpense.pending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : null}
            {L.save}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

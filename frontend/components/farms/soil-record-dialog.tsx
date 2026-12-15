"use client";

/**
 * Add-soil-record dialog (pH, N-P-K, moisture + its honest source).
 * moisture_source is required so a reading is never presented without origin.
 */
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ApiError, api } from "@/lib/api";
import { useMutation } from "@/hooks/use-api";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useT } from "@/lib/i18n";
import { useLabels } from "@/lib/use-labels";
import { todayISO } from "@/lib/utils";
import { Field } from "./form-field";
import { farmLabels } from "./labels";

const soilSchema = z.object({
  recorded_on: z.string().min(1, "Pick a date"),
  ph: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 14),
      "pH must be between 0 and 14",
    ),
  nitrogen: z
    .string()
    .trim()
    .refine((value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0), "Enter a positive value"),
  phosphorus: z
    .string()
    .trim()
    .refine((value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0), "Enter a positive value"),
  potassium: z
    .string()
    .trim()
    .refine((value) => value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0), "Enter a positive value"),
  moisture_percent: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" || (Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= 100),
      "Moisture must be between 0 and 100",
    ),
  moisture_source: z.enum(["sensor", "manual", "estimated"], {
    message: "Choose where this reading came from",
  }),
  source_label: z.string().trim().max(120, "Keep this under 120 characters"),
  notes: z.string().trim().max(500, "Keep this under 500 characters"),
});

type SoilFormValues = z.infer<typeof soilSchema>;

const EMPTY: SoilFormValues = {
  recorded_on: "",
  ph: "",
  nitrogen: "",
  phosphorus: "",
  potassium: "",
  moisture_percent: "",
  moisture_source: "manual",
  source_label: "",
  notes: "",
};

function numberOrUndefined(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function SoilRecordDialog({
  open,
  onOpenChange,
  farmId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  farmId: number;
  onSaved: () => void;
}) {
  const L = useLabels(farmLabels);
  const t = useT();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SoilFormValues>({
    resolver: zodResolver(soilSchema),
    defaultValues: EMPTY,
    mode: "onBlur",
  });

  React.useEffect(() => {
    if (open) reset({ ...EMPTY, recorded_on: todayISO() });
  }, [open, reset]);

  const save = useMutation(async (values: SoilFormValues) => {
    try {
      await api.farm.addSoil({
        farm_id: farmId,
        recorded_on: values.recorded_on,
        ph: numberOrUndefined(values.ph),
        nitrogen: numberOrUndefined(values.nitrogen),
        phosphorus: numberOrUndefined(values.phosphorus),
        potassium: numberOrUndefined(values.potassium),
        moisture_percent: numberOrUndefined(values.moisture_percent),
        moisture_source: values.moisture_source,
        source_label: values.source_label.trim() || undefined,
        notes: values.notes.trim() || undefined,
      });
      return true;
    } catch (err) {
      toast.error(L.soilSaveFailed, err instanceof ApiError ? err.message : String(err));
      return false;
    }
  });

  const submit = handleSubmit(async (values) => {
    const ok = await save.run(values);
    if (ok) {
      toast.success(L.soilRecordAdded, L.recordedOn);
      onOpenChange(false);
      onSaved();
    }
  });

  const disabled = save.pending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={L.addSoilRecord}
      description={L.soilRecordsHint}
      className="sm:max-w-2xl"
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="soil-date" label={L.recordedOn} required error={errors.recorded_on?.message}>
            <Input id="soil-date" type="date" disabled={disabled} {...register("recorded_on")} />
          </Field>

          <Field id="soil-ph" label={L.ph} error={errors.ph?.message}>
            <Input
              id="soil-ph"
              type="number"
              step="0.1"
              min="0"
              max="14"
              placeholder="6.5"
              disabled={disabled}
              {...register("ph")}
            />
          </Field>

          <Field id="soil-n" label={L.nitrogen} error={errors.nitrogen?.message}>
            <Input
              id="soil-n"
              type="number"
              step="1"
              min="0"
              placeholder="280"
              disabled={disabled}
              {...register("nitrogen")}
            />
          </Field>

          <Field id="soil-p" label={L.phosphorus} error={errors.phosphorus?.message}>
            <Input
              id="soil-p"
              type="number"
              step="1"
              min="0"
              placeholder="18"
              disabled={disabled}
              {...register("phosphorus")}
            />
          </Field>

          <Field id="soil-k" label={L.potassium} error={errors.potassium?.message}>
            <Input
              id="soil-k"
              type="number"
              step="1"
              min="0"
              placeholder="210"
              disabled={disabled}
              {...register("potassium")}
            />
          </Field>

          <Field id="soil-moisture" label={L.moisturePercent} error={errors.moisture_percent?.message}>
            <Input
              id="soil-moisture"
              type="number"
              step="0.1"
              min="0"
              max="100"
              placeholder="34"
              disabled={disabled}
              {...register("moisture_percent")}
            />
          </Field>

          <Field
            id="soil-source"
            label={L.moistureSource}
            required
            error={errors.moisture_source?.message}
          >
            <Select
              id="soil-source"
              disabled={disabled}
              options={[
                { value: "manual", label: t("common.manual") },
                { value: "sensor", label: t("common.sensor") },
                { value: "estimated", label: t("common.estimated") },
              ]}
              {...register("moisture_source")}
            />
          </Field>

          <Field
            id="soil-source-label"
            label={L.sourceLabel}
            error={errors.source_label?.message}
            className="sm:col-span-2 space-y-1.5"
          >
            <Input
              id="soil-source-label"
              placeholder={L.sourceLabelPlaceholder}
              disabled={disabled}
              {...register("source_label")}
            />
          </Field>

          <Field
            id="soil-notes"
            label={L.notes}
            error={errors.notes?.message}
            className="sm:col-span-2 space-y-1.5"
          >
            <Textarea id="soil-notes" disabled={disabled} {...register("notes")} />
          </Field>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={disabled}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={disabled}>
            {disabled ? L.saving : L.saveRecord}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { FlaskConical, Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { InlineError } from "@/components/data-states";
import { useT } from "@/lib/i18n";
import { useLabels } from "@/lib/use-labels";
import type { Crop } from "@/lib/types";
import { fertilizerLabels } from "./labels";

/** Sentinel option: the user types a crop that is not in their crop list. */
const OTHER = "__other__";

const STAGES = ["seedling", "vegetative", "flowering", "fruiting", "maturity"] as const;

const isNonNegative = (value?: string) =>
  value === undefined ||
  value === "" ||
  (Number.isFinite(Number(value)) && Number(value) >= 0);

const planSchema = z
  .object({
    crop: z.string().min(1, "Select a crop, or choose “Other”."),
    customCrop: z.string().optional(),
    growthStage: z.string().min(1, "Select the growth stage."),
    soilPh: z
      .string()
      .min(1, "Soil pH is required to build a fertilizer plan.")
      .refine((value) => {
        const parsed = Number(value);
        return Number.isFinite(parsed) && parsed >= 0 && parsed <= 14;
      }, "Soil pH must be a number between 0 and 14."),
    nitrogen: z
      .string()
      .refine(isNonNegative, "Nitrogen must be a number of 0 or more.")
      .optional(),
    phosphorus: z
      .string()
      .refine(isNonNegative, "Phosphorus must be a number of 0 or more.")
      .optional(),
    potassium: z
      .string()
      .refine(isNonNegative, "Potassium must be a number of 0 or more.")
      .optional(),
  })
  .superRefine((values, ctx) => {
    if (values.crop === OTHER && !(values.customCrop ?? "").trim()) {
      ctx.addIssue({ code: "custom", path: ["customCrop"], message: "Enter the crop name." });
    }
  });

type PlanFormValues = z.infer<typeof planSchema>;

export interface PlanPayload {
  cropId?: number;
  cropName: string;
  growthStage: string;
  soilPh: number;
  nitrogen?: number;
  phosphorus?: number;
  potassium?: number;
}

function toNumber(value?: string): number | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** react-hook-form + zod: crop, stage and soil-test values. */
export function PlanForm({
  crops,
  cropsLoading,
  running,
  error,
  onSubmit,
}: {
  crops: Crop[];
  cropsLoading: boolean;
  running: boolean;
  error?: string | null;
  onSubmit: (payload: PlanPayload) => void;
}) {
  const L = useLabels(fertilizerLabels);
  const t = useT();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<PlanFormValues>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      crop: "",
      customCrop: "",
      growthStage: "",
      soilPh: "",
      nitrogen: "",
      phosphorus: "",
      potassium: "",
    },
  });

  const selectedCrop = watch("crop");

  const cropOptions = React.useMemo(() => {
    const fromFarm = crops.map((crop) => ({
      value: String(crop.id),
      label: crop.variety ? `${crop.name} · ${crop.variety}` : crop.name,
    }));
    return [...fromFarm, { value: OTHER, label: "Other (type the name below)" }];
  }, [crops]);

  const stageOptions = STAGES.map((stage) => ({
    value: stage,
    label: t(`stage.${stage}`),
  }));

  const submit = handleSubmit((values) => {
    const cropName =
      values.crop === OTHER
        ? (values.customCrop ?? "").trim()
        : crops.find((crop) => String(crop.id) === values.crop)?.name ?? "";
    onSubmit({
      cropId: values.crop === OTHER ? undefined : Number(values.crop),
      cropName,
      growthStage: values.growthStage,
      soilPh: Number(values.soilPh),
      nitrogen: toNumber(values.nitrogen),
      phosphorus: toNumber(values.phosphorus),
      potassium: toNumber(values.potassium),
    });
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.formTitle}</CardTitle>
        <CardDescription>{L.formHint}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="fert-crop" required>
              {L.cropLabel}
            </Label>
            <Select
              id="fert-crop"
              {...register("crop")}
              disabled={cropsLoading}
              placeholder={cropsLoading ? "Loading crops…" : L.cropPlaceholder}
              options={cropOptions}
              aria-invalid={errors.crop ? true : undefined}
            />
            {errors.crop ? <InlineError message={errors.crop.message ?? "Invalid crop."} /> : null}
          </div>

          {selectedCrop === OTHER ? (
            <div className="space-y-1.5">
              <Label htmlFor="fert-custom-crop" required>
                {L.customCropLabel}
              </Label>
              <Input
                id="fert-custom-crop"
                placeholder={L.customCropPlaceholder}
                aria-invalid={errors.customCrop ? true : undefined}
                {...register("customCrop")}
              />
              {errors.customCrop ? (
                <InlineError message={errors.customCrop.message ?? "Enter a crop name."} />
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="fert-stage" required>
              {L.stageLabel}
            </Label>
            <Select
              id="fert-stage"
              {...register("growthStage")}
              placeholder={L.stagePlaceholder}
              options={stageOptions}
              aria-invalid={errors.growthStage ? true : undefined}
            />
            {errors.growthStage ? (
              <InlineError message={errors.growthStage.message ?? "Invalid stage."} />
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="fert-ph" required>
                {L.phLabel}
              </Label>
              <Input
                id="fert-ph"
                type="number"
                inputMode="decimal"
                min={0}
                max={14}
                step="0.1"
                placeholder="6.5"
                aria-invalid={errors.soilPh ? true : undefined}
                {...register("soilPh")}
              />
              {errors.soilPh ? (
                <InlineError message={errors.soilPh.message ?? "Invalid pH."} />
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-n">{L.nLabel}</Label>
              <Input
                id="fert-n"
                type="number"
                inputMode="decimal"
                min={0}
                step="1"
                placeholder="280"
                aria-invalid={errors.nitrogen ? true : undefined}
                {...register("nitrogen")}
              />
              {errors.nitrogen ? (
                <InlineError message={errors.nitrogen.message ?? "Invalid value."} />
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-p">{L.pLabel}</Label>
              <Input
                id="fert-p"
                type="number"
                inputMode="decimal"
                min={0}
                step="1"
                placeholder="18"
                aria-invalid={errors.phosphorus ? true : undefined}
                {...register("phosphorus")}
              />
              {errors.phosphorus ? (
                <InlineError message={errors.phosphorus.message ?? "Invalid value."} />
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fert-k">{L.kLabel}</Label>
              <Input
                id="fert-k"
                type="number"
                inputMode="decimal"
                min={0}
                step="1"
                placeholder="210"
                aria-invalid={errors.potassium ? true : undefined}
                {...register("potassium")}
              />
              {errors.potassium ? (
                <InlineError message={errors.potassium.message ?? "Invalid value."} />
              ) : null}
            </div>
          </div>

          <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-[11px] leading-relaxed text-muted-foreground">
            <p>{L.unitsNote}</p>
            <p>{L.soilTestNote}</p>
          </div>

          {error ? <InlineError message={error} /> : null}

          <Button type="submit" className="w-full" disabled={running}>
            {running ? <Loader2 className="animate-spin" /> : <FlaskConical />}
            {running ? L.submitting : L.submit}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

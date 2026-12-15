"use client";

/**
 * Create / edit farm dialog — react-hook-form + zod.
 * All fields are strings in the form; numbers are validated with zod
 * refinements and converted when the API payload is built.
 */
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ApiError, api } from "@/lib/api";
import { useMutation } from "@/hooks/use-api";
import type { Farm, FarmCreate } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { useLabels } from "@/lib/use-labels";
import { useT } from "@/lib/i18n";
import { Field } from "./form-field";
import { farmLabels } from "./labels";

const farmSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(120, "Name must be 120 characters or fewer"),
  location: z.string().trim().max(120, "Keep this under 120 characters"),
  area_acres: z
    .string()
    .trim()
    .min(1, "Enter the farm area in acres")
    .refine(
      (value) => Number.isFinite(Number(value)) && Number(value) > 0,
      "Area must be greater than 0",
    ),
  soil_type: z.string().trim().max(80, "Keep this under 80 characters"),
  irrigation_method: z.string().trim().max(80, "Keep this under 80 characters"),
  village: z.string().trim().max(80, "Keep this under 80 characters"),
  district: z.string().trim().max(80, "Keep this under 80 characters"),
  state: z.string().trim().max(80, "Keep this under 80 characters"),
  latitude: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" || (Number.isFinite(Number(value)) && Number(value) >= -90 && Number(value) <= 90),
      "Latitude must be between -90 and 90 (or empty)",
    ),
  longitude: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        (Number.isFinite(Number(value)) && Number(value) >= -180 && Number(value) <= 180),
      "Longitude must be between -180 and 180 (or empty)",
    ),
  notes: z.string().trim().max(500, "Keep this under 500 characters"),
});

type FarmFormValues = z.infer<typeof farmSchema>;

const EMPTY: FarmFormValues = {
  name: "",
  location: "",
  area_acres: "",
  soil_type: "",
  irrigation_method: "",
  village: "",
  district: "",
  state: "",
  latitude: "",
  longitude: "",
  notes: "",
};

function toFormValues(farm: Farm): FarmFormValues {
  return {
    name: farm.name ?? "",
    location: farm.location ?? "",
    area_acres: farm.area_acres === null || farm.area_acres === undefined ? "" : String(farm.area_acres),
    soil_type: farm.soil_type ?? "",
    irrigation_method: farm.irrigation_method ?? "",
    village: farm.village ?? "",
    district: farm.district ?? "",
    state: farm.state ?? "",
    latitude: farm.latitude === null || farm.latitude === undefined ? "" : String(farm.latitude),
    longitude: farm.longitude === null || farm.longitude === undefined ? "" : String(farm.longitude),
    notes: farm.notes ?? "",
  };
}

function toPayload(values: FarmFormValues): FarmCreate {
  const trimmed = (value: string) => value.trim();
  return {
    name: trimmed(values.name),
    location: trimmed(values.location) || undefined,
    area_acres: Number(values.area_acres),
    soil_type: trimmed(values.soil_type) || undefined,
    irrigation_method: trimmed(values.irrigation_method) || undefined,
    village: trimmed(values.village) || undefined,
    district: trimmed(values.district) || undefined,
    state: trimmed(values.state) || undefined,
    latitude: trimmed(values.latitude) === "" ? undefined : Number(values.latitude),
    longitude: trimmed(values.longitude) === "" ? undefined : Number(values.longitude),
    notes: trimmed(values.notes) || undefined,
  };
}

const SOIL_OPTIONS = [
  { value: "Red loam", label: "Red loam" },
  { value: "Black cotton", label: "Black cotton" },
  { value: "Alluvial", label: "Alluvial" },
  { value: "Sandy loam", label: "Sandy loam" },
  { value: "Clay", label: "Clay" },
  { value: "Laterite", label: "Laterite" },
  { value: "Sandy", label: "Sandy" },
];

const IRRIGATION_OPTIONS = [
  { value: "Drip", label: "Drip" },
  { value: "Sprinkler", label: "Sprinkler" },
  { value: "Flood", label: "Flood" },
  { value: "Furrow", label: "Furrow" },
  { value: "Rainfed", label: "Rainfed" },
  { value: "Canal", label: "Canal" },
];

export function FarmFormDialog({
  open,
  onOpenChange,
  farm,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When set the dialog edits this farm, otherwise it creates one. */
  farm?: Farm | null;
  onSaved: () => void;
}) {
  const L = useLabels(farmLabels);
  const t = useT();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FarmFormValues>({
    resolver: zodResolver(farmSchema),
    defaultValues: EMPTY,
    mode: "onBlur",
  });

  const [pincode, setPincode] = React.useState("");
  const [pinLoading, setPinLoading] = React.useState(false);
  const [pinMsg, setPinMsg] = React.useState<string | null>(null);
  const [pinErr, setPinErr] = React.useState<string | null>(null);

  async function lookupPin() {
    const pin = pincode.replace(/\D/g, "");
    if (pin.length !== 6) { setPinErr("Enter a valid 6-digit PIN code."); setPinMsg(null); return; }
    setPinLoading(true); setPinErr(null); setPinMsg(null);
    try {
      const res = await api.farm.lookupPincode(pin);
      if (res.village) setValue("village", res.village, { shouldDirty: true });
      if (res.district) setValue("district", res.district, { shouldDirty: true });
      if (res.state) setValue("state", res.state, { shouldDirty: true });
      if (res.location_name) setValue("location", res.location_name, { shouldDirty: true });
      if (res.latitude != null) setValue("latitude", String(res.latitude), { shouldDirty: true });
      if (res.longitude != null) setValue("longitude", String(res.longitude), { shouldDirty: true });
      setPinMsg(res.geocoded ? `Location filled from PIN ${pin}.` : `Address filled from PIN ${pin}. Coordinates not found automatically - please adjust lat/lon if needed.`);
    } catch (e: any) {
      setPinErr(e?.message || "PIN code lookup failed. Check the PIN and try again.");
    } finally {
      setPinLoading(false);
    }
  }

  React.useEffect(() => {
    if (open) reset(farm ? toFormValues(farm) : EMPTY);
  }, [open, farm, reset]);

  const save = useMutation(async (values: FarmFormValues) => {
    try {
      const payload = toPayload(values);
      if (farm) await api.farm.update(farm.id, payload);
      else await api.farm.create(payload);
      return true;
    } catch (err) {
      toast.error(L.saveFailed, err instanceof ApiError ? err.message : String(err));
      return false;
    }
  });

  const submit = handleSubmit(async (values) => {
    const ok = await save.run(values);
    if (ok) {
      toast.success(farm ? L.updated : L.created, values.name);
      onOpenChange(false);
      onSaved();
    }
  });

  const disabled = save.pending;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={farm ? L.editFarm : L.addFarm}
      description={farm ? farm.name : L.subtitle}
      className="sm:max-w-2xl"
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="farm-name" label={L.name} required error={errors.name?.message} className="sm:col-span-2 space-y-1.5">
            <Input
              id="farm-name"
              placeholder={L.namePlaceholder}
              disabled={disabled}
              aria-invalid={Boolean(errors.name)}
              {...register("name")}
            />
          </Field>

          <Field id="farm-area" label={L.areaAcres} required error={errors.area_acres?.message}>
            <Input
              id="farm-area"
              type="number"
              step="0.01"
              min="0"
              placeholder="2.5"
              disabled={disabled}
              aria-invalid={Boolean(errors.area_acres)}
              {...register("area_acres")}
            />
          </Field>

          <Field id="farm-location" label={L.location} error={errors.location?.message}>
            <Input
              id="farm-location"
              placeholder="Pollachi, Coimbatore"
              disabled={disabled}
              {...register("location")}
            />
          </Field>

          <Field id="farm-soil" label={L.soilType} error={errors.soil_type?.message}>
            <Input
              id="farm-soil"
              list="farm-soil-options"
              placeholder="Red loam"
              disabled={disabled}
              {...register("soil_type")}
            />
            <datalist id="farm-soil-options">
              {SOIL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value} />
              ))}
            </datalist>
          </Field>

          <Field id="farm-irrigation" label={L.irrigation} error={errors.irrigation_method?.message}>
            <Input
              id="farm-irrigation"
              list="farm-irrigation-options"
              placeholder="Drip"
              disabled={disabled}
              {...register("irrigation_method")}
            />
            <datalist id="farm-irrigation-options">
              {IRRIGATION_OPTIONS.map((option) => (
                <option key={option.value} value={option.value} />
              ))}
            </datalist>
          </Field>

          <Field id="farm-pincode" label={"PIN code"} hint={"Enter 6-digit PIN to auto-fill location"}>
            <div className="flex gap-2">
              <Input id="farm-pincode" disabled={disabled || pinLoading} value={pincode} onChange={(e) => setPincode(e.target.value)} placeholder="e.g. 642001" maxLength={6} />
              <Button type="button" variant="outline" disabled={disabled || pinLoading} onClick={lookupPin}>{pinLoading ? "..." : "Lookup"}</Button>
            </div>
            {pinErr ? <p className="text-xs text-destructive">{pinErr}</p> : null}
            {pinMsg ? <p className="text-xs text-emerald-700">{pinMsg}</p> : null}
          </Field>

          <Field id="farm-village" label={L.village} error={errors.village?.message}>
            <Input id="farm-village" disabled={disabled} {...register("village")} />
          </Field>

          <Field id="farm-district" label={L.district} error={errors.district?.message}>
            <Input id="farm-district" disabled={disabled} {...register("district")} />
          </Field>

          <Field id="farm-state" label={L.state} error={errors.state?.message}>
            <Input id="farm-state" disabled={disabled} {...register("state")} />
          </Field>

          <Field id="farm-lat" label={L.latitude} error={errors.latitude?.message} hint={L.coordHint}>
            <Input
              id="farm-lat"
              type="number"
              step="any"
              min="-90"
              max="90"
              placeholder="10.658"
              disabled={disabled}
              aria-invalid={Boolean(errors.latitude)}
              {...register("latitude")}
            />
          </Field>

          <Field id="farm-lon" label={L.longitude} error={errors.longitude?.message}>
            <Input
              id="farm-lon"
              type="number"
              step="any"
              min="-180"
              max="180"
              placeholder="77.0085"
              disabled={disabled}
              aria-invalid={Boolean(errors.longitude)}
              {...register("longitude")}
            />
          </Field>

          <Field
            id="farm-notes"
            label={L.notes}
            error={errors.notes?.message}
            className="space-y-1.5 sm:col-span-2"
          >
            <Textarea
              id="farm-notes"
              placeholder={L.notesPlaceholder}
              disabled={disabled}
              {...register("notes")}
            />
          </Field>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={disabled}
          >
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={disabled}>
            {disabled ? L.saving : t("common.save")}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

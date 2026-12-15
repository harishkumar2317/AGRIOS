"use client";

import * as React from "react";
import { FlaskConical, Sprout } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { cropApi, fertilizerApi } from "@/lib/api";
import type { Crop, FertilizerPlan } from "@/lib/types";
import { useFarm } from "@/lib/farm-context";
import { useApi, useMutation } from "@/hooks/use-api";
import { useLabels } from "@/lib/use-labels";
import { useToast } from "@/components/ui/toast";
import { formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { LoadingState, ErrorState, EmptyState } from "@/components/data-states";
import { DataOriginNote } from "@/components/source-badge";

const schema = z.object({
  crop_name: z.string().min(2, "Crop name is required"),
  growth_stage: z.string().min(1, "Growth stage is required"),
  soil_ph: z.coerce.number().min(0).max(14),
  nitrogen: z.coerce.number().min(0),
  phosphorus: z.coerce.number().min(0),
  potassium: z.coerce.number().min(0),
});
type FormValues = z.input<typeof schema>;

const STAGES = ["seedling", "vegetative", "flowering", "fruiting", "maturity"];

function statusBadge(status?: string) {
  const s = (status || "").toLowerCase();
  if (s === "optimal" || s === "high") return <Badge variant={s === "optimal" ? "success" : "info"}>{status}</Badge>;
  if (s === "medium") return <Badge variant="warning">{status}</Badge>;
  if (s === "low") return <Badge variant="danger">{status}</Badge>;
  return <Badge variant="outline">{status || "unknown"}</Badge>;
}

export default function FertilizerPage() {
  const { selectedFarmId, selectedFarm } = useFarm();
  const toast = useToast();
  const L = useLabels({
    en: { title: "Fertilizer Planner", sub: "Get crop/stage/soil-based nutrient guidance (TNAU/ICAR reference). Confirm doses with a local agronomist.", crop: "Crop name", stage: "Growth stage", ph: "Soil pH", n: "Nitrogen (N)", p: "Phosphorus (P)", k: "Potassium (K)", plan: "Generate plan", result: "Recommendation", saved: "Saved plans", noPlans: "No fertilizer plans yet.", nutrient: "Nutrient status", guidance: "Application guidance", note: "Reference guidance only. Confirm with a local soil test / extension officer before applying." },
    ta: { title: "உர திட்டம்", sub: "பயிர்/வளர்ச்சி நிலை/மண் அடிப்படையிலான உர வழிகாட்டுதல்.", crop: "பயிர் பெயர்", stage: "வளர்ச்சி நிலை", ph: "மண் pH", n: "நைட்ரஜன் (N)", p: "பாஸ்பரஸ் (P)", k: "பொட்டாசியம் (K)", plan: "திட்டம் உருவாக்கு", result: "பரிந்துரை", saved: "சேமித்த திட்டங்கள்", noPlans: "திட்டங்கள் இல்லை.", nutrient: "சத்து நிலை", guidance: "பயன்பாட்டு வழிகாட்டுதல்", note: "இது குறிப்பு வழிகாட்டுதல் மட்டுமே. உள்ளூர் மண் பரிசோதனை/வேளாண் அதிகாரியை உறுதிப்படுத்தவும்." },
  });

  const crops = useApi<Crop[]>(() => cropApi.list({ farm_id: selectedFarmId ?? undefined }), [selectedFarmId]);
  const plans = useApi<FertilizerPlan[]>(() => fertilizerApi.list(selectedFarmId ?? undefined), [selectedFarmId]);
  const [result, setResult] = React.useState<FertilizerPlan | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { crop_name: "", growth_stage: "vegetative", soil_ph: 6.5, nitrogen: 0, phosphorus: 0, potassium: 0 },
  });

  React.useEffect(() => {
    const first = crops.data?.[0];
    if (first && !form.getValues("crop_name")) form.setValue("crop_name", first.name);
  }, [crops.data, form]);

  const run = useMutation(async (v: FormValues) => {
    const payload = {
      farm_id: selectedFarmId ?? undefined,
      crop_name: v.crop_name,
      growth_stage: v.growth_stage,
      soil_ph: Number(v.soil_ph),
      nitrogen: Number(v.nitrogen),
      phosphorus: Number(v.phosphorus),
      potassium: Number(v.potassium),
    };
    return fertilizerApi.plan(payload);
  });

  async function onSubmit(v: FormValues) {
    try {
      const plan = await run.run(v);
      setResult(plan);
      toast.success("Fertilizer plan generated");
      plans.reload();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Could not generate plan");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><FlaskConical className="size-6 text-primary" />{L.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{L.sub}{selectedFarm ? ` — ${selectedFarm.name}` : ""}</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Soil & crop inputs</CardTitle><CardDescription>Use soil test values (kg/ha for N/P/K) for the best result.</CardDescription></CardHeader>
          <CardContent>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label required>{L.crop}</Label>
                  <Input list="crop-names" {...form.register("crop_name")} placeholder="e.g. Tomato" />
                  <datalist id="crop-names">{(crops.data || []).map((c) => <option key={c.id} value={c.name} />)}</datalist>
                  <p className="text-xs text-destructive">{form.formState.errors.crop_name?.message}</p>
                </div>
                <div className="space-y-1.5">
                  <Label required>{L.stage}</Label>
                  <Select value={form.watch("growth_stage")} onChange={(e) => form.setValue("growth_stage", e.target.value)} options={STAGES.map((s) => ({ value: s, label: s }))} />
                </div>
                <div className="space-y-1.5"><Label required>{L.ph}</Label><Input type="number" step="0.1" {...form.register("soil_ph")} /><p className="text-xs text-destructive">{form.formState.errors.soil_ph?.message}</p></div>
                <div className="space-y-1.5"><Label required>{L.n}</Label><Input type="number" step="0.1" {...form.register("nitrogen")} /></div>
                <div className="space-y-1.5"><Label required>{L.p}</Label><Input type="number" step="0.1" {...form.register("phosphorus")} /></div>
                <div className="space-y-1.5"><Label required>{L.k}</Label><Input type="number" step="0.1" {...form.register("potassium")} /></div>
              </div>
              <Button type="submit" disabled={run.pending}>{run.pending ? "Generating..." : L.plan}</Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {result ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{L.result} — {result.crop_name}</CardTitle>
                <CardDescription>Stage: {result.growth_stage} · {formatDateTime(result.created_at)}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="mb-2 text-sm font-medium">{L.nutrient}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(() => {
                      const ns = result.nutrient_status as any;
                      const items = Array.isArray(ns) ? ns : Object.entries(ns || {}).map(([name, v]: any) => ({ name, ...(v || {}) }));
                      return items.map((n: any) => (
                        <div key={n.name} className="rounded-lg border border-border bg-muted/30 p-3">
                          <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{n.name}</span>{statusBadge(n.status)}</div>
                          <p className="mt-1 text-xs text-muted-foreground">{n.value ?? "—"} {n.unit}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{n.advice}</p>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium">{L.guidance}</p>
                  <div className="space-y-2">
                    {(result.guidance || []).map((g, i) => (
                      <div key={i} className="rounded-lg border border-border p-3 text-sm">
                        <p className="font-medium">{g.recommendation}</p>
                        <p className="text-muted-foreground">{g.products}</p>
                        <p className="text-xs text-muted-foreground mt-1">{g.dosage}</p>
                        <p className="text-xs text-muted-foreground mt-1">{g.notes}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <Alert variant="warning">{L.note}</Alert>
                <DataOriginNote source={result.source || "TNAU / ICAR reference"} />
              </CardContent>
            </Card>
          ) : (
            <Card><CardContent className="p-8"><EmptyState icon={<FlaskConical className="size-6" />} title="No plan generated yet" description="Enter soil test values and generate a recommendation." /></CardContent></Card>
          )}
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">{L.saved}</CardTitle><CardDescription>Previously generated plans for the selected farm.</CardDescription></CardHeader>
        <CardContent>
          {plans.loading && !plans.data ? <LoadingState rows={4} /> : plans.error ? <ErrorState error={plans.error} onRetry={plans.reload} /> : !plans.data?.length ? <EmptyState title={L.noPlans} /> : (
            <Table>
              <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Crop</TableHead><TableHead>Stage</TableHead><TableHead>pH</TableHead><TableHead>N</TableHead><TableHead>P</TableHead><TableHead>K</TableHead></TableRow></TableHeader>
              <TableBody>
                {plans.data.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="text-muted-foreground">{formatDateTime(p.created_at)}</TableCell>
                    <TableCell className="font-medium">{p.crop_name}</TableCell>
                    <TableCell><Badge variant="outline">{p.growth_stage}</Badge></TableCell>
                    <TableCell>{p.soil_ph ?? "—"}</TableCell>
                    <TableCell>{p.nitrogen ?? "—"}</TableCell>
                    <TableCell>{p.phosphorus ?? "—"}</TableCell>
                    <TableCell>{p.potassium ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

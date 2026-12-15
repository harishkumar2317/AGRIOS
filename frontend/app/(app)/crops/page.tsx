"use client";

import * as React from "react";
import { Plus, Pencil, Trash2, Sprout, Search } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { cropApi } from "@/lib/api";
import type { Crop, CropMeta } from "@/lib/types";
import { useFarm } from "@/lib/farm-context";
import { useApi, useMutation, useDebounced } from "@/hooks/use-api";
import { useLabels } from "@/lib/use-labels";
import { useToast } from "@/components/ui/toast";
import { formatDate, todayISO } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { LoadingState, ErrorState, EmptyState } from "@/components/data-states";

const schema = z.object({
  name: z.string().min(2, "Crop name is required"),
  variety: z.string().optional(),
  season: z.string().optional(),
  planting_date: z.string().optional(),
  expected_harvest_date: z.string().optional(),
  growth_stage: z.string().optional(),
  health_status: z.string().optional(),
  status: z.string().optional(),
  area_acres: z.union([z.string(), z.number()]).optional(),
  notes: z.string().optional(),
}).refine((v) => {
  if (!v.planting_date || !v.expected_harvest_date) return true;
  return v.expected_harvest_date >= v.planting_date;
}, { message: "Expected harvest must be on/after planting date", path: ["expected_harvest_date"] });

type FormValues = z.infer<typeof schema>;

const STAGES = ["seedling", "vegetative", "flowering", "fruiting", "maturity", "harvested"];
const HEALTH = ["good", "attention", "critical", "unknown"];
const STATUSES = ["planned", "active", "harvested", "failed"];

function stageBadge(stage?: string | null) {
  const v = (stage || "").toLowerCase();
  if (v === "flowering" || v === "fruiting") return <Badge variant="success">{stage}</Badge>;
  if (v === "harvested") return <Badge variant="secondary">{stage}</Badge>;
  return <Badge variant="info">{stage || "unknown"}</Badge>;
}
function healthBadge(h?: string | null) {
  const v = (h || "").toLowerCase();
  if (v === "good") return <Badge variant="success">good</Badge>;
  if (v === "attention") return <Badge variant="warning">attention</Badge>;
  if (v === "critical") return <Badge variant="danger">critical</Badge>;
  return <Badge variant="outline">unknown</Badge>;
}

export default function CropsPage() {
  const { selectedFarm, selectedFarmId } = useFarm();
  const toast = useToast();
  const L = useLabels({
    en: { title: "Crop Management", sub: "Track crops, growth stages, and health for the selected farm.", add: "Add crop", search: "Search crops...", empty: "No crops yet.", emptyHint: "Add your first crop to start tracking growth, health and harvest.", edit: "Edit", del: "Delete", save: "Save crop", name: "Crop name", variety: "Variety", season: "Season", sowing: "Planting date", harvest: "Expected harvest", stage: "Growth stage", health: "Health", status: "Status", area: "Area (acres)", notes: "Notes", confirmDel: "Delete this crop?", deleted: "Crop deleted", saved: "Crop saved", err: "Could not save crop", cancel: "Cancel" },
    ta: { title: "பயிர் மேலாண்மை", sub: "தேர்ந்தெடுக்கப்பட்ட பண்ணைக்கான பயிர்கள், வளர்ச்சி நிலை, ஆரோக்கியம்.", add: "பயிர் சேர்க்க", search: "பயிர்களை தேடு...", empty: "பயிர்கள் இல்லை.", emptyHint: "முதல் பயிரைச் சேர்க்கவும்.", edit: "திருத்து", del: "நீக்கு", save: "சேமி", name: "பயிர் பெயர்", variety: "வகை", season: "பருவம்", sowing: "நடவு தேதி", harvest: "எதிர்பார்க்கும் அறுவடை", stage: "வளர்ச்சி நிலை", health: "ஆரோக்கியம்", status: "நிலை", area: "பரப்பு (ஏக்கர்)", notes: "குறிப்புகள்", confirmDel: "இந்த பயிரை நீக்கவா?", deleted: "பயிர் நீக்கப்பட்டது", saved: "பயிர் சேமிக்கப்பட்டது", err: "சேமிக்க முடியவில்லை", cancel: "ரத்து" },
  });

  const [q, setQ] = React.useState("");
  const dq = useDebounced(q, 300);
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Crop | null>(null);

  const { data: meta } = useApi<CropMeta>(() => cropApi.meta(), []);
  const stages = meta?.stages?.length ? meta.stages : STAGES;
  const healths = meta?.health_statuses?.length ? meta.health_statuses : HEALTH;
  const statuses = STATUSES;

  const crops = useApi<Crop[]>(
    () => cropApi.list({ farm_id: selectedFarmId ?? undefined, search: dq || undefined, status: statusFilter === "all" ? undefined : statusFilter }),
    [selectedFarmId, dq, statusFilter],
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", variety: "", season: "", planting_date: "", expected_harvest_date: "", growth_stage: "seedling", health_status: "good", status: "active", area_acres: "", notes: "" },
  });

  function openCreate() {
    setEditing(null);
    form.reset({ name: "", variety: "", season: "", planting_date: todayISO(), expected_harvest_date: "", growth_stage: "seedling", health_status: "good", status: "active", area_acres: "", notes: "" });
    setOpen(true);
  }
  function openEdit(c: Crop) {
    setEditing(c);
    form.reset({
      name: c.name, variety: c.variety || "", season: "",
      planting_date: c.planting_date || "", expected_harvest_date: c.expected_harvest_date || "",
      growth_stage: c.growth_stage || "seedling", health_status: c.health_status || "good",
      status: c.status || "active", area_acres: c.area_acres ?? "", notes: c.notes || "",
    });
    setOpen(true);
  }

  const save = useMutation(async (values: FormValues) => {
    const payload = {
      ...values,
      farm_id: (selectedFarmId ?? selectedFarm?.id) as number,
      area_acres: values.area_acres === "" || values.area_acres === undefined ? undefined : Number(values.area_acres),
      planting_date: values.planting_date || undefined,
      expected_harvest_date: values.expected_harvest_date || undefined,
    };
    if (!payload.farm_id) throw new Error("Select a farm first");
    if (editing) await cropApi.update(editing.id, payload);
    else await cropApi.create(payload);
  });

  async function onSubmit(values: FormValues) {
    try {
      await save.run(values);
      toast.success(L.saved);
      setOpen(false);
      crops.reload();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : L.err);
    }
  }

  async function onDelete(c: Crop) {
    if (!confirm(L.confirmDel)) return;
    try {
      await cropApi.remove(c.id);
      toast.success(L.deleted);
      crops.reload();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><Sprout className="size-6 text-primary" />{L.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L.sub}{selectedFarm ? ` — ${selectedFarm.name}` : ""}</p>
        </div>
        <Button onClick={openCreate}><Plus className="size-4" />{L.add}</Button>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder={L.search} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="w-full sm:w-44">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} options={[{ value: "all", label: "All statuses" }, ...statuses.map((s) => ({ value: s, label: s }))]} />
          </div>
        </CardContent>
      </Card>

      {crops.loading && !crops.data ? <LoadingState rows={6} /> : crops.error ? <ErrorState error={crops.error} onRetry={crops.reload} /> : !crops.data?.length ? (
        <EmptyState icon={<Sprout className="size-6" />} title={L.empty} description={L.emptyHint} action={<Button onClick={openCreate}><Plus className="size-4" />{L.add}</Button>} />
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Crop</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>Health</TableHead>
                  <TableHead>Sowing</TableHead>
                  <TableHead>Harvest</TableHead>
                  <TableHead>Progress</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {crops.data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="font-medium">{c.name}</div>
                      <div className="text-xs text-muted-foreground">{c.variety || "—"}{c.area_acres ? ` · ${c.area_acres} ac` : ""}</div>
                    </TableCell>
                    <TableCell>{stageBadge(c.growth_stage)}</TableCell>
                    <TableCell>{healthBadge(c.health_status)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(c.planting_date)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(c.expected_harvest_date)}</TableCell>
                    <TableCell className="min-w-28">
                      <div className="flex items-center gap-2">
                        <Progress value={c.progress_percent ?? 0} className="h-2" />
                        <span className="text-xs text-muted-foreground">{Math.round(c.progress_percent ?? 0)}%</span>
                      </div>
                    </TableCell>
                    <TableCell><Badge variant={c.status === "active" ? "success" : "outline"}>{c.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => openEdit(c)} aria-label={L.edit}><Pencil className="size-4" /></Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => onDelete(c)} aria-label={L.del}><Trash2 className="size-4 text-destructive" /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Dialog open={open} onOpenChange={setOpen} title={editing ? "Edit crop" : "Add crop"} description="Crop details are saved to the AgriOS database.">
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label required>{L.name}</Label><Input {...form.register("name")} placeholder="e.g. Tomato" /><p className="text-xs text-destructive">{form.formState.errors.name?.message}</p></div>
            <div className="space-y-1.5"><Label>{L.variety}</Label><Input {...form.register("variety")} placeholder="Variety" /></div>
            <div className="space-y-1.5"><Label>{L.sowing}</Label><Input type="date" {...form.register("planting_date")} /></div>
            <div className="space-y-1.5"><Label>{L.harvest}</Label><Input type="date" {...form.register("expected_harvest_date")} /><p className="text-xs text-destructive">{form.formState.errors.expected_harvest_date?.message}</p></div>
            <div className="space-y-1.5"><Label>{L.stage}</Label><Select value={form.watch("growth_stage") || ""} onChange={(e) => form.setValue("growth_stage", e.target.value)} options={stages.map((st) => ({ value: st, label: st }))} /></div>
            <div className="space-y-1.5"><Label>{L.health}</Label><Select value={form.watch("health_status") || ""} onChange={(e) => form.setValue("health_status", e.target.value)} options={healths.map((st) => ({ value: st, label: st }))} /></div>
            <div className="space-y-1.5"><Label>{L.status}</Label><Select value={form.watch("status") || ""} onChange={(e) => form.setValue("status", e.target.value)} options={statuses.map((st) => ({ value: st, label: st }))} /></div>
            <div className="space-y-1.5"><Label>{L.area}</Label><Input type="number" step="0.1" {...form.register("area_acres")} /><p className="text-xs text-destructive">{form.formState.errors.area_acres?.message as string}</p></div>
          </div>
          <div className="space-y-1.5"><Label>{L.notes}</Label><Input {...form.register("notes")} placeholder="Optional notes" /></div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>{L.cancel}</Button>
            <Button type="submit" disabled={save.pending}>{save.pending ? "Saving..." : L.save}</Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}

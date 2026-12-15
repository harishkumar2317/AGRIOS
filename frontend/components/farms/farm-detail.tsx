"use client";

/**
 * /farms/[id] — farm detail: summary header, Overview (details + soil records
 * + Leaflet map), Crops table and History timeline with an expense chart.
 */
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Pencil,
  Plus,
  Sprout,
  Trash2,
} from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { useApi, useMutation } from "@/hooks/use-api";
import { useFarm } from "@/lib/farm-context";
import type { Crop, Farm, SoilRecord } from "@/lib/types";
import { AsyncSection, EmptyState, ErrorState, LinkButton } from "@/components/data-states";
import { EstimateBadge } from "@/components/source-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ExpensesBarChart } from "@/components/dashboard/charts";
import { cropStatusVariant, healthVariant, stageVariant } from "@/components/crops/badges";
import { useT } from "@/lib/i18n";
import { useLabels } from "@/lib/use-labels";
import { formatDate, formatDateTime, formatNumber } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { FarmFormDialog } from "./farm-form-dialog";
import { FarmMap } from "./farm-map";
import { farmLocation } from "./farms-page";
import { farmLabels } from "./labels";
import { SoilRecordDialog } from "./soil-record-dialog";

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-muted/40 px-3 py-2">
      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium break-words">{value}</dd>
    </div>
  );
}

function SoilRecordsCard({
  farmId,
  records,
  loading,
  error,
  onRetry,
  onAdd,
}: {
  farmId: number;
  records: SoilRecord[];
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  onAdd: () => void;
}) {
  const L = useLabels(farmLabels);
  const t = useT();

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>{L.soilRecords}</CardTitle>
          <CardDescription className="mt-1">{L.soilRecordsHint}</CardDescription>
        </div>
        <Button size="sm" onClick={onAdd}>
          <Plus /> {L.addSoilRecord}
        </Button>
      </CardHeader>
      <CardContent>
        <AsyncSection
          loading={loading}
          error={error}
          data={records}
          onRetry={onRetry}
          loadingRows={3}
          isEmpty={(list) => list.length === 0}
          empty={<EmptyState title={L.noSoilRecords} description={L.noSoilRecordsHint} />}
        >
          {(list) => (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{L.recordedOn}</TableHead>
                  <TableHead className="text-right">{L.ph}</TableHead>
                  <TableHead className="text-right">{L.nutrients}</TableHead>
                  <TableHead className="text-right">{L.moisture}</TableHead>
                  <TableHead>{L.origin}</TableHead>
                  <TableHead>{L.sourceLabel}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((record) => (
                  <TableRow key={record.id}>
                    <TableCell className="whitespace-nowrap">{formatDate(record.recorded_on)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {record.ph ?? "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right tabular-nums">
                      {record.nitrogen ?? "—"} / {record.phosphorus ?? "—"} /{" "}
                      {record.potassium ?? "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {record.moisture_percent !== null && record.moisture_percent !== undefined
                        ? `${formatNumber(record.moisture_percent, 1)}%`
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <EstimateBadge source={record.moisture_source} />
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {record.source_label || record.notes || "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </AsyncSection>
        <p className="mt-2 text-[11px] text-muted-foreground">
          {t("common.source")}: {L.origin} — {L.sensorLabel} / {L.manualLabel} / {L.estimatedLabel}
        </p>
      </CardContent>
    </Card>
  );
}

function CropsCard({ crops, onAdd }: { crops: Crop[]; onAdd: () => void }) {
  const L = useLabels(farmLabels);
  const t = useT();

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>{L.cropsOnFarm}</CardTitle>
          <CardDescription className="mt-1">
            {crops.length} {L.cropCount}
          </CardDescription>
        </div>
        <LinkButton href="/crops" variant="outline" size="sm">
          {L.viewAllCrops}
        </LinkButton>
      </CardHeader>
      <CardContent>
        {crops.length === 0 ? (
          <EmptyState
            title={L.noCropsOnFarm}
            description={L.noCropsOnFarmHint}
            action={
              <Button size="sm" onClick={onAdd}>
                <Sprout /> {t("nav.crops")}
              </Button>
            }
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("nav.crops")}</TableHead>
                <TableHead>{L.variety}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead className="text-right">{L.area}</TableHead>
                <TableHead>{L.plantingDate}</TableHead>
                <TableHead>{L.harvestDate}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {crops.map((crop) => (
                <TableRow key={crop.id}>
                  <TableCell className="font-medium">
                    <Link
                      href="/crops"
                      className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {crop.name}
                    </Link>
                    {crop.variety ? (
                      <span className="ml-1.5 text-xs text-muted-foreground">{crop.variety}</span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant={stageVariant(crop.growth_stage)}>
                      {t(`stage.${crop.growth_stage}`, crop.growth_stage)}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <span className="flex flex-wrap gap-1.5">
                      <Badge variant={healthVariant(crop.health_status)}>
                        {t(`status.${crop.health_status}`, crop.health_status)}
                      </Badge>
                      <Badge variant={cropStatusVariant(crop.status)}>
                        {t(`status.${crop.status}`, crop.status)}
                      </Badge>
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(crop.area_acres, 2)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(crop.planting_date)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatDate(crop.expected_harvest_date)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

interface HistoryPayload {
  events: { date: string; type: string; title: string; detail?: string }[];
  expenses_by_month: { month: string; amount: number }[];
}

function HistoryCard({ history }: { history: HistoryPayload | null }) {
  const L = useLabels(farmLabels);
  const events = React.useMemo(
    () =>
      [...(history?.events ?? [])].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [history],
  );

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>{L.timeline}</CardTitle>
          <CardDescription className="mt-1">{L.timelineHint}</CardDescription>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <EmptyState title={L.noEvents} />
          ) : (
            <ol className="relative space-y-4 border-l border-border pl-4">
              {events.slice(0, 20).map((event, index) => (
                <li key={`${event.date}-${event.type}-${index}`} className="relative">
                  <span
                    className="absolute -left-[21px] top-1.5 size-2.5 rounded-full bg-primary ring-4 ring-card"
                    aria-hidden
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">
                      <CalendarDays className="size-3" /> {formatDate(event.date)}
                    </Badge>
                    <Badge variant="outline">{event.type}</Badge>
                  </div>
                  <p className="mt-1 text-sm font-medium">{event.title}</p>
                  {event.detail ? (
                    <p className="text-xs text-muted-foreground">{event.detail}</p>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{L.expensesByMonth}</CardTitle>
          <CardDescription className="mt-1">{L.noMonthlyExpenses}</CardDescription>
        </CardHeader>
        <CardContent>
          <ExpensesBarChart rows={history?.expenses_by_month ?? []} emptyLabel={L.noMonthlyExpenses} />
        </CardContent>
      </Card>
    </div>
  );
}

export function FarmDetail({ farmId }: { farmId: number }) {
  const L = useLabels(farmLabels);
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const farmCtx = useFarm();

  const farmState = useApi<Farm>(() => api.farm.get(farmId), [farmId]);
  const historyState = useApi<HistoryPayload & { crops: Crop[]; soil_records: SoilRecord[] }>(
    () => api.farm.history(farmId) as Promise<HistoryPayload & { crops: Crop[]; soil_records: SoilRecord[] }>,
    [farmId],
  );

  const [editOpen, setEditOpen] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [soilOpen, setSoilOpen] = React.useState(false);

  const removeFarm = useMutation(async () => {
    try {
      await api.farm.remove(farmId);
      return true;
    } catch (err) {
      toast.error(L.deleteFailed, err instanceof ApiError ? err.message : String(err));
      return false;
    }
  });

  const confirmDelete = async () => {
    const ok = await removeFarm.run();
    if (ok) {
      toast.success(L.deleted, farmState.data?.name ?? "");
      setDeleteOpen(false);
      farmCtx.reload();
      router.push("/farms");
    }
  };

  const refreshAll = () => {
    farmState.reload();
    historyState.reload();
    farmCtx.reload();
  };

  if (farmState.loading && !farmState.data) {
    return (
      <div className="space-y-4" aria-busy aria-live="polite">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="h-72 w-full rounded-xl" />
        <span className="sr-only">{t("common.loading")}</span>
      </div>
    );
  }

  if (farmState.error && !farmState.data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorState error={farmState.error} onRetry={farmState.reload} />
      </div>
    );
  }

  const farm = farmState.data;
  if (!farm) {
    return (
      <div className="space-y-4">
        <BackLink />
        <EmptyState
          title={L.invalidFarm}
          description={L.backToFarms}
          action={<LinkButton href="/farms">{L.backToFarms}</LinkButton>}
        />
      </div>
    );
  }

  const history = historyState.data;
  const profit = farm.net_profit ?? 0;

  return (
    <div className="space-y-4">
      <BackLink />

      {/* summary header */}
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{farm.name}</h1>
              {farm.is_default ? <Badge variant="secondary">★ {L.defaultFarm}</Badge> : null}
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden /> {farmLocation(farm)}
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge variant="outline">
                {formatNumber(farm.area_acres, 2)} {t("dashboard.acres")}
              </Badge>
              {farm.soil_type ? <Badge variant="outline">{farm.soil_type}</Badge> : null}
              {farm.irrigation_method ? <Badge variant="info">{farm.irrigation_method}</Badge> : null}
              <Badge variant={profit >= 0 ? "success" : "danger"}>
                {L.netProfit}: {formatNumber(profit, 0)}
              </Badge>
              <Badge variant="secondary">
                {farm.active_crop_count ?? 0}/{farm.crop_count ?? 0} {L.cropCount}
              </Badge>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil /> {t("common.edit")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 /> {t("common.delete")}
            </Button>
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">{L.overview}</TabsTrigger>
          <TabsTrigger value="crops">
            {L.cropsTab}
            {history ? ` (${history.crops.length})` : ""}
          </TabsTrigger>
          <TabsTrigger value="history">{L.historyTab}</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="space-y-4 xl:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>{L.details}</CardTitle>
                </CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    <DetailRow label={L.area} value={`${formatNumber(farm.area_acres, 2)} ${t("dashboard.acres")}`} />
                    <DetailRow label={L.soilType} value={farm.soil_type || "—"} />
                    <DetailRow label={L.irrigation} value={farm.irrigation_method || "—"} />
                    <DetailRow label={L.village} value={farm.village || "—"} />
                    <DetailRow label={L.district} value={farm.district || "—"} />
                    <DetailRow label={L.state} value={farm.state || "—"} />
                    <DetailRow
                      label={L.coordinates}
                      value={
                        farm.latitude !== null && farm.latitude !== undefined && farm.longitude !== null && farm.longitude !== undefined
                          ? `${formatNumber(farm.latitude, 4)}, ${formatNumber(farm.longitude, 4)}`
                          : L.noCoordinates
                      }
                    />
                    <DetailRow label={L.createdOn} value={formatDate(farm.created_at)} />
                    <DetailRow label={L.updatedOn} value={formatDateTime(farm.updated_at)} />
                    <div className="col-span-2 rounded-lg bg-muted/40 px-3 py-2 sm:col-span-3">
                      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
                        {L.notesLabel}
                      </dt>
                      <dd className="mt-0.5 text-sm">{farm.notes || "—"}</dd>
                    </div>
                  </dl>
                </CardContent>
              </Card>

              <SoilRecordsCard
                farmId={farmId}
                records={history?.soil_records ?? []}
                loading={historyState.loading}
                error={historyState.error}
                onRetry={historyState.reload}
                onAdd={() => setSoilOpen(true)}
              />
            </div>

            <Card>
              <CardHeader>
                <CardTitle>{L.coordinates}</CardTitle>
                <CardDescription className="mt-1">{L.mapHint}</CardDescription>
              </CardHeader>
              <CardContent>
                <FarmMap
                  latitude={farm.latitude}
                  longitude={farm.longitude}
                  label={farm.name}
                  placeholder={L.noCoordinates}
                  hint={L.coordHint}
                />
                <p className="mt-2 text-[11px] text-muted-foreground">{L.openInMap}</p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="crops">
          {historyState.loading && !history ? (
            <Skeleton className="h-64 w-full rounded-xl" />
          ) : historyState.error && !history ? (
            <ErrorState error={historyState.error} onRetry={historyState.reload} />
          ) : (
            <CropsCard
              crops={history?.crops ?? []}
              onAdd={() => router.push("/crops")}
            />
          )}
        </TabsContent>

        <TabsContent value="history">
          {historyState.loading && !history ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : historyState.error && !history ? (
            <ErrorState error={historyState.error} onRetry={historyState.reload} />
          ) : (
            <HistoryCard history={history} />
          )}
        </TabsContent>
      </Tabs>

      <FarmFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        farm={farm}
        onSaved={refreshAll}
      />
      <SoilRecordDialog
        open={soilOpen}
        onOpenChange={setSoilOpen}
        farmId={farmId}
        onSaved={() => historyState.reload()}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={L.confirmDeleteTitle}
        body={`${farm.name} — ${L.confirmDeleteBody}`}
        confirmLabel={removeFarm.pending ? L.deleting : t("common.delete")}
        cancelLabel={t("common.cancel")}
        pending={removeFarm.pending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function BackLink() {
  const t = useT();
  return (
    <Link
      href="/farms"
      className="inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft className="size-4" aria-hidden />
      {t("nav.farms")}
    </Link>
  );
}

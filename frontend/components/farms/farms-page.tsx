"use client";

/**
 * /farms — farm management: list, search, district filter,
 * create / edit (react-hook-form + zod) and delete with confirmation.
 */
import * as React from "react";
import Link from "next/link";
import { MapPin, Pencil, Plus, Search, Trash2, Tractor } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { useApi, useDebounced, useMutation } from "@/hooks/use-api";
import { useFarm } from "@/lib/farm-context";
import type { Farm } from "@/lib/types";
import { AsyncSection, EmptyState, LinkButton } from "@/components/data-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useT } from "@/lib/i18n";
import { useLabels } from "@/lib/use-labels";
import { cn, formatCurrency, formatNumber } from "@/lib/utils";
import { ConfirmDialog } from "./confirm-dialog";
import { FarmFormDialog } from "./farm-form-dialog";
import { farmLabels } from "./labels";

export function farmLocation(farm: Farm): string {
  const parts = [farm.location, farm.village, farm.district, farm.state].filter(
    (part): part is string => Boolean(part && part.trim()),
  );
  // de-duplicate while keeping order
  return Array.from(new Set(parts)).join(", ") || "—";
}

function FarmCard({
  farm,
  onEdit,
  onDelete,
}: {
  farm: Farm;
  onEdit: (farm: Farm) => void;
  onDelete: (farm: Farm) => void;
}) {
  const L = useLabels(farmLabels);
  const t = useT();
  const profit = farm.net_profit ?? 0;

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="min-w-0">
          <CardTitle className="text-base">
            <Link
              href={`/farms/${farm.id}`}
              className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {farm.name}
            </Link>
          </CardTitle>
          <CardDescription className="mt-1 flex items-start gap-1.5">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>{farmLocation(farm)}</span>
          </CardDescription>
        </div>
        {farm.is_default ? (
          <Badge variant="secondary">★ {L.defaultFarm}</Badge>
        ) : null}
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-3 pt-1">
        <div className="flex flex-wrap gap-1.5">
          <Badge variant="outline">
            <Tractor className="size-3" /> {formatNumber(farm.area_acres, 2)} {t("dashboard.acres")}
          </Badge>
          {farm.soil_type ? <Badge variant="outline">{farm.soil_type}</Badge> : null}
          {farm.irrigation_method ? (
            <Badge variant="info">{farm.irrigation_method}</Badge>
          ) : null}
          {farm.district ? <Badge variant="secondary">{farm.district}</Badge> : null}
        </div>

        <dl className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 px-2 py-2 text-center">
          <div>
            <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {L.totalCrops}
            </dt>
            <dd className="text-sm font-semibold tabular-nums">
              {farm.active_crop_count ?? 0}
              <span className="text-[10px] font-normal text-muted-foreground">
                /{farm.crop_count ?? 0}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {L.totalExpenses}
            </dt>
            <dd className="text-sm font-semibold tabular-nums text-destructive">
              {formatCurrency(farm.total_expenses ?? 0)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">
              {L.netProfit}
            </dt>
            <dd
              className={cn(
                "text-sm font-semibold tabular-nums",
                profit >= 0 ? "text-success" : "text-destructive",
              )}
            >
              {formatCurrency(profit)}
            </dd>
          </div>
        </dl>

        <div className="mt-auto flex items-center justify-end gap-2 border-t border-border pt-3">
          <LinkButton href={`/farms/${farm.id}`} variant="outline" size="sm">
            {L.openFarm}
          </LinkButton>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${t("common.edit")} ${farm.name}`}
            onClick={() => onEdit(farm)}
          >
            <Pencil />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`${t("common.delete")} ${farm.name}`}
            className="text-destructive hover:text-destructive"
            onClick={() => onDelete(farm)}
          >
            <Trash2 />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function FarmsPage() {
  const L = useLabels(farmLabels);
  const t = useT();
  const toast = useToast();
  const farmCtx = useFarm();

  const { data, loading, error, reload } = useApi<Farm[]>(() => api.farm.list(), []);
  const [query, setQuery] = React.useState("");
  const debouncedQuery = useDebounced(query, 300);
  const [district, setDistrict] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Farm | null>(null);
  const [deleting, setDeleting] = React.useState<Farm | null>(null);

  const districts = React.useMemo(() => {
    const set = new Set<string>();
    for (const farm of data ?? []) if (farm.district) set.add(farm.district);
    return Array.from(set).sort();
  }, [data]);

  const filtered = React.useMemo(() => {
    const term = debouncedQuery.trim().toLowerCase();
    return (data ?? []).filter((farm) => {
      if (district && farm.district !== district) return false;
      if (!term) return true;
      return [farm.name, farm.location, farm.village, farm.district, farm.state, farm.soil_type]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [data, debouncedQuery, district]);

  const refresh = () => {
    reload();
    farmCtx.reload();
  };

  const removeFarm = useMutation(async (farm: Farm) => {
    try {
      await api.farm.remove(farm.id);
      return true;
    } catch (err) {
      toast.error(L.deleteFailed, err instanceof ApiError ? err.message : String(err));
      return false;
    }
  });

  const confirmDelete = async () => {
    if (!deleting) return;
    const ok = await removeFarm.run(deleting);
    if (ok) {
      toast.success(L.deleted, deleting.name);
      setDeleting(null);
      refresh();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{t("nav.farms")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L.subtitle}</p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus /> {L.addFarm}
        </Button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            aria-label={t("common.search")}
            placeholder={L.searchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-8"
          />
        </div>
        <div className="sm:w-56">
          <Select
            aria-label={L.district}
            value={district}
            onChange={(event) => setDistrict(event.target.value)}
            placeholder={L.allDistricts}
            options={districts.map((value) => ({ value, label: value }))}
          />
        </div>
      </div>

      <AsyncSection
        loading={loading}
        error={error}
        data={data}
        onRetry={reload}
        loadingRows={4}
        isEmpty={(list) => list.length === 0}
        empty={
          <EmptyState
            title={L.noFarms}
            description={L.noFarmsHint}
            action={
              <Button
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus /> {L.addFarm}
              </Button>
            }
          />
        }
      >
        {(list) =>
          filtered.length === 0 ? (
            <EmptyState title={L.noMatch} description={L.noMatchHint} />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((farm) => (
                <FarmCard
                  key={farm.id}
                  farm={farm}
                  onEdit={(target) => {
                    setEditing(target);
                    setFormOpen(true);
                  }}
                  onDelete={setDeleting}
                />
              ))}
            </div>
          )
        }
      </AsyncSection>

      {data && data.length > 0 && !loading ? (
        <p className="text-xs text-muted-foreground">
          {filtered.length} / {data.length} {t("nav.farms").toLowerCase()}
        </p>
      ) : null}

      <FarmFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        farm={editing}
        onSaved={refresh}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={L.confirmDeleteTitle}
        body={`${deleting?.name ?? ""} — ${L.confirmDeleteBody}`}
        confirmLabel={removeFarm.pending ? L.deleting : t("common.delete")}
        cancelLabel={t("common.cancel")}
        pending={removeFarm.pending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

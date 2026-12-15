"use client";

import * as React from "react";
import { RefreshCw, Search, MapPin, X } from "lucide-react";
import api from "@/lib/api";
import { useFarm } from "@/lib/farm-context";
import { useLabels } from "@/lib/use-labels";
import { cn, formatDateTime } from "@/lib/utils";
import { useApi } from "@/hooks/use-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { AsyncSection } from "@/components/data-states";
import { AlertsPanel } from "./alerts-panel";
import { CurrentCard } from "./current-card";
import { FarmLocationCard } from "./farm-location-card";
import { ForecastPanel } from "./forecast-panel";
import { weatherLabels } from "./labels";

type Place = { name: string; admin1?: string; country?: string; latitude: number; longitude: number; display_name: string };

export function WeatherView() {
  const L = useLabels(weatherLabels);
  const { selectedFarm, selectedFarmId, loading: farmLoading } = useFarm();

  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<Place[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [searchErr, setSearchErr] = React.useState<string | null>(null);
  const [place, setPlace] = React.useState<Place | null>(null);

  const opts = place ? { lat: place.latitude, lon: place.longitude, name: place.display_name } : undefined;

  const current = useApi(
    () => api.weather.current(selectedFarmId ?? undefined, opts),
    [selectedFarmId, place?.latitude, place?.longitude, place?.display_name],
    { enabled: !farmLoading },
  );
  const forecast = useApi(
    () => api.weather.forecast(selectedFarmId ?? undefined, 7, opts),
    [selectedFarmId, place?.latitude, place?.longitude, place?.display_name],
    { enabled: !farmLoading },
  );
  const alerts = useApi(
    () => api.weather.alerts(selectedFarmId ?? undefined, opts),
    [selectedFarmId, place?.latitude, place?.longitude, place?.display_name],
    { enabled: !farmLoading },
  );

  const anyLoading = farmLoading || current.loading || forecast.loading || alerts.loading;

  const refresh = () => { current.reload(); forecast.reload(); alerts.reload(); };
  const lastUpdated = current.data?.fetched_at ? formatDateTime(current.data.fetched_at) : null;

  async function onSearch(e?: React.FormEvent) {
    e?.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    setSearching(true); setSearchErr(null);
    try {
      const res = await api.weather.geocode(q);
      setResults(res.results || []);
      if (!res.results?.length) setSearchErr("No places found. Try a city/town name.");
    } catch (err: any) {
      setSearchErr(err?.message || "Search failed");
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  function selectPlace(p: Place) {
    setPlace(p);
    setResults([]);
    setQuery(p.display_name);
  }
  function clearPlace() {
    setPlace(null);
    setQuery("");
    setResults([]);
    setSearchErr(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{L.title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{L.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {lastUpdated ? <span className="text-xs text-muted-foreground">{L.lastUpdated}: {lastUpdated}</span> : null}
          <Button variant="outline" size="sm" onClick={refresh} disabled={anyLoading} aria-label={L.refresh}>
            <RefreshCw className={cn(anyLoading && "animate-spin")} aria-hidden />
            {L.refresh}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <form onSubmit={onSearch} className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <label className="text-sm font-medium">Search place weather</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="pl-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search city / town (e.g. Coimbatore)" />
              </div>
              <p className="text-xs text-muted-foreground">Uses Open-Meteo geocoding. Select a result to load weather for that location (farm weather remains unchanged).</p>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={searching || query.trim().length < 2}>{searching ? "Searching..." : "Search"}</Button>
              {place && <Button type="button" variant="outline" onClick={clearPlace}><X className="size-4" />Use farm</Button>}
            </div>
          </form>
          {searchErr && <p className="mt-2 text-sm text-destructive">{searchErr}</p>}
          {results.length > 0 && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {results.map((r, i) => (
                <button key={`${r.latitude}-${r.longitude}-${i}`} type="button" onClick={() => selectPlace(r)} className="flex items-start gap-2 rounded-lg border border-border bg-background p-3 text-left hover:bg-muted/40">
                  <MapPin className="mt-0.5 size-4 text-primary" />
                  <div>
                    <div className="text-sm font-medium">{r.display_name}</div>
                    <div className="text-xs text-muted-foreground">{r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
          {place && (
            <div className="mt-3 rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
              Showing weather for <span className="font-medium">{place.display_name}</span> ({place.latitude.toFixed(4)}, {place.longitude.toFixed(4)}). This does not change saved farm coordinates.
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <AsyncSection loading={farmLoading || current.loading} error={current.error} data={current.data} onRetry={current.reload} label={L.loading}>
          {(data) => <CurrentCard weather={data} locationLabel={place?.display_name ?? selectedFarm?.name ?? undefined} />}
        </AsyncSection>
        <FarmLocationCard farm={selectedFarm} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <ForecastPanel forecast={forecast} />
        <AlertsPanel alerts={alerts} />
      </div>
    </div>
  );
}

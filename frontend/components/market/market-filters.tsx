"use client";

import type { MarketMeta } from "@/lib/types";
import { useLabels } from "@/lib/use-labels";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { marketLabels } from "./labels";

export interface MarketFilters {
  commodity: string;
  state: string;
  district: string;
  market: string;
  days: number;
}

export function MarketFiltersPanel({
  meta,
  values,
  onChange,
}: {
  meta: MarketMeta;
  values: MarketFilters;
  onChange: (patch: Partial<MarketFilters>) => void;
}) {
  const L = useLabels(marketLabels);

  const districts = values.state ? meta.districts[values.state] ?? [] : [];
  const markets = values.district ? meta.markets[values.district] ?? [] : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{L.filters}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="space-y-1.5">
            <Label htmlFor="market-commodity" required>
              {L.commodity}
            </Label>
            <Select
              id="market-commodity"
              required
              value={values.commodity}
              placeholder={L.selectCommodity}
              onChange={(event) => onChange({ commodity: event.target.value })}
              options={meta.commodities.map((item) => ({
                value: item,
                label: item,
              }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="market-state">{L.state}</Label>
            <Select
              id="market-state"
              value={values.state}
              placeholder={L.selectState}
              onChange={(event) => onChange({ state: event.target.value })}
              options={meta.states.map((item) => ({ value: item, label: item }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="market-district">{L.district}</Label>
            <Select
              id="market-district"
              value={values.district}
              disabled={!values.state || districts.length === 0}
              placeholder={
                !values.state ? `${L.selectDistrict} —` : L.selectDistrict
              }
              onChange={(event) => onChange({ district: event.target.value })}
              options={districts.map((item) => ({ value: item, label: item }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="market-market">{L.market}</Label>
            <Select
              id="market-market"
              value={values.market}
              disabled={!values.district || markets.length === 0}
              placeholder={!values.district ? `${L.selectMarket} —` : L.selectMarket}
              onChange={(event) => onChange({ market: event.target.value })}
              options={markets.map((item) => ({ value: item, label: item }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="market-days">{L.period}</Label>
            <Select
              id="market-days"
              value={String(values.days)}
              onChange={(event) => onChange({ days: Number(event.target.value) })}
              options={[
                { value: "7", label: L.days7 },
                { value: "30", label: L.days30 },
                { value: "90", label: L.days90 },
              ]}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

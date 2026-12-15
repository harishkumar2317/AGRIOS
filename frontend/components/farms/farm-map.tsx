"use client";

/**
 * Leaflet map for a farm's coordinates (OpenStreetMap tiles).
 * Vanilla Leaflet in an effect — no react-leaflet dependency.
 */
import * as React from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapPin } from "lucide-react";

export function FarmMap({
  latitude,
  longitude,
  label,
  hint,
  placeholder,
}: {
  latitude?: number | null;
  longitude?: number | null;
  label: string;
  hint?: string;
  placeholder?: string;
}) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const hasCoords =
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  React.useEffect(() => {
    if (!hasCoords) return;
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      scrollWheelZoom: false,
      zoomControl: true,
      attributionControl: true,
    }).setView([latitude as number, longitude as number], 13);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    // read design tokens at runtime (Leaflet writes SVG attributes, where
    // var(--…) does not resolve)
    const tokens = getComputedStyle(document.documentElement);
    const stroke = tokens.getPropertyValue("--chart-1").trim() || "#14532d";
    const fill = tokens.getPropertyValue("--chart-2").trim() || "#22c55e";

    const marker = L.circleMarker([latitude as number, longitude as number], {
      radius: 9,
      weight: 3,
      color: stroke,
      fillColor: fill,
      fillOpacity: 0.95,
    }).addTo(map);

    const popup = document.createElement("div");
    popup.className = "text-sm font-medium";
    popup.textContent = label;
    marker.bindPopup(popup);

    // Leaflet needs a size after mount (fonts/layout can shift it)
    map.invalidateSize();

    return () => {
      map.remove();
    };
  }, [hasCoords, latitude, longitude, label]);

  if (!hasCoords) {
    return (
      <div className="flex h-72 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-6 text-center">
        <MapPin className="size-5 text-muted-foreground" aria-hidden />
        <p className="text-sm font-medium">{placeholder}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-72 w-full overflow-hidden rounded-lg border border-border"
      role="img"
      aria-label={label}
    />
  );
}

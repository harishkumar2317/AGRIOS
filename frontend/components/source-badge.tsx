import * as React from "react";
import { Database, Radio, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/**
 * Honesty labels. AgriOS must never present demo/sample data as live data,
 * so these badges are used everywhere external data is shown.
 */
export function SourceBadge({
  isLive,
  source,
  isSample,
  className,
}: {
  isLive?: boolean;
  source?: string | null;
  isSample?: boolean;
  className?: string;
}) {
  if (isSample) {
    return (
      <Badge variant="warning" className={cn(className)} title={source ?? undefined}>
        <Database className="size-3" /> Sample data
      </Badge>
    );
  }
  if (isLive === false) {
    return (
      <Badge variant="outline" className={cn(className)} title={source ?? undefined}>
        <Database className="size-3" /> Cached
      </Badge>
    );
  }
  return (
    <Badge variant="success" className={cn(className)} title={source ?? undefined}>
      <Radio className="size-3" /> Live
    </Badge>
  );
}

export function DataOriginNote({
  source,
  updatedAt,
  isLive,
  isSample,
  className,
}: {
  source?: string | null;
  updatedAt?: string | null;
  isLive?: boolean;
  isSample?: boolean;
  className?: string;
}) {
  if (!source && !updatedAt) return null;
  return (
    <p
      className={cn(
        "flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground",
        className,
      )}
    >
      <SourceBadge isLive={isLive} source={source} isSample={isSample} />
      {source ? <span className="truncate">Source: {source}</span> : null}
      {updatedAt ? <span>· Updated {updatedAt}</span> : null}
    </p>
  );
}

/** Label for AI-produced content. */
export function AiChip({
  engine,
  className,
}: {
  engine?: string | null;
  className?: string;
}) {
  const isGemini = engine === "gemini";
  return (
    <Badge
      variant={isGemini ? "secondary" : "outline"}
      className={cn(className)}
      title={
        isGemini
          ? "Response generated with Google Gemini using verified farm data"
          : "Gemini API key not configured — reply composed from verified farm data by the local rules engine"
      }
    >
      <Sparkles className="size-3" />
      {isGemini ? "Gemini" : "Local rules engine"}
    </Badge>
  );
}

/** Label for a value that was estimated rather than measured. */
export function EstimateBadge({
  source,
  className,
}: {
  source?: string | null;
  className?: string;
}) {
  const normalized = (source ?? "").toLowerCase();
  if (normalized === "sensor") {
    return (
      <Badge variant="info" className={cn(className)}>
        Sensor
      </Badge>
    );
  }
  if (normalized === "manual") {
    return (
      <Badge variant="outline" className={cn(className)}>
        Manual entry
      </Badge>
    );
  }
  if (normalized === "estimated") {
    return (
      <Badge variant="warning" className={cn(className)}>
        Estimated
      </Badge>
    );
  }
  if (normalized === "unavailable") {
    return (
      <Badge variant="outline" className={cn(className)}>
        Not available
      </Badge>
    );
  }
  return null;
}

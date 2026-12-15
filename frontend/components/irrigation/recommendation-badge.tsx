"use client";

import { Droplets, CircleSlash, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Variant = "success" | "info" | "warning" | "outline";

export function recommendationVariant(value: string): Variant {
  if (value === "irrigate") return "success";
  if (value === "skip") return "info";
  if (value === "monitor") return "warning";
  return "outline";
}

const ICONS: Record<string, typeof Droplets> = {
  irrigate: Droplets,
  skip: CircleSlash,
  monitor: Eye,
};

/** Coloured badge for `irrigate` (green) / `skip` (blue) / `monitor` (amber). */
export function RecommendationBadge({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const Icon = ICONS[value];
  return (
    <Badge variant={recommendationVariant(value)} className={cn("capitalize", className)}>
      {Icon ? <Icon className="size-3" /> : null}
      {value}
    </Badge>
  );
}

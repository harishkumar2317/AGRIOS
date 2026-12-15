/**
 * Badge-variant helpers shared by the crops module and the farm detail page.
 * Values come straight from the API enums (health / status / growth stage).
 */
import type { BadgeProps } from "@/components/ui/badge";

type Variant = NonNullable<BadgeProps["variant"]>;

export function healthVariant(value: string): Variant {
  switch (value) {
    case "good":
      return "success";
    case "attention":
      return "warning";
    case "critical":
      return "danger";
    default:
      return "outline";
  }
}

export function cropStatusVariant(value: string): Variant {
  switch (value) {
    case "active":
      return "success";
    case "harvested":
      return "secondary";
    case "failed":
      return "danger";
    default:
      return "outline";
  }
}

export function stageVariant(value: string): Variant {
  switch (value) {
    case "flowering":
    case "fruiting":
      return "info";
    case "maturity":
    case "harvested":
      return "secondary";
    case "seedling":
      return "default";
    default:
      return "outline";
  }
}

export function taskPriorityVariant(value: string): Variant {
  switch (value) {
    case "urgent":
    case "high":
      return "danger";
    case "medium":
      return "warning";
    case "low":
      return "info";
    default:
      return "outline";
  }
}

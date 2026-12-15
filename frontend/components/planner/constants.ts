/** Shared planner vocabulary: task categories and priority ordering. */
export const CATEGORIES = [
  "irrigation",
  "inspection",
  "fertilizer",
  "disease",
  "harvest",
  "market",
  "finance",
  "general",
] as const;
export type TaskCategory = (typeof CATEGORIES)[number];

export const PRIORITIES = ["urgent", "high", "medium", "low"] as const;
export type TaskPriority = (typeof PRIORITIES)[number];

export const STATUSES = ["all", "pending", "completed", "skipped"] as const;
export type TaskStatusFilter = (typeof STATUSES)[number];

export const PRIORITY_BADGE: Record<
  string,
  "danger" | "warning" | "info" | "outline" | "secondary"
> = {
  urgent: "danger",
  high: "warning",
  medium: "info",
  low: "outline",
};

export const STATUS_BADGE: Record<string, "success" | "info" | "outline"> = {
  completed: "success",
  pending: "info",
  skipped: "outline",
};

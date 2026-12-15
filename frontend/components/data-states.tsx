"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Loader2,
  RefreshCw,
  ServerOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Full-height loading spinner block. */
export function LoadingState({
  label = "Loading…",
  className,
  rows,
}: {
  label?: string;
  className?: string;
  /** When set, render skeleton rows instead of a spinner (better for tables/cards). */
  rows?: number;
}) {
  if (rows && rows > 0) {
    return (
      <div className={cn("space-y-2 p-1", className)} aria-busy aria-live="polite">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-md" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    );
  }
  return (
    <div
      className={cn("flex flex-col items-center justify-center gap-3 py-14 text-center", className)}
      aria-busy
      aria-live="polite"
    >
      <Loader2 className="size-6 animate-spin text-primary" />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  );
}

/** Error state with a retry action. Distinguishes "API unreachable" from other errors. */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error?: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  const offline = Boolean(error && /cannot reach|timed out/i.test(error));
  const Icon = offline ? ServerOff : AlertTriangle;
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/25 bg-destructive/5 px-6 py-10 text-center",
        className,
      )}
      role="alert"
    >
      <Icon className="size-6 text-destructive" />
      <p className="max-w-md text-sm font-medium text-foreground">
        {offline ? "Backend unavailable" : "Could not load this data"}
      </p>
      {error ? (
        <p className="max-w-md break-words text-xs text-muted-foreground">{error}</p>
      ) : null}
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw /> Retry
        </Button>
      ) : null}
    </div>
  );
}

/** Empty state with optional call to action. */
export function EmptyState({
  title = "Nothing here yet",
  description = "Add your first record to get started.",
  icon,
  action,
  className,
}: {
  title?: string;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/30 px-6 py-12 text-center",
        className,
      )}
    >
      <span className="text-muted-foreground">{icon ?? <Inbox className="size-6" />}</span>
      <p className="text-sm font-medium">{title}</p>
      {description ? (
        <p className="max-w-sm text-xs text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/**
 * Renders the correct state for an async list: loading / error / empty / content.
 * Used across every module so behaviour is identical everywhere.
 */
export function AsyncSection<T>({
  loading,
  error,
  data,
  onRetry,
  isEmpty,
  empty,
  loadingRows,
  children,
  label,
}: {
  loading: boolean;
  error?: string | null;
  data: T | null;
  onRetry?: () => void;
  isEmpty?: (data: T) => boolean;
  empty?: React.ReactNode;
  loadingRows?: number;
  children: (data: T) => React.ReactNode;
  label?: string;
}) {
  if (loading && data === null) return <LoadingState rows={loadingRows} label={label} />;
  if (error && data === null) return <ErrorState error={error} onRetry={onRetry} />;
  if (data === null) return <>{empty ?? <EmptyState />}</>;
  if (isEmpty?.(data)) return <>{empty ?? <EmptyState />}</>;
  if (error) {
    // stale data + new error: show content but surface the problem
    return (
      <div className="space-y-3">
        <ErrorState error={error} onRetry={onRetry} />
        {children(data)}
      </div>
    );
  }
  return <>{children(data)}</>;
}

export function InlineError({ message }: { message: string }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-destructive" role="alert">
      <AlertTriangle className="size-3.5" /> {message}
    </p>
  );
}

export function SuccessNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-xs text-success">
      <CheckCircle2 className="size-3.5" /> {children}
    </p>
  );
}

/** Cross-route navigation button (keeps App Router prefetching). */
export function LinkButton({
  href,
  children,
  variant = "default",
  size = "default",
  className,
}: {
  href: string;
  children: React.ReactNode;
  variant?: "default" | "outline" | "ghost" | "secondary";
  size?: "default" | "sm" | "lg";
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 text-sm font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
        variant === "default" && "bg-primary text-primary-foreground hover:bg-primary/90",
        variant === "outline" &&
          "border border-border bg-card text-foreground hover:bg-accent",
        variant === "ghost" && "text-foreground hover:bg-accent",
        variant === "secondary" && "bg-secondary text-secondary-foreground hover:bg-secondary/85",
        size === "sm" && "h-8 px-3 text-xs",
        size === "lg" && "h-11 px-6",
        className,
      )}
    >
      {children}
    </Link>
  );
}

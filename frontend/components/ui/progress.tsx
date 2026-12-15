import { cn } from "@/lib/utils";

export function Progress({
  value = 0,
  className,
  barClassName,
  label,
}: {
  value?: number;
  className?: string;
  barClassName?: string;
  label?: string;
}) {
  const safe = Math.max(0, Math.min(100, Number.isNaN(value) ? 0 : value));
  return (
    <div className="w-full">
      {label ? (
        <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>{label}</span>
          <span className="font-medium tabular-nums">{Math.round(safe)}%</span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={Math.round(safe)}
        aria-valuemin={0}
        aria-valuemax={100}
        className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
      >
        <div
          className={cn(
            "h-full rounded-full bg-secondary transition-all duration-500",
            barClassName,
          )}
          style={{ width: `${safe}%` }}
        />
      </div>
    </div>
  );
}

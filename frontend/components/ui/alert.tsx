import * as React from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const variants = {
  info: { icon: Info, className: "border-info/30 bg-info/8 text-info" },
  success: { icon: CheckCircle2, className: "border-success/30 bg-success/8 text-success" },
  warning: {
    icon: TriangleAlert,
    className: "border-warning/30 bg-warning/8 text-warning",
  },
  destructive: {
    icon: AlertCircle,
    className: "border-destructive/30 bg-destructive/8 text-destructive",
  },
} as const;

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: keyof typeof variants;
}

export function Alert({ variant = "info", className, children, ...props }: AlertProps) {
  const config = variants[variant];
  const Icon = config.icon;
  return (
    <div
      role="alert"
      className={cn(
        "relative w-full rounded-lg border px-4 py-3 text-sm [&>svg]:absolute [&>svg]:left-3 [&>svg]:top-3 [&>svg]:size-4 [&>svg+div]:pl-6",
        config.className,
        className,
      )}
      {...props}
    >
      <Icon />
      <div className="text-[13px] leading-relaxed">{children}</div>
    </div>
  );
}

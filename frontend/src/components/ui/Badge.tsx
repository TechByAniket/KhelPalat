import { type HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.04em]",
  {
    variants: {
      variant: {
        live: "border-kp-emerald/30 bg-kp-emerald-bg text-kp-emerald",
        sold: "border-kp-emerald/30 bg-kp-emerald-bg text-kp-emerald",
        unsold: "border-kp-red/30 bg-kp-red-bg text-kp-red",
        upcoming: "border-kp-border-strong bg-kp-surface-muted text-kp-text-secondary",
        active: "border-kp-amber/30 bg-kp-amber-bg text-kp-amber",
        paused: "border-kp-amber/30 bg-kp-amber-bg text-kp-amber",
        completed: "border-kp-border-strong bg-kp-surface-muted text-kp-text",
        pending: "border-kp-amber/30 bg-kp-amber-bg text-kp-amber",
        rejected: "border-kp-red/30 bg-kp-red-bg text-kp-red",
        neutral: "border-kp-border bg-kp-surface-muted text-kp-text-secondary",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

export function Badge({ className, variant, dot = false, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props}>
      {dot && (
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            variant === "live" || variant === "sold"
              ? "bg-kp-emerald"
              : variant === "unsold" || variant === "rejected"
              ? "bg-kp-red"
              : variant === "active" || variant === "paused" || variant === "pending"
              ? "bg-kp-amber"
              : "bg-kp-text-muted"
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}

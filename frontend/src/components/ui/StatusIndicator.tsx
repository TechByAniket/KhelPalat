import { cn } from "@/lib/utils";
import type { ConnectionStatus } from "@/types";

interface StatusIndicatorProps {
  status: ConnectionStatus;
  className?: string;
}

const statusConfig: Record<
  ConnectionStatus,
  { label: string; dotClass: string; textClass: string; pillClass: string }
> = {
  LIVE: {
    label: "Live",
    dotClass: "bg-kp-emerald",
    textClass: "text-kp-emerald",
    pillClass: "border-kp-emerald/25 bg-kp-emerald-bg",
  },
  CONNECTING: {
    label: "Connecting",
    dotClass: "bg-kp-amber animate-pulse",
    textClass: "text-kp-amber",
    pillClass: "border-kp-amber/25 bg-kp-amber-bg",
  },
  RECONNECTING: {
    label: "Reconnecting",
    dotClass: "bg-kp-amber animate-pulse",
    textClass: "text-kp-amber",
    pillClass: "border-kp-amber/25 bg-kp-amber-bg",
  },
  OFFLINE: {
    label: "Offline",
    dotClass: "bg-kp-red",
    textClass: "text-kp-red",
    pillClass: "border-kp-red/25 bg-kp-red-bg",
  },
};

export function StatusIndicator({ status, className }: StatusIndicatorProps) {
  const cfg = statusConfig[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.05em]",
        cfg.pillClass,
        cfg.textClass,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", cfg.dotClass)} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

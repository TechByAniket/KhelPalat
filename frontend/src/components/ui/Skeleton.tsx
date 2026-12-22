import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg bg-kp-surface-elevated/80",
        className
      )}
      aria-hidden="true"
    />
  );
}

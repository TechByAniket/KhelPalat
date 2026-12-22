import { cn } from "@/lib/utils";

interface BrandLogoProps {
  collapsed?: boolean;
  className?: string;
}

export function BrandLogo({ collapsed = false, className }: BrandLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-kp-border-strong bg-kp-surface-elevated shadow-kp-card">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-kp-text"
        >
          <path
            d="M5 19L12 5L19 19"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="15" r="2.2" fill="currentColor" />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-bold tracking-tight text-kp-text">
            KhelPalat
          </span>
          <span className="text-[10px] font-medium uppercase tracking-[0.12em] text-kp-text-muted">
            Auction Suite
          </span>
        </div>
      )}
    </div>
  );
}

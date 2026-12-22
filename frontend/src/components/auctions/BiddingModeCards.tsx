import { Check, Gavel, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BiddingMode } from "@/types";

interface BiddingModeCardsProps {
  value: BiddingMode;
  onChange: (mode: BiddingMode) => void;
  disabled?: boolean;
}

const options: Array<{
  mode: BiddingMode;
  badge: string;
  title: string;
  bullets: string[];
  icon: typeof Smartphone;
}> = [
  {
    mode: "TEAM_OWNER",
    badge: "Option A",
    title: "Team Owner Bidding",
    bullets: [
      "Team owners log in from their own devices",
      "Team owners place bids directly in real time",
      "Instant mobile-first bidding controls",
    ],
    icon: Smartphone,
  },
  {
    mode: "AUCTIONEER",
    badge: "Option B",
    title: "Auctioneer-Controlled Bidding",
    bullets: [
      "Team owners raise hands or signal in person",
      "Auctioneer selects the bidding team",
      "Auctioneer places bids on the team's behalf",
    ],
    icon: Gavel,
  },
];

export function BiddingModeCards({
  value,
  onChange,
  disabled = false,
}: BiddingModeCardsProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-kp-text-secondary">
          Bidding Mode Selection
        </span>
        <span className="text-[11px] text-kp-text-muted">
          Both modes enforce identical purse, increment, and concurrency rules.
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((opt) => {
          const selected = value === opt.mode;
          const Icon = opt.icon;
          return (
            <button
              key={opt.mode}
              type="button"
              disabled={disabled}
              onClick={() => onChange(opt.mode)}
              className={cn(
                "relative flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-60",
                selected
                  ? "border-kp-emerald/60 bg-kp-emerald-bg/50 shadow-kp-card"
                  : "border-kp-border-strong bg-kp-surface-muted hover:border-kp-border-hover hover:bg-kp-surface-hover"
              )}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-kp-border-strong bg-kp-surface-elevated px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-kp-text-secondary">
                  <Icon className="h-3 w-3" />
                  {opt.badge}
                </span>
                {selected && (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-kp-emerald-strong text-kp-bg">
                    <Check className="h-3 w-3" />
                  </span>
                )}
              </div>

              <div className="mt-3 text-[14px] font-semibold text-kp-text">
                {opt.title}
              </div>

              <ul className="mt-2 space-y-1 text-xs text-kp-text-secondary">
                {opt.bullets.map((line) => (
                  <li key={line} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-kp-text-muted" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
    </div>
  );
}

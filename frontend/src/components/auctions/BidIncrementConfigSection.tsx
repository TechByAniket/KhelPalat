import { Layers, SlidersHorizontal } from "lucide-react";
import { CurrencyAmount, GoldenCoinIcon } from "@/components/ui/CurrencyAmount";
import { Input } from "@/components/ui/Input";
import { DEFAULT_BID_SLABS, DEFAULT_SLAB_MAX_BID_AMOUNT } from "@/lib/bidSlabs";
import { cn } from "@/lib/utils";

interface BidIncrementConfigSectionProps {
  useBidSlabs: boolean;
  onToggleSlabs: (useSlabs: boolean) => void;
  bidIncrementProps: React.InputHTMLAttributes<HTMLInputElement>;
  maxBidProps?: React.InputHTMLAttributes<HTMLInputElement>;
  maxBidValue?: number | null;
  bidIncrementError?: string;
  maxBidError?: string;
  disabled?: boolean;
}

export function BidIncrementConfigSection({
  useBidSlabs,
  onToggleSlabs,
  bidIncrementProps,
  maxBidProps,
  maxBidValue,
  bidIncrementError,
  maxBidError,
  disabled = false,
}: BidIncrementConfigSectionProps) {
  return (
    <div className="space-y-3 rounded-xl border border-kp-border bg-kp-surface-muted p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-kp-text">
            Bid Increment Structure
          </p>
          <p className="text-[11px] text-kp-text-muted">
            Choose fixed steps or automatic IPL-style tiered increment slabs.
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          disabled={disabled}
          onClick={() => onToggleSlabs(false)}
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all",
            !useBidSlabs
              ? "border-kp-emerald/50 bg-kp-emerald-bg/35"
              : "border-kp-border bg-kp-surface hover:border-kp-border-hover",
            disabled && "opacity-60 cursor-not-allowed"
          )}
        >
          <SlidersHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-kp-text-secondary" />
          <div>
            <div className="text-xs font-semibold text-kp-text">
              Fixed Increment
            </div>
            <div className="text-[11px] text-kp-text-muted">
              Same increment on every bid across the auction
            </div>
          </div>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => onToggleSlabs(true)}
          className={cn(
            "flex items-start gap-2.5 rounded-xl border p-3 text-left transition-all",
            useBidSlabs
              ? "border-kp-emerald/50 bg-kp-emerald-bg/35"
              : "border-kp-border bg-kp-surface hover:border-kp-border-hover",
            disabled && "opacity-60 cursor-not-allowed"
          )}
        >
          <Layers className="mt-0.5 h-4 w-4 shrink-0 text-kp-emerald" />
          <div>
            <div className="text-xs font-semibold text-kp-text">
              Slab-Based Increments (Default Slabs)
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px] text-kp-text-muted">
              <CurrencyAmount amount={100_000} compact />
              <span>/</span>
              <CurrencyAmount amount={200_000} compact />
              <span>/</span>
              <CurrencyAmount amount={500_000} compact />
              <span>tiers · Max</span>
              <CurrencyAmount
                amount={maxBidValue || DEFAULT_SLAB_MAX_BID_AMOUNT}
                compact
              />
            </div>
          </div>
        </button>
      </div>

      {!useBidSlabs ? (
        <div className="max-w-xs">
          <Input
            label="Fixed bid increment"
            type="number"
            leftIcon={<GoldenCoinIcon className="h-3.5 w-3.5" />}
            disabled={disabled}
            error={bidIncrementError}
            {...bidIncrementProps}
          />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="overflow-hidden rounded-lg border border-kp-border bg-kp-surface">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-kp-border text-[10px] uppercase tracking-[0.06em] text-kp-text-muted">
                  <th className="px-3 py-2 text-left font-medium">
                    Current Bid Amount
                  </th>
                  <th className="px-3 py-2 text-right font-medium">
                    Bid Increment
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-kp-border">
                {DEFAULT_BID_SLABS.map((slab) => (
                  <tr key={slab.rangeText}>
                    <td className="px-3 py-2 font-medium text-kp-text">
                      <span className="inline-flex items-center gap-1">
                        <GoldenCoinIcon />
                        <span>{slab.rangeText}</span>
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-kp-emerald tabular-nums">
                      <span className="inline-flex items-center justify-end gap-1">
                        <span>+</span>
                        <GoldenCoinIcon />
                        <span>{slab.incrementLabel}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {maxBidProps ? (
            <div className="max-w-xs">
              <Input
                label="Maximum bid cap"
                type="number"
                leftIcon={<GoldenCoinIcon className="h-3.5 w-3.5" />}
                disabled={disabled}
                hint={`Default ${DEFAULT_SLAB_MAX_BID_AMOUNT.toLocaleString("en-IN")} (${Math.round((Number(maxBidValue) || DEFAULT_SLAB_MAX_BID_AMOUNT) / 100000)} L)`}
                error={maxBidError}
                {...maxBidProps}
              />
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-medium text-kp-text-secondary">
              <span>Maximum Bid Cap:</span>
              <span className="inline-flex items-center gap-1 font-bold text-kp-text tabular-nums">
                <CurrencyAmount amount={8500000} />
                <span>(85 L)</span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

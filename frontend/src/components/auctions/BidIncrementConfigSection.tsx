import { Layers, SlidersHorizontal } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { DEFAULT_BID_SLABS, DEFAULT_SLAB_MAX_BID_AMOUNT } from "@/lib/bidSlabs";
import { cn, formatCompactCurrency } from "@/lib/utils";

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
            <div className="text-[11px] text-kp-text-muted">
              ₹1L / ₹2L / ₹5L tiers · Max {formatCompactCurrency(maxBidValue || DEFAULT_SLAB_MAX_BID_AMOUNT)}
            </div>
          </div>
        </button>
      </div>

      {!useBidSlabs ? (
        <div className="max-w-xs">
          <Input
            label="Fixed bid increment (₹)"
            type="number"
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
                  <tr key={slab.range}>
                    <td className="px-3 py-2 font-medium text-kp-text">
                      {slab.range}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-kp-emerald tabular-nums">
                      +{slab.increment}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {maxBidProps ? (
            <div className="max-w-xs">
              <Input
                label="Maximum bid cap (₹)"
                type="number"
                disabled={disabled}
                hint={`Default ₹85,00,000 (${formatCompactCurrency(Number(maxBidValue) || DEFAULT_SLAB_MAX_BID_AMOUNT)})`}
                error={maxBidError}
                {...maxBidProps}
              />
            </div>
          ) : (
            <div className="text-xs font-medium text-kp-text-secondary">
              Maximum Bid Cap:{" "}
              <span className="font-bold text-kp-text tabular-nums">
                ₹85,00,000 (₹85 L)
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useId } from "react";
import { cn, formatCompactCurrencyValue, formatCurrencyValue } from "@/lib/utils";

interface GoldenCoinIconProps {
  className?: string;
}

/**
 * Reusable glossy golden coin icon sized proportionally (`0.88em`) to surrounding text
 * so it seamlessly replaces currency symbols across badges, tables, and hero displays.
 */
export function GoldenCoinIcon({ className }: GoldenCoinIconProps) {
  const uid = useId().replace(/:/g, "");
  const faceId = `kpCoinFace-${uid}`;
  const rimId = `kpCoinRim-${uid}`;

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn(
        "inline-block h-[0.88em] w-[0.88em] shrink-0 align-middle drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]",
        className
      )}
    >
      <defs>
        <radialGradient id={faceId} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </radialGradient>
        <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="55%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="10.5" fill={`url(#${faceId})`} stroke={`url(#${rimId})`} strokeWidth="1.5" />
      <circle
        cx="12"
        cy="12"
        r="7.4"
        stroke="#FEF3C7"
        strokeOpacity="0.65"
        strokeWidth="1.1"
      />
      <ellipse
        cx="9.2"
        cy="8.2"
        rx="2.6"
        ry="1.25"
        transform="rotate(-32 9.2 8.2)"
        fill="#FFFBEB"
        fillOpacity="0.72"
      />
      <path
        d="M12 8.25L13.15 10.85L15.75 12L13.15 13.15L12 15.75L10.85 13.15L8.25 12L10.85 10.85L12 8.25Z"
        fill="#FFFBEB"
        fillOpacity="0.88"
      />
    </svg>
  );
}

interface CurrencyAmountProps {
  amount: number | null | undefined;
  compact?: boolean;
  prefix?: string;
  className?: string;
  coinClassName?: string;
}

export function CurrencyAmount({
  amount,
  compact = false,
  prefix,
  className,
  coinClassName,
}: CurrencyAmountProps) {
  const formatted = compact
    ? formatCompactCurrencyValue(amount)
    : formatCurrencyValue(amount);

  return (
    <span className={cn("inline-flex items-center gap-[0.22em] tabular-nums", className)}>
      {prefix ? <span>{prefix}</span> : null}
      <GoldenCoinIcon className={coinClassName} />
      <span>{formatted}</span>
    </span>
  );
}

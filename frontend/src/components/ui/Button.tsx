import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold transition-all duration-150 ease-kp active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kp-border-hover focus-visible:ring-offset-2 focus-visible:ring-offset-kp-bg disabled:pointer-events-none disabled:opacity-45",
  {
    variants: {
      variant: {
        primary:
          "bg-kp-primary text-kp-primary-fg hover:bg-kp-primary-hover shadow-kp-card",
        secondary:
          "bg-kp-surface-elevated text-kp-text border border-kp-border-strong hover:bg-kp-surface-hover hover:border-kp-border-hover",
        outline:
          "border border-kp-border-strong bg-transparent text-kp-text hover:bg-kp-surface-hover hover:border-kp-border-hover",
        ghost:
          "bg-transparent text-kp-text-secondary hover:bg-kp-surface-hover hover:text-kp-text",
        destructive:
          "bg-kp-red-strong text-white hover:opacity-90 shadow-kp-card",
        success:
          "bg-kp-emerald-strong text-kp-bg hover:opacity-90 shadow-kp-card",
      },
      size: {
        sm: "h-8 rounded-md px-3 text-xs",
        md: "h-9 rounded-lg px-4 text-[13px]",
        lg: "h-10 rounded-lg px-5 text-sm",
        auction: "h-12 md:h-14 rounded-xl px-6 text-base tracking-tight",
        icon: "h-9 w-9 rounded-lg",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";

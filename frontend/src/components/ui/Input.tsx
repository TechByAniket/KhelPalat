import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, hint, leftIcon, rightElement, id, ...props }, ref) => {
    const inputId = id || props.name;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium text-kp-text-secondary"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="pointer-events-none absolute left-3 text-kp-text-muted">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={cn(
              "h-10 w-full rounded-lg border bg-kp-surface-muted px-3 text-[13px] text-kp-text placeholder:text-kp-text-muted transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-kp-border-hover",
              leftIcon ? "pl-9" : "",
              rightElement ? "pr-10" : "",
              error
                ? "border-kp-red-strong focus:ring-kp-red-bg"
                : "border-kp-border hover:border-kp-border-strong focus:border-kp-border-hover",
              className
            )}
            {...props}
          />
          {rightElement && (
            <div className="absolute right-2.5 flex items-center">{rightElement}</div>
          )}
        </div>
        {error && <p className="text-xs text-kp-red">{error}</p>}
        {!error && hint && <p className="text-[11px] text-kp-text-muted">{hint}</p>}
      </div>
    );
  }
);

Input.displayName = "Input";

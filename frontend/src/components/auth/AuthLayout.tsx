import type { ReactNode } from "react";
import { Moon, Sun } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useTheme } from "@/context/ThemeContext";

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-kp-bg px-4 py-10 text-kp-text">
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <Button
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </Button>
      </div>

      <div className="mx-auto w-full max-w-[420px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo />
          <h1 className="mt-6 text-2xl font-bold tracking-tight text-kp-text">
            {title}
          </h1>
          <p className="mt-1.5 text-[13px] text-kp-text-secondary">{subtitle}</p>
        </div>

        <Card variant="elevated" padding="lg">
          {children}
        </Card>

        {footer && (
          <div className="text-center text-[13px] text-kp-text-secondary">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

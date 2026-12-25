import { useState, type ReactNode } from "react";
import {
  BarChart3,
  Gavel,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Sun,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/context/AuthContext";
import { useLeague } from "@/context/LeagueContext";
import { useTheme } from "@/context/ThemeContext";
import { cn, getInitials } from "@/lib/utils";
import type { UserRole } from "@/types";

interface NavItem {
  label: string;
  to: string;
  icon: ReactNode;
  roles?: UserRole[];
}

const navItems: NavItem[] = [
  {
    label: "Overview",
    to: "/dashboard",
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: "Leagues",
    to: "/leagues",
    icon: <Trophy className="h-4 w-4" />,
    roles: ["ADMIN", "AUCTIONEER", "TEAM_OWNER", "VIEWER"],
  },
  {
    label: "Players",
    to: "/players",
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: "Teams",
    to: "/teams",
    icon: <Shield className="h-4 w-4" />,
  },
  {
    label: "Auctions",
    to: "/auctions",
    icon: <Gavel className="h-4 w-4" />,
  },
  {
    label: "Reports",
    to: "/reports",
    icon: <BarChart3 className="h-4 w-4" />,
  },
];

interface AppShellProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}

export function AppShell({
  title,
  subtitle,
  actions,
  wide = false,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { leagues, activeLeagueId, setActiveLeagueId } = useLeague();

  const visibleNav = navItems.filter(
    (item) => !item.roles || !user || item.roles.includes(user.role)
  );

  const renderNavLinks = (isCollapsed: boolean) => (
    <nav className="flex-1 space-y-1 px-2.5 py-4" aria-label="Main navigation">
      {visibleNav.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={() => setMobileOpen(false)}
          className={({ isActive }) =>
            cn(
              "flex h-9 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors duration-150",
              isActive
                ? "bg-kp-surface-elevated text-kp-text border border-kp-border-strong"
                : "text-kp-text-secondary hover:bg-kp-surface-hover hover:text-kp-text",
              isCollapsed && "justify-center px-0"
            )
          }
          title={isCollapsed ? item.label : undefined}
        >
          <span className="shrink-0">{item.icon}</span>
          {!isCollapsed && <span className="truncate">{item.label}</span>}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-kp-workspace text-kp-text">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex lg:flex-col lg:sticky lg:top-0 lg:h-screen lg:shrink-0 border-r border-kp-border bg-kp-bg transition-[width] duration-200 ease-kp",
          collapsed ? "w-[72px]" : "w-[240px]"
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-kp-border px-4">
          <BrandLogo collapsed={collapsed} />
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-lg text-kp-text-muted hover:bg-kp-surface-hover hover:text-kp-text transition-colors"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        {renderNavLinks(collapsed)}

        {!collapsed && leagues.length > 0 && (
          <div className="border-t border-kp-border px-3 py-3">
            <label
              htmlFor="sidebar-league-select"
              className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-kp-text-muted"
            >
              Active League
            </label>
            <select
              id="sidebar-league-select"
              value={activeLeagueId ?? ""}
              onChange={(e) => setActiveLeagueId(e.target.value || null)}
              className="h-9 w-full rounded-lg border border-kp-border-strong bg-kp-surface px-2.5 text-xs font-medium text-kp-text focus:outline-none focus:ring-2 focus:ring-kp-border-hover"
            >
              {leagues.map((league) => (
                <option key={league.id} value={league.id}>
                  {league.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="border-t border-kp-border p-3">
          <div
            className={cn(
              "flex items-center gap-2.5 rounded-lg bg-kp-surface p-2",
              collapsed && "justify-center"
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-kp-border-strong bg-kp-surface-elevated text-xs font-semibold text-kp-text">
              {getInitials(user?.name || "Guest User")}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-kp-text">
                  {user?.name || "Guest Session"}
                </p>
                <p className="truncate text-[11px] text-kp-text-muted">
                  {user?.role || "PREVIEW"}
                </p>
              </div>
            )}
            {!collapsed && user && (
              <button
                type="button"
                onClick={logout}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-kp-text-muted hover:bg-kp-surface-hover hover:text-kp-red transition-colors"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex w-[248px] flex-col border-r border-kp-border bg-kp-bg">
            <div className="flex h-16 items-center justify-between border-b border-kp-border px-4">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-kp-text-muted hover:bg-kp-surface-hover hover:text-kp-text"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavLinks(false)}

            {leagues.length > 0 && (
              <div className="border-t border-kp-border px-3 py-3">
                <label
                  htmlFor="mobile-sidebar-league-select"
                  className="mb-1.5 block text-[10px] font-semibold uppercase tracking-[0.08em] text-kp-text-muted"
                >
                  Active League
                </label>
                <select
                  id="mobile-sidebar-league-select"
                  value={activeLeagueId ?? ""}
                  onChange={(e) => setActiveLeagueId(e.target.value || null)}
                  className="h-9 w-full rounded-lg border border-kp-border-strong bg-kp-surface px-2.5 text-xs font-medium text-kp-text focus:outline-none focus:ring-2 focus:ring-kp-border-hover"
                >
                  {leagues.map((league) => (
                    <option key={league.id} value={league.id}>
                      {league.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="border-t border-kp-border p-3">
              <div className="flex items-center gap-2.5 rounded-lg bg-kp-surface p-2">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-kp-border-strong bg-kp-surface-elevated text-xs font-semibold text-kp-text">
                  {getInitials(user?.name || "Guest User")}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-kp-text">
                    {user?.name || "Guest Session"}
                  </p>
                  <p className="truncate text-[11px] text-kp-text-muted">
                    {user?.role || "PREVIEW"}
                  </p>
                </div>
              </div>
              {user && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    logout();
                  }}
                  className="mt-2.5 flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-kp-border-strong bg-kp-surface text-xs font-semibold text-kp-red transition-colors hover:bg-kp-red-bg"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="kp-glass-strong sticky top-0 z-30 flex h-16 items-center justify-between border-b px-4 md:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-kp-border bg-kp-surface text-kp-text lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[16px] font-semibold tracking-tight text-kp-text md:text-[18px]">
                {title}
              </h1>
              {subtitle && (
                <p className="hidden truncate text-xs text-kp-text-secondary sm:block">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {actions}
            <Button
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
            {user && (
              <Button
                variant="outline"
                size="icon"
                className="lg:hidden"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4 text-kp-red" />
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 lg:p-8">
          <div className={cn("mx-auto w-full space-y-6", !wide && "max-w-[1280px]")}>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

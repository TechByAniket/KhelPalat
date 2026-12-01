import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Trophy,
  LayoutDashboard,
  Users,
  Shield,
  Gavel,
  BarChart3,
  Menu,
  X,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  UserCircle,
  ShieldAlert,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ConnectionState } from '@/lib/socket';
import { useAuth } from '@/context/AuthContext';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DEFAULT_NAV: NavItem[] = [
  { label: 'Overview', to: '/', icon: LayoutDashboard },
  { label: 'Leagues', to: '/leagues', icon: Trophy },
  { label: 'Live Auction', to: '/auction', icon: Gavel },
  { label: 'Teams', to: '/teams', icon: Shield },
  { label: 'Players', to: '/players', icon: Users },
  { label: 'Analytics', to: '/analytics', icon: BarChart3 },
];

export function ConnectionBadge({ status }: { status: ConnectionState }) {
  if (status === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-700">
        <Wifi className="h-3.5 w-3.5" />
        Live Sync
      </span>
    );
  }
  if (status === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-700">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        Reconnecting
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600">
      <WifiOff className="h-3.5 w-3.5" />
      Offline
    </span>
  );
}

export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5">
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-orange to-amber-500 text-white shadow-sm">
        <Gavel className="h-5 w-5" />
      </div>
      <div className="leading-tight">
        <span
          className={cn(
            'font-display text-lg font-extrabold tracking-tight',
            dark ? 'text-white' : 'text-slate-900'
          )}
        >
          Khel<span className="text-brand-orange">Palat</span>
        </span>
        <p
          className={cn(
            'text-[10px] font-medium uppercase tracking-wider',
            dark ? 'text-slate-400' : 'text-slate-500'
          )}
        >
          Cricket Auction OS
        </p>
      </div>
    </Link>
  );
}

interface AppShellProps {
  children: React.ReactNode;
  connectionStatus?: ConnectionState;
  navItems?: NavItem[];
  headerRight?: React.ReactNode;
}

export function AppShell({
  children,
  connectionStatus = 'connected',
  navItems = DEFAULT_NAV,
  headerRight,
}: AppShellProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const computedNav =
    user?.platformRole === 'SUPER_ADMIN'
      ? [...navItems, { label: 'Super Admin', to: '/admin', icon: ShieldAlert }]
      : navItems;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-brand-navy text-slate-100 border-r border-slate-800">
        <div className="flex h-16 items-center px-5 border-b border-slate-800/80">
          <BrandLogo dark />
        </div>
        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {computedNav.map((item) => {
            const active =
              item.to === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(item.to);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'bg-brand-orange text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400">
          KhelPalat Broadcast Engine v1.0
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col lg:pl-64 pb-16 lg:pb-0 min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Toggle Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="lg:hidden">
              <BrandLogo />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ConnectionBadge status={connectionStatus} />
            {headerRight}
            {user ? (
              <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                <Link
                  to="/profile"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  <UserCircle className="h-4 w-4 text-brand-orange" />
                  <span className="hidden sm:inline max-w-[120px] truncate">{user.name}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Sign out"
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-red-600"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="rounded-lg bg-brand-orange px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-orange-hover"
              >
                Sign In
              </Link>
            )}
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-b border-slate-200 bg-brand-navy px-4 py-3 space-y-1">
            {computedNav.map((item) => {
              const Icon = item.icon;
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium',
                    active
                      ? 'bg-brand-orange text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white flex justify-around items-center h-16 px-1">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active =
            item.to === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={cn(
                'flex flex-col items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium min-w-[56px]',
                active ? 'text-brand-orange' : 'text-slate-500'
              )}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[64px]">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  Gavel,
  Trophy,
  Shield,
  Users,
  Timer,
  BarChart3,
  Smartphone,
  Tv,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { BrandLogo } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';

interface HealthResponse {
  success: boolean;
  service: string;
  timestamp: string;
  database: string;
}

const FEATURES = [
  {
    icon: Timer,
    title: 'Server-Authoritative Countdown',
    desc: 'Anti-sniping timer extensions, pause/resume, and instant state recovery on refresh or reconnect.',
  },
  {
    icon: Shield,
    title: 'Purse Protection & Atomic Bids',
    desc: 'Database row-locking prevents double bids, negative purses, or violating minimum squad reserves.',
  },
  {
    icon: Smartphone,
    title: 'One-Handed Mobile Bidding',
    desc: 'Team owners bid from their phones with dynamically computed increment buttons and live outbid alerts.',
  },
  {
    icon: Gavel,
    title: 'Single-Screen Auctioneer Console',
    desc: 'Load lots, extend timers, pass/unsold players, reorder queues, and issue audited overrides.',
  },
  {
    icon: Tv,
    title: 'Public Projector Broadcast Mode',
    desc: 'Full-screen dark broadcast stage built for venue TVs and projectors without exposing private controls.',
  },
  {
    icon: BarChart3,
    title: 'Live Leaderboards & Exports',
    desc: '13 real-time metrics, role composition charts, and multi-sheet Excel/CSV squad exports.',
  },
];

export function LandingPage() {
  const { data: health } = useQuery({
    queryKey: ['api-health'],
    queryFn: () => apiRequest<HealthResponse>('/health'),
    retry: false,
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <BrandLogo />
          <div className="flex items-center gap-3">
            <Badge variant={health?.success ? 'emerald' : 'amber'}>
              <span className="h-2 w-2 rounded-full bg-current" />
              {health?.success ? `API Online (${health.database})` : 'API Standby'}
            </Badge>
            <Link to="/leagues">
              <Button size="sm" variant="outline">
                Explore Leagues
              </Button>
            </Link>
            <Link to="/login">
              <Button size="sm">Sign In</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="bg-brand-navy text-white relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.18),transparent_48%)] pointer-events-none" />
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-24 grid lg:grid-cols-12 gap-10 items-center relative">
          <div className="lg:col-span-7 space-y-6">
            <Badge variant="orange" className="bg-orange-500/20 text-orange-300 border border-orange-500/30">
              Built for Turf, Society, Gully &amp; Corporate Cricket
            </Badge>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Run Pro-Grade Live Cricket Auctions{' '}
              <span className="text-brand-orange">Without Spreadsheets.</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              KhelPalat gives local cricket organizers a synchronized, broadcast-ready auction room—with team owner logins, real-time purse protection, anti-sniping timers, and instant squad reports.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/register">
                <Button size="lg" className="gap-2">
                  Create Your League <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/auction">
                <Button
                  size="lg"
                  variant="outline"
                  className="border-slate-700 bg-slate-900/70 text-white hover:bg-slate-800"
                >
                  Preview Live Room
                </Button>
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs sm:text-sm text-slate-300">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Multi-league isolation
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Zero-polling Socket.IO
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" /> CSV &amp; Excel exports
              </span>
            </div>
          </div>

          {/* Broadcast Stage Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-700/80 bg-brand-surface p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                  <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
                  Live Lot #07 • Marquee
                </span>
                <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-slate-900 text-emerald-400 border border-slate-700">
                  00:14s
                </span>
              </div>
              <div className="flex items-center gap-4 border-y border-slate-800 py-4">
                <div className="h-16 w-16 rounded-xl bg-gradient-to-br from-brand-orange to-amber-500 flex items-center justify-center font-display text-2xl font-bold text-white shrink-0">
                  AR
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-white truncate">
                    Aarav Rathod
                  </h3>
                  <p className="text-xs text-slate-400">
                    All-Rounder • RHB • Right-Arm Medium
                  </p>
                  <div className="mt-2 flex gap-3 text-xs font-mono text-slate-300">
                    <span>MAT: 42</span>
                    <span>RUNS: 1,180</span>
                    <span>WKTS: 38</span>
                  </div>
                </div>
              </div>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    Current Highest Bid
                  </p>
                  <p className="font-mono text-3xl font-bold text-amber-400 tabular-nums">
                    ₹8,500
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    Leading Team
                  </p>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white border border-slate-700">
                    <Trophy className="h-3.5 w-3.5 text-brand-orange" />
                    Andheri Strikers
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div className="rounded-lg bg-brand-orange px-3 py-2 text-center text-xs font-semibold text-white">
                  Bid ₹9,000
                </div>
                <div className="rounded-lg bg-slate-800 px-3 py-2 text-center text-xs font-semibold text-slate-200 border border-slate-700">
                  Bid ₹9,500
                </div>
                <div className="rounded-lg bg-slate-800 px-3 py-2 text-center text-xs font-semibold text-slate-200 border border-slate-700">
                  Bid ₹10,000
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl mb-10">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Engineered for Real Tournament Day Pressure
          </h2>
          <p className="mt-2 text-slate-600">
            Every workflow—from player CSV imports to simultaneous last-second bids—runs against a strict relational ledger.
          </p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <Card key={f.title} className="hover:border-slate-300 transition-colors">
                <CardContent className="pt-6 space-y-3">
                  <div className="h-10 w-10 rounded-lg bg-orange-50 text-brand-orange flex items-center justify-center">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-slate-900">
                    {f.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Roles Strip */}
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900">
              Dedicated Workspaces for Every Role
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              Super Admin • League Organizer • Auctioneer • Team Owner • Public Projector Display
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Users className="h-5 w-5 text-brand-orange" />
            <Link to="/leagues">
              <Button>Open Workspace</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

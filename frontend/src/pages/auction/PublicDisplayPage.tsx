import { useParams } from 'react-router-dom';
import { Clock, Trophy, Radio } from 'lucide-react';
import { useLiveAuction } from '@/hooks/useLiveAuction';
import { formatCountdown, formatINR } from '@/lib/formatters';
import { PlayerAuctionCard } from '@/components/players/PlayerAuctionCard';
import { Badge } from '@/components/ui/Badge';

export function PublicDisplayPage() {
  const { slug } = useParams<{ slug: string }>();
  const { snapshot, connectionState, remainingMs, lastResolution } = useLiveAuction({
    publicSlug: slug,
  });

  if (!snapshot) {
    return (
      <div className="min-h-screen bg-brand-navy text-white flex flex-col items-center justify-center p-6 text-center space-y-3">
        <Trophy className="h-12 w-12 text-brand-orange" />
        <h1 className="font-display text-2xl font-bold">KhelPalat Broadcast Stage</h1>
        <p className="text-sm text-slate-400">
          Connecting to public auction display for /{slug}... ({connectionState})
        </p>
      </div>
    );
  }

  const { auction, currentLot, teams, recentResults, upcomingLots, stats } = snapshot;

  return (
    <div className="min-h-screen bg-brand-navy text-white p-4 sm:p-8 flex flex-col justify-between gap-6">
      {/* Top Broadcast Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant="orange">
              <Radio className="h-3 w-3" /> {auction.status}
            </Badge>
            <span className="text-xs font-mono text-slate-400">
              {auction.league.city} • {auction.league.season}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold mt-1">
            {auction.league.name}
          </h1>
        </div>
        <div className="flex gap-6 text-right font-mono">
          <div>
            <p className="text-[11px] uppercase text-slate-400">Sold / Total</p>
            <p className="text-xl font-bold text-emerald-400">
              {stats.totalPlayersSold} / {stats.totalPlayersRegistered}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-slate-400">Total Spent</p>
            <p className="text-xl font-bold text-amber-400">
              {formatINR(stats.totalAuctionSpending)}
            </p>
          </div>
        </div>
      </header>

      {lastResolution && (
        <div
          className={`animate-sold-pop rounded-2xl p-6 text-center shadow-2xl ${
            lastResolution.resultStatus === 'SOLD' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          <p className="text-sm font-bold uppercase tracking-widest opacity-90">
            {lastResolution.resultStatus}
          </p>
          <p className="font-display text-3xl sm:text-4xl font-extrabold mt-1">
            {lastResolution.playerName}
            {lastResolution.teamName
              ? ` — ${lastResolution.teamName} (${formatINR(lastResolution.price)})`
              : ''}
          </p>
        </div>
      )}

      {/* Center Broadcast Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-5">
          {currentLot ? (
            <PlayerAuctionCard player={currentLot.player} />
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-brand-surface p-10 text-center">
              <p className="font-display text-2xl font-bold">Standing By For Next Lot</p>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-800 bg-brand-surface p-6 text-center space-y-4">
          <div className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 font-mono text-2xl font-bold text-emerald-400">
            <Clock className="h-5 w-5" />
            {formatCountdown(remainingMs)}
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-slate-400">
              {currentLot?.currentBid ? 'Current Highest Bid' : 'Base Price'}
            </p>
            <p className="font-mono text-5xl sm:text-6xl font-extrabold text-amber-400 mt-1 tabular-nums">
              {currentLot ? formatINR(currentLot.currentBid ?? currentLot.basePrice) : '₹0'}
            </p>
          </div>
          {currentLot?.highestTeam && (
            <div className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 border border-slate-700">
              <Trophy className="h-5 w-5 text-brand-orange" />
              <span className="font-display text-lg font-bold">{currentLot.highestTeam.name}</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-3 space-y-3">
          <div className="rounded-2xl border border-slate-800 bg-brand-surface p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Recent Sales
            </p>
            <div className="space-y-2 text-xs">
              {recentResults.slice(0, 4).map((r) => (
                <div key={r.id} className="flex justify-between">
                  <span className="truncate">{r.player.name}</span>
                  <span className="font-mono text-emerald-400">
                    {r.status === 'SOLD' ? formatINR(r.finalPrice) : 'UNSOLD'}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-brand-surface p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
              Up Next
            </p>
            <div className="space-y-1.5 text-xs text-slate-300">
              {upcomingLots.slice(0, 3).map((u) => (
                <div key={u.id} className="flex justify-between">
                  <span>{u.player.name}</span>
                  <span className="font-mono text-amber-300">{formatINR(u.basePrice)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Team Purse Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {teams.map((t) => (
          <div
            key={t.id}
            className="rounded-xl border border-slate-800 bg-brand-surface px-3 py-2.5"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">{t.shortCode}</span>
              <span className="text-slate-400">
                {t.acquiredCount}/{t.maxSquadSize}
              </span>
            </div>
            <p className="font-mono text-base font-bold text-emerald-400 mt-1 tabular-nums">
              {formatINR(t.remainingPurse)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

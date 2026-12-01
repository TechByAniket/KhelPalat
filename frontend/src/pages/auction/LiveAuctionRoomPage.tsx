import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Gavel, Shield, Clock, AlertTriangle, CheckCircle2, XCircle, Radio } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/context/AuthContext';
import { useLiveAuction } from '@/hooks/useLiveAuction';
import { formatCountdown, formatINR } from '@/lib/formatters';
import { PlayerAuctionCard } from '@/components/players/PlayerAuctionCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';

export function LiveAuctionRoomPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const { getMembership } = useAuth();
  const membership = leagueId ? getMembership(leagueId) : undefined;

  const {
    snapshot,
    connectionState,
    remainingMs,
    lastResolution,
    placeBid,
  } = useLiveAuction({ leagueId });

  const [bidding, setBidding] = useState(false);

  const myTeam = snapshot?.teams.find((t) => t.id === membership?.teamId) ?? null;
  const currentLot = snapshot?.currentLot ?? null;
  const auction = snapshot?.auction;
  const stats = snapshot?.stats;

  const handleBid = async (amount: number) => {
    setBidding(true);
    try {
      await placeBid(amount);
      toast.success(`Bid placed: ${formatINR(amount)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bid rejected');
    } finally {
      setBidding(false);
    }
  };

  // Determine exact bid disabled reason for Team Owner feedback
  const getBidDisabledReason = (amount: number): string | null => {
    if (connectionState !== 'connected') return 'Connection lost — reconnecting...';
    if (!auction || auction.status !== 'LIVE') {
      return auction?.status === 'PAUSED' ? 'Auction is paused' : 'Auction is not live';
    }
    if (!currentLot || currentLot.status !== 'LIVE') return 'Waiting for next player lot';
    if (remainingMs <= 0) return 'Countdown timer expired';
    if (!myTeam) return null;
    if (currentLot.highestTeamId === myTeam.id) return 'You already hold the highest bid';
    if (myTeam.remainingSlots <= 0) return 'Squad limit reached';
    if (amount > myTeam.remainingPurse) return 'Insufficient remaining purse';
    if (amount > myTeam.maxAffordableBid)
      return `Purse protection: max ₹${myTeam.maxAffordableBid.toLocaleString('en-IN')}`;
    return null;
  };

  const isUrgent = remainingMs > 0 && remainingMs <= 5000;

  return (
    <AppShell connectionStatus={connectionState}>
      <div className="space-y-5 pb-10">
        {/* Top Broadcast Bar */}
        <div className="rounded-2xl bg-brand-navy text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant={auction?.status === 'LIVE' ? 'emerald' : 'amber'}>
                <Radio className="h-3 w-3" /> {auction?.status ?? 'LOADING'}
              </Badge>
              <span className="text-xs font-mono text-slate-400">
                Round {auction?.currentRound ?? 1}
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold mt-1">
              {auction?.league.name ?? 'Live Auction Room'}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {(membership?.role === 'ORGANIZER' || membership?.role === 'AUCTIONEER') && (
              <Link to={`/leagues/${leagueId}/auctioneer`}>
                <Button size="sm">Auctioneer Console</Button>
              </Link>
            )}
            {auction?.league.slug && (
              <Link to={`/public/${auction.league.slug}`}>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
                >
                  Projector View
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* SOLD / UNSOLD Overlay Banner */}
        {lastResolution && (
          <div
            className={`animate-sold-pop rounded-2xl p-5 text-white flex items-center justify-between shadow-xl ${
              lastResolution.resultStatus === 'SOLD'
                ? 'bg-gradient-to-r from-emerald-600 to-emerald-500'
                : 'bg-gradient-to-r from-red-600 to-rose-500'
            }`}
          >
            <div className="flex items-center gap-3">
              {lastResolution.resultStatus === 'SOLD' ? (
                <CheckCircle2 className="h-8 w-8 shrink-0" />
              ) : (
                <XCircle className="h-8 w-8 shrink-0" />
              )}
              <div>
                <p className="text-xs uppercase tracking-widest font-bold opacity-90">
                  Lot Result: {lastResolution.resultStatus}
                </p>
                <p className="font-display text-xl font-extrabold">
                  {lastResolution.playerName}
                  {lastResolution.teamName
                    ? ` → ${lastResolution.teamName} (${formatINR(lastResolution.price)})`
                    : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Main 3-Column Stage */}
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          {/* LEFT: Player Card */}
          <div className="lg:col-span-4 space-y-4">
            {currentLot ? (
              <PlayerAuctionCard player={currentLot.player} />
            ) : (
              <Card className="bg-brand-navy text-white border-slate-800">
                <CardContent className="py-12 text-center space-y-2">
                  <Gavel className="h-10 w-10 text-brand-orange mx-auto" />
                  <p className="font-display text-lg font-bold">Waiting for Next Player Lot</p>
                  <p className="text-xs text-slate-400">
                    The auctioneer will bring the next player onto the block shortly.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>

          {/* CENTER: Highest Bid + Countdown + Mobile-Friendly Bidding Controls */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="bg-brand-slate text-white border-slate-800 shadow-xl">
              <CardContent className="pt-6 space-y-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {currentLot ? `Lot #${currentLot.lotOrder}` : 'Standby'}
                  </span>
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-mono text-lg font-bold tabular-nums ${
                      isUrgent
                        ? 'bg-red-500/20 text-red-400 animate-pulse border border-red-500/40'
                        : 'bg-slate-900 text-emerald-400 border border-slate-700'
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {formatCountdown(remainingMs)}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-4 text-center space-y-1">
                  <p className="text-[11px] uppercase tracking-widest text-slate-400">
                    {currentLot?.currentBid ? 'Current Highest Bid' : 'Opening Base Price'}
                  </p>
                  <p className="font-mono text-4xl sm:text-5xl font-extrabold text-amber-400 tabular-nums">
                    {currentLot
                      ? formatINR(currentLot.currentBid ?? currentLot.basePrice)
                      : '₹0'}
                  </p>
                  {currentLot?.highestTeam ? (
                    <div className="pt-2 flex items-center justify-center gap-2">
                      <span
                        className="inline-block h-3 w-3 rounded-full"
                        style={{ backgroundColor: currentLot.highestTeam.secondaryColor }}
                      />
                      <span className="font-display text-sm font-bold text-white">
                        {currentLot.highestTeam.name}
                      </span>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 pt-1">No bids placed yet</p>
                  )}
                </div>

                {/* Team Owner Quick Bid Controls */}
                {myTeam && currentLot && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between text-xs text-slate-300 bg-slate-900/70 rounded-lg px-3 py-2">
                      <span>{myTeam.name} Purse:</span>
                      <span className="font-mono font-bold text-emerald-400">
                        {formatINR(myTeam.remainingPurse)} ({myTeam.remainingSlots} slots left)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {currentLot.nextValidBids.map((amt, idx) => {
                        const disabledReason = getBidDisabledReason(amt);
                        return (
                          <Button
                            key={amt}
                            size="lg"
                            variant={idx === 0 ? 'primary' : 'secondary'}
                            disabled={bidding || Boolean(disabledReason)}
                            onClick={() => handleBid(amt)}
                            className="w-full font-mono text-sm sm:text-base border border-slate-700"
                          >
                            Bid {formatINR(amt)}
                          </Button>
                        );
                      })}
                    </div>

                    {(() => {
                      const firstReason = getBidDisabledReason(currentLot.nextMinimumBid);
                      if (!firstReason) return null;
                      return (
                        <p className="flex items-center justify-center gap-1.5 text-xs text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          {firstReason}
                        </p>
                      );
                    })()}
                  </div>
                )}

                {/* Recent Bid History for Active Lot */}
                <div className="border-t border-slate-800 pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                    Recent Bids
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {(currentLot?.bids ?? []).map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between text-xs rounded-lg bg-slate-900/60 px-2.5 py-1.5"
                      >
                        <span className="font-medium text-slate-200">{b.team.name}</span>
                        <span className="font-mono font-bold text-amber-400 tabular-nums">
                          {formatINR(b.amount)}
                        </span>
                      </div>
                    ))}
                    {(currentLot?.bids ?? []).length === 0 && (
                      <p className="text-xs text-slate-500">Waiting for opening bid...</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* RIGHT: All Teams Live Purse & Squad Strip */}
          <div className="lg:col-span-4 space-y-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Shield className="h-4 w-4 text-brand-orange" /> Teams &amp; Live Purses
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 max-h-[520px] overflow-y-auto">
                {(snapshot?.teams ?? []).map((team) => {
                  const isLeading = currentLot?.highestTeamId === team.id;
                  return (
                    <div
                      key={team.id}
                      className={`rounded-xl border p-3 transition-all ${
                        isLeading
                          ? 'border-amber-400 bg-amber-50/70 ring-1 ring-amber-400'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-8 w-8 rounded-lg flex items-center justify-center text-xs font-bold text-white shrink-0"
                            style={{ backgroundColor: team.primaryColor }}
                          >
                            {team.shortCode}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-slate-900 truncate">
                              {team.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Squad: {team.acquiredCount}/{team.maxSquadSize} • Spent:{' '}
                              {formatINR(team.amountSpent)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
                            {formatINR(team.remainingPurse)}
                          </p>
                          {isLeading && (
                            <Badge variant="amber" className="text-[10px]">
                              LEADING
                            </Badge>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* BOTTOM: 13 Live Auction Stats */}
        {stats && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Live League Auction Telemetry</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-xs">
              {[
                { label: 'Registered', val: stats.totalPlayersRegistered },
                { label: 'Auctioned', val: stats.totalPlayersAuctioned },
                { label: 'Sold', val: stats.totalPlayersSold },
                { label: 'Unsold', val: stats.totalPlayersUnsold },
                { label: 'Remaining', val: stats.remainingPlayers },
                { label: 'Total Spent', val: formatINR(stats.totalAuctionSpending) },
                { label: 'Avg Price', val: formatINR(stats.averagePlayerPurchasePrice) },
                {
                  label: 'Highest Buy',
                  val: stats.highestPlayerPurchase
                    ? `${stats.highestPlayerPurchase.playerName} (${formatINR(
                        stats.highestPlayerPurchase.price
                      )})`
                    : '000',
                },
                {
                  label: 'Lowest Buy',
                  val: stats.lowestPlayerPurchase
                    ? `${stats.lowestPlayerPurchase.playerName} (${formatINR(
                        stats.lowestPlayerPurchase.price
                      )})`
                    : '000',
                },
                {
                  label: 'Top Spender',
                  val: stats.highestSpendingTeam
                    ? `${stats.highestSpendingTeam.teamName} (${formatINR(
                        stats.highestSpendingTeam.spent
                      )})`
                    : '000',
                },
                {
                  label: 'Lowest Spender',
                  val: stats.lowestSpendingTeam
                    ? `${stats.lowestSpendingTeam.teamName} (${formatINR(
                        stats.lowestSpendingTeam.spent
                      )})`
                    : '000',
                },
                {
                  label: 'Most Players',
                  val: stats.teamWithMostPlayers
                    ? `${stats.teamWithMostPlayers.teamName} (${stats.teamWithMostPlayers.count})`
                    : '000',
                },
                {
                  label: 'Fewest Players',
                  val: stats.teamWithFewestPlayers
                    ? `${stats.teamWithFewestPlayers.teamName} (${stats.teamWithFewestPlayers.count})`
                    : '000',
                },
              ].map((m) => (
                <div key={m.label} className="rounded-lg bg-slate-50 p-2.5 border border-slate-100">
                  <p className="text-slate-500 text-[11px]">{m.label}</p>
                  <p className="font-mono font-bold text-slate-900 mt-0.5 truncate tabular-nums">
                    {m.val}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* BOTTOM: Upcoming Lots, Results & Live Activity Feed */}
        <div className="grid md:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Upcoming Player Lots</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(snapshot?.upcomingLots ?? []).slice(0, 6).map((l) => (
                <div key={l.id} className="flex justify-between py-1 border-b border-slate-100">
                  <span className="font-medium">
                    #{l.lotOrder} {l.player.name}
                  </span>
                  <span className="font-mono text-slate-600">{formatINR(l.basePrice)}</span>
                </div>
              ))}
              {(snapshot?.upcomingLots ?? []).length === 0 && (
                <p className="text-slate-500">No upcoming lots in queue.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Recent Lot Results</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(snapshot?.recentResults ?? []).slice(0, 6).map((r) => (
                <div key={r.id} className="flex justify-between items-center py-1 border-b border-slate-100">
                  <span className="font-medium truncate">{r.player.name}</span>
                  {r.status === 'SOLD' ? (
                    <Badge variant="emerald">
                      {r.winningTeam?.shortCode} • {formatINR(r.finalPrice)}
                    </Badge>
                  ) : (
                    <Badge variant="red">UNSOLD</Badge>
                  )}
                </div>
              ))}
              {(snapshot?.recentResults ?? []).length === 0 && (
                <p className="text-slate-500">No lots completed yet.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Live Activity Feed</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs max-h-56 overflow-y-auto">
              {(snapshot?.events ?? []).slice(0, 12).map((ev) => (
                <div key={ev.id} className="py-1 border-b border-slate-100 text-slate-700">
                  {ev.message}
                </div>
              ))}
              {(snapshot?.events ?? []).length === 0 && (
                <p className="text-slate-500">Activity will appear here live.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

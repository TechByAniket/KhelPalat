import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Play,
  Pause,
  SkipForward,
  CheckCircle2,
  XCircle,
  Clock,
  RotateCcw,
  ShieldAlert,
  Flag,
  Wifi,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { useLiveAuction } from '@/hooks/useLiveAuction';
import { formatCountdown, formatINR } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';

export function AuctioneerConsolePage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const {
    snapshot,
    connectionState,
    connectedTeamIds,
    remainingMs,
    placeBid,
    applySnapshot,
  } = useLiveAuction({ leagueId });

  const [busy, setBusy] = useState(false);
  const [overrideTarget, setOverrideTarget] = useState<{
    lotId: string;
    playerName: string;
  } | null>(null);
  const [overrideAction, setOverrideAction] = useState<'REVERT_TO_UNSOLD' | 'REASSIGN_SOLD'>(
    'REVERT_TO_UNSOLD'
  );
  const [overrideTeamId, setOverrideTeamId] = useState('');
  const [overridePrice, setOverridePrice] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

  const auction = snapshot?.auction;
  const currentLot = snapshot?.currentLot;

  const callControl = async (path: string, body?: unknown, successMsg?: string) => {
    if (!auction || !leagueId) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ success: boolean; data: typeof snapshot }>(
        `/leagues/${leagueId}/live/${auction.id}${path}`,
        { method: 'POST', json: body ?? {} }
      );
      if (res.data) applySnapshot(res.data);
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleReopenUnsold = async () => {
    if (!auction || !leagueId) return;
    setBusy(true);
    try {
      await apiRequest(`/leagues/${leagueId}/auctions/${auction.id}/lots/reopen-unsold`, {
        method: 'POST',
        json: {},
      });
      toast.success('Unsold players reopened in next round');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Reopen failed');
    } finally {
      setBusy(false);
    }
  };

  const handleOverrideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideTarget) return;
    await callControl(
      `/lots/${overrideTarget.lotId}/override`,
      {
        action: overrideAction,
        teamId: overrideAction === 'REASSIGN_SOLD' ? overrideTeamId : undefined,
        price: overrideAction === 'REASSIGN_SOLD' ? Number(overridePrice) : undefined,
        reason: overrideReason,
      },
      'Manual override recorded with audit log'
    );
    setOverrideTarget(null);
    setOverrideReason('');
  };

  return (
    <AppShell connectionStatus={connectionState}>
      <div className="space-y-5">
        {/* Top Control Bar */}
        <div className="rounded-2xl bg-brand-navy text-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Badge variant="orange">AUCTIONEER CONSOLE</Badge>
              <Badge variant={auction?.status === 'LIVE' ? 'emerald' : 'amber'}>
                {auction?.status ?? 'LOADING'}
              </Badge>
            </div>
            <h1 className="font-display text-2xl font-bold mt-1">
              {auction?.league.name ?? 'Control Desk'}
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            {auction?.status === 'SCHEDULED' && (
              <Button disabled={busy} onClick={() => callControl('/start', {}, 'Auction started')}>
                <Play className="h-4 w-4" /> Start Auction
              </Button>
            )}
            {auction?.status === 'LIVE' && (
              <Button
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                disabled={busy}
                onClick={() => callControl('/pause', {}, 'Auction paused')}
              >
                <Pause className="h-4 w-4" /> Pause
              </Button>
            )}
            {auction?.status === 'PAUSED' && (
              <Button
                variant="emerald"
                disabled={busy}
                onClick={() => callControl('/resume', {}, 'Auction resumed')}
              >
                <Play className="h-4 w-4" /> Resume
              </Button>
            )}
            <Button
              disabled={busy || currentLot?.status === 'LIVE'}
              onClick={() => callControl('/next-lot', {}, 'Loaded next player lot')}
            >
              <SkipForward className="h-4 w-4" /> Load Next Lot
            </Button>
            <Button
              variant="outline"
              className="border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
              disabled={busy}
              onClick={handleReopenUnsold}
            >
              <RotateCcw className="h-4 w-4" /> Reopen Unsold
            </Button>
            <Button
              variant="danger"
              disabled={busy || auction?.status === 'COMPLETED'}
              onClick={() => {
                if (window.confirm('Complete and close this auction?')) {
                  callControl('/complete', {}, 'Auction completed');
                }
              }}
            >
              <Flag className="h-4 w-4" /> End Auction
            </Button>
          </div>
        </div>

        {/* Single-Screen Grid */}
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Active Lot & Hammer Controls */}
          <div className="lg:col-span-7 space-y-4">
            <Card className="bg-brand-slate text-white border-slate-800">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-white">
                  {currentLot
                    ? `Lot #${currentLot.lotOrder}: ${currentLot.player.name}`
                    : 'No Active Lot'}
                </CardTitle>
                <span className="font-mono text-xl font-bold text-emerald-400 tabular-nums">
                  {formatCountdown(remainingMs)}
                </span>
              </CardHeader>
              <CardContent className="space-y-4">
                {currentLot ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 p-4">
                      <div>
                        <p className="text-xs text-slate-400">
                          {currentLot.player.role.replace('_', ' ')} • Base{' '}
                          {formatINR(currentLot.basePrice)}
                        </p>
                        <p className="font-mono text-3xl font-extrabold text-amber-400 mt-1 tabular-nums">
                          {formatINR(currentLot.currentBid ?? currentLot.basePrice)}
                        </p>
                        <p className="text-xs text-slate-300 mt-1">
                          Highest Team:{' '}
                          <span className="font-semibold text-white">
                            {currentLot.highestTeam?.name ?? 'No bids yet'}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-slate-700 bg-slate-800 text-white"
                          disabled={busy || currentLot.status !== 'LIVE'}
                          onClick={() => callControl('/extend-timer', { seconds: 10 }, '+10s added')}
                        >
                          <Clock className="h-4 w-4" /> +10s
                        </Button>
                        <Button
                          size="sm"
                          variant="emerald"
                          disabled={
                            busy || currentLot.status !== 'LIVE' || !currentLot.highestTeamId
                          }
                          onClick={() => {
                            if (
                              window.confirm(
                                `Mark ${currentLot.player.name} SOLD to ${currentLot.highestTeam?.name} for ${formatINR(currentLot.currentBid)}?`
                              )
                            ) {
                              callControl(
                                '/resolve-lot',
                                { lotId: currentLot.id, action: 'SOLD' },
                                'Player SOLD!'
                              );
                            }
                          }}
                        >
                          <CheckCircle2 className="h-4 w-4" /> Mark SOLD
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busy || currentLot.status !== 'LIVE'}
                          onClick={() => {
                            if (window.confirm(`Mark ${currentLot.player.name} UNSOLD?`)) {
                              callControl(
                                '/resolve-lot',
                                { lotId: currentLot.id, action: 'UNSOLD' },
                                'Player marked UNSOLD'
                              );
                            }
                          }}
                        >
                          <XCircle className="h-4 w-4" /> Unsold
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-slate-300 hover:bg-slate-800"
                          disabled={busy || currentLot.status !== 'LIVE'}
                          onClick={() =>
                            callControl(
                              '/resolve-lot',
                              { lotId: currentLot.id, action: 'SKIP' },
                              'Lot skipped'
                            )
                          }
                        >
                          Skip
                        </Button>
                      </div>
                    </div>

                    {/* Auctioneer Floor Bidding On Behalf of Team */}
                    {currentLot.status === 'LIVE' && auction?.status === 'LIVE' && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Floor Bid On Behalf of Team ({formatINR(currentLot.nextMinimumBid)})
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {(snapshot?.teams ?? []).map((team) => (
                            <Button
                              key={team.id}
                              size="sm"
                              variant="secondary"
                              disabled={
                                busy ||
                                currentLot.highestTeamId === team.id ||
                                currentLot.nextMinimumBid > team.maxAffordableBid ||
                                team.remainingSlots <= 0
                              }
                              onClick={async () => {
                                try {
                                  await placeBid(currentLot.nextMinimumBid, team.id);
                                  toast.success(
                                    `Accepted ${team.shortCode} bid: ${formatINR(
                                      currentLot.nextMinimumBid
                                    )}`
                                  );
                                } catch (err) {
                                  toast.error(
                                    err instanceof Error ? err.message : 'Bid rejected'
                                  );
                                }
                              }}
                              className="justify-between border border-slate-700"
                            >
                              <span>{team.shortCode}</span>
                              <span className="font-mono text-[11px] text-emerald-400">
                                {formatINR(team.remainingPurse)}
                              </span>
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-slate-400">
                    Click "Load Next Lot" above to bring a player onto the auction block.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Recent Results with Audited Override Trigger */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Recent Results &amp; Audited Overrides</CardTitle>
                <Link to={`/leagues/${leagueId}/live`}>
                  <Button size="sm" variant="outline">
                    Open Live Stage
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="space-y-2">
                {(snapshot?.recentResults ?? []).map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-2.5 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-slate-900">{r.player.name}</span>
                      <span className="ml-2 text-xs text-slate-500">
                        {r.status === 'SOLD'
                          ? `Sold to ${r.winningTeam?.name} for ${formatINR(r.finalPrice)}`
                          : 'Unsold'}
                      </span>
                    </div>
                    {auction?.settings?.allowManualOverride && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setOverrideTarget({ lotId: r.id, playerName: r.player.name })
                        }
                      >
                        <ShieldAlert className="h-3.5 w-3.5" /> Override
                      </Button>
                    )}
                  </div>
                ))}
                {(snapshot?.recentResults ?? []).length === 0 && (
                  <p className="text-sm text-slate-500">No resolved lots yet.</p>
                )}
              </CardContent>
            </Card>

            {overrideTarget && (
              <Card className="border-amber-300 bg-amber-50">
                <CardHeader>
                  <CardTitle className="text-amber-950">
                    Audited Manual Override — {overrideTarget.playerName}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleOverrideSubmit} className="space-y-3">
                    <select
                      value={overrideAction}
                      onChange={(e) =>
                        setOverrideAction(
                          e.target.value as 'REVERT_TO_UNSOLD' | 'REASSIGN_SOLD'
                        )
                      }
                      className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="REVERT_TO_UNSOLD">Revert to UNSOLD &amp; Refund Team</option>
                      <option value="REASSIGN_SOLD">Reassign Player to Another Team</option>
                    </select>
                    {overrideAction === 'REASSIGN_SOLD' && (
                      <div className="grid sm:grid-cols-2 gap-3">
                        <select
                          required
                          value={overrideTeamId}
                          onChange={(e) => setOverrideTeamId(e.target.value)}
                          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        >
                          <option value="">Select target team</option>
                          {(snapshot?.teams ?? []).map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({formatINR(t.remainingPurse)})
                            </option>
                          ))}
                        </select>
                        <Input
                          type="number"
                          required
                          placeholder="Final price (₹)"
                          value={overridePrice}
                          onChange={(e) => setOverridePrice(e.target.value)}
                        />
                      </div>
                    )}
                    <Input
                      label="Mandatory Audit Reason *"
                      required
                      minLength={3}
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Explain why this auction result is being corrected"
                    />
                    <div className="flex gap-2">
                      <Button type="submit" variant="danger">
                        Confirm Audited Override
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setOverrideTarget(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Column: Connected Teams + Upcoming Queue + Event Log */}
          <div className="lg:col-span-5 space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Wifi className="h-4 w-4 text-emerald-600" /> Connected Teams (
                  {connectedTeamIds.length}/{(snapshot?.teams ?? []).length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(snapshot?.teams ?? []).map((t) => {
                  const online = connectedTeamIds.includes(t.id);
                  return (
                    <div
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            online ? 'bg-emerald-500' : 'bg-slate-300'
                          }`}
                        />
                        <span className="font-semibold text-slate-900">{t.name}</span>
                      </div>
                      <span className="font-mono text-slate-600">
                        {formatINR(t.remainingPurse)} ({t.acquiredCount}/{t.maxSquadSize})
                      </span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Upcoming Queue</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs max-h-48 overflow-y-auto">
                {(snapshot?.upcomingLots ?? []).map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center justify-between py-1 border-b border-slate-100"
                  >
                    <span>
                      #{l.lotOrder} {l.player.name} ({l.player.role})
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy || currentLot?.status === 'LIVE'}
                      onClick={() => callControl('/next-lot', { lotId: l.id }, 'Lot loaded')}
                    >
                      Load
                    </Button>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Auction Event Log</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs max-h-56 overflow-y-auto">
                {(snapshot?.events ?? []).map((ev) => (
                  <div key={ev.id} className="py-1 border-b border-slate-100 text-slate-700">
                    <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                      {new Date(ev.createdAt).toLocaleTimeString()}
                    </span>
                    {ev.message}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}

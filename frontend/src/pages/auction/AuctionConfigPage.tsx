import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowUp, ArrowDown, GripVertical, Shuffle, Layers, Plus, Trash2, Gavel } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { apiRequest } from '@/lib/api';
import { formatINR } from '@/lib/formatters';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

interface BidTier {
  upToAmount: number | null;
  increment: number;
}

interface AuctionLotDto {
  id: string;
  roundNumber: number;
  lotOrder: number;
  status: string;
  basePrice: number;
  player: {
    id: string;
    name: string;
    role: string;
    category: { name: string; color: string } | null;
  };
}

interface AuctionDto {
  id: string;
  name: string;
  status: string;
  currentRound: number;
  settings: {
    defaultPurse: number;
    minBasePrice: number;
    minSquadSize: number;
    maxSquadSize: number;
    timerDurationSec: number;
    antiSnipeThresholdSec: number;
    antiSnipeExtensionSec: number;
    bidIncrements: BidTier[];
    allowUnsoldReauction: boolean;
    allowManualOverride: boolean;
    allowOwnerBidding: boolean;
    enablePublicDisplay: boolean;
    showOtherTeamSquads: boolean;
    purseReservePerSlot: number | null;
  };
  lots: AuctionLotDto[];
}

export function AuctionConfigPage() {
  const { leagueId } = useParams<{ leagueId: string }>();
  const queryClient = useQueryClient();

  const auctionQuery = useQuery({
    queryKey: ['primary-auction', leagueId],
    queryFn: () =>
      apiRequest<{ success: boolean; data: AuctionDto }>(
        `/leagues/${leagueId}/auctions/primary`
      ),
    enabled: Boolean(leagueId),
  });

  const auction = auctionQuery.data?.data;

  const [settings, setSettings] = useState({
    defaultPurse: 100000,
    minBasePrice: 500,
    minSquadSize: 11,
    maxSquadSize: 15,
    timerDurationSec: 30,
    antiSnipeThresholdSec: 5,
    antiSnipeExtensionSec: 10,
    purseReservePerSlot: 500,
    allowUnsoldReauction: true,
    allowManualOverride: true,
    allowOwnerBidding: true,
    enablePublicDisplay: true,
    showOtherTeamSquads: true,
  });

  const [tiers, setTiers] = useState<BidTier[]>([
    { upToAmount: 1000, increment: 100 },
    { upToAmount: 2000, increment: 200 },
    { upToAmount: 5000, increment: 500 },
    { upToAmount: null, increment: 500 },
  ]);

  const [dragLotId, setDragLotId] = useState<string | null>(null);

  useEffect(() => {
    if (auction?.settings) {
      const s = auction.settings;
      setSettings({
        defaultPurse: s.defaultPurse,
        minBasePrice: s.minBasePrice,
        minSquadSize: s.minSquadSize,
        maxSquadSize: s.maxSquadSize,
        timerDurationSec: s.timerDurationSec,
        antiSnipeThresholdSec: s.antiSnipeThresholdSec,
        antiSnipeExtensionSec: s.antiSnipeExtensionSec,
        purseReservePerSlot: s.purseReservePerSlot ?? s.minBasePrice,
        allowUnsoldReauction: s.allowUnsoldReauction,
        allowManualOverride: s.allowManualOverride,
        allowOwnerBidding: s.allowOwnerBidding,
        enablePublicDisplay: s.enablePublicDisplay,
        showOtherTeamSquads: s.showOtherTeamSquads,
      });
      if (Array.isArray(s.bidIncrements) && s.bidIncrements.length > 0) {
        setTiers(s.bidIncrements);
      }
    }
  }, [auction]);

  const saveSettingsMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/leagues/${leagueId}/auctions/${auction!.id}/settings`, {
        method: 'PATCH',
        json: { ...settings, bidIncrements: tiers },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['primary-auction', leagueId] });
      toast.success('Auction rules & bid increments saved');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Save failed'),
  });

  const generateLotsMutation = useMutation({
    mutationFn: (strategy: 'CATEGORY' | 'RANDOM' | 'LOT_NUMBER') =>
      apiRequest(`/leagues/${leagueId}/auctions/${auction!.id}/lots/generate`, {
        method: 'POST',
        json: { strategy },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['primary-auction', leagueId] });
      toast.success('Auction lots generated');
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Lot generation failed'),
  });

  const reorderMutation = useMutation({
    mutationFn: (orderedLotIds: string[]) =>
      apiRequest(`/leagues/${leagueId}/auctions/${auction!.id}/lots/reorder`, {
        method: 'PATCH',
        json: { orderedLotIds },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['primary-auction', leagueId] });
      toast.success('Lot order updated');
    },
  });

  const pendingLots = (auction?.lots ?? []).filter((l) => l.status === 'PENDING');

  const moveLot = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pendingLots.length) return;
    const copy = [...pendingLots];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    reorderMutation.mutate(copy.map((l) => l.id));
  };

  const handleDropOn = (targetId: string) => {
    if (!dragLotId || dragLotId === targetId) return;
    const fromIdx = pendingLots.findIndex((l) => l.id === dragLotId);
    const toIdx = pendingLots.findIndex((l) => l.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...pendingLots];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDragLotId(null);
    reorderMutation.mutate(copy.map((l) => l.id));
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Auction Rules &amp; Lot Sequence
            </h1>
            <p className="text-sm text-slate-500">
              Configure countdown timers, anti-sniping, bid increments, and player lot order.
            </p>
          </div>
          <Link to={`/leagues/${leagueId}/auctioneer`}>
            <Button className="gap-2">
              <Gavel className="h-4 w-4" /> Open Auctioneer Console
            </Button>
          </Link>
        </div>

        {/* Settings Card */}
        <Card>
          <CardHeader>
            <CardTitle>Timer, Purse Protection &amp; Visibility Rules</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid sm:grid-cols-4 gap-4">
              <Input
                label="Timer Duration (sec)"
                type="number"
                value={settings.timerDurationSec}
                onChange={(e) =>
                  setSettings({ ...settings, timerDurationSec: Number(e.target.value) })
                }
              />
              <Input
                label="Anti-Snipe Window (sec)"
                type="number"
                value={settings.antiSnipeThresholdSec}
                onChange={(e) =>
                  setSettings({ ...settings, antiSnipeThresholdSec: Number(e.target.value) })
                }
              />
              <Input
                label="Bid Extension (sec)"
                type="number"
                value={settings.antiSnipeExtensionSec}
                onChange={(e) =>
                  setSettings({ ...settings, antiSnipeExtensionSec: Number(e.target.value) })
                }
              />
              <Input
                label="Reserve / Empty Slot (₹)"
                type="number"
                value={settings.purseReservePerSlot}
                onChange={(e) =>
                  setSettings({ ...settings, purseReservePerSlot: Number(e.target.value) })
                }
              />
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm pt-2">
              {[
                { key: 'allowOwnerBidding', label: 'Allow Team Owners to Place Bids' },
                { key: 'allowUnsoldReauction', label: 'Allow Unsold Players in Later Round' },
                { key: 'allowManualOverride', label: 'Allow Audited Auctioneer Overrides' },
                { key: 'enablePublicDisplay', label: 'Enable Public Broadcast Display' },
                { key: 'showOtherTeamSquads', label: 'Allow Teams to Inspect Other Squads' },
              ].map((t) => (
                <label key={t.key} className="flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(settings[t.key as keyof typeof settings])}
                    onChange={(e) =>
                      setSettings({ ...settings, [t.key]: e.target.checked })
                    }
                    className="h-4 w-4 rounded border-slate-300 text-brand-orange"
                  />
                  {t.label}
                </label>
              ))}
            </div>

            {/* Tiered Bid Increment Builder */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-display text-sm font-bold text-slate-900">
                    Tiered Bid Increments
                  </h4>
                  <p className="text-xs text-slate-500">
                    Define how much the minimum bid rises based on current bid brackets.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setTiers([
                      ...tiers.slice(0, -1),
                      { upToAmount: 10000, increment: 500 },
                      tiers[tiers.length - 1] || { upToAmount: null, increment: 1000 },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" /> Add Tier
                </Button>
              </div>
              <div className="space-y-2">
                {tiers.map((tier, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-5">
                      <Input
                        type="number"
                        disabled={tier.upToAmount === null}
                        placeholder="And Above (∞)"
                        value={tier.upToAmount ?? ''}
                        onChange={(e) => {
                          const next = [...tiers];
                          next[idx] = {
                            ...tier,
                            upToAmount: e.target.value ? Number(e.target.value) : null,
                          };
                          setTiers(next);
                        }}
                      />
                    </div>
                    <div className="col-span-5">
                      <Input
                        type="number"
                        value={tier.increment}
                        onChange={(e) => {
                          const next = [...tiers];
                          next[idx] = { ...tier, increment: Number(e.target.value) };
                          setTiers(next);
                        }}
                      />
                    </div>
                    <div className="col-span-2 text-right">
                      {tiers.length > 1 && tier.upToAmount !== null && (
                        <button
                          type="button"
                          onClick={() => setTiers(tiers.filter((_, i) => i !== idx))}
                          className="p-2 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <Button
              onClick={() => saveSettingsMutation.mutate()}
              disabled={!auction || saveSettingsMutation.isPending}
            >
              {saveSettingsMutation.isPending ? 'Saving...' : 'Save Configuration'}
            </Button>
          </CardContent>
        </Card>

        {/* Lot Queue Manager */}
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <CardTitle>Player Lot Queue ({pendingLots.length} Pending)</CardTitle>
              <p className="text-xs text-slate-500 mt-1">
                Generate lots from registered players and drag-and-drop to reorder.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={!auction}
                onClick={() => generateLotsMutation.mutate('CATEGORY')}
              >
                <Layers className="h-4 w-4" /> Queue by Category
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!auction}
                onClick={() => generateLotsMutation.mutate('RANDOM')}
              >
                <Shuffle className="h-4 w-4" /> Queue Randomly
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {pendingLots.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No pending lots in Round {auction?.currentRound ?? 1}. Add available players and click "Queue by Category".
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {pendingLots.map((lot, idx) => (
                  <div
                    key={lot.id}
                    draggable
                    onDragStart={() => setDragLotId(lot.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropOn(lot.id)}
                    className="py-2.5 px-2 flex items-center justify-between gap-3 rounded-lg hover:bg-slate-50 cursor-grab"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="h-4 w-4 text-slate-400 shrink-0" />
                      <span className="font-mono text-xs font-bold text-slate-500 w-8">
                        #{lot.lotOrder}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900 truncate">
                          {lot.player.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {lot.player.role.replace('_', ' ')} • Base {formatINR(lot.basePrice)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {lot.player.category && (
                        <Badge variant="orange">{lot.player.category.name}</Badge>
                      )}
                      <button
                        type="button"
                        onClick={() => moveLot(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveLot(idx, 1)}
                        disabled={idx === pendingLots.length - 1}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}

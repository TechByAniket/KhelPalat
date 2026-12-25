import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ListPlus,
  Lock,
  Monitor,
  Play,
  RotateCcw,
  Shuffle,
  Trash2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { z } from "zod";
import { BidIncrementConfigSection } from "@/components/auctions/BidIncrementConfigSection";
import { BiddingModeCards } from "@/components/auctions/BiddingModeCards";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/Table";
import { useLeague } from "@/context/LeagueContext";
import { DEFAULT_SLAB_MAX_BID_AMOUNT } from "@/lib/bidSlabs";
import { api, ApiError } from "@/services/api";
import type { Auction, AuctionLot, BiddingMode, Player } from "@/types";

const updateConfigSchema = z.object({
  name: z.string().trim().min(2).max(120),
  biddingMode: z.enum(["TEAM_OWNER", "AUCTIONEER"]),
  bidIncrement: z.coerce.number().int().positive(),
  useBidSlabs: z.boolean().default(false),
  maxBidAmount: z
    .union([z.coerce.number().int().positive(), z.literal("")])
    .optional(),
  timerSeconds: z.coerce.number().int().min(0).max(300),
  extensionSeconds: z.coerce.number().int().min(0).max(120),
  minSquadSize: z
    .union([z.coerce.number().int().min(1).max(50), z.literal("")])
    .optional(),
  maxSquadSize: z
    .union([z.coerce.number().int().min(1).max(50), z.literal("")])
    .optional(),
});

type UpdateConfigValues = z.infer<typeof updateConfigSchema>;

export function AuctionConfigPage() {
  const { auctionId = "" } = useParams<{ auctionId: string }>();
  const { activeLeagueId } = useLeague();
  const queryClient = useQueryClient();

  const [addPlayersOpen, setAddPlayersOpen] = useState(false);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);

  const auctionQuery = useQuery({
    queryKey: ["auction-detail", activeLeagueId, auctionId],
    queryFn: () =>
      api.get<{ auction: Auction }>(
        `/leagues/${activeLeagueId}/auctions/${auctionId}`
      ),
    enabled: Boolean(activeLeagueId && auctionId),
  });

  const playersQuery = useQuery({
    queryKey: ["players", activeLeagueId],
    queryFn: () => api.get<{ players: Player[] }>(`/leagues/${activeLeagueId}/players`),
    enabled: Boolean(activeLeagueId),
  });

  const auction = auctionQuery.data?.auction;
  const lots = useMemo(() => auction?.lots ?? [], [auction]);
  const pendingLots = useMemo(
    () => lots.filter((l) => l.status === "PENDING"),
    [lots]
  );

  const orderLocked = Boolean(
    auction &&
      (auction.status !== "DRAFT" ||
        auction.startedAt ||
        lots.some((l) => l.status !== "PENDING"))
  );

  const availableOrderCount = useMemo(
    () =>
      (playersQuery.data?.players ?? []).filter(
        (p) => p.status === "AVAILABLE" && !p.captainOfTeam
      ).length,
    [playersQuery.data]
  );

  const queuedPlayerIds = useMemo(
    () =>
      new Set(
        lots
          .filter((l) => l.status === "PENDING" || l.status === "ACTIVE")
          .map((l) => l.playerId)
      ),
    [lots]
  );

  const eligiblePlayers = useMemo(
    () =>
      (playersQuery.data?.players ?? []).filter(
        (p) =>
          (p.status === "AVAILABLE" || p.status === "UNSOLD") &&
          !p.captainOfTeam &&
          !queuedPlayerIds.has(p.id)
      ),
    [playersQuery.data, queuedPlayerIds]
  );

  const unsoldCount = useMemo(
    () =>
      (playersQuery.data?.players ?? []).filter(
        (p) =>
          p.status === "UNSOLD" &&
          !p.captainOfTeam &&
          !queuedPlayerIds.has(p.id)
      ).length,
    [playersQuery.data, queuedPlayerIds]
  );

  const form = useForm<UpdateConfigValues>({
    resolver: zodResolver(updateConfigSchema),
    values: {
      name: auction?.name ?? "",
      biddingMode: (auction?.biddingMode ?? "TEAM_OWNER") as BiddingMode,
      bidIncrement: auction?.bidIncrement ?? 100000,
      useBidSlabs: auction?.useBidSlabs ?? false,
      maxBidAmount: auction?.maxBidAmount ?? DEFAULT_SLAB_MAX_BID_AMOUNT,
      timerSeconds: auction?.timerSeconds ?? 0,
      extensionSeconds: auction?.extensionSeconds ?? 0,
      minSquadSize: auction?.minSquadSize ?? "",
      maxSquadSize: auction?.maxSquadSize ?? "",
    },
  });

  const refreshAuction = async () => {
    await queryClient.invalidateQueries({
      queryKey: ["auction-detail", activeLeagueId, auctionId],
    });
    await queryClient.invalidateQueries({ queryKey: ["auctions", activeLeagueId] });
    await queryClient.invalidateQueries({ queryKey: ["players", activeLeagueId] });
  };

  const updateConfigMutation = useMutation({
    mutationFn: (values: UpdateConfigValues) =>
      api.patch(`/leagues/${activeLeagueId}/auctions/${auctionId}`, {
        name: values.name,
        biddingMode: values.biddingMode,
        bidIncrement: values.bidIncrement,
        useBidSlabs: values.useBidSlabs,
        maxBidAmount: values.useBidSlabs
          ? values.maxBidAmount
            ? Number(values.maxBidAmount)
            : DEFAULT_SLAB_MAX_BID_AMOUNT
          : null,
        timerSeconds: values.timerSeconds,
        extensionSeconds: values.extensionSeconds,
        minSquadSize: values.minSquadSize ? Number(values.minSquadSize) : null,
        maxSquadSize: values.maxSquadSize ? Number(values.maxSquadSize) : null,
      }),
    onSuccess: async () => {
      await refreshAuction();
      toast.success("Auction configuration saved");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to save config");
    },
  });

  const generateOrderMutation = useMutation({
    mutationFn: () =>
      api.post<{ count: number }>(
        `/leagues/${activeLeagueId}/auctions/${auctionId}/generate-order`,
        {}
      ),
    onSuccess: async (data) => {
      await refreshAuction();
      toast.success(
        `Randomized auction order generated for ${data.count} eligible players`
      );
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to generate auction order"
      );
    },
  });

  const addLotsMutation = useMutation({
    mutationFn: (payload: { playerIds?: string[]; addAllAvailable?: boolean }) =>
      api.post(`/leagues/${activeLeagueId}/auctions/${auctionId}/lots`, payload),
    onSuccess: async () => {
      await refreshAuction();
      toast.success("Players added to auction queue");
      setSelectedPlayerIds([]);
      setAddPlayersOpen(false);
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to add players");
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (lotIds: string[]) =>
      api.patch(`/leagues/${activeLeagueId}/auctions/${auctionId}/lots/reorder`, {
        lotIds,
      }),
    onSuccess: async () => {
      await refreshAuction();
      toast.success("Lot queue reordered");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Reorder failed");
    },
  });

  const removeLotMutation = useMutation({
    mutationFn: (lotId: string) =>
      api.delete(`/leagues/${activeLeagueId}/auctions/${auctionId}/lots/${lotId}`),
    onSuccess: async () => {
      await refreshAuction();
      toast.success("Lot removed from queue");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to remove lot");
    },
  });

  const reauctionMutation = useMutation({
    mutationFn: () =>
      api.post(`/leagues/${activeLeagueId}/auctions/${auctionId}/reauction`, {}),
    onSuccess: async () => {
      await refreshAuction();
      toast.success("Unsold players re-queued for auction");
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Failed to re-auction");
    },
  });

  const movePendingLot = (lot: AuctionLot, direction: -1 | 1) => {
    const idx = pendingLots.findIndex((l) => l.id === lot.id);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= pendingLots.length) return;
    const reordered = [...pendingLots];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, item);
    reorderMutation.mutate(reordered.map((l) => l.id));
  };

  return (
    <AppShell
      title={auction?.name ?? "Auction Configuration"}
      subtitle="Configure bidding mode, rules, and player lot queue"
      actions={
        <div className="flex items-center gap-2">
          <Link to="/auctions">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-3.5 w-3.5" />
              Auctions
            </Button>
          </Link>
          {auction && (
            <>
              <Link to={`/auctions/${auction.id}/display`}>
                <Button variant="outline" size="sm">
                  <Monitor className="h-3.5 w-3.5" />
                  Display
                </Button>
              </Link>
              <Link to={`/auctions/${auction.id}/live`}>
                <Button size="sm">
                  <Play className="h-3.5 w-3.5" />
                  Open Live Room
                </Button>
              </Link>
            </>
          )}
        </div>
      }
    >
      {auctionQuery.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !auction ? (
        <EmptyState
          icon={<ListPlus className="h-5 w-5" />}
          title="Auction not found"
          description="Verify that the active league matches this auction."
        />
      ) : (
        <div className="space-y-6">
          {/* Rules & Bidding Mode Config */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Auction Rules &amp; Bidding Mode</CardTitle>
                <CardDescription className="mt-0.5">
                  Adjust increments, timer duration, squad limits, or bidding mode.
                </CardDescription>
              </div>
              <Badge
                variant={
                  auction.status === "LIVE"
                    ? "live"
                    : auction.status === "PAUSED"
                    ? "paused"
                    : auction.status === "COMPLETED"
                    ? "completed"
                    : "upcoming"
                }
              >
                {auction.status}
              </Badge>
            </CardHeader>

            <form
              onSubmit={form.handleSubmit((vals) =>
                updateConfigMutation.mutate(vals)
              )}
              className="space-y-4"
            >
              <Input
                label="Auction name"
                error={form.formState.errors.name?.message}
                {...form.register("name")}
              />

              <BiddingModeCards
                value={form.watch("biddingMode")}
                disabled={
                  auction.status === "LIVE" || auction.status === "COMPLETED"
                }
                onChange={(mode) =>
                  form.setValue("biddingMode", mode, { shouldValidate: true })
                }
              />

              <BidIncrementConfigSection
                useBidSlabs={form.watch("useBidSlabs")}
                disabled={auction.status === "COMPLETED"}
                onToggleSlabs={(enabled) => {
                  form.setValue("useBidSlabs", enabled, { shouldValidate: true });
                  if (enabled) {
                    form.setValue("bidIncrement", 100000, { shouldValidate: true });
                    if (!form.getValues("maxBidAmount")) {
                      form.setValue("maxBidAmount", DEFAULT_SLAB_MAX_BID_AMOUNT, {
                        shouldValidate: true,
                      });
                    }
                  }
                }}
                bidIncrementProps={form.register("bidIncrement")}
                maxBidProps={form.register("maxBidAmount")}
                maxBidValue={
                  Number(form.watch("maxBidAmount")) || DEFAULT_SLAB_MAX_BID_AMOUNT
                }
                bidIncrementError={form.formState.errors.bidIncrement?.message}
                maxBidError={form.formState.errors.maxBidAmount?.message}
              />

              <div className="grid gap-3 sm:grid-cols-4">
                <Input
                  label="Timer (s, 0 = unlimited)"
                  type="number"
                  {...form.register("timerSeconds")}
                />
                <Input
                  label="Extension (s)"
                  type="number"
                  {...form.register("extensionSeconds")}
                />
                <Input
                  label="Min Squad"
                  type="number"
                  {...form.register("minSquadSize")}
                />
                <Input
                  label="Max Squad"
                  type="number"
                  {...form.register("maxSquadSize")}
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={auction.status === "COMPLETED"}
                  loading={updateConfigMutation.isPending}
                >
                  Save Configuration
                </Button>
              </div>
            </form>
          </Card>

          {/* Player Lot Queue */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[16px] font-semibold tracking-tight text-kp-text">
                    Auction Player Queue ({lots.length} lots)
                  </h2>
                  {orderLocked && (
                    <Badge variant="paused">
                      <Lock className="h-3 w-3" />
                      Order Locked
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-kp-text-secondary">
                  {orderLocked
                    ? "Auction order is locked once bidding begins to preserve the live sequence."
                    : "Generate a randomized auction order excluding team captains, then preview or adjust before starting."}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {unsoldCount > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    loading={reauctionMutation.isPending}
                    onClick={() => reauctionMutation.mutate()}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Re-queue {unsoldCount} Unsold
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={orderLocked || availableOrderCount === 0}
                  loading={generateOrderMutation.isPending}
                  onClick={() => generateOrderMutation.mutate()}
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  {lots.length > 0 ? "Regenerate Random Order" : "Generate Auction Order"}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={
                    orderLocked ||
                    eligiblePlayers.length === 0 ||
                    auction.status === "COMPLETED"
                  }
                  loading={addLotsMutation.isPending}
                  onClick={() => addLotsMutation.mutate({ addAllAvailable: true })}
                >
                  Add All Available ({eligiblePlayers.length})
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={
                    orderLocked ||
                    eligiblePlayers.length === 0 ||
                    auction.status === "COMPLETED"
                  }
                  onClick={() => setAddPlayersOpen(true)}
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  Select Players
                </Button>
              </div>
            </div>

            {lots.length === 0 ? (
              <EmptyState
                icon={<ListPlus className="h-5 w-5" />}
                title="Auction queue is empty"
                description="Add registered players to assign lot numbers before starting the auction."
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Lot #</TableHead>
                      <TableHead>Player</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead align="right">Base Price</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead align="right">Queue Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lots.map((lot) => {
                      const pendingIdx = pendingLots.findIndex(
                        (l) => l.id === lot.id
                      );
                      return (
                        <TableRow key={lot.id}>
                          <TableCell className="font-bold tabular-nums">
                            #{lot.lotNumber}
                          </TableCell>
                          <TableCell className="font-semibold">
                            {lot.player.name}
                          </TableCell>
                          <TableCell className="text-kp-text-secondary">
                            {lot.player.role}
                          </TableCell>
                          <TableCell numeric>
                            <CurrencyAmount amount={lot.basePrice} compact />
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                lot.status === "SOLD"
                                  ? "sold"
                                  : lot.status === "UNSOLD"
                                  ? "unsold"
                                  : lot.status === "ACTIVE"
                                  ? "active"
                                  : "pending"
                              }
                            >
                              {lot.status}
                            </Badge>
                          </TableCell>
                          <TableCell numeric>
                            {lot.status === "PENDING" && !orderLocked ? (
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  disabled={pendingIdx <= 0 || reorderMutation.isPending}
                                  onClick={() => movePendingLot(lot, -1)}
                                  aria-label="Move lot up"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  disabled={
                                    pendingIdx === pendingLots.length - 1 ||
                                    reorderMutation.isPending
                                  }
                                  onClick={() => movePendingLot(lot, 1)}
                                  aria-label="Move lot down"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => removeLotMutation.mutate(lot.id)}
                                  aria-label="Remove lot"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-kp-red" />
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-kp-text-muted">Locked</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </div>
        </div>
      )}

      <Dialog
        open={addPlayersOpen}
        onClose={() => setAddPlayersOpen(false)}
        title="Add players to auction queue"
        description="Select players to append to the lot order."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {eligiblePlayers.map((player) => {
              const checked = selectedPlayerIds.includes(player.id);
              return (
                <label
                  key={player.id}
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2.5 text-[13px] hover:border-kp-border-strong"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedPlayerIds((prev) => [...prev, player.id]);
                        } else {
                          setSelectedPlayerIds((prev) =>
                            prev.filter((id) => id !== player.id)
                          );
                        }
                      }}
                    />
                    <div>
                      <div className="font-semibold text-kp-text">{player.name}</div>
                      <div className="text-[11px] text-kp-text-muted">
                        {player.role}
                        {player.category ? ` · ${player.category}` : ""}
                      </div>
                    </div>
                  </div>
                  <CurrencyAmount
                    amount={player.basePrice}
                    compact
                    className="font-medium"
                  />
                </label>
              );
            })}
          </div>

          <div className="flex justify-end gap-2.5">
            <Button variant="outline" onClick={() => setAddPlayersOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={selectedPlayerIds.length === 0}
              loading={addLotsMutation.isPending}
              onClick={() =>
                addLotsMutation.mutate({ playerIds: selectedPlayerIds })
              }
            >
              Queue {selectedPlayerIds.length} Players
            </Button>
          </div>
        </div>
      </Dialog>
    </AppShell>
  );
}

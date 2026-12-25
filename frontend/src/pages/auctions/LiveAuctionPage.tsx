import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flag,
  Gavel,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Trophy,
  Undo2,
  Users,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { CurrencyAmount, GoldenCoinIcon } from "@/components/ui/CurrencyAmount";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { useAuth } from "@/context/AuthContext";
import { useLeague } from "@/context/LeagueContext";
import { useLiveAuction } from "@/hooks/useLiveAuction";
import { getNextValidBidInfo } from "@/lib/bidSlabs";
import {
  cn,
  formatTime,
  getInitials,
} from "@/lib/utils";
import { api, ApiError } from "@/services/api";

function statText(
  stats: Record<string, string | number | boolean | null> | null | undefined,
  keys: string[]
): string {
  if (!stats) return "000";
  for (const key of keys) {
    const val = stats[key];
    if (val !== undefined && val !== null && String(val).trim() !== "") {
      return String(val);
    }
  }
  return "000";
}

export function LiveAuctionPage() {
  const { auctionId = "" } = useParams<{ auctionId: string }>();
  const { user } = useAuth();
  const { activeLeagueId, leagues } = useLeague();

  const resolvedLeagueId = activeLeagueId ?? leagues[0]?.id ?? null;

  const {
    liveState,
    effectiveLeagueId,
    isLoading,
    connectionStatus,
    remainingSeconds,
    bidPulseKey,
    outcomeBanner,
    isMutating,
    pendingAction,
    placeBid,
    runLifecycleAction,
  } = useLiveAuction(resolvedLeagueId, auctionId);

  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [customBid, setCustomBid] = useState<string>("");
  const [overrideTeamId, setOverrideTeamId] = useState<string>("");
  const [overrideAmount, setOverrideAmount] = useState<string>("");
  const [biddingTeamId, setBiddingTeamId] = useState<string | null>(null);
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const auction = liveState?.auction;
  const teams = useMemo(() => liveState?.teams ?? [], [liveState?.teams]);
  const currentLot = auction?.currentLot ?? null;
  const upcomingLots = useMemo(
    () => (auction?.lots ?? []).filter((l) => l.status === "PENDING"),
    [auction?.lots]
  );

  const matchedLeague = leagues.find((l) => l.id === effectiveLeagueId);
  const myLeagueRole = matchedLeague?.members?.[0]?.role;
  const isAuctioneer =
    user?.role === "AUCTIONEER" || myLeagueRole === "AUCTIONEER";
  const canControlAuction =
    user?.role === "ADMIN" ||
    user?.role === "AUCTIONEER" ||
    matchedLeague?.createdBy === user?.id ||
    myLeagueRole === "ADMIN" ||
    myLeagueRole === "AUCTIONEER";

  const myTeam = useMemo(
    () =>
      teams.find(
        (t) =>
          t.ownerId === user?.id ||
          t.members?.some((m) => m.userId === user?.id)
      ) ?? null,
    [teams, user?.id]
  );

  const bidInfo = useMemo(() => {
    if (!auction || !currentLot) {
      return {
        nextBid: 0 as number | null,
        activeIncrement: 0,
        maxBidCap: null as number | null,
        isMaxReached: false,
      };
    }
    return getNextValidBidInfo({
      currentBid: currentLot.currentBid,
      basePrice: currentLot.basePrice,
      bidIncrement: auction.bidIncrement,
      useBidSlabs: auction.useBidSlabs,
      maxBidAmount: auction.maxBidAmount,
    });
  }, [auction, currentLot]);

  const nextMinimumBid = bidInfo.nextBid ?? 0;
  const activeIncrement = bidInfo.activeIncrement || auction?.bidIncrement || 0;
  const isMaxBidReached = bidInfo.isMaxReached;
  const maxBidCap = bidInfo.maxBidCap;

  useEffect(() => {
    if (nextMinimumBid > 0) {
      setCustomBid(String(nextMinimumBid));
    } else if (maxBidCap) {
      setCustomBid(String(maxBidCap));
    }
  }, [nextMinimumBid, maxBidCap]);

  useEffect(() => {
    if (!currentLot) return;
    setOverrideTeamId(currentLot.highestBidTeamId ?? "");
    setOverrideAmount(
      currentLot.currentBid > 0 ? String(currentLot.currentBid) : ""
    );
  }, [currentLot?.id, currentLot?.currentBid, currentLot?.highestBidTeamId]);

  const selectedAuctioneerTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? null,
    [teams, selectedTeamId]
  );

  const isUnlimitedTime = Boolean(
    auction &&
      (auction.timerSeconds === 0 ||
        (auction.status !== "PAUSED" && currentLot && !currentLot.deadlineAt))
  );

  const removeTimeLimit = useCallback(async () => {
    if (!effectiveLeagueId || !auction) return;
    try {
      await api.patch(`/leagues/${effectiveLeagueId}/auctions/${auction.id}`, {
        timerSeconds: 0,
      });
      toast.success("Timer limit removed — bidding time is now unlimited");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update timer");
    }
  }, [effectiveLeagueId, auction]);

  const timerTone =
    auction?.status === "PAUSED"
      ? "text-kp-amber border-kp-amber/30 bg-kp-amber-bg"
      : isUnlimitedTime
      ? "text-kp-emerald border-kp-emerald/30 bg-kp-emerald-bg/50"
      : remainingSeconds <= 5
      ? "text-kp-red border-kp-red/35 bg-kp-red-bg"
      : remainingSeconds <= 10
      ? "text-kp-amber border-kp-amber/30 bg-kp-amber-bg"
      : "text-kp-text border-kp-border-strong bg-kp-surface-elevated";

  const isMyTeamLeading = Boolean(
    myTeam && currentLot?.highestBidTeamId === myTeam.id
  );
  const myTeamSquadFull = Boolean(
    myTeam &&
      auction?.maxSquadSize &&
      (myTeam.squadSize ?? 0) >= auction.maxSquadSize
  );
  const myTeamInsufficientPurse = Boolean(
    myTeam && myTeam.remainingPurse < nextMinimumBid
  );

  const canOwnerBid = Boolean(
    auction?.biddingMode === "TEAM_OWNER" &&
      auction.status === "LIVE" &&
      currentLot?.status === "ACTIVE" &&
      myTeam &&
      !isMaxBidReached &&
      !isMyTeamLeading &&
      !myTeamSquadFull &&
      !myTeamInsufficientPurse &&
      !isMutating
  );

  const auctioneerProposedAmount = Number(customBid) || nextMinimumBid;
  const exceedsMaxCap = Boolean(
    maxBidCap !== null && auctioneerProposedAmount > maxBidCap
  );
  const canAuctioneerBid = Boolean(
    auction?.biddingMode === "AUCTIONEER" &&
      auction.status === "LIVE" &&
      currentLot?.status === "ACTIVE" &&
      !isMaxBidReached &&
      !exceedsMaxCap &&
      selectedAuctioneerTeam &&
      currentLot.highestBidTeamId !== selectedAuctioneerTeam.id &&
      selectedAuctioneerTeam.remainingPurse >= auctioneerProposedAmount &&
      !(
        auction.maxSquadSize &&
        (selectedAuctioneerTeam.squadSize ?? 0) >= auction.maxSquadSize
      ) &&
      auctioneerProposedAmount >= nextMinimumBid &&
      !isMutating
  );

  return (
    <AppShell
      wide
      title={auction?.name ?? "Live Auction Room"}
      subtitle={
        auction
          ? auction.biddingMode === "TEAM_OWNER"
            ? "Team Owner Bidding Mode · Real-Time Sync"
            : "Auctioneer-Controlled Bidding Mode · Real-Time Sync"
          : "Connecting to auction room..."
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <StatusIndicator status={connectionStatus} />
          {auction && (
            <Link to={`/auctions/${auction.id}/display`} className="hidden sm:inline-flex">
              <Button size="sm" variant="outline">
                <Monitor className="h-3.5 w-3.5" />
                <span>Projector View</span>
              </Button>
            </Link>
          )}
        </div>
      }
    >
      {isLoading ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <Skeleton className="h-[420px] lg:col-span-8" />
          <Skeleton className="h-[420px] lg:col-span-4" />
        </div>
      ) : !auction ? (
        <EmptyState
          icon={<Gavel className="h-5 w-5" />}
          title="Auction room unavailable"
          description="Verify your active league selection or return to the auctions list."
          action={
            <Link to="/auctions">
              <Button variant="secondary">Back to Auctions</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5 pb-24 lg:pb-0">
          {/* Mobile Projector View Button (kept outside crowded top navbar on small screens) */}
          <div className="sm:hidden">
            <Link to={`/auctions/${auction.id}/display`} className="block">
              <Button size="sm" variant="outline" className="w-full justify-center">
                <Monitor className="h-4 w-4" />
                Projector View
              </Button>
            </Link>
          </div>

          {/* Control Strip + Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-kp-border bg-kp-surface px-4 py-3">
            <div className="flex flex-wrap items-center gap-2.5">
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
                dot={auction.status === "LIVE"}
              >
                {auction.status}
              </Badge>
              <Badge variant="neutral">
                {auction.biddingMode === "TEAM_OWNER"
                  ? "Team Owner Mode"
                  : "Auctioneer Mode"}
              </Badge>
              <span className="inline-flex flex-wrap items-center gap-1.5 text-xs text-kp-text-muted tabular-nums">
                {auction.useBidSlabs ? (
                  <>
                    <span>Slab Increment: +</span>
                    <CurrencyAmount amount={activeIncrement} compact />
                    <span>· Max</span>
                    <CurrencyAmount amount={maxBidCap} compact />
                  </>
                ) : (
                  <>
                    <span>Increment:</span>
                    <CurrencyAmount amount={auction.bidIncrement} />
                  </>
                )}
              </span>
            </div>

            {canControlAuction && (
              <div className="flex flex-wrap items-center gap-2">
                {auction.status === "DRAFT" && (
                  <Button
                    size="sm"
                    variant="success"
                    loading={isMutating}
                    onClick={() => void runLifecycleAction("start")}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Start Auction
                  </Button>
                )}
                {auction.status === "LIVE" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={isMutating}
                    onClick={() => void runLifecycleAction("pause")}
                  >
                    <Pause className="h-3.5 w-3.5" />
                    Pause
                  </Button>
                )}
                {auction.status === "PAUSED" && (
                  <Button
                    size="sm"
                    variant="success"
                    loading={isMutating}
                    onClick={() => void runLifecycleAction("resume")}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Resume
                  </Button>
                )}
                {auction.status === "LIVE" && !currentLot && (
                  <Button
                    size="sm"
                    loading={isMutating}
                    onClick={() => void runLifecycleAction("next-lot")}
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    Next Player
                  </Button>
                )}
                {auction.status !== "COMPLETED" && auction.timerSeconds > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isMutating}
                    onClick={() => void removeTimeLimit()}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    Make Unlimited
                  </Button>
                )}
                {auction.status !== "DRAFT" && (
                  <Button
                    size="sm"
                    variant={auction.status === "PAUSED" ? "secondary" : "outline"}
                    disabled={isMutating}
                    onClick={() => setConfirmResetOpen(true)}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Auction
                  </Button>
                )}
                {auction.status !== "COMPLETED" && (
                  <Button
                    size="sm"
                    variant="destructive"
                    loading={isMutating}
                    onClick={() => setConfirmEndOpen(true)}
                  >
                    <Flag className="h-3.5 w-3.5" />
                    End Auction
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Outcome Toast Banner (SOLD / UNSOLD) */}
          {outcomeBanner && (
            <div
              className={cn(
                "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold",
                outcomeBanner.outcome === "SOLD"
                  ? "border-kp-emerald/40 bg-kp-emerald-bg text-kp-emerald"
                  : "border-kp-red/40 bg-kp-red-bg text-kp-red"
              )}
            >
              <div className="flex items-center gap-2.5">
                {outcomeBanner.outcome === "SOLD" ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0" />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0" />
                )}
                <span>
                  {outcomeBanner.outcome === "SOLD" ? (
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span>
                        {outcomeBanner.playerName} SOLD to {outcomeBanner.teamName} for
                      </span>
                      <CurrencyAmount amount={outcomeBanner.finalPrice} />
                    </span>
                  ) : (
                    `${outcomeBanner.playerName} went UNSOLD`
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Main Grid: Active Lot + Bidding Console (left 8 cols) & Teams/Activity (right 4 cols) */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left 8 columns */}
            <div className="space-y-5 lg:col-span-8">
              {auction.status === "COMPLETED" ? (
                <Card padding="lg" className="text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-kp-emerald/30 bg-kp-emerald-bg text-kp-emerald">
                    <Trophy className="h-6 w-6" />
                  </div>
                  <h2 className="mt-4 text-xl font-bold text-kp-text">
                    Auction Completed
                  </h2>
                  <p className="mt-1 text-[13px] text-kp-text-secondary">
                    All queued player lots have concluded. Review final acquisitions and
                    purse summaries in Reports.
                  </p>
                  <div className="mt-5 flex justify-center gap-3">
                    <Link to="/reports">
                      <Button>View Auction Results</Button>
                    </Link>
                    <Link to={`/auctions/${auction.id}/config`}>
                      <Button variant="outline">Re-auction Unsold Players</Button>
                    </Link>
                  </div>
                </Card>
              ) : !currentLot ? (
                <EmptyState
                  icon={<Gavel className="h-5 w-5" />}
                  title={
                    auction.status === "DRAFT"
                      ? "Auction has not started yet"
                      : "Waiting for next player lot"
                  }
                  description={
                    auction.status === "DRAFT"
                      ? "Press Start Auction when teams and players are ready."
                      : "Activate the next pending lot to continue bidding."
                  }
                />
              ) : (
                <>
                  {/* Active Player + Current Bid Hero + Countdown */}
                  <Card variant="elevated" padding="lg">
                    <div className="flex flex-col gap-4 sm:gap-6 md:flex-row md:items-center md:justify-between">
                      {/* Active Player Identity */}
                      <div className="flex min-w-0 items-start gap-3.5 sm:gap-4">
                        {currentLot.player.imageUrl ? (
                          <img
                            src={currentLot.player.imageUrl}
                            alt={currentLot.player.name}
                            className="h-16 w-16 shrink-0 rounded-2xl border border-kp-border-strong object-cover sm:h-20 sm:w-20"
                          />
                        ) : (
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-kp-border-strong bg-kp-surface text-lg font-bold text-kp-text sm:h-20 sm:w-20 sm:text-xl">
                            {getInitials(currentLot.player.name)}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <Badge variant="active">Lot #{currentLot.lotNumber}</Badge>
                            <Badge variant="neutral">{currentLot.player.role}</Badge>
                            {currentLot.player.category && (
                              <Badge variant="neutral">
                                {currentLot.player.category}
                              </Badge>
                            )}
                          </div>
                          <h2 className="mt-1.5 truncate text-xl font-bold tracking-tight text-kp-text sm:mt-2 sm:text-2xl md:text-[32px]">
                            {currentLot.player.name}
                          </h2>
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-kp-text-secondary tabular-nums">
                            <span>Base Price:</span>
                            <CurrencyAmount amount={currentLot.basePrice} />
                            <span>
                              · Matches{" "}
                              {statText(currentLot.player.statistics, ["matches"])} · Runs{" "}
                              {statText(currentLot.player.statistics, ["runs"])} · Wickets{" "}
                              {statText(currentLot.player.statistics, ["wickets"])}
                            </span>
                          </p>
                        </div>
                      </div>

                      {/* Server-Authoritative Countdown Timer */}
                      <div
                        className={cn(
                          "flex shrink-0 items-center gap-3 rounded-xl border px-4 py-3",
                          timerTone
                        )}
                      >
                        <Clock className="h-5 w-5" />
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-[0.08em]">
                            {auction.status === "PAUSED"
                              ? "Paused"
                              : isUnlimitedTime
                              ? "Bidding Time"
                              : "Time Left"}
                          </div>
                          <div className="text-2xl font-bold leading-none tabular-nums">
                            {isUnlimitedTime && auction.status !== "PAUSED"
                              ? "Unlimited"
                              : auction.status === "PAUSED" && auction.timerSeconds === 0
                              ? "Unlimited"
                              : `${remainingSeconds}s`}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Current Highest Bid Hero */}
                    <div
                      key={bidPulseKey}
                      className="mt-6 grid gap-4 rounded-xl border border-kp-border-strong bg-kp-surface p-5 sm:grid-cols-2 sm:items-center"
                    >
                      <div>
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-kp-text-muted">
                          {currentLot.currentBid > 0
                            ? "Current Highest Bid"
                            : "Opening Base Bid"}
                        </div>
                        <div className="mt-1 text-4xl font-bold tracking-tight text-kp-emerald tabular-nums md:text-[44px]">
                          <CurrencyAmount
                            amount={
                              currentLot.currentBid > 0
                                ? currentLot.currentBid
                                : currentLot.basePrice
                            }
                          />
                        </div>
                      </div>

                      <div className="sm:text-right">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-kp-text-muted">
                          Highest Bidding Team
                        </div>
                        {currentLot.highestBidTeam ? (
                          <div className="mt-1 inline-flex items-center gap-2 rounded-lg border border-kp-emerald/30 bg-kp-emerald-bg px-3 py-1.5 text-sm font-semibold text-kp-emerald">
                            <span>{currentLot.highestBidTeam.name}</span>
                          </div>
                        ) : (
                          <div className="mt-1 text-sm font-medium text-kp-text-secondary">
                            Awaiting opening bid
                          </div>
                        )}
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-kp-text-muted tabular-nums sm:justify-end">
                          {isMaxBidReached && maxBidCap !== null ? (
                            <>
                              <span>Maximum bid reached (</span>
                              <CurrencyAmount amount={maxBidCap} />
                              <span>)</span>
                            </>
                          ) : (
                            <>
                              <span>Next valid bid:</span>
                              <CurrencyAmount amount={nextMinimumBid} />
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>

                  {/* Option B: Auctioneer-Controlled Bidding Console (1-Tap) */}
                  {auction.biddingMode === "AUCTIONEER" && canControlAuction && (
                    <Card>
                      <CardHeader>
                        <div>
                          <CardTitle>1-Tap Team Bidding</CardTitle>
                          <CardDescription>
                            {isMaxBidReached && maxBidCap !== null ? (
                              <span className="inline-flex flex-wrap items-center gap-1 font-semibold text-kp-amber tabular-nums">
                                <span>Maximum bid limit of</span>
                                <CurrencyAmount amount={maxBidCap} />
                                <span>reached — mark SOLD when ready.</span>
                              </span>
                            ) : (
                              <span className="inline-flex flex-wrap items-center gap-1">
                                <span>Click any team name to immediately record a bid of</span>
                                <CurrencyAmount
                                  amount={nextMinimumBid}
                                  className="font-semibold text-kp-text"
                                />
                                {auction.useBidSlabs && (
                                  <span className="inline-flex items-center gap-0.5 text-kp-text-muted tabular-nums">
                                    <span>(+</span>
                                    <CurrencyAmount amount={activeIncrement} compact />
                                    <span>slab)</span>
                                  </span>
                                )}
                                <span>.</span>
                              </span>
                            )}
                          </CardDescription>
                        </div>
                        <Badge variant="active">1-Tap Mode</Badge>
                      </CardHeader>

                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {teams.map((team) => {
                          const isLeading = currentLot.highestBidTeamId === team.id;
                          const isBiddingThisTeam = biddingTeamId === team.id;
                          const squadFull = Boolean(
                            auction.maxSquadSize &&
                              (team.squadSize ?? 0) >= auction.maxSquadSize
                          );
                          const cannotAfford =
                            !isMaxBidReached && team.remainingPurse < nextMinimumBid;
                          const canTapTeam =
                            auction.status === "LIVE" &&
                            currentLot.status === "ACTIVE" &&
                            !isMaxBidReached &&
                            !isLeading &&
                            !cannotAfford &&
                            !squadFull &&
                            !isMutating;

                          return (
                            <button
                              key={team.id}
                              type="button"
                              disabled={!canTapTeam}
                              onClick={async () => {
                                setSelectedTeamId(team.id);
                                setBiddingTeamId(team.id);
                                try {
                                  await placeBid({
                                    teamId: team.id,
                                    lotId: currentLot.id,
                                    expectedCurrentBid: currentLot.currentBid,
                                    amount: nextMinimumBid,
                                  });
                                } finally {
                                  setBiddingTeamId(null);
                                }
                              }}
                              className={cn(
                                "flex flex-col rounded-xl border p-3 text-left transition-all duration-150",
                                isLeading
                                  ? "border-kp-emerald/45 bg-kp-emerald-bg/45 cursor-default"
                                  : canTapTeam
                                  ? "border-kp-border-strong bg-kp-surface-muted hover:border-kp-emerald/60 hover:bg-kp-surface-hover active:scale-[0.985] cursor-pointer"
                                  : "border-kp-border bg-kp-surface-muted/60 opacity-55 cursor-not-allowed"
                              )}
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <span className="truncate text-[13px] font-semibold text-kp-text">
                                  {team.name}
                                </span>
                                {isBiddingThisTeam ? (
                                  <Badge variant="active">Bidding...</Badge>
                                ) : isLeading ? (
                                  <Badge variant="live">Leading</Badge>
                                ) : isMaxBidReached ? (
                                  <Badge variant="paused">Max Cap</Badge>
                                ) : squadFull ? (
                                  <Badge variant="neutral">Full</Badge>
                                ) : cannotAfford ? (
                                  <Badge variant="unsold">Low Purse</Badge>
                                ) : (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-kp-primary/15 px-2 py-0.5 text-[11px] font-semibold text-kp-text tabular-nums">
                                    <span>Bid</span>
                                    <CurrencyAmount amount={nextMinimumBid} compact />
                                  </span>
                                )}
                              </div>
                              <div
                                className={cn(
                                  "mt-1 flex flex-wrap items-center gap-1 text-xs tabular-nums",
                                  cannotAfford ? "text-kp-red" : "text-kp-text-secondary"
                                )}
                              >
                                <span>Purse:</span>
                                <CurrencyAmount amount={team.remainingPurse} compact />
                                <span>· {team.squadSize ?? 0} players</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-4 flex flex-col gap-3 rounded-xl border border-kp-border bg-kp-surface-muted px-3.5 py-3 sm:flex-row sm:items-end sm:justify-between">
                        <div className="grid w-full grid-cols-1 gap-2.5 sm:flex sm:flex-1 sm:flex-wrap sm:items-end sm:gap-2">
                          <div className="w-full sm:w-auto sm:min-w-[11rem]">
                            <label
                              htmlFor="auctioneer-jump-team"
                              className="mb-1 block text-[11px] font-medium text-kp-text-muted"
                            >
                              Custom Jump Bid Team
                            </label>
                            <select
                              id="auctioneer-jump-team"
                              value={selectedTeamId}
                              onChange={(e) => setSelectedTeamId(e.target.value)}
                              className="h-9 w-full rounded-lg border border-kp-border-strong bg-kp-surface px-2.5 text-xs font-medium text-kp-text"
                            >
                              <option value="">Select team</option>
                              {teams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-end gap-2">
                            <div className="flex-1 sm:flex-initial">
                              <label
                                htmlFor="auctioneer-bid-input"
                                className="mb-1 flex items-center gap-1 text-[11px] font-medium text-kp-text-muted"
                              >
                                <span>Amount (</span>
                                <GoldenCoinIcon className="h-3 w-3" />
                                <span>)</span>
                              </label>
                              <input
                                id="auctioneer-bid-input"
                                type="number"
                                value={customBid}
                                onChange={(e) => setCustomBid(e.target.value)}
                                className="h-9 w-full rounded-lg border border-kp-border-strong bg-kp-surface px-2.5 text-xs font-semibold text-kp-text tabular-nums sm:w-32"
                              />
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={isMaxBidReached}
                              onClick={() => {
                                const stepped = auctioneerProposedAmount + activeIncrement;
                                setCustomBid(
                                  String(
                                    maxBidCap !== null
                                      ? Math.min(stepped, maxBidCap)
                                      : stepped
                                  )
                                );
                              }}
                            >
                              <span>+</span>
                              <CurrencyAmount amount={activeIncrement} compact />
                            </Button>
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full shrink-0 sm:w-auto"
                          disabled={!canAuctioneerBid}
                          loading={isMutating && biddingTeamId === null}
                          onClick={() =>
                            void placeBid({
                              teamId: selectedTeamId,
                              lotId: currentLot.id,
                              expectedCurrentBid: currentLot.currentBid,
                              amount: auctioneerProposedAmount,
                            })
                          }
                        >
                          <Gavel className="h-3.5 w-3.5" />
                          {selectedAuctioneerTeam
                            ? `Jump Bid for ${selectedAuctioneerTeam.shortName || selectedAuctioneerTeam.name}`
                            : "Place Jump Bid"}
                        </Button>
                      </div>
                    </Card>
                  )}

                  {/* Option A: Team Owner Desktop Panel */}
                  {auction.biddingMode === "TEAM_OWNER" && myTeam && (
                    <Card className="hidden lg:block">
                      <CardHeader>
                        <div>
                          <CardTitle>My Team Bidding ({myTeam.name})</CardTitle>
                          <CardDescription className="flex flex-wrap items-center gap-1.5 tabular-nums">
                            <span>Remaining Purse:</span>
                            <CurrencyAmount amount={myTeam.remainingPurse} />
                            <span>
                              · Squad: {myTeam.squadSize ?? 0}
                              {auction.maxSquadSize ? ` / ${auction.maxSquadSize}` : ""}
                            </span>
                          </CardDescription>
                        </div>
                        {isMyTeamLeading ? (
                          <Badge variant="live" dot>
                            Leading Bid
                          </Badge>
                        ) : currentLot.highestBidTeamId ? (
                          <Badge variant="active">Outbid</Badge>
                        ) : null}
                      </CardHeader>

                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex flex-wrap items-center gap-1 text-xs text-kp-text-secondary">
                          {isMaxBidReached && maxBidCap !== null ? (
                            <>
                              <span>Maximum bid of</span>
                              <CurrencyAmount amount={maxBidCap} />
                              <span>reached.</span>
                            </>
                          ) : isMyTeamLeading ? (
                            "Your team currently holds the highest bid for this player."
                          ) : myTeamSquadFull ? (
                            "Maximum squad size reached."
                          ) : myTeamInsufficientPurse ? (
                            "Insufficient remaining purse for the next bid."
                          ) : (
                            <>
                              <span>Click below to place the next confirmed bid of</span>
                              <CurrencyAmount amount={nextMinimumBid} />
                              <span>.</span>
                            </>
                          )}
                        </div>

                        <Button
                          size="auction"
                          variant="success"
                          disabled={!canOwnerBid}
                          loading={isMutating}
                          onClick={() =>
                            void placeBid({
                              teamId: myTeam.id,
                              lotId: currentLot.id,
                              expectedCurrentBid: currentLot.currentBid,
                              amount: nextMinimumBid,
                            })
                          }
                        >
                          <Gavel className="h-5 w-5" />
                          {isMaxBidReached && maxBidCap !== null ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span>MAX</span>
                              <CurrencyAmount amount={maxBidCap} compact />
                              <span>REACHED</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5">
                              <span>BID</span>
                              <CurrencyAmount amount={nextMinimumBid} />
                            </span>
                          )}
                        </Button>
                      </div>
                    </Card>
                  )}

                  {/* Admin / Auctioneer Finalization + Manual Correction Controls */}
                  {canControlAuction && currentLot.status === "ACTIVE" && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-end gap-2 rounded-xl border border-kp-border bg-kp-surface px-3.5 py-3 sm:gap-2.5 sm:px-4">
                        <span className="hidden text-xs text-kp-text-secondary sm:mr-auto sm:inline">
                          Hammer & quick corrections
                        </span>
                        <Button
                          variant="outline"
                          size="md"
                          className="flex-1 sm:flex-none"
                          disabled={
                            isMutating ||
                            (!currentLot.highestBidTeamId && currentLot.currentBid === 0)
                          }
                          loading={isMutating && pendingAction === "undo-bid"}
                          onClick={() =>
                            void runLifecycleAction("undo-bid", {
                              lotId: currentLot.id,
                            })
                          }
                        >
                          <Undo2 className="h-4 w-4" />
                          Undo Last Bid
                        </Button>
                        <Button
                          variant="destructive"
                          size="md"
                          className="flex-1 sm:flex-none"
                          disabled={isMutating}
                          loading={isMutating && pendingAction === "unsold"}
                          onClick={() =>
                            void runLifecycleAction("unsold", {
                              lotId: currentLot.id,
                              autoAdvance: true,
                            })
                          }
                        >
                          <XCircle className="h-4 w-4" />
                          Mark UNSOLD
                        </Button>
                        <Button
                          variant="success"
                          size="md"
                          className="w-full sm:w-auto"
                          disabled={!currentLot.highestBidTeamId || isMutating}
                          loading={
                            isMutating &&
                            (pendingAction === "sold" ||
                              (biddingTeamId === null && pendingAction === null))
                          }
                          onClick={() =>
                            void runLifecycleAction("sold", {
                              lotId: currentLot.id,
                              autoAdvance: true,
                            })
                          }
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {currentLot.highestBidTeam ? (
                            <span className="inline-flex items-center gap-1">
                              <span>
                                SOLD to{" "}
                                {currentLot.highestBidTeam.shortName ||
                                  currentLot.highestBidTeam.name}
                              </span>
                              <span>(</span>
                              <CurrencyAmount amount={currentLot.currentBid} compact />
                              <span>)</span>
                            </span>
                          ) : (
                            "SOLD"
                          )}
                        </Button>
                      </div>

                      {/* Manual Team & Price Correction (Works in LIVE or PAUSED, any mode) */}
                      <div className="flex flex-col gap-3 rounded-xl border border-kp-border bg-kp-surface px-3.5 py-3.5 sm:flex-row sm:items-end sm:justify-between sm:px-4">
                        <div className="grid w-full grid-cols-1 gap-2.5 sm:flex sm:flex-1 sm:flex-wrap sm:items-end">
                          <div className="w-full sm:w-auto sm:min-w-[13rem]">
                            <label
                              htmlFor="manual-override-team"
                              className="mb-1 block text-[11px] font-medium text-kp-text-muted"
                            >
                              Manual Team Correction
                            </label>
                            <select
                              id="manual-override-team"
                              value={overrideTeamId}
                              onChange={(e) => {
                                const nextTeam = e.target.value;
                                setOverrideTeamId(nextTeam);
                                if (!nextTeam) {
                                  setOverrideAmount("0");
                                } else if (!overrideAmount || Number(overrideAmount) <= 0) {
                                  setOverrideAmount(
                                    String(currentLot.currentBid || currentLot.basePrice)
                                  );
                                }
                              }}
                              className="h-9 w-full rounded-lg border border-kp-border-strong bg-kp-surface-muted px-2.5 text-xs font-medium text-kp-text"
                            >
                              <option value="">No leading team (Reset to 0)</option>
                              {teams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} ({t.remainingPurse.toLocaleString("en-IN")})
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="w-full sm:w-36">
                            <label
                              htmlFor="manual-override-amount"
                              className="mb-1 flex items-center gap-1 text-[11px] font-medium text-kp-text-muted"
                            >
                              <span>Exact Price (</span>
                              <GoldenCoinIcon className="h-3 w-3" />
                              <span>)</span>
                            </label>
                            <input
                              id="manual-override-amount"
                              type="number"
                              min={0}
                              disabled={!overrideTeamId}
                              value={overrideTeamId ? overrideAmount : "0"}
                              onChange={(e) => setOverrideAmount(e.target.value)}
                              className="h-9 w-full rounded-lg border border-kp-border-strong bg-kp-surface-muted px-2.5 text-xs font-semibold text-kp-text tabular-nums disabled:opacity-50"
                            />
                          </div>
                        </div>

                        <Button
                          size="sm"
                          variant="secondary"
                          className="w-full shrink-0 sm:w-auto"
                          disabled={
                            isMutating ||
                            (Boolean(overrideTeamId) &&
                              (!Number.isFinite(Number(overrideAmount)) ||
                                Number(overrideAmount) <= 0))
                          }
                          loading={isMutating && pendingAction === "override-bid"}
                          onClick={() =>
                            void runLifecycleAction("override-bid", {
                              lotId: currentLot.id,
                              teamId: overrideTeamId || null,
                              amount: overrideTeamId ? Math.round(Number(overrideAmount)) : 0,
                            })
                          }
                        >
                          <Gavel className="h-3.5 w-3.5" />
                          {overrideTeamId ? "Apply Manual Bid" : "Clear Current Bid"}
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Upcoming Queue Preview — strictly restricted to Auctioneer */}
              {isAuctioneer && (
                <Card>
                  <CardHeader>
                    <div>
                      <CardTitle>Upcoming Queue</CardTitle>
                      <CardDescription>
                        Next players scheduled in this auction.
                      </CardDescription>
                    </div>
                    <Badge variant="neutral">{upcomingLots.length} pending</Badge>
                  </CardHeader>
                  {upcomingLots.length === 0 ? (
                    <p className="text-[13px] text-kp-text-muted">
                      No more pending players in the queue.
                    </p>
                  ) : (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {upcomingLots.slice(0, 6).map((lot) => (
                        <div
                          key={lot.id}
                          className="flex items-center justify-between rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2.5 text-[13px]"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-kp-text">
                              #{lot.lotNumber} {lot.player.name}
                            </div>
                            <div className="text-[11px] text-kp-text-muted">
                              {lot.player.role}
                            </div>
                          </div>
                          <CurrencyAmount
                            amount={lot.basePrice}
                            compact
                            className="shrink-0 font-medium"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              )}
            </div>

            {/* Right 4 columns: Team Standings + Live Activity Feed */}
            <div className="space-y-5 lg:col-span-4">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Participating Teams</CardTitle>
                    <CardDescription>Live purse &amp; squad status</CardDescription>
                  </div>
                  <Users className="h-4 w-4 text-kp-text-muted" />
                </CardHeader>
                <div className="space-y-2.5">
                  {teams.map((team) => {
                    const isLeading = currentLot?.highestBidTeamId === team.id;
                    return (
                      <div
                        key={team.id}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-[13px] transition-colors",
                          isLeading
                            ? "border-kp-emerald/45 bg-kp-emerald-bg"
                            : "border-kp-border bg-kp-surface-muted"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-kp-text">
                            <span className="truncate">{team.name}</span>
                            {isLeading && <Badge variant="live">Lead</Badge>}
                          </div>
                          <div className="text-[11px] text-kp-text-muted tabular-nums">
                            Squad: {team.squadSize ?? 0}
                          </div>
                        </div>
                        <CurrencyAmount
                          amount={team.remainingPurse}
                          compact
                          className="shrink-0 text-right font-bold text-kp-text"
                        />
                      </div>
                    );
                  })}
                </div>
              </Card>

              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Bid Activity Feed</CardTitle>
                    <CardDescription>Confirmed bids for current lot</CardDescription>
                  </div>
                </CardHeader>
                {(currentLot?.bids?.length ?? 0) === 0 ? (
                  <p className="text-[13px] text-kp-text-muted">
                    No bids placed yet on the active lot.
                  </p>
                ) : (
                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {currentLot?.bids?.map((bid) => (
                      <div
                        key={bid.id}
                        className="flex items-center justify-between rounded-lg border border-kp-border bg-kp-surface-muted px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-kp-text">
                            {bid.team?.name ?? "Team"}
                          </div>
                          <div className="text-[11px] text-kp-text-muted">
                            {bid.placedByUser?.name ?? "Bidder"} ·{" "}
                            {formatTime(bid.createdAt)}
                          </div>
                        </div>
                        <CurrencyAmount
                          amount={bid.amount}
                          className="shrink-0 font-bold text-kp-emerald"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </div>

          {/* Mobile-First Sticky Team Owner Bid Bar (Section 10.9) */}
          {auction.biddingMode === "TEAM_OWNER" && myTeam && currentLot && (
            <div className="kp-glass-strong fixed inset-x-0 bottom-0 z-40 border-t p-3 lg:hidden">
              <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-kp-text">
                    <span className="truncate">{myTeam.name}</span>
                    {isMyTeamLeading && <Badge variant="live">Leading</Badge>}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-kp-text-secondary tabular-nums">
                    <span>Purse:</span>
                    <CurrencyAmount amount={myTeam.remainingPurse} compact />
                    <span>· Squad: {myTeam.squadSize ?? 0}</span>
                  </div>
                  {(myTeamInsufficientPurse || myTeamSquadFull || isMaxBidReached) && (
                    <div className="mt-0.5 flex items-center gap-1 text-[11px] text-kp-red">
                      <AlertCircle className="h-3 w-3" />
                      {isMaxBidReached
                        ? "Max bid reached"
                        : myTeamSquadFull
                        ? "Squad full"
                        : "Insufficient purse"}
                    </div>
                  )}
                </div>

                <Button
                  size="auction"
                  variant="success"
                  disabled={!canOwnerBid}
                  loading={isMutating}
                  onClick={() =>
                    void placeBid({
                      teamId: myTeam.id,
                      lotId: currentLot.id,
                      expectedCurrentBid: currentLot.currentBid,
                      amount: nextMinimumBid,
                    })
                  }
                >
                  {isMaxBidReached && maxBidCap !== null ? (
                    <span className="inline-flex items-center gap-1">
                      <span>MAX</span>
                      <CurrencyAmount amount={maxBidCap} compact />
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <span>BID</span>
                      <CurrencyAmount amount={nextMinimumBid} compact />
                    </span>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Confirm Reset Auction Dialog */}
          <Dialog
            open={confirmResetOpen}
            onClose={() => setConfirmResetOpen(false)}
            title="Reset entire auction?"
            description="All progress in this auction will be reverted back to the starting state."
          >
            <div className="space-y-4">
              <div className="rounded-xl border border-kp-amber/35 bg-kp-amber-bg p-3.5 text-xs text-kp-amber">
                Resetting this auction will:
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>Delete all placed bids and purchase records for this auction</li>
                  <li>Mark all sold & unsold players as AVAILABLE again</li>
                  <li>Empty team acquisitions from this auction and restore team purses</li>
                  <li>Return the auction back to DRAFT so you can start fresh</li>
                </ul>
              </div>

              <div className="flex justify-end gap-2.5">
                <Button variant="outline" onClick={() => setConfirmResetOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  loading={isMutating}
                  onClick={async () => {
                    await runLifecycleAction("reset");
                    setConfirmResetOpen(false);
                  }}
                >
                  <RotateCcw className="h-4 w-4" />
                  Confirm Reset Auction
                </Button>
              </div>
            </div>
          </Dialog>

          {/* Confirm End Auction Dialog */}
          <Dialog
            open={confirmEndOpen}
            onClose={() => setConfirmEndOpen(false)}
            title="End auction?"
            description="Ending the auction marks it COMPLETED and closes bidding."
          >
            <div className="space-y-4">
              {currentLot?.status === "ACTIVE" && currentLot.highestBidTeamId ? (
                <div className="rounded-xl border border-kp-amber/35 bg-kp-amber-bg p-3.5 text-xs text-kp-amber">
                  <strong>{currentLot.player.name}</strong> currently has an active bid of{" "}
                  <strong className="tabular-nums">
                    <CurrencyAmount amount={currentLot.currentBid} />
                  </strong>{" "}
                  by <strong>{currentLot.highestBidTeam?.name ?? "a team"}</strong>. Please
                  Confirm SOLD or Mark UNSOLD on the active lot before ending the auction.
                </div>
              ) : (
                <div className="rounded-xl border border-kp-border bg-kp-surface-muted p-3.5 text-[13px] text-kp-text-secondary">
                  {upcomingLots.length > 0 ? (
                    <span>
                      There {upcomingLots.length === 1 ? "is" : "are"}{" "}
                      <strong className="text-kp-text tabular-nums">
                        {upcomingLots.length}
                      </strong>{" "}
                      remaining pending lot{upcomingLots.length === 1 ? "" : "s"} in the
                      queue. Unbid players will remain available.
                    </span>
                  ) : (
                    <span>All lots in this auction will be finalized as completed.</span>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2.5">
                <Button variant="outline" onClick={() => setConfirmEndOpen(false)}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  disabled={Boolean(
                    currentLot?.status === "ACTIVE" && currentLot.highestBidTeamId
                  )}
                  loading={isMutating}
                  onClick={async () => {
                    await runLifecycleAction("complete");
                    setConfirmEndOpen(false);
                  }}
                >
                  Confirm End Auction
                </Button>
              </div>
            </div>
          </Dialog>
        </div>
      )}
    </AppShell>
  );
}

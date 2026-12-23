import { useMemo } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Gavel,
  Trophy,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "@/components/ui/Badge";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { useLeague } from "@/context/LeagueContext";
import { useLiveAuction } from "@/hooks/useLiveAuction";
import {
  cn,
  formatCompactCurrency,
  formatCurrency,
  formatTime,
  getInitials,
} from "@/lib/utils";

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

export function PublicDisplayPage() {
  const { auctionId = "" } = useParams<{ auctionId: string }>();
  const { activeLeagueId, leagues } = useLeague();
  const resolvedLeagueId = activeLeagueId ?? leagues[0]?.id ?? null;

  const {
    liveState,
    isLoading,
    connectionStatus,
    remainingSeconds,
    bidPulseKey,
    outcomeBanner,
  } = useLiveAuction(resolvedLeagueId, auctionId);

  const auction = liveState?.auction;
  const teams = useMemo(() => liveState?.teams ?? [], [liveState?.teams]);
  const currentLot = auction?.currentLot ?? null;

  const isUnlimitedTime = Boolean(
    auction &&
      (auction.timerSeconds === 0 ||
        (auction.status !== "PAUSED" && currentLot && !currentLot.deadlineAt))
  );

  const timerTone =
    auction?.status === "PAUSED"
      ? "border-kp-amber/40 bg-kp-amber-bg text-kp-amber"
      : isUnlimitedTime
      ? "border-kp-emerald/35 bg-kp-emerald-bg/50 text-kp-emerald"
      : remainingSeconds <= 5
      ? "border-kp-red/45 bg-kp-red-bg text-kp-red"
      : remainingSeconds <= 10
      ? "border-kp-amber/40 bg-kp-amber-bg text-kp-amber"
      : "border-kp-border-strong bg-kp-surface-elevated text-kp-text";

  return (
    <div className="flex min-h-screen flex-col bg-kp-bg text-kp-text">
      {/* Minimal Projector Header */}
      <header className="kp-glass-strong sticky top-0 z-20 flex h-16 items-center justify-between border-b px-6 lg:px-10">
        <div className="flex items-center gap-5">
          <BrandLogo />
          <div className="hidden h-6 w-px bg-kp-border-strong sm:block" />
          <div className="hidden sm:block">
            <div className="text-sm font-semibold text-kp-text">
              {auction?.name ?? "Live Auction Display"}
            </div>
            <div className="text-[11px] text-kp-text-muted">
              {auction?.biddingMode === "TEAM_OWNER"
                ? "Team Owner Bidding"
                : "Auctioneer-Controlled Bidding"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {auction && (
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
          )}
          <StatusIndicator status={connectionStatus} />
          <Link to={auction ? `/auctions/${auction.id}/live` : "/auctions"}>
            <Button size="sm" variant="ghost">
              <ArrowLeft className="h-3.5 w-3.5" />
              Exit Display
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Projector Canvas */}
      <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 p-6 lg:p-10">
        {isLoading ? (
          <div className="grid gap-6 lg:grid-cols-12">
            <Skeleton className="h-[480px] lg:col-span-8" />
            <Skeleton className="h-[480px] lg:col-span-4" />
          </div>
        ) : !auction ? (
          <EmptyState
            icon={<Gavel className="h-6 w-6" />}
            title="Auction unavailable"
            description="Select the matching league and launch the display from the Auctions hub."
          />
        ) : (
          <>
            {outcomeBanner && (
              <div
                className={cn(
                  "flex items-center justify-center gap-3 rounded-2xl border px-6 py-4 text-lg font-bold tracking-tight md:text-2xl",
                  outcomeBanner.outcome === "SOLD"
                    ? "border-kp-emerald/45 bg-kp-emerald-bg text-kp-emerald"
                    : "border-kp-red/45 bg-kp-red-bg text-kp-red"
                )}
              >
                {outcomeBanner.outcome === "SOLD" ? (
                  <CheckCircle2 className="h-7 w-7 shrink-0" />
                ) : (
                  <XCircle className="h-7 w-7 shrink-0" />
                )}
                <span>
                  {outcomeBanner.outcome === "SOLD"
                    ? `${outcomeBanner.playerName} SOLD to ${outcomeBanner.teamName} — ${formatCurrency(
                        outcomeBanner.finalPrice
                      )}`
                    : `${outcomeBanner.playerName} — UNSOLD`}
                </span>
              </div>
            )}

            <div className="grid flex-1 gap-6 lg:grid-cols-12">
              {/* Primary Showcase (8 cols) */}
              <div className="flex flex-col gap-6 lg:col-span-8">
                {auction.status === "COMPLETED" ? (
                  <Card
                    variant="elevated"
                    padding="lg"
                    className="flex flex-1 flex-col items-center justify-center py-16 text-center"
                  >
                    <Trophy className="h-14 w-14 text-kp-emerald" />
                    <h2 className="mt-5 text-3xl font-bold tracking-tight">
                      Auction Completed
                    </h2>
                    <p className="mt-2 max-w-md text-sm text-kp-text-secondary">
                      Final team purses and player acquisitions are updated on the
                      standings board.
                    </p>
                  </Card>
                ) : !currentLot ? (
                  <Card
                    variant="elevated"
                    padding="lg"
                    className="flex flex-1 flex-col items-center justify-center py-16 text-center"
                  >
                    <Gavel className="h-12 w-12 text-kp-text-muted" />
                    <h2 className="mt-4 text-2xl font-bold tracking-tight">
                      {auction.status === "DRAFT"
                        ? "Auction Starting Soon"
                        : "Preparing Next Player Lot"}
                    </h2>
                    <p className="mt-1.5 text-sm text-kp-text-secondary">
                      Waiting for the auctioneer to activate the next player.
                    </p>
                  </Card>
                ) : (
                  <Card
                    variant="elevated"
                    padding="lg"
                    className="flex flex-1 flex-col justify-between gap-8"
                  >
                    {/* Player Row + Timer */}
                    <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
                      <div className="flex items-center gap-6">
                        {currentLot.player.imageUrl ? (
                          <img
                            src={currentLot.player.imageUrl}
                            alt={currentLot.player.name}
                            className="h-28 w-28 shrink-0 rounded-2xl border border-kp-border-strong object-cover md:h-36 md:w-36"
                          />
                        ) : (
                          <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-2xl border border-kp-border-strong bg-kp-surface text-3xl font-bold md:h-36 md:w-36">
                            {getInitials(currentLot.player.name)}
                          </div>
                        )}

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="active">Lot #{currentLot.lotNumber}</Badge>
                            <Badge variant="neutral">{currentLot.player.role}</Badge>
                            {currentLot.player.category && (
                              <Badge variant="neutral">
                                {currentLot.player.category}
                              </Badge>
                            )}
                          </div>
                          <h1 className="mt-3 text-3xl font-bold tracking-tight text-kp-text md:text-5xl">
                            {currentLot.player.name}
                          </h1>
                          <div className="mt-3 flex flex-wrap gap-5 text-sm text-kp-text-secondary tabular-nums">
                            <span>
                              Base:{" "}
                              <strong className="text-kp-text">
                                {formatCurrency(currentLot.basePrice)}
                              </strong>
                            </span>
                            <span>
                              Matches:{" "}
                              <strong className="text-kp-text">
                                {statText(currentLot.player.statistics, ["matches"])}
                              </strong>
                            </span>
                            <span>
                              Runs:{" "}
                              <strong className="text-kp-text">
                                {statText(currentLot.player.statistics, ["runs"])}
                              </strong>
                            </span>
                            <span>
                              Wickets:{" "}
                              <strong className="text-kp-text">
                                {statText(currentLot.player.statistics, ["wickets"])}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div
                        className={cn(
                          "flex shrink-0 items-center gap-3.5 rounded-2xl border px-5 py-4",
                          timerTone
                        )}
                      >
                        <Clock className="h-7 w-7" />
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-[0.1em]">
                            {auction.status === "PAUSED"
                              ? "Paused"
                              : isUnlimitedTime
                              ? "Bidding Time"
                              : "Remaining"}
                          </div>
                          <div className="text-4xl font-bold leading-none tabular-nums">
                            {isUnlimitedTime && auction.status !== "PAUSED"
                              ? "Unlimited"
                              : auction.status === "PAUSED" && auction.timerSeconds === 0
                              ? "Unlimited"
                              : `${remainingSeconds}s`}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Hero Current Bid + Highest Bidder */}
                    <div
                      key={bidPulseKey}
                      className="grid gap-6 rounded-2xl border border-kp-border-strong bg-kp-surface p-6 md:grid-cols-2 md:items-center"
                    >
                      <div>
                        <div className="text-xs font-semibold uppercase tracking-[0.08em] text-kp-text-muted">
                          {currentLot.currentBid > 0
                            ? "Current Highest Bid"
                            : "Base Price"}
                        </div>
                        <div className="mt-2 text-5xl font-bold tracking-tight text-kp-emerald tabular-nums md:text-6xl">
                          {formatCurrency(
                            currentLot.currentBid > 0
                              ? currentLot.currentBid
                              : currentLot.basePrice
                          )}
                        </div>
                      </div>

                      <div className="md:text-right">
                        <div className="text-xs font-semibold uppercase tracking-[0.08em] text-kp-text-muted">
                          Highest Bidding Team
                        </div>
                        {currentLot.highestBidTeam ? (
                          <div className="mt-2 inline-flex items-center rounded-xl border border-kp-emerald/40 bg-kp-emerald-bg px-5 py-2.5 text-xl font-bold text-kp-emerald md:text-2xl">
                            {currentLot.highestBidTeam.name}
                          </div>
                        ) : (
                          <div className="mt-2 text-lg font-medium text-kp-text-secondary">
                            Awaiting Opening Bid
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Recent Activity Strip */}
                    <div>
                      <div className="mb-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-kp-text-muted">
                        Recent Bid Activity
                      </div>
                      {(currentLot.bids?.length ?? 0) === 0 ? (
                        <p className="text-sm text-kp-text-muted">
                          No bids placed yet on this lot.
                        </p>
                      ) : (
                        <div className="grid gap-2.5 sm:grid-cols-3">
                          {currentLot.bids?.slice(0, 3).map((bid) => (
                            <div
                              key={bid.id}
                              className="flex items-center justify-between rounded-xl border border-kp-border bg-kp-surface-muted px-3.5 py-2.5"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-sm font-semibold">
                                  {bid.team?.name ?? "Team"}
                                </div>
                                <div className="text-[11px] text-kp-text-muted tabular-nums">
                                  {formatTime(bid.createdAt)}
                                </div>
                              </div>
                              <div className="shrink-0 text-sm font-bold text-kp-emerald tabular-nums">
                                {formatCompactCurrency(bid.amount)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </Card>
                )}
              </div>

              {/* Team Standings Board (4 cols) */}
              <Card variant="default" padding="md" className="lg:col-span-4">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-base font-semibold tracking-tight">
                    Team Standings
                  </h2>
                  <span className="text-xs text-kp-text-muted tabular-nums">
                    {teams.length} Teams
                  </span>
                </div>

                <div className="space-y-3">
                  {teams.map((team) => {
                    const isLeading = currentLot?.highestBidTeamId === team.id;
                    return (
                      <div
                        key={team.id}
                        className={cn(
                          "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors",
                          isLeading
                            ? "border-kp-emerald/50 bg-kp-emerald-bg"
                            : "border-kp-border bg-kp-surface-muted"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[15px] font-semibold">
                              {team.name}
                            </span>
                            {isLeading && <Badge variant="live">Leading</Badge>}
                          </div>
                          <div className="text-xs text-kp-text-muted tabular-nums">
                            {team.squadSize ?? 0} players acquired
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-base font-bold text-kp-text tabular-nums">
                          {formatCompactCurrency(team.remainingPurse)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

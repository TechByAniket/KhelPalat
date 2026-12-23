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
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { useLeague } from "@/context/LeagueContext";
import { useLiveAuction } from "@/hooks/useLiveAuction";
import { cn, formatCurrency, getInitials } from "@/lib/utils";

export function PublicDisplayPage() {
  const { auctionId = "" } = useParams<{ auctionId: string }>();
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
  } = useLiveAuction(resolvedLeagueId, auctionId);

  const auction = liveState?.auction;
  const teams = useMemo(() => liveState?.teams ?? [], [liveState?.teams]);
  const currentLot = auction?.currentLot ?? null;
  const activeLeague = useMemo(
    () => leagues.find((l) => l.id === (effectiveLeagueId ?? resolvedLeagueId)) ?? null,
    [leagues, effectiveLeagueId, resolvedLeagueId]
  );

  const leadingTeam = useMemo(() => {
    if (!currentLot?.highestBidTeamId) return null;
    return (
      teams.find((t) => t.id === currentLot.highestBidTeamId) ??
      currentLot.highestBidTeam ??
      null
    );
  }, [currentLot?.highestBidTeamId, currentLot?.highestBidTeam, teams]);

  const leadingTeamLogo = useMemo(() => {
    if (!currentLot?.highestBidTeamId) return null;
    return teams.find((t) => t.id === currentLot.highestBidTeamId)?.logoUrl ?? null;
  }, [currentLot?.highestBidTeamId, teams]);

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

  const hasBid = Boolean(currentLot && currentLot.currentBid > 0);
  const displayedPrice = currentLot
    ? hasBid
      ? currentLot.currentBid
      : currentLot.basePrice
    : 0;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-kp-bg text-kp-text">
      {/* Restrained Obsidian Ambient Radial Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[70vh] bg-[radial-gradient(ellipse_at_center,rgba(16,185,129,0.06)_0%,rgba(255,255,255,0.02)_42%,transparent_72%)]"
      />

      {/* Minimal Top Broadcast Bar */}
      <header className="kp-glass-strong relative z-20 flex h-16 items-center justify-between border-b px-6 lg:px-10">
        <div className="flex items-center gap-4">
          {activeLeague?.logoUrl ? (
            <img
              src={activeLeague.logoUrl}
              alt={activeLeague.name}
              className="h-9 w-9 rounded-lg border border-kp-border-strong bg-kp-surface object-cover"
            />
          ) : (
            <BrandLogo />
          )}
          <div className="hidden h-5 w-px bg-kp-border-strong sm:block" />
          <div className="hidden sm:block">
            <div className="text-sm font-semibold tracking-tight text-kp-text">
              {auction?.name ?? "Live Auction Display"}
            </div>
            <div className="text-[11px] text-kp-text-muted">
              {activeLeague?.name ?? "Projector View"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {auction && currentLot && (
            <div
              className={cn(
                "hidden items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums sm:inline-flex",
                timerTone
              )}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                {auction.status === "PAUSED"
                  ? auction.timerSeconds === 0
                    ? "Paused"
                    : `Paused · ${remainingSeconds}s`
                  : isUnlimitedTime
                  ? "Unlimited"
                  : `${remainingSeconds}s`}
              </span>
            </div>
          )}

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
              Exit
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Projector Stage: Balanced Horizontal Pane at Middle-Bottom */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end px-6 pb-10 pt-8 sm:px-10 sm:pb-14 lg:pb-20">
        {outcomeBanner && (
          <div
            className={cn(
              "mx-auto mb-6 flex w-full max-w-4xl items-center justify-center gap-3 rounded-2xl border px-6 py-4 text-lg font-bold tracking-tight shadow-lg md:text-2xl",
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

        {isLoading ? (
          <Skeleton className="mx-auto h-[380px] w-full max-w-5xl rounded-3xl" />
        ) : !auction ? (
          <div className="my-auto">
            <EmptyState
              icon={<Gavel className="h-6 w-6" />}
              title="Auction unavailable"
              description="Select the matching league and launch the display from the Auctions hub."
            />
          </div>
        ) : auction.status === "COMPLETED" ? (
          <div className="mx-auto my-auto flex w-full max-w-3xl flex-col items-center justify-center rounded-3xl border border-kp-border-strong bg-kp-surface/90 px-8 py-16 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85)]">
            <Trophy className="h-14 w-14 text-kp-emerald" />
            <h2 className="mt-5 text-3xl font-bold tracking-tight md:text-4xl">
              Auction Completed
            </h2>
            <p className="mt-2 max-w-md text-sm text-kp-text-secondary md:text-base">
              All lots have concluded. View final squads and purse summaries in Reports.
            </p>
          </div>
        ) : !currentLot ? (
          <div className="mx-auto my-auto flex w-full max-w-3xl flex-col items-center justify-center rounded-3xl border border-kp-border-strong bg-kp-surface/90 px-8 py-16 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85)]">
            <Gavel className="h-12 w-12 text-kp-text-muted" />
            <h2 className="mt-4 text-2xl font-bold tracking-tight md:text-3xl">
              {auction.status === "DRAFT"
                ? "Auction Starting Soon"
                : "Preparing Next Player"}
            </h2>
            <p className="mt-1.5 text-sm text-kp-text-secondary">
              Waiting for the auctioneer to bring up the next lot.
            </p>
          </div>
        ) : (
          <section
            aria-label="Current player auction spotlight"
            className="mx-auto w-full max-w-5xl rounded-3xl border border-kp-border-strong bg-kp-surface/95 p-7 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md sm:p-10 lg:px-14 lg:py-12"
          >
            <div className="grid grid-cols-1 items-center gap-10 md:grid-cols-2 lg:gap-14">
              {/* Left Side: Prominent Portrait Photo + Attached Role Capsule */}
              <div className="flex flex-col items-center">
                <div className="relative flex flex-col items-center">
                  <div className="relative h-72 w-56 overflow-hidden rounded-2xl border border-kp-border-strong bg-kp-surface-elevated shadow-[0_18px_40px_-14px_rgba(0,0,0,0.8)] sm:h-80 sm:w-64 lg:h-[22rem] lg:w-72">
                    {currentLot.player.imageUrl ? (
                      <img
                        src={currentLot.player.imageUrl}
                        alt={currentLot.player.name}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-kp-surface-elevated to-kp-surface text-5xl font-bold tracking-tight text-kp-text-secondary lg:text-6xl">
                        {getInitials(currentLot.player.name)}
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/60 to-transparent"
                    />
                  </div>

                  {/* Role Capsule Badge visually attached to bottom edge of portrait */}
                  <div className="relative z-10 -mt-4 inline-flex items-center rounded-full border border-kp-border-hover bg-kp-surface-elevated px-5 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-kp-text shadow-[0_8px_20px_-6px_rgba(0,0,0,0.85)] sm:text-sm">
                    {currentLot.player.role}
                  </div>
                </div>

                <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-kp-text sm:text-3xl lg:text-[2rem]">
                  {currentLot.player.name}
                </h1>
              </div>

              {/* Right Side: Hero Current Price + Highest Bidding Team Logo & Name */}
              <div className="flex flex-col items-center text-center md:items-start md:text-left">
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-kp-text-muted sm:text-sm">
                  {hasBid ? "Current Bid" : "Base Price"}
                </div>

                <div
                  key={bidPulseKey}
                  className={cn(
                    "mt-3 text-5xl font-extrabold leading-none tracking-tight tabular-nums sm:text-6xl lg:text-7xl xl:text-[5rem]",
                    hasBid
                      ? "text-kp-emerald drop-shadow-[0_0_28px_rgba(16,185,129,0.22)]"
                      : "text-kp-text"
                  )}
                >
                  {formatCurrency(displayedPrice)}
                </div>

                {/* Highest Bidding Team Identity */}
                <div className="mt-8 w-full max-w-md border-t border-kp-border pt-6">
                  {leadingTeam ? (
                    <div className="inline-flex w-full items-center justify-center gap-4 rounded-2xl border border-kp-emerald/30 bg-kp-emerald-bg/60 px-5 py-3.5 md:justify-start">
                      {leadingTeamLogo ? (
                        <img
                          src={leadingTeamLogo}
                          alt={leadingTeam.name}
                          className="h-12 w-12 shrink-0 rounded-xl border border-kp-border-strong bg-kp-surface object-cover sm:h-14 sm:w-14"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-kp-emerald/35 bg-kp-surface text-sm font-bold text-kp-emerald sm:h-14 sm:w-14">
                          {leadingTeam.shortName || getInitials(leadingTeam.name)}
                        </div>
                      )}
                      <div className="min-w-0 text-left">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.1em] text-kp-emerald/80">
                          Highest Bidder
                        </div>
                        <div className="truncate text-xl font-bold tracking-tight text-kp-text sm:text-2xl">
                          {leadingTeam.name}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="inline-flex w-full items-center justify-center rounded-2xl border border-kp-border bg-kp-surface-muted/80 px-5 py-4 text-base font-medium text-kp-text-secondary md:justify-start sm:text-lg">
                      Awaiting opening bid
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

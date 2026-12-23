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
    () =>
      leagues.find((l) => l.id === (effectiveLeagueId ?? resolvedLeagueId)) ?? null,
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
      <style>{`
        @keyframes kpBidPulse {
          0% { opacity: 0.72; transform: translateY(4px) scale(0.985); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      {/* Subtle Obsidian Radial Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_54%,rgba(16,185,129,0.065)_0%,rgba(255,255,255,0.015)_38%,transparent_72%)]"
      />

      {/* Minimal Floating Broadcast Status (top-right corner, no navbar) */}
      <div className="fixed right-5 top-4 z-30 flex items-center gap-2.5 sm:right-8 sm:top-6">
        {auction && currentLot && !isUnlimitedTime && (
          <div
            className={cn(
              "hidden items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums backdrop-blur-md sm:inline-flex",
              timerTone
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>
              {auction.status === "PAUSED"
                ? `Paused · ${remainingSeconds}s`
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

        <Link
          to={auction ? `/auctions/${auction.id}/live` : "/auctions"}
          aria-label="Exit projector display"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-kp-border bg-kp-surface/70 text-kp-text-muted opacity-60 backdrop-blur-md transition-all hover:border-kp-border-hover hover:text-kp-text hover:opacity-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Main Full-Screen Projector Composition */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-10 sm:px-10 lg:px-14">
        {/* League Identity Lockup integrated naturally above central spotlight */}
        {activeLeague && (
          <div className="mb-7 flex flex-col items-center justify-center gap-2.5 text-center sm:mb-9">
            <div className="inline-flex items-center gap-3.5">
              {activeLeague.logoUrl ? (
                <img
                  src={activeLeague.logoUrl}
                  alt={activeLeague.name}
                  className="h-11 w-11 shrink-0 rounded-xl border border-kp-border-strong bg-kp-surface object-cover shadow-[0_8px_24px_-8px_rgba(0,0,0,0.8)] sm:h-14 sm:w-14"
                />
              ) : (
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-kp-border-strong bg-kp-surface-elevated text-sm font-bold tracking-tight text-kp-text-secondary sm:h-14 sm:w-14 sm:text-base">
                  {getInitials(activeLeague.name)}
                </div>
              )}
              <div className="text-left">
                <div className="text-lg font-bold tracking-tight text-kp-text/95 sm:text-2xl">
                  {activeLeague.name}
                </div>
                {(auction?.name || activeLeague.season) && (
                  <div className="text-[11px] font-medium uppercase tracking-[0.16em] text-kp-text-muted sm:text-xs">
                    {[activeLeague.season, auction?.name].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {outcomeBanner && (
          <div
            className={cn(
              "mx-auto mb-7 flex w-full max-w-4xl items-center justify-center gap-3 rounded-2xl border px-6 py-4 text-lg font-bold tracking-tight shadow-lg md:text-2xl",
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
          <Skeleton className="mx-auto h-[420px] w-full max-w-5xl rounded-3xl" />
        ) : !auction ? (
          <EmptyState
            icon={<Gavel className="h-6 w-6" />}
            title="Auction unavailable"
            description="Select the matching league and launch the display from the Auctions hub."
          />
        ) : auction.status === "COMPLETED" ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col items-center justify-center rounded-3xl border border-kp-border-strong bg-kp-surface/90 px-8 py-16 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85)]">
            <Trophy className="h-14 w-14 text-kp-emerald" />
            <h2 className="mt-5 text-3xl font-bold tracking-tight md:text-4xl">
              Auction Completed
            </h2>
            <p className="mt-2 max-w-md text-sm text-kp-text-secondary md:text-base">
              All lots have concluded. Review final team squads and purse summaries in Reports.
            </p>
          </div>
        ) : !currentLot ? (
          <div className="mx-auto flex w-full max-w-3xl flex-col items-center justify-center rounded-3xl border border-kp-border-strong bg-kp-surface/90 px-8 py-16 text-center shadow-[0_24px_64px_-20px_rgba(0,0,0,0.85)]">
            <Gavel className="h-12 w-12 text-kp-text-muted" />
            <h2 className="mt-4 text-2xl font-bold tracking-tight md:text-3xl">
              {auction.status === "DRAFT"
                ? "Auction Starting Soon"
                : "Preparing Next Player"}
            </h2>
            <p className="mt-1.5 text-sm text-kp-text-secondary">
              Waiting for the auctioneer to bring up the next player.
            </p>
          </div>
        ) : (
          <section
            aria-label="Live player auction stage"
            className="mx-auto w-full max-w-5xl rounded-3xl border border-kp-border-strong bg-kp-surface/90 px-6 py-8 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.06)] sm:px-10 sm:py-10 lg:px-16 lg:py-12"
          >
            <div className="grid grid-cols-1 items-center gap-10 md:grid-cols-2 lg:gap-16">
              {/* LEFT SIDE – Player Portrait + Attached Role Capsule + Name */}
              <div className="flex flex-col items-center">
                <div className="relative flex flex-col items-center">
                  <div className="relative h-72 w-56 overflow-hidden rounded-2xl border border-kp-border-strong bg-kp-surface-elevated shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85)] sm:h-80 sm:w-64 lg:h-[24rem] lg:w-[19rem]">
                    {currentLot.player.imageUrl ? (
                      <img
                        src={currentLot.player.imageUrl}
                        alt={currentLot.player.name}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-kp-surface-elevated to-kp-surface text-6xl font-bold tracking-tight text-kp-text-secondary">
                        {getInitials(currentLot.player.name)}
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 to-transparent"
                    />
                  </div>

                  {/* Role Capsule Badge Attached Below Portrait */}
                  <div className="relative z-10 -mt-4 inline-flex items-center rounded-full border border-kp-border-hover bg-kp-surface-elevated px-5 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-kp-text shadow-[0_8px_24px_-6px_rgba(0,0,0,0.9)] sm:text-sm">
                    {currentLot.player.role}
                  </div>
                </div>

                <h1 className="mt-4 text-center text-2xl font-bold tracking-tight text-kp-text sm:text-3xl lg:text-[2.2rem]">
                  {currentLot.player.name}
                </h1>
              </div>

              {/* RIGHT SIDE – Current Price & Dominant Highest-Bidding Team Logo */}
              <div className="flex flex-col items-center text-center md:items-start md:text-left">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-kp-text-muted sm:text-sm">
                  CURRENT PRICE
                </span>

                <div
                  key={`price-${bidPulseKey}`}
                  style={{ animation: "kpBidPulse 220ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                  className={cn(
                    "mt-3 text-5xl font-extrabold leading-none tracking-tight tabular-nums sm:text-6xl lg:text-[4.75rem] xl:text-[5.5rem]",
                    hasBid
                      ? "text-kp-emerald drop-shadow-[0_0_32px_rgba(16,185,129,0.22)]"
                      : "text-kp-text"
                  )}
                >
                  {formatCurrency(displayedPrice)}
                </div>

                {/* Highest-Bidding Team: Large Dominant Logo + Smaller Team Name */}
                <div className="mt-8 w-full border-t border-kp-border pt-7">
                  {leadingTeam ? (
                    <div
                      key={`team-${leadingTeam.id}-${bidPulseKey}`}
                      style={{ animation: "kpBidPulse 220ms cubic-bezier(0.22, 1, 0.36, 1)" }}
                      className="flex flex-col items-center gap-4 md:flex-row md:items-center md:gap-5"
                    >
                      {leadingTeamLogo ? (
                        <img
                          src={leadingTeamLogo}
                          alt={leadingTeam.name}
                          className="h-24 w-24 shrink-0 rounded-2xl border border-kp-border-strong bg-kp-surface-elevated object-cover shadow-[0_12px_32px_-12px_rgba(0,0,0,0.85)] sm:h-28 sm:w-28 lg:h-32 lg:w-32"
                        />
                      ) : (
                        <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-kp-emerald/35 bg-kp-emerald-bg/60 text-2xl font-bold tracking-tight text-kp-emerald shadow-[0_12px_32px_-12px_rgba(0,0,0,0.85)] sm:h-28 sm:w-28 sm:text-3xl lg:h-32 lg:w-32">
                          {leadingTeam.shortName || getInitials(leadingTeam.name)}
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-kp-emerald">
                          Highest Bidder
                        </div>
                        <div className="mt-1 truncate text-base font-medium tracking-tight text-kp-text-secondary sm:text-lg lg:text-xl">
                          {leadingTeam.name}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center py-4 md:justify-start">
                      <span className="text-base font-medium text-kp-text-muted sm:text-lg">
                        Awaiting opening bid · Base price shown
                      </span>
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

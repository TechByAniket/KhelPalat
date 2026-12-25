import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Gavel,
  Trophy,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import {
  OutcomeTransitionOverlay,
  type OutcomeCelebrationData,
  type SoldTransitionPhase,
} from "@/components/auctions/SoldTransitionOverlay";
import { Badge } from "@/components/ui/Badge";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton } from "@/components/ui/Skeleton";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { useLeague } from "@/context/LeagueContext";
import { useLiveAuction } from "@/hooks/useLiveAuction";
import { cn, getInitials } from "@/lib/utils";
import type { LiveAuctionState } from "@/types";

interface OutcomeSequenceState {
  phase: SoldTransitionPhase;
  data: OutcomeCelebrationData;
}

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

  const [displayedState, setDisplayedState] = useState<LiveAuctionState | null>(
    null
  );
  const [outcomeSequence, setOutcomeSequence] =
    useState<OutcomeSequenceState | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  const latestLiveStateRef = useRef<LiveAuctionState | null>(liveState);
  latestLiveStateRef.current = liveState;

  const celebratedLotIdsRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<number[]>([]);

  const clearSequenceTimers = () => {
    for (const timer of timersRef.current) {
      window.clearTimeout(timer);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => () => clearSequenceTimers(), []);

  // Allow celebrations to replay cleanly if an auction is reset back to DRAFT
  useEffect(() => {
    if (liveState?.auction.status === "DRAFT") {
      celebratedLotIdsRef.current.clear();
    }
  }, [liveState?.auction.status]);

  // Sync displayedState when no celebration/wipe is holding the finalized lot on screen
  useEffect(() => {
    if (liveState && !outcomeSequence) {
      setDisplayedState(liveState);
    }
  }, [liveState, outcomeSequence]);

  // Preload next player portrait during celebration so reveal is seamless
  useEffect(() => {
    const nextPhotoUrl = liveState?.auction.currentLot?.player.imageUrl;
    if (outcomeSequence && nextPhotoUrl) {
      const img = new Image();
      img.src = nextPhotoUrl;
    }
  }, [outcomeSequence, liveState?.auction.currentLot?.player.imageUrl]);

  // Trigger synchronized SOLD or UNSOLD celebration + cricket-ball wipe strictly on backend event
  useEffect(() => {
    if (!outcomeBanner || !outcomeBanner.lotId) {
      return;
    }
    const lotId = outcomeBanner.lotId;
    if (celebratedLotIdsRef.current.has(lotId)) {
      return;
    }
    celebratedLotIdsRef.current.add(lotId);
    clearSequenceTimers();

    const celebrationData: OutcomeCelebrationData = {
      lotId,
      outcome: outcomeBanner.outcome,
      playerName: outcomeBanner.playerName,
      playerRole: outcomeBanner.playerRole,
      playerImageUrl: outcomeBanner.playerImageUrl,
      teamName: outcomeBanner.teamName,
      teamShortName: outcomeBanner.teamShortName,
      teamLogoUrl: outcomeBanner.teamLogoUrl,
      finalPrice: outcomeBanner.finalPrice ?? 0,
    };

    if (reducedMotion) {
      setOutcomeSequence({ phase: "CELEBRATING", data: celebrationData });
      timersRef.current.push(
        window.setTimeout(() => {
          setOutcomeSequence({ phase: "WIPING_COVER", data: celebrationData });
        }, 2000),
        window.setTimeout(() => {
          setDisplayedState(latestLiveStateRef.current);
          setOutcomeSequence({ phase: "WIPING_REVEAL", data: celebrationData });
        }, 2280),
        window.setTimeout(() => {
          setOutcomeSequence(null);
          setDisplayedState(latestLiveStateRef.current);
        }, 2600)
      );
      return;
    }

    // Celebrate comfortably (3.4s for SOLD with confetti, 2.9s for UNSOLD) before wiping
    const celebrationMs = outcomeBanner.outcome === "SOLD" ? 3400 : 2900;
    const coverDoneMs = celebrationMs + 730;
    const revealDoneMs = coverDoneMs + 570;

    setOutcomeSequence({ phase: "CELEBRATING", data: celebrationData });

    timersRef.current.push(
      window.setTimeout(() => {
        setOutcomeSequence({ phase: "WIPING_COVER", data: celebrationData });
      }, celebrationMs),
      window.setTimeout(() => {
        setDisplayedState(latestLiveStateRef.current);
        setOutcomeSequence({ phase: "WIPING_REVEAL", data: celebrationData });
      }, coverDoneMs),
      window.setTimeout(() => {
        setOutcomeSequence(null);
        setDisplayedState(latestLiveStateRef.current);
      }, revealDoneMs)
    );
  }, [outcomeBanner, reducedMotion]);

  const activeState = displayedState ?? liveState;
  const auction = activeState?.auction;
  const teams = useMemo(() => activeState?.teams ?? [], [activeState?.teams]);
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
  const targetPrice = currentLot
    ? hasBid
      ? currentLot.currentBid
      : currentLot.basePrice
    : 0;

  // Smooth rolling count-up animation for bid updates on the same lot
  const [animatedPrice, setAnimatedPrice] = useState<number>(targetPrice);
  const [priceHighlight, setPriceHighlight] = useState(false);
  const displayedLotIdRef = useRef<string | null>(currentLot?.id ?? null);
  const animatedPriceRef = useRef<number>(targetPrice);
  animatedPriceRef.current = animatedPrice;

  useEffect(() => {
    const currentLotId = currentLot?.id ?? null;

    // Lot changed or reduced motion -> snap cleanly to exact opening/confirmed amount
    if (displayedLotIdRef.current !== currentLotId || reducedMotion) {
      displayedLotIdRef.current = currentLotId;
      setAnimatedPrice(targetPrice);
      setPriceHighlight(false);
      return;
    }

    const startValue = animatedPriceRef.current;
    if (startValue === targetPrice) {
      return;
    }

    setPriceHighlight(true);
    const highlightTimer = window.setTimeout(() => setPriceHighlight(false), 420);

    const duration = 340;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(startValue + (targetPrice - startValue) * eased);
      setAnimatedPrice(nextVal);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setAnimatedPrice(targetPrice);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(highlightTimer);
    };
  }, [currentLot?.id, targetPrice, bidPulseKey, reducedMotion]);

  return (
    <div className="relative flex min-h-screen w-screen flex-col overflow-x-hidden overflow-y-auto bg-kp-bg text-kp-text md:h-screen md:overflow-hidden">
      <style>{`
        @keyframes kpTeamUpdate {
          0% { opacity: 0.55; transform: translateY(6px) scale(0.97); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>

      {/* Subtle Obsidian Radial Spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_54%,rgba(16,185,129,0.065)_0%,rgba(255,255,255,0.015)_38%,transparent_72%)]"
      />

      {/* Centered Oversized League Logo Watermark (z-0, behind all foreground layers) */}
      {activeLeague?.logoUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 flex select-none items-center justify-center overflow-hidden"
        >
          <img
            src={activeLeague.logoUrl}
            alt=""
            className="h-[60vh] w-[60vw] max-h-[62vmin] max-w-[62vw] object-contain opacity-[0.10] grayscale contrast-125 brightness-90"
          />
        </div>
      )}

      {/* Minimal Floating Broadcast Status (top-right corner, no navbar) */}
      <div className="fixed right-3 top-3 z-30 flex items-center gap-2 sm:right-8 sm:top-6 sm:gap-2.5">
        {auction && currentLot && !isUnlimitedTime && (
          <div
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums backdrop-blur-md sm:px-3 sm:text-xs",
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

        {connectionStatus !== "LIVE" && (
          <StatusIndicator status={connectionStatus} />
        )}

        <Link
          to={auction ? `/auctions/${auction.id}/live` : "/auctions"}
          aria-label="Exit projector display"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-kp-border bg-kp-surface/70 text-kp-text-muted opacity-60 backdrop-blur-md transition-all hover:border-kp-border-hover hover:text-kp-text hover:opacity-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Fallback mini pills only if an outcome somehow lacks lotId */}
      {outcomeBanner && !outcomeBanner.lotId && (
        <div
          className={cn(
            "fixed left-1/2 top-4 z-40 flex w-[min(92vw,42rem)] -translate-x-1/2 items-center justify-center gap-3 rounded-2xl border px-6 py-3.5 text-base font-bold tracking-tight shadow-2xl backdrop-blur-md md:text-xl",
            outcomeBanner.outcome === "SOLD"
              ? "border-kp-emerald/45 bg-kp-emerald-bg text-kp-emerald"
              : "border-kp-red/45 bg-kp-red-bg text-kp-red"
          )}
        >
          {outcomeBanner.outcome === "SOLD" ? (
            <CheckCircle2 className="h-6 w-6 shrink-0" />
          ) : (
            <XCircle className="h-6 w-6 shrink-0" />
          )}
          <span className="truncate">
            {outcomeBanner.outcome === "SOLD" ? (
              <span className="inline-flex items-center gap-1.5">
                <span>
                  {outcomeBanner.playerName} SOLD to {outcomeBanner.teamName} —
                </span>
                <CurrencyAmount amount={outcomeBanner.finalPrice} />
              </span>
            ) : (
              `${outcomeBanner.playerName} — UNSOLD`
            )}
          </span>
        </div>
      )}

      {/* Cinematic SOLD / UNSOLD Celebration + Cricket Ball Wipe */}
      {outcomeSequence && (
        <OutcomeTransitionOverlay
          phase={outcomeSequence.phase}
          data={outcomeSequence.data}
          reducedMotion={reducedMotion}
        />
      )}

      {/* Main Full-Screen Projector Composition (scrolls gracefully on mobile, strict 100vh on md+) */}
      <main className="relative z-10 mx-auto flex min-h-full w-full max-w-6xl flex-1 flex-col justify-start px-4 pb-6 pt-14 md:h-full md:justify-center md:overflow-hidden md:px-10 md:py-5 lg:px-14 lg:py-6">
        {/* League Identity Lockup integrated naturally above central spotlight */}
        {activeLeague && (
          <div className="mb-4 flex shrink-0 flex-col items-center justify-center text-center sm:mb-6">
            <div className="inline-flex flex-col items-center gap-2 sm:flex-row sm:gap-5">
              {activeLeague.logoUrl ? (
                <img
                  src={activeLeague.logoUrl}
                  alt={activeLeague.name}
                  className="h-14 w-auto max-w-[10rem] shrink-0 object-contain drop-shadow-[0_10px_28px_rgba(0,0,0,0.75)] sm:h-24 sm:max-w-[13rem] lg:h-28"
                />
              ) : (
                <span className="text-2xl font-extrabold tracking-tight text-kp-text-secondary sm:text-4xl">
                  {getInitials(activeLeague.name)}
                </span>
              )}
              <div className="text-center sm:text-left">
                <div className="text-lg font-bold tracking-tight text-kp-text/95 sm:text-2xl lg:text-3xl">
                  {activeLeague.name}
                </div>
                {(auction?.name || activeLeague.season) && (
                  <div className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.16em] text-kp-text-muted sm:text-xs">
                    {[activeLeague.season, auction?.name].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
            </div>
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
            className="mx-auto w-full max-w-5xl shrink-0 rounded-3xl border-0 bg-kp-surface/90 px-4 py-5 shadow-[0_28px_80px_-24px_rgba(0,0,0,0.92)] sm:px-10 sm:py-6 lg:px-14 lg:py-8"
          >
            <div className="grid grid-cols-1 items-center gap-5 md:grid-cols-2 md:gap-8 lg:gap-14">
              {/* LEFT SIDE – Player Portrait + Attached Role Capsule + Name */}
              <div className="flex flex-col items-center">
                <div className="relative flex flex-col items-center">
                  <div className="relative h-56 w-44 overflow-hidden rounded-2xl border border-kp-border-strong bg-kp-surface-elevated shadow-[0_20px_50px_-14px_rgba(0,0,0,0.85)] sm:h-72 sm:w-56 md:h-80 md:w-64 lg:h-[24rem] lg:w-[19rem]">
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

                <h1 className="mt-3 text-center text-2xl font-bold tracking-tight text-kp-text sm:text-3xl lg:text-[2.1rem]">
                  {currentLot.player.name}
                </h1>
              </div>

              {/* RIGHT SIDE – Smooth Rolling Current Price & Dominant Highest-Bidding Team Logo */}
              <div className="flex flex-col items-center text-center md:items-start md:text-left">
                <span className="text-xs font-semibold uppercase tracking-[0.16em] text-kp-text-muted sm:text-sm">
                  CURRENT PRICE
                </span>

                <div
                  className={cn(
                    "mt-2 origin-center text-4xl font-extrabold leading-none tracking-tight tabular-nums transition-all duration-300 ease-out sm:mt-3 md:origin-left sm:text-6xl lg:text-[4.75rem] xl:text-[5.5rem]",
                    hasBid
                      ? priceHighlight
                        ? "scale-[1.045] text-kp-emerald drop-shadow-[0_0_40px_rgba(16,185,129,0.42)]"
                        : "scale-100 text-kp-emerald drop-shadow-[0_0_26px_rgba(16,185,129,0.20)]"
                      : "scale-100 text-kp-text"
                  )}
                >
                  <CurrencyAmount amount={animatedPrice} />
                </div>

                {/* Highest-Bidding Team: Large Dominant Logo + Smaller Team Name */}
                <div className="mt-4 w-full border-t border-kp-border pt-4 sm:mt-6 sm:pt-5">
                  {leadingTeam ? (
                    <div
                      key={`team-${leadingTeam.id}`}
                      style={
                        reducedMotion
                          ? undefined
                          : {
                              animation:
                                "kpTeamUpdate 280ms cubic-bezier(0.22, 1, 0.36, 1)",
                            }
                      }
                      className="flex flex-col items-center gap-3 sm:gap-4 md:flex-row md:items-center md:gap-5"
                    >
                      {leadingTeamLogo ? (
                        <img
                          src={leadingTeamLogo}
                          alt={leadingTeam.name}
                          className="h-20 w-auto max-w-[9rem] shrink-0 object-contain drop-shadow-[0_14px_32px_rgba(0,0,0,0.8)] sm:h-32 sm:max-w-[13rem] lg:h-36 lg:max-w-[15rem]"
                        />
                      ) : (
                        <span className="shrink-0 text-4xl font-extrabold tracking-tight text-kp-emerald sm:text-5xl">
                          {leadingTeam.shortName || getInitials(leadingTeam.name)}
                        </span>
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

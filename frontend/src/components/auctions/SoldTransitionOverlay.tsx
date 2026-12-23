import { formatCurrency, getInitials } from "@/lib/utils";

export type SoldTransitionPhase =
  | "CELEBRATING"
  | "WIPING_COVER"
  | "WIPING_REVEAL";

export interface SoldCelebrationData {
  lotId: string;
  playerName: string;
  playerRole?: string;
  playerImageUrl?: string | null;
  teamName: string;
  teamShortName?: string | null;
  teamLogoUrl?: string | null;
  finalPrice: number;
}

interface SoldTransitionOverlayProps {
  phase: SoldTransitionPhase;
  data: SoldCelebrationData;
  reducedMotion: boolean;
}

interface ConfettiPiece {
  id: number;
  dx: string;
  dy: string;
  rot: string;
  delay: string;
  color: string;
  width: string;
  height: string;
}

const CONFETTI_COLORS = ["#34d399", "#10b981", "#fbbf24", "#f5f5f5", "#f87171"];

const CONFETTI_PIECES: ConfettiPiece[] = Array.from({ length: 28 }, (_, i) => {
  const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.14;
  const distance = 160 + (i % 5) * 65;
  const dx = Math.round(Math.cos(angle) * distance);
  const dy = Math.round(Math.sin(angle) * distance - 40);
  const rot = `${(i % 2 === 0 ? 1 : -1) * (180 + (i % 4) * 90)}deg`;
  return {
    id: i,
    dx: `${dx}px`,
    dy: `${dy}px`,
    rot,
    delay: `${(i % 6) * 28}ms`,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    width: i % 3 === 0 ? "10px" : "7px",
    height: i % 2 === 0 ? "14px" : "8px",
  };
});

export function SoldTransitionOverlay({
  phase,
  data,
  reducedMotion,
}: SoldTransitionOverlayProps) {
  const isWiping = phase === "WIPING_COVER" || phase === "WIPING_REVEAL";

  return (
    <div
      aria-live="assertive"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
    >
      <style>{`
        @keyframes kpFadeInBackdrop {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
        @keyframes kpHammerStrike {
          0% { opacity: 0; transform: translate3d(52px, -56px, 0) rotate(32deg) scale(0.9); }
          35% { opacity: 1; transform: translate3d(24px, -28px, 0) rotate(42deg) scale(1.06); }
          68% { opacity: 1; transform: translate3d(0, 0, 0) rotate(-14deg) scale(1); }
          84% { opacity: 1; transform: translate3d(4px, -5px, 0) rotate(-2deg) scale(1.02); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) rotate(-8deg) scale(1); }
        }
        @keyframes kpImpactRing {
          0% { opacity: 0; transform: scale(0.3); }
          35% { opacity: 0.9; }
          100% { opacity: 0; transform: scale(2.35); }
        }
        @keyframes kpStampSlam {
          0% { opacity: 0; transform: scale(2.7) rotate(-14deg); }
          55% { opacity: 1; transform: scale(0.92) rotate(-5deg); }
          78% { opacity: 1; transform: scale(1.06) rotate(-7deg); }
          100% { opacity: 1; transform: scale(1) rotate(-6deg); }
        }
        @keyframes kpWinnerReveal {
          0% { opacity: 0; transform: translate3d(0, 16px, 0) scale(0.96); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
        }
        @keyframes kpConfettiBurst {
          0% { opacity: 0; transform: translate3d(0, 0, 0) rotate(0deg) scale(0.5); }
          14% { opacity: 1; }
          80% { opacity: 0.95; }
          100% { opacity: 0; transform: translate3d(var(--kp-dx), var(--kp-dy), 0) rotate(var(--kp-rot)) scale(0.85); }
        }
        @keyframes kpWipeCoverCircle {
          0% { clip-path: circle(0% at 0% 100%); }
          100% { clip-path: circle(160% at 40% 60%); }
        }
        @keyframes kpWipeRevealFade {
          0% { opacity: 1; clip-path: circle(160% at 65% 35%); }
          75% { opacity: 1; clip-path: circle(35% at 96% 4%); }
          100% { opacity: 0; clip-path: circle(0% at 105% -5%); }
        }
        @keyframes kpBallSweep {
          0% { opacity: 0.95; transform: translate3d(-16vw, 114vh, 0) rotate(0deg) scale(0.9); }
          12% { opacity: 1; }
          90% { opacity: 1; }
          100% { opacity: 0; transform: translate3d(114vw, -16vh, 0) rotate(720deg) scale(1.1); }
        }
      `}</style>

      {/* Phase 1: SOLD Celebration Layer (stays visible until screen wipe covers it) */}
      {phase !== "WIPING_REVEAL" && (
        <div
          style={
            reducedMotion
              ? undefined
              : { animation: "kpFadeInBackdrop 180ms ease-out forwards" }
          }
          className="absolute inset-0 flex flex-col items-center justify-center bg-[#050505]/90 px-6 backdrop-blur-md"
        >
          {/* Controlled Confetti Burst */}
          {!reducedMotion && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden">
              {CONFETTI_PIECES.map((piece) => (
                <span
                  key={piece.id}
                  style={
                    {
                      "--kp-dx": piece.dx,
                      "--kp-dy": piece.dy,
                      "--kp-rot": piece.rot,
                      width: piece.width,
                      height: piece.height,
                      backgroundColor: piece.color,
                      animation: `kpConfettiBurst 1650ms cubic-bezier(0.16, 1, 0.3, 1) ${piece.delay} forwards`,
                    } as React.CSSProperties
                  }
                  className="absolute rounded-[2px] opacity-0"
                />
              ))}
            </div>
          )}

          {/* Hammer Impact + Stamp */}
          <div className="relative flex flex-col items-center">
            {!reducedMotion && (
              <div className="relative mb-2 flex h-24 w-24 items-center justify-center">
                {/* Impact shockwave ring */}
                <span
                  style={{
                    animation: "kpImpactRing 650ms cubic-bezier(0.22, 1, 0.36, 1) 240ms forwards",
                  }}
                  className="absolute h-16 w-16 rounded-full border-2 border-kp-amber/80 opacity-0"
                />
                {/* Stylized Auction Hammer SVG */}
                <svg
                  viewBox="0 0 96 96"
                  className="relative z-10 h-20 w-20 origin-bottom-right drop-shadow-[0_10px_24px_rgba(251,191,36,0.3)]"
                  style={{
                    animation: "kpHammerStrike 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
                  }}
                  fill="none"
                >
                  {/* Handle */}
                  <rect
                    x="44"
                    y="40"
                    width="10"
                    height="46"
                    rx="5"
                    transform="rotate(-40 44 40)"
                    fill="#d97706"
                  />
                  {/* Brass collar */}
                  <rect
                    x="27"
                    y="23"
                    width="24"
                    height="34"
                    rx="5"
                    transform="rotate(-40 27 23)"
                    fill="#f5f5f5"
                    stroke="#fbbf24"
                    strokeWidth="2.5"
                  />
                  {/* Gold striking bands */}
                  <rect
                    x="23"
                    y="26"
                    width="6"
                    height="34"
                    rx="2"
                    transform="rotate(-40 23 26)"
                    fill="#fbbf24"
                  />
                  <rect
                    x="43"
                    y="10"
                    width="6"
                    height="34"
                    rx="2"
                    transform="rotate(-40 43 10)"
                    fill="#fbbf24"
                  />
                </svg>
              </div>
            )}

            {/* SOLD! Stamp */}
            <div
              style={
                reducedMotion
                  ? undefined
                  : {
                      animation:
                        "kpStampSlam 460ms cubic-bezier(0.22, 1, 0.36, 1) 180ms both",
                    }
              }
              className="rounded-2xl border-4 border-kp-emerald bg-kp-emerald/15 px-10 py-3 text-center shadow-[0_0_50px_rgba(16,185,129,0.35)] sm:px-14 sm:py-4"
            >
              <span className="text-5xl font-extrabold tracking-[0.14em] text-kp-emerald sm:text-7xl">
                SOLD!
              </span>
            </div>
          </div>

          {/* Winning Team Highlight + Final Price */}
          <div
            style={
              reducedMotion
                ? undefined
                : {
                    animation:
                      "kpWinnerReveal 380ms cubic-bezier(0.22, 1, 0.36, 1) 360ms both",
                  }
            }
            className="mt-8 flex flex-col items-center text-center"
          >
            <div className="text-lg font-semibold tracking-tight text-kp-text-secondary sm:text-2xl">
              {data.playerName}
              {data.playerRole ? ` · ${data.playerRole}` : ""}
            </div>

            <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row sm:gap-7">
              {data.teamLogoUrl ? (
                <img
                  src={data.teamLogoUrl}
                  alt={data.teamName}
                  className="h-28 w-auto max-w-[13rem] shrink-0 object-contain drop-shadow-[0_14px_36px_rgba(0,0,0,0.85)] sm:h-32 lg:h-36"
                />
              ) : (
                <span className="text-4xl font-extrabold tracking-tight text-kp-emerald sm:text-5xl">
                  {data.teamShortName || getInitials(data.teamName)}
                </span>
              )}

              <div className="text-center sm:text-left">
                <div className="text-xs font-semibold uppercase tracking-[0.16em] text-kp-text-muted sm:text-sm">
                  {data.teamName}
                </div>
                <div className="mt-1 text-4xl font-extrabold tracking-tight text-kp-text tabular-nums sm:text-6xl">
                  {formatCurrency(data.finalPrice)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Phase 2 & 3: Cricket Ball Wipe Cover -> Reveal Next Player */}
      {isWiping && (
        <>
          <div
            style={
              reducedMotion
                ? { opacity: phase === "WIPING_COVER" ? 1 : 0, transition: "opacity 280ms ease" }
                : {
                    animation:
                      phase === "WIPING_COVER"
                        ? "kpWipeCoverCircle 730ms cubic-bezier(0.22, 1, 0.36, 1) forwards"
                        : "kpWipeRevealFade 570ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
                  }
            }
            className="absolute inset-0 bg-kp-bg"
          >
            {/* Subtle crimson-emerald radial accent during screen wipe */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(239,68,68,0.10)_0%,rgba(16,185,129,0.06)_38%,transparent_72%)]" />
          </div>

          {!reducedMotion && isWiping && (
            <div
              style={{
                animation: "kpBallSweep 1280ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
              }}
              className="fixed left-0 top-0 z-10 h-32 w-32 sm:h-40 sm:w-40 lg:h-44 lg:w-44"
            >
              {/* Realistic SVG Cricket Ball */}
              <svg
                viewBox="0 0 160 160"
                className="h-full w-full drop-shadow-[0_18px_36px_rgba(0,0,0,0.85)]"
              >
                <defs>
                  <radialGradient id="kpCricketLeather" cx="35%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="#ef4444" />
                    <stop offset="45%" stopColor="#991b1b" />
                    <stop offset="100%" stopColor="#450a0a" />
                  </radialGradient>
                </defs>
                <circle cx="80" cy="80" r="74" fill="url(#kpCricketLeather)" />
                {/* Specular leather sheen */}
                <ellipse
                  cx="56"
                  cy="48"
                  rx="24"
                  ry="14"
                  transform="rotate(-28 56 48)"
                  fill="rgba(255,255,255,0.18)"
                />
                {/* Center seam band */}
                <path
                  d="M28 128 C58 92, 102 68, 132 32"
                  stroke="#3b0707"
                  strokeWidth="12"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Stitched seam lines */}
                <path
                  d="M25 123 C55 87, 99 63, 129 27"
                  stroke="#f5f5f5"
                  strokeWidth="2.5"
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M32 132 C62 96, 106 72, 136 36"
                  stroke="#f5f5f5"
                  strokeWidth="2.5"
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
            </div>
          )}
        </>
      )}
    </div>
  );
}

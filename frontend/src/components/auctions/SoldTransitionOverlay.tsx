import { useEffect, useRef } from "react";
import { formatCurrency, getInitials } from "@/lib/utils";

export type SoldTransitionPhase =
  | "CELEBRATING"
  | "WIPING_COVER"
  | "WIPING_REVEAL";

export interface OutcomeCelebrationData {
  lotId: string;
  outcome: "SOLD" | "UNSOLD";
  playerName: string;
  playerRole?: string;
  playerImageUrl?: string | null;
  teamName?: string;
  teamShortName?: string | null;
  teamLogoUrl?: string | null;
  finalPrice: number;
}

interface OutcomeTransitionOverlayProps {
  phase: SoldTransitionPhase;
  data: OutcomeCelebrationData;
  reducedMotion: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  rotation: number;
  vr: number;
  tilt: number;
  vt: number;
  gravity: number;
  drag: number;
  alpha: number;
  decay: number;
  shape: "rect" | "circle";
}

const SOLD_COLORS = ["#34d399", "#10b981", "#fbbf24", "#ffffff", "#38bdf8"];
const UNSOLD_COLORS = ["#f87171", "#fb923c", "#ef4444", "#fbbf24"];

function CelebrationParticleCanvas({
  outcome,
  active,
  reducedMotion,
}: {
  outcome: "SOLD" | "UNSOLD";
  active: boolean;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active || reducedMotion) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const w = window.innerWidth;
    const h = window.innerHeight;
    const particles: Particle[] = [];

    if (outcome === "SOLD") {
      // Left & right celebratory cannons + top center shower
      const spawnBurst = (
        originX: number,
        originY: number,
        angleMin: number,
        angleMax: number,
        count: number
      ) => {
        for (let i = 0; i < count; i++) {
          const angle = angleMin + Math.random() * (angleMax - angleMin);
          const speed = 10 + Math.random() * 14;
          particles.push({
            x: originX,
            y: originY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 7 + Math.random() * 7,
            aspect: 0.45 + Math.random() * 0.45,
            color: SOLD_COLORS[i % SOLD_COLORS.length],
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.22,
            tilt: Math.random() * Math.PI * 2,
            vt: 0.08 + Math.random() * 0.12,
            gravity: 0.28 + Math.random() * 0.12,
            drag: 0.985,
            alpha: 1,
            decay: 0.0042 + Math.random() * 0.003,
            shape: i % 5 === 0 ? "circle" : "rect",
          });
        }
      };

      // Left side cannon shooting up-right
      spawnBurst(w * 0.12, h * 0.78, -Math.PI * 0.42, -Math.PI * 0.16, 48);
      // Right side cannon shooting up-left
      spawnBurst(w * 0.88, h * 0.78, -Math.PI * 0.84, -Math.PI * 0.58, 48);
      // Center burst right behind stamp
      spawnBurst(w * 0.5, h * 0.42, -Math.PI, 0, 34);
    } else {
      // Controlled warm crimson/orange embers drifting outward from center stamp
      for (let i = 0; i < 54; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 2.5 + Math.random() * 7.5;
        particles.push({
          x: w * 0.5 + (Math.random() - 0.5) * 180,
          y: h * 0.44 + (Math.random() - 0.5) * 60,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 4 + Math.random() * 5,
          aspect: 1,
          color: UNSOLD_COLORS[i % UNSOLD_COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.12,
          tilt: 0,
          vt: 0.05,
          gravity: 0.14 + Math.random() * 0.08,
          drag: 0.97,
          alpha: 0.95,
          decay: 0.007 + Math.random() * 0.005,
          shape: "circle",
        });
      }
    }

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      let alive = false;

      for (const p of particles) {
        if (p.alpha <= 0.02) continue;
        alive = true;

        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vr;
        p.tilt += p.vt;
        p.alpha = Math.max(0, p.alpha - p.decay);

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const scaleY = Math.max(0.25, Math.abs(Math.cos(p.tilt)));
          ctx.fillRect(
            -p.size * 0.5,
            (-p.size * p.aspect * scaleY) * 0.5,
            p.size,
            p.size * p.aspect * scaleY
          );
        }
        ctx.restore();
      }

      if (alive) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [outcome, active, reducedMotion]);

  if (!active || reducedMotion) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-screen w-screen"
    />
  );
}

export function OutcomeTransitionOverlay({
  phase,
  data,
  reducedMotion,
}: OutcomeTransitionOverlayProps) {
  const isWiping = phase === "WIPING_COVER" || phase === "WIPING_REVEAL";
  const isSold = data.outcome === "SOLD";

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
          0% { opacity: 0; transform: translate3d(56px, -62px, 0) rotate(36deg) scale(0.92); }
          32% { opacity: 1; transform: translate3d(26px, -30px, 0) rotate(44deg) scale(1.06); }
          68% { opacity: 1; transform: translate3d(0, 0, 0) rotate(-14deg) scale(1); }
          85% { opacity: 1; transform: translate3d(4px, -4px, 0) rotate(-2deg) scale(1.02); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) rotate(-8deg) scale(1); }
        }
        @keyframes kpImpactRing {
          0% { opacity: 0; transform: scale(0.3); }
          35% { opacity: 0.92; }
          100% { opacity: 0; transform: scale(2.5); }
        }
        @keyframes kpStampSlam {
          0% { opacity: 0; transform: scale(2.8) rotate(-14deg); }
          54% { opacity: 1; transform: scale(0.92) rotate(-5deg); }
          78% { opacity: 1; transform: scale(1.06) rotate(-7deg); }
          100% { opacity: 1; transform: scale(1) rotate(-6deg); }
        }
        @keyframes kpUnsoldStampSlam {
          0% { opacity: 0; transform: scale(2.5) rotate(12deg); }
          56% { opacity: 1; transform: scale(0.94) rotate(4deg); }
          78% { opacity: 1; transform: scale(1.04) rotate(6deg); }
          100% { opacity: 1; transform: scale(1) rotate(5deg); }
        }
        @keyframes kpUnsoldShake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          20% { transform: translate3d(-10px, 4px, 0); }
          40% { transform: translate3d(9px, -4px, 0); }
          60% { transform: translate3d(-6px, 2px, 0); }
          80% { transform: translate3d(4px, -2px, 0); }
        }
        @keyframes kpWinnerReveal {
          0% { opacity: 0; transform: translate3d(0, 18px, 0) scale(0.96); }
          100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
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

      {/* Real 60fps Canvas Confetti / Ember Particles */}
      <CelebrationParticleCanvas
        outcome={data.outcome}
        active={phase !== "WIPING_REVEAL"}
        reducedMotion={reducedMotion}
      />

      {/* Celebration Backdrop + Stage */}
      {phase !== "WIPING_REVEAL" && (
        <div
          style={
            reducedMotion
              ? undefined
              : {
                  animation: isSold
                    ? "kpFadeInBackdrop 200ms ease-out forwards"
                    : "kpFadeInBackdrop 200ms ease-out forwards, kpUnsoldShake 420ms ease-out 220ms",
                }
          }
          className={cnBackdrop(isSold)}
        >
          {isSold ? (
            <>
              {/* SOLD: Hammer Strike + Impact Ring + SOLD! Stamp */}
              <div className="relative z-10 flex flex-col items-center">
                {!reducedMotion && (
                  <div className="relative mb-2 flex h-24 w-24 items-center justify-center">
                    <span
                      style={{
                        animation:
                          "kpImpactRing 700ms cubic-bezier(0.22, 1, 0.36, 1) 240ms forwards",
                      }}
                      className="absolute h-16 w-16 rounded-full border-2 border-kp-amber/85 opacity-0"
                    />
                    <svg
                      viewBox="0 0 96 96"
                      className="relative z-10 h-20 w-20 origin-bottom-right drop-shadow-[0_12px_28px_rgba(251,191,36,0.35)]"
                      style={{
                        animation:
                          "kpHammerStrike 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
                      }}
                      fill="none"
                    >
                      <rect
                        x="44"
                        y="40"
                        width="10"
                        height="46"
                        rx="5"
                        transform="rotate(-40 44 40)"
                        fill="#d97706"
                      />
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

                <div
                  style={
                    reducedMotion
                      ? undefined
                      : {
                          animation:
                            "kpStampSlam 480ms cubic-bezier(0.22, 1, 0.36, 1) 200ms both",
                        }
                  }
                  className="rounded-2xl border-4 border-kp-emerald bg-kp-emerald/15 px-10 py-3 text-center shadow-[0_0_60px_rgba(16,185,129,0.38)] sm:px-14 sm:py-4"
                >
                  <span className="text-5xl font-extrabold tracking-[0.14em] text-kp-emerald sm:text-7xl">
                    SOLD!
                  </span>
                </div>
              </div>

              {/* SOLD: Winning Team Logo + Name + Final Sold Price */}
              <div
                style={
                  reducedMotion
                    ? undefined
                    : {
                        animation:
                          "kpWinnerReveal 420ms cubic-bezier(0.22, 1, 0.36, 1) 420ms both",
                      }
                }
                className="relative z-10 mt-9 flex flex-col items-center text-center"
              >
                <div className="text-lg font-semibold tracking-tight text-kp-text-secondary sm:text-2xl">
                  {data.playerName}
                  {data.playerRole ? ` · ${data.playerRole}` : ""}
                </div>

                <div className="mt-5 flex flex-col items-center gap-4 sm:flex-row sm:gap-7">
                  {data.teamLogoUrl ? (
                    <img
                      src={data.teamLogoUrl}
                      alt={data.teamName ?? "Winning Team"}
                      className="h-28 w-auto max-w-[13rem] shrink-0 object-contain drop-shadow-[0_14px_36px_rgba(0,0,0,0.85)] sm:h-32 lg:h-36"
                    />
                  ) : (
                    <span className="text-4xl font-extrabold tracking-tight text-kp-emerald sm:text-5xl">
                      {data.teamShortName || getInitials(data.teamName ?? "WIN")}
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
            </>
          ) : (
            /* UNSOLD: Distinct Crimson/Orange Treatment + Shake + Embers */
            <div className="relative z-10 flex flex-col items-center text-center">
              <div
                style={
                  reducedMotion
                    ? undefined
                    : {
                        animation:
                          "kpUnsoldStampSlam 460ms cubic-bezier(0.22, 1, 0.36, 1) 140ms both",
                      }
                }
                className="rounded-2xl border-4 border-[#f87171] bg-gradient-to-br from-red-500/20 to-orange-500/15 px-10 py-3.5 text-center shadow-[0_0_55px_rgba(239,68,68,0.34)] sm:px-14 sm:py-4"
              >
                <span className="bg-gradient-to-r from-[#f87171] via-[#fb923c] to-[#fbbf24] bg-clip-text text-5xl font-extrabold tracking-[0.14em] text-transparent sm:text-7xl">
                  UNSOLD
                </span>
              </div>

              <div
                style={
                  reducedMotion
                    ? undefined
                    : {
                        animation:
                          "kpWinnerReveal 400ms cubic-bezier(0.22, 1, 0.36, 1) 340ms both",
                      }
                }
                className="mt-9 flex flex-col items-center gap-4"
              >
                {data.playerImageUrl && (
                  <img
                    src={data.playerImageUrl}
                    alt={data.playerName}
                    className="h-28 w-24 rounded-2xl border border-red-400/35 object-cover object-top opacity-85 grayscale-[25%]"
                  />
                )}
                <div className="text-2xl font-bold tracking-tight text-kp-text sm:text-3xl">
                  {data.playerName}
                </div>
                <div className="text-xs font-semibold uppercase tracking-[0.16em] text-orange-300/80 sm:text-sm">
                  {data.playerRole ? `${data.playerRole} · ` : ""}
                  {data.finalPrice > 0
                    ? `No bids above ${formatCurrency(data.finalPrice)}`
                    : "Returned to unsold pool"}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Cricket Ball Diagonal Wipe Cover -> Reveal Next Player */}
      {isWiping && (
        <>
          <div
            style={
              reducedMotion
                ? {
                    opacity: phase === "WIPING_COVER" ? 1 : 0,
                    transition: "opacity 280ms ease",
                  }
                : {
                    animation:
                      phase === "WIPING_COVER"
                        ? "kpWipeCoverCircle 730ms cubic-bezier(0.22, 1, 0.36, 1) forwards"
                        : "kpWipeRevealFade 570ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
                  }
            }
            className="absolute inset-0 bg-kp-bg"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(239,68,68,0.10)_0%,rgba(16,185,129,0.06)_38%,transparent_72%)]" />
          </div>

          {!reducedMotion && isWiping && (
            <div
              style={{
                animation: "kpBallSweep 1280ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
              }}
              className="fixed left-0 top-0 z-30 h-32 w-32 sm:h-40 sm:w-40 lg:h-44 lg:w-44"
            >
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
                <ellipse
                  cx="56"
                  cy="48"
                  rx="24"
                  ry="14"
                  transform="rotate(-28 56 48)"
                  fill="rgba(255,255,255,0.18)"
                />
                <path
                  d="M28 128 C58 92, 102 68, 132 32"
                  stroke="#3b0707"
                  strokeWidth="12"
                  strokeLinecap="round"
                  fill="none"
                />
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

function cnBackdrop(isSold: boolean): string {
  const tint = isSold
    ? "bg-[radial-gradient(circle_at_50%_45%,rgba(16,185,129,0.16)_0%,rgba(5,5,5,0.94)_62%)]"
    : "bg-[radial-gradient(circle_at_50%_45%,rgba(239,68,68,0.16)_0%,rgba(249,115,22,0.08)_35%,rgba(5,5,5,0.95)_66%)]";
  return `absolute inset-0 flex flex-col items-center justify-center px-6 backdrop-blur-md ${tint}`;
}

export const SoldTransitionOverlay = OutcomeTransitionOverlay;
export type SoldCelebrationData = OutcomeCelebrationData;

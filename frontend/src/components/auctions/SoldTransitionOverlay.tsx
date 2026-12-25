import { memo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { CurrencyAmount } from "@/components/ui/CurrencyAmount";
import { getInitials } from "@/lib/utils";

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
  kind: "confetti" | "coin";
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
  age: number;
  maxLife: number;
  shape: "rect" | "circle" | "streamer";
}

const SOLD_COLORS = [
  "#34d399",
  "#10b981",
  "#fbbf24",
  "#f59e0b",
  "#ffffff",
  "#38bdf8",
  "#f43f5e",
  "#a78bfa",
];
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
    if (!active || typeof window === "undefined") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const getViewport = () => ({
      w: window.innerWidth,
      h: window.innerHeight,
    });

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const { w, h } = getViewport();
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const particles: Particle[] = [];

    const spawnSoldWave = (multiplier: number) => {
      const { w, h } = getViewport();

      if (reducedMotion) {
        const count = 48;
        for (let i = 0; i < count; i++) {
          particles.push({
            kind: "confetti",
            x: Math.random() * w,
            y: -20 - Math.random() * h * 0.25,
            vx: (Math.random() - 0.5) * 35,
            vy: 85 + Math.random() * 65,
            size: 9 + Math.random() * 6,
            aspect: 0.55,
            color: SOLD_COLORS[i % SOLD_COLORS.length],
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 1.1,
            tilt: Math.random() * Math.PI * 2,
            vt: 1.4,
            gravity: 25,
            drag: 0.99,
            age: 0,
            maxLife: 2.3,
            shape: i % 4 === 0 ? "circle" : "rect",
          });
        }
        return;
      }

      const pushCannon = (
        ox: number,
        oy: number,
        angleMin: number,
        angleMax: number,
        minSpeed: number,
        maxSpeed: number,
        count: number
      ) => {
        for (let i = 0; i < count; i++) {
          const angle = angleMin + Math.random() * (angleMax - angleMin);
          const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
          const r = i % 7;
          particles.push({
            kind: "confetti",
            x: ox,
            y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: r === 0 ? 15 + Math.random() * 6 : 10 + Math.random() * 7,
            aspect: r === 0 ? 0.32 : 0.5 + Math.random() * 0.4,
            color: SOLD_COLORS[(i + Math.floor(Math.random() * 4)) % SOLD_COLORS.length],
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 10,
            tilt: Math.random() * Math.PI * 2,
            vt: 4 + Math.random() * 6,
            gravity: 480 + Math.random() * 200,
            drag: 0.985,
            age: 0,
            maxLife: 2.8 + Math.random() * 1.1,
            shape: r === 0 ? "streamer" : r === 3 ? "circle" : "rect",
          });
        }
      };

      const edgeSpeed = Math.max(680, Math.min(1250, Math.hypot(w, h) * 0.72));

      // Left & Right edge cannons
      pushCannon(
        w * 0.03,
        h * 0.85,
        -Math.PI * 0.46,
        -Math.PI * 0.14,
        edgeSpeed * 0.62,
        edgeSpeed * 1.05,
        Math.round(48 * multiplier)
      );
      pushCannon(
        w * 0.97,
        h * 0.85,
        -Math.PI * 0.86,
        -Math.PI * 0.54,
        edgeSpeed * 0.62,
        edgeSpeed * 1.05,
        Math.round(48 * multiplier)
      );

      // Center 360° burst
      pushCannon(
        w * 0.5,
        h * 0.44,
        0,
        Math.PI * 2,
        240,
        660,
        Math.round(44 * multiplier)
      );

      // Full-width top curtain rain across 100vw
      const topCount = Math.round(72 * multiplier);
      for (let i = 0; i < topCount; i++) {
        particles.push({
          kind: "confetti",
          x: Math.random() * w,
          y: -15 - Math.random() * 120,
          vx: (Math.random() - 0.5) * 180,
          vy: 140 + Math.random() * 260,
          size: 9 + Math.random() * 8,
          aspect: 0.45 + Math.random() * 0.45,
          color: SOLD_COLORS[i % SOLD_COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 8,
          tilt: Math.random() * Math.PI * 2,
          vt: 4 + Math.random() * 5,
          gravity: 240 + Math.random() * 140,
          drag: 0.992,
          age: 0,
          maxLife: 3.1 + Math.random() * 0.9,
          shape: i % 5 === 0 ? "circle" : "rect",
        });
      }
    };

    const spawnGoldenCoinShower = (count: number) => {
      const { w, h } = getViewport();
      for (let i = 0; i < count; i++) {
        particles.push({
          kind: "coin",
          x: Math.random() * w,
          y: -26 - Math.random() * (h * 0.22),
          vx: (Math.random() - 0.5) * 95,
          vy: reducedMotion ? 130 + Math.random() * 80 : 190 + Math.random() * 230,
          size: 11 + Math.random() * 9,
          aspect: 1,
          color: "#fbbf24",
          rotation: (Math.random() - 0.5) * 0.55,
          vr: (Math.random() - 0.5) * 2.4,
          tilt: Math.random() * Math.PI * 2,
          vt: reducedMotion ? 1.5 : 4.2 + Math.random() * 4.5,
          gravity: reducedMotion ? 60 : 250 + Math.random() * 140,
          drag: 0.992,
          age: 0,
          maxLife: 3.1 + Math.random() * 0.9,
          shape: "circle",
        });
      }
    };

    const spawnUnsoldEmbers = () => {
      const { w, h } = getViewport();
      const count = reducedMotion ? 24 : 70;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = reducedMotion ? 50 + Math.random() * 60 : 120 + Math.random() * 320;
        particles.push({
          kind: "confetti",
          x: w * 0.5 + (Math.random() - 0.5) * (w * 0.45),
          y: h * 0.44 + (Math.random() - 0.5) * (h * 0.2),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          size: 5 + Math.random() * 6,
          aspect: 1,
          color: UNSOLD_COLORS[i % UNSOLD_COLORS.length],
          rotation: 0,
          vr: 0,
          tilt: 0,
          vt: 0,
          gravity: 120 + Math.random() * 80,
          drag: 0.975,
          age: 0,
          maxLife: 2.2 + Math.random() * 0.8,
          shape: "circle",
        });
      }
    };

    const scheduledTimers: number[] = [];
    if (outcome === "SOLD") {
      spawnSoldWave(1);
      spawnGoldenCoinShower(reducedMotion ? 18 : 44);
      if (!reducedMotion) {
        scheduledTimers.push(
          window.setTimeout(() => {
            spawnSoldWave(0.65);
            spawnGoldenCoinShower(32);
          }, 420),
          window.setTimeout(() => spawnGoldenCoinShower(28), 960),
          window.setTimeout(() => spawnGoldenCoinShower(24), 1520),
          window.setTimeout(() => spawnGoldenCoinShower(18), 2080)
        );
      }
    } else {
      spawnUnsoldEmbers();
    }

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const { w, h } = getViewport();
      ctx.clearRect(0, 0, w, h);

      let aliveCount = 0;
      const dragPow = dt * 60;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.maxLife) continue;

        const lifeRatio = p.age / p.maxLife;
        const alpha =
          lifeRatio < 0.72 ? 1 : Math.max(0, 1 - (lifeRatio - 0.72) / 0.28);
        if (alpha <= 0.01) continue;

        aliveCount++;

        const factor = Math.pow(p.drag, dragPow);
        p.vx *= factor;
        p.vy = p.vy * factor + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vr * dt;
        p.tilt += p.vt * dt;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);

        if (p.kind === "coin") {
          const r = p.size;
          const spinScale = Math.max(0.24, Math.abs(Math.cos(p.tilt)));
          ctx.scale(spinScale, 1);

          // Metallic rim & depth gradient
          const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.12, 0, 0, r);
          grad.addColorStop(0, "#fef9c3");
          grad.addColorStop(0.42, "#fbbf24");
          grad.addColorStop(0.85, "#d97706");
          grad.addColorStop(1, "#92400e");

          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.lineWidth = Math.max(1.2, r * 0.11);
          ctx.strokeStyle = "#fde68a";
          ctx.stroke();

          // Inner engraved ring
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
          ctx.lineWidth = Math.max(0.9, r * 0.07);
          ctx.strokeStyle = "rgba(254, 243, 199, 0.68)";
          ctx.stroke();

          // Specular gleam highlight
          ctx.beginPath();
          ctx.ellipse(-r * 0.26, -r * 0.28, r * 0.26, r * 0.13, -0.55, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(255, 251, 235, 0.75)";
          ctx.fill();

          // Center coin star emblem
          ctx.beginPath();
          const s = r * 0.28;
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.32, -s * 0.32);
          ctx.lineTo(s, 0);
          ctx.lineTo(s * 0.32, s * 0.32);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.32, s * 0.32);
          ctx.lineTo(-s, 0);
          ctx.lineTo(-s * 0.32, -s * 0.32);
          ctx.closePath();
          ctx.fillStyle = "rgba(255, 251, 235, 0.82)";
          ctx.fill();
        } else if (p.shape === "circle") {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.color;
          const scaleY = Math.max(0.28, Math.abs(Math.cos(p.tilt)));
          const width = p.size;
          const height =
            p.size * p.aspect * scaleY * (p.shape === "streamer" ? 1.8 : 1);
          ctx.fillRect(-width * 0.5, -height * 0.5, width, height);
        }
        ctx.restore();
      }

      if (aliveCount > 0) {
        rafId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      scheduledTimers.forEach((timerId) => window.clearTimeout(timerId));
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [outcome, active, reducedMotion]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      data-testid="projector-confetti-canvas"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-screen w-screen"
    />
  );
}

export const OutcomeTransitionOverlay = memo(function OutcomeTransitionOverlay({
  phase,
  data,
  reducedMotion,
}: OutcomeTransitionOverlayProps) {
  const isWiping = phase === "WIPING_COVER" || phase === "WIPING_REVEAL";
  const isSold = data.outcome === "SOLD";

  const backdropStyle: React.CSSProperties = {
    background: isSold
      ? "radial-gradient(circle at 50% 45%, rgba(16,185,129,0.20) 0%, rgba(5,5,5,0.92) 64%)"
      : "radial-gradient(circle at 50% 45%, rgba(239,68,68,0.20) 0%, rgba(249,115,22,0.10) 35%, rgba(5,5,5,0.94) 68%)",
    ...(reducedMotion
      ? undefined
      : {
          animation: isSold
            ? "kpFadeInBackdrop 200ms ease-out forwards"
            : "kpFadeInBackdrop 200ms ease-out forwards, kpUnsoldShake 420ms ease-out 220ms",
        }),
  };

  const overlayContent = (
    <div
      aria-live="assertive"
      data-testid="projector-outcome-overlay"
      className="pointer-events-none fixed inset-0 z-[9999] h-screen w-screen overflow-hidden"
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

      {/* Layer 1 (z-10): Backdrop & Celebration Stage */}
      {phase !== "WIPING_REVEAL" && (
        <div
          style={backdropStyle}
          className="fixed inset-0 z-10 flex flex-col items-center justify-center px-6 backdrop-blur-md"
        >
          {isSold ? (
            <>
              <div className="relative flex flex-col items-center">
                <div className="relative mb-2 flex h-24 w-24 items-center justify-center">
                  {!reducedMotion && (
                    <span
                      style={{
                        animation:
                          "kpImpactRing 700ms cubic-bezier(0.22, 1, 0.36, 1) 240ms forwards",
                      }}
                      className="absolute h-16 w-16 rounded-full border-2 border-kp-amber/85 opacity-0"
                    />
                  )}
                  <svg
                    viewBox="0 0 96 96"
                    className="relative z-10 h-20 w-20 origin-bottom-right drop-shadow-[0_12px_28px_rgba(251,191,36,0.35)]"
                    style={
                      reducedMotion
                        ? { transform: "rotate(-8deg)" }
                        : {
                            animation:
                              "kpHammerStrike 420ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
                          }
                    }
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

                <div
                  style={
                    reducedMotion
                      ? { transform: "rotate(-6deg)" }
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

              <div
                style={
                  reducedMotion
                    ? undefined
                    : {
                        animation:
                          "kpWinnerReveal 420ms cubic-bezier(0.22, 1, 0.36, 1) 420ms both",
                      }
                }
                className="mt-9 flex flex-col items-center text-center"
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
                      <CurrencyAmount amount={data.finalPrice} />
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center text-center">
              <div
                style={
                  reducedMotion
                    ? { transform: "rotate(5deg)" }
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
                  {data.finalPrice > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <span>No bids above</span>
                      <CurrencyAmount amount={data.finalPrice} />
                    </span>
                  ) : (
                    "Returned to unsold pool"
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Layer 2 (z-20): Full-Screen 100vw x 100vh Canvas Confetti / Embers */}
      <CelebrationParticleCanvas
        outcome={data.outcome}
        active={phase !== "WIPING_REVEAL"}
        reducedMotion={reducedMotion}
      />

      {/* Layer 3 (z-30) & 4 (z-40): Cricket Ball Diagonal Wipe -> Next Player */}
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
            className="fixed inset-0 z-30 bg-kp-bg"
          >
            <div
              style={{
                background:
                  "radial-gradient(circle at 50% 50%, rgba(239,68,68,0.12) 0%, rgba(16,185,129,0.06) 38%, transparent 72%)",
              }}
              className="absolute inset-0"
            />
          </div>

          {!reducedMotion && isWiping && (
            <div
              style={{
                animation: "kpBallSweep 1280ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
              }}
              className="fixed left-0 top-0 z-40 h-32 w-32 sm:h-40 sm:w-40 lg:h-44 lg:w-44"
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

  return typeof document !== "undefined"
    ? createPortal(overlayContent, document.body)
    : overlayContent;
});

export const SoldTransitionOverlay = OutcomeTransitionOverlay;
export type SoldCelebrationData = OutcomeCelebrationData;

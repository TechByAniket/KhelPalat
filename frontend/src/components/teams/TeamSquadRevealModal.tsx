import { useEffect, useMemo, useRef, useState } from "react";
import { Crown, X } from "lucide-react";
import { createPortal } from "react-dom";
import { getInitials } from "@/lib/utils";
import type { Team } from "@/types";

interface RevealPlayer {
  id: string;
  name: string;
  role: string;
  imageUrl?: string | null;
  isCaptain: boolean;
}

interface TeamSquadRevealModalProps {
  team: Team | null;
  open: boolean;
  onClose: () => void;
  introDurationMs?: number;
  playerStepMs?: number;
  firstPlayerOffsetMs?: number;
  confettiGraceMs?: number;
}

interface ConfettiParticle {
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

const CONFETTI_COLORS = [
  "#34d399",
  "#10b981",
  "#fbbf24",
  "#f59e0b",
  "#f8fafc",
  "#38bdf8",
  "#f43f5e",
  "#a78bfa",
];

function FullViewportSquadConfetti({
  spawningActive,
  reducedMotion,
}: {
  spawningActive: boolean;
  reducedMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spawningRef = useRef(spawningActive);

  useEffect(() => {
    spawningRef.current = spawningActive;
  }, [spawningActive]);

  useEffect(() => {
    if (typeof window === "undefined") return;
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

    const particles: ConfettiParticle[] = [];

    const pushWave = (intensity: number) => {
      const { w, h } = getViewport();

      if (reducedMotion) {
        const count = Math.round(28 * intensity);
        for (let i = 0; i < count; i += 1) {
          particles.push({
            x: Math.random() * w,
            y: -16 - Math.random() * 60,
            vx: (Math.random() - 0.5) * 28,
            vy: 85 + Math.random() * 65,
            size: 8 + Math.random() * 5,
            aspect: 0.55,
            color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.8,
            tilt: Math.random() * Math.PI * 2,
            vt: 1.2,
            gravity: 20,
            drag: 0.992,
            age: 0,
            maxLife: 2.8,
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
        for (let i = 0; i < count; i += 1) {
          const angle = angleMin + Math.random() * (angleMax - angleMin);
          const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
          const r = i % 7;
          particles.push({
            x: ox,
            y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: r === 0 ? 14 + Math.random() * 5 : 9 + Math.random() * 6,
            aspect: r === 0 ? 0.32 : 0.48 + Math.random() * 0.4,
            color:
              CONFETTI_COLORS[
                (i + Math.floor(Math.random() * CONFETTI_COLORS.length)) %
                  CONFETTI_COLORS.length
              ],
            rotation: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 9,
            tilt: Math.random() * Math.PI * 2,
            vt: 4 + Math.random() * 5,
            gravity: 340 + Math.random() * 170,
            drag: 0.986,
            age: 0,
            maxLife: 3.1 + Math.random() * 1.1,
            shape: r === 0 ? "streamer" : r === 3 ? "circle" : "rect",
          });
        }
      };

      const edgeSpeed = Math.max(620, Math.min(1150, Math.hypot(w, h) * 0.66));

      // Side cannons sweeping across the screen
      pushCannon(
        w * 0.02,
        h * 0.84,
        -Math.PI * 0.46,
        -Math.PI * 0.16,
        edgeSpeed * 0.6,
        edgeSpeed,
        Math.round(28 * intensity)
      );
      pushCannon(
        w * 0.98,
        h * 0.84,
        -Math.PI * 0.84,
        -Math.PI * 0.54,
        edgeSpeed * 0.6,
        edgeSpeed,
        Math.round(28 * intensity)
      );

      // Edge-to-edge top rain
      const topCount = Math.round(48 * intensity);
      for (let i = 0; i < topCount; i += 1) {
        particles.push({
          x: Math.random() * w,
          y: -15 - Math.random() * 90,
          vx: (Math.random() - 0.5) * 160,
          vy: 140 + Math.random() * 230,
          size: 8 + Math.random() * 7,
          aspect: 0.45 + Math.random() * 0.45,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
          rotation: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 7,
          tilt: Math.random() * Math.PI * 2,
          vt: 4 + Math.random() * 5,
          gravity: 195 + Math.random() * 110,
          drag: 0.992,
          age: 0,
          maxLife: 3.3 + Math.random() * 1.0,
          shape: i % 5 === 0 ? "circle" : "rect",
        });
      }
    };

    // Initial opening burst
    pushWave(1.25);

    const waveInterval = window.setInterval(() => {
      if (spawningRef.current && particles.length < 280) {
        pushWave(0.62);
      }
    }, 950);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const { w, h } = getViewport();
      ctx.clearRect(0, 0, w, h);

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.maxLife || p.y > h + 90) {
          particles.splice(i, 1);
          continue;
        }

        const dragFactor = Math.pow(p.drag, dt * 60);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vr * dt;
        p.tilt += p.vt * dt;

        const fadeOut =
          p.age > p.maxLife * 0.72
            ? Math.max(0, 1 - (p.age - p.maxLife * 0.72) / (p.maxLife * 0.28))
            : 1;

        ctx.save();
        ctx.globalAlpha = fadeOut * 0.9;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.36, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === "streamer") {
          const flutter = Math.max(0.28, Math.abs(Math.cos(p.tilt)));
          ctx.fillRect(
            -p.size * 0.75,
            -(p.size * p.aspect * flutter) / 2,
            p.size * 1.5,
            Math.max(2.5, p.size * p.aspect * flutter)
          );
        } else {
          const flutter = Math.max(0.25, Math.abs(Math.cos(p.tilt)));
          ctx.fillRect(
            -p.size / 2,
            -(p.size * p.aspect * flutter) / 2,
            p.size,
            Math.max(2.5, p.size * p.aspect * flutter)
          );
        }
        ctx.restore();
      }

      if (spawningRef.current || particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.clearInterval(waveInterval);
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-10 h-screen w-screen"
    />
  );
}

export function TeamSquadRevealModal({
  team,
  open,
  onClose,
  introDurationMs = 2400,
  playerStepMs = 2300,
  firstPlayerOffsetMs = 400,
  confettiGraceMs = 2200,
}: TeamSquadRevealModalProps) {
  const [introFinished, setIntroFinished] = useState(false);
  const [revealedCount, setRevealedCount] = useState(0);
  const [confettiActive, setConfettiActive] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const squadScrollRef = useRef<HTMLDivElement | null>(null);

  const squadPlayers = useMemo<RevealPlayer[]>(() => {
    if (!team) return [];
    const seen = new Set<string>();
    const list: RevealPlayer[] = [];

    if (team.captain) {
      seen.add(team.captain.id);
      list.push({
        id: team.captain.id,
        name: team.captain.name,
        role: team.captain.role,
        imageUrl: team.captain.imageUrl,
        isCaptain: true,
      });
    }

    for (const p of team.acquiredPlayers ?? []) {
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      list.push({
        id: p.id,
        name: p.name,
        role: p.role,
        imageUrl: p.imageUrl,
        isCaptain: false,
      });
    }

    return list;
  }, [team]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Lock background page scroll & handle Escape key
  useEffect(() => {
    if (!open || !team) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, team, onClose]);

  // Orchestrate intro -> sequential player reveal -> stop confetti cleanly after squad complete
  useEffect(() => {
    if (!open || !team) return;

    setIntroFinished(false);
    setRevealedCount(0);
    setConfettiActive(true);

    const timers: number[] = [];

    if (reducedMotion) {
      const introTimer = window.setTimeout(() => {
        setIntroFinished(true);
        setRevealedCount(squadPlayers.length);
      }, 450);
      const confettiTimer = window.setTimeout(() => {
        setConfettiActive(false);
      }, 2400);
      timers.push(introTimer, confettiTimer);

      return () => {
        timers.forEach((t) => window.clearTimeout(t));
      };
    }

    const introTimer = window.setTimeout(() => {
      setIntroFinished(true);
    }, introDurationMs);
    timers.push(introTimer);

    squadPlayers.forEach((_, idx) => {
      const delay = introDurationMs + firstPlayerOffsetMs + idx * playerStepMs;
      const revealTimer = window.setTimeout(() => {
        setRevealedCount(idx + 1);
      }, delay);
      timers.push(revealTimer);
    });

    const totalSequenceMs =
      squadPlayers.length > 0
        ? introDurationMs +
          firstPlayerOffsetMs +
          (squadPlayers.length - 1) * playerStepMs +
          confettiGraceMs
        : introDurationMs + confettiGraceMs;

    const stopConfettiTimer = window.setTimeout(() => {
      setConfettiActive(false);
    }, totalSequenceMs);
    timers.push(stopConfettiTimer);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [
    open,
    team,
    squadPlayers,
    reducedMotion,
    introDurationMs,
    playerStepMs,
    firstPlayerOffsetMs,
    confettiGraceMs,
  ]);

  // Smoothly auto-scroll to keep the newest revealed player centered/in view for large squads
  useEffect(() => {
    if (!introFinished || revealedCount <= 0) return;
    const container = squadScrollRef.current;
    if (!container) return;
    const cards = container.querySelectorAll<HTMLElement>("[data-reveal-card]");
    const latestCard = cards[revealedCount - 1];
    if (latestCard) {
      latestCard.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }, [introFinished, revealedCount, reducedMotion]);

  if (!open || !team || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden bg-[#050505]/92 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`${team.name} Squad Reveal`}
    >
      <style>{`
        @keyframes kpTeamLogoReveal {
          0% {
            opacity: 0;
            transform: scale(0.76);
            filter: drop-shadow(0 0 0 rgba(255, 255, 255, 0));
          }
          100% {
            opacity: 1;
            transform: scale(1);
            filter: drop-shadow(0 18px 46px rgba(255, 255, 255, 0.16));
          }
        }

        @keyframes kpTeamNameReveal {
          0% {
            opacity: 0;
            transform: translateY(14px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes kpPlayerCardEnter {
          0% {
            opacity: 0;
            transform: translateY(28px) scale(0.9);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>

      {/* Ambient radial depth vignette (z-0) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.06)_0%,rgba(5,5,5,0.25)_50%,rgba(5,5,5,0.88)_100%)]"
      />

      {/* Full-viewport confetti canvas behind team logo & player portraits (z-10) */}
      <FullViewportSquadConfetti
        spawningActive={confettiActive}
        reducedMotion={reducedMotion}
      />

      {/* Top Close Button (z-30) */}
      <div className="fixed right-5 top-5 z-30 flex items-center gap-2 sm:right-7 sm:top-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close team squad reveal"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-kp-border-strong bg-kp-surface/85 px-4 text-xs font-semibold uppercase tracking-[0.12em] text-kp-text backdrop-blur-md transition hover:border-kp-border-hover hover:bg-kp-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
        >
          <X className="h-4 w-4" />
          <span>Close</span>
        </button>
      </div>

      {/* Main Presentation Stage above confetti (z-20) */}
      <div
        className={`relative z-20 flex h-full w-full flex-col items-center px-4 py-6 sm:px-8 ${
          introFinished ? "justify-center gap-6 sm:gap-8" : "justify-center"
        }`}
      >
        {/* Team Brand Lockup: Large, unobstructed, unboxed */}
        <div
          className={`flex shrink-0 flex-col items-center text-center transition-all duration-700 ease-out ${
            introFinished ? "scale-95" : "scale-100"
          }`}
        >
          {team.logoUrl ? (
            <img
              src={team.logoUrl}
              alt={team.name}
              style={
                reducedMotion
                  ? undefined
                  : {
                      animation:
                        "kpTeamLogoReveal 760ms cubic-bezier(0.22, 1, 0.36, 1) both",
                    }
              }
              className={`w-auto object-contain transition-all duration-700 ease-out ${
                introFinished
                  ? "h-20 max-w-[13rem] sm:h-24 sm:max-w-[16rem]"
                  : "h-44 max-w-[24rem] sm:h-56 sm:max-w-[30rem]"
              }`}
            />
          ) : (
            <div
              style={
                reducedMotion
                  ? undefined
                  : {
                      animation:
                        "kpTeamLogoReveal 760ms cubic-bezier(0.22, 1, 0.36, 1) both",
                    }
              }
              className={`font-extrabold tracking-tight text-kp-text transition-all duration-700 ${
                introFinished ? "text-4xl sm:text-5xl" : "text-6xl sm:text-7xl"
              }`}
            >
              {team.shortName || getInitials(team.name)}
            </div>
          )}

          <div
            style={
              reducedMotion
                ? undefined
                : {
                    animation:
                      "kpTeamNameReveal 600ms cubic-bezier(0.22, 1, 0.36, 1) 280ms both",
                  }
            }
            className={introFinished ? "mt-2.5" : "mt-4"}
          >
            <h2
              className={`font-bold tracking-tight text-kp-text transition-all duration-700 ${
                introFinished ? "text-xl sm:text-3xl" : "text-3xl sm:text-5xl"
              }`}
            >
              {team.name}
            </h2>
            <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-kp-text-secondary sm:text-xs">
              {squadPlayers.length > 0
                ? `Official Squad · ${squadPlayers.length} ${
                    squadPlayers.length === 1 ? "Player" : "Players"
                  }`
                : "Official Team Showcase"}
            </p>
          </div>
        </div>

        {/* Sequential Horizontal Player Reveal */}
        {introFinished && (
          <div className="w-full max-w-[96vw]">
            {squadPlayers.length === 0 ? (
              <div
                style={
                  reducedMotion
                    ? undefined
                    : {
                        animation:
                          "kpPlayerCardEnter 600ms cubic-bezier(0.22, 1, 0.36, 1) both",
                      }
                }
                className="mx-auto max-w-md rounded-2xl border border-kp-border-strong bg-kp-surface/85 px-6 py-8 text-center backdrop-blur-md"
              >
                <p className="text-base font-semibold text-kp-text">
                  No Players in Squad Yet
                </p>
                <p className="mt-1 text-xs text-kp-text-secondary">
                  Assign a captain or win players in the live auction to reveal this squad.
                </p>
              </div>
            ) : (
              <div
                ref={squadScrollRef}
                className="flex w-full items-start overflow-x-auto px-6 pb-4 pt-2"
              >
                <div className="mx-auto flex flex-nowrap items-start gap-6 sm:gap-8 lg:gap-10">
                  {squadPlayers.slice(0, revealedCount).map((player) => (
                    <div
                      key={player.id}
                      data-reveal-card
                      style={
                        reducedMotion
                          ? undefined
                          : {
                              animation:
                                "kpPlayerCardEnter 780ms cubic-bezier(0.22, 1, 0.36, 1) both",
                            }
                      }
                      className="flex w-52 shrink-0 flex-col items-center text-center sm:w-56 md:w-64 lg:w-72"
                    >
                      {/* Dominant Portrait Container */}
                      <div className="relative h-64 w-48 overflow-hidden rounded-2xl border border-kp-border-strong bg-kp-surface-elevated shadow-[0_24px_56px_-16px_rgba(0,0,0,0.92)] sm:h-72 sm:w-56 md:h-80 md:w-64 lg:h-[min(24rem,48vh)] lg:w-72">
                        {player.imageUrl ? (
                          <img
                            src={player.imageUrl}
                            alt={player.name}
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-kp-surface-elevated to-kp-surface text-5xl font-bold text-kp-text-secondary">
                            {getInitials(player.name)}
                          </div>
                        )}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 to-transparent"
                        />
                        {player.isCaptain && (
                          <div className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-black/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-kp-amber backdrop-blur-sm">
                            <Crown className="h-3.5 w-3.5" />
                            Captain
                          </div>
                        )}
                      </div>

                      {/* Player Name Directly Below Portrait */}
                      <h3 className="mt-3.5 w-full truncate text-base font-bold tracking-tight text-kp-text sm:text-lg lg:text-xl">
                        {player.name}
                      </h3>

                      {/* Capsule Role Badge Directly Below Name */}
                      <div className="mt-2 inline-flex items-center rounded-full border border-kp-border-hover bg-kp-surface-elevated px-4 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-kp-text shadow-[0_8px_20px_-6px_rgba(0,0,0,0.88)]">
                        {player.role}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

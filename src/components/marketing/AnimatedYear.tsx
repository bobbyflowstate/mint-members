"use client";

import { CSSProperties, useEffect, useMemo, useState } from "react";

interface AnimatedYearProps {
  year: string;
}

const WHEEL_HEIGHT_EM = 1.32;

interface OdometerWheelProps {
  targetDigit: string;
  steps: number;
  durationMs: number;
  isAccent: boolean;
  landed: boolean;
  replayNonce: number;
}

function buildDigitStrip(targetDigit: string, steps: number): string[] {
  const numeric = parseInt(targetDigit, 10);
  if (!Number.isFinite(numeric)) {
    return [targetDigit];
  }
  // Build an ascending strip of digits ending on targetDigit so the wheel
  // rolls upward like an RV odometer counting up miles.
  const strip: string[] = [];
  for (let i = steps; i >= 0; i--) {
    const val = (((numeric - i) % 10) + 10) % 10;
    strip.push(String(val));
  }
  return strip;
}

function OdometerWheel({
  targetDigit,
  steps,
  durationMs,
  isAccent,
  landed,
  replayNonce,
}: OdometerWheelProps) {
  const strip = useMemo(
    () => buildDigitStrip(targetDigit, steps),
    [targetDigit, steps]
  );
  const finalOffsetEm = (strip.length - 1) * WHEEL_HEIGHT_EM;

  const stripStyle = {
    "--odometer-end": `-${finalOffsetEm}em`,
    animationDuration: `${durationMs}ms`,
    animationDelay: "-60ms",
  } as CSSProperties;

  return (
    <span
      className={`relative inline-block overflow-hidden rounded-lg sm:rounded-xl transition-shadow duration-700 ${
        isAccent && landed
          ? "bg-gradient-to-b from-emerald-950/90 via-slate-900 to-emerald-950/90 ring-1 ring-emerald-400/50 shadow-[inset_0_2px_10px_rgba(16,185,129,0.22),0_0_24px_rgba(16,185,129,0.28)]"
          : "bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 ring-1 ring-white/10 shadow-[inset_0_2px_8px_rgba(0,0,0,0.8)]"
      }`}
      style={{
        height: `${WHEEL_HEIGHT_EM}em`,
        width: "0.94em",
      }}
    >
      {/* Pure CSS keyframe strip starts at peak velocity on frame 0 (already in motion) */}
      <span
        key={replayNonce}
        className="animate-odometer-roll flex flex-col will-change-transform"
        style={stripStyle}
      >
        {strip.map((digit, index) => {
          const isFinal = index === strip.length - 1;
          return (
            <span
              key={index}
              className={`flex shrink-0 items-center justify-center leading-none ${
                isAccent && isFinal
                  ? "bg-gradient-to-b from-emerald-200 via-teal-200 to-amber-300 bg-clip-text text-transparent"
                  : isAccent
                    ? "text-emerald-200/80"
                    : "text-white"
              }`}
              style={{ height: `${WHEEL_HEIGHT_EM}em` }}
            >
              {digit}
            </span>
          );
        })}
      </span>

      {/* Top cylinder curvature vignette */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[32%] bg-gradient-to-b from-black/85 via-black/35 to-transparent"
      />
      {/* Bottom cylinder curvature vignette */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[32%] bg-gradient-to-t from-black/85 via-black/35 to-transparent"
      />
      {/* Subtle instrument glass specular highlight */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[24%] h-[18%] bg-gradient-to-b from-white/[0.07] to-transparent"
      />
    </span>
  );
}

export function AnimatedYear({ year }: AnimatedYearProps) {
  const [replayNonce, setReplayNonce] = useState(0);
  const [landed, setLanded] = useState(false);

  // All 4 wheels start rolling immediately at peak velocity (0ms delay),
  // then decelerate and lock into place left-to-right.
  const wheels = useMemo(() => {
    const chars = year.split("");
    const total = chars.length;
    return chars.map((char, idx) => {
      const isLast = idx === total - 1;
      const steps = isLast ? 13 : 4 + idx * 2;
      const durationMs = 850 + idx * 340;
      return {
        idx,
        char,
        steps,
        durationMs,
        isAccent: isLast,
      };
    });
  }, [year]);

  const totalAnimMs = useMemo(() => {
    const last = wheels[wheels.length - 1];
    return last ? last.durationMs : 0;
  }, [wheels]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setLanded(true);
      return;
    }

    setLanded(false);
    const timer = setTimeout(() => setLanded(true), Math.max(0, totalAnimMs - 220));
    return () => clearTimeout(timer);
  }, [year, replayNonce, totalAnimMs]);

  return (
    <button
      type="button"
      onClick={() => setReplayNonce((n) => n + 1)}
      title={`Burning Man ${year} — click to roll odometer`}
      className="group relative inline-flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 rounded-2xl"
    >
      <span className="sr-only">{year}</span>

      {/* Ambient mint-gold dashboard backlight */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-x-8 -inset-y-3 rounded-full bg-gradient-to-r from-emerald-500/20 via-teal-400/15 to-amber-400/20 blur-2xl transition-opacity duration-700 ${
          landed ? "opacity-100" : "opacity-55"
        }`}
      />

      {/* Recessed RV dashboard odometer bezel */}
      <span
        aria-hidden="true"
        className="relative inline-flex items-center gap-1.5 sm:gap-2 rounded-2xl bg-slate-950/90 p-2 sm:p-2.5 ring-1 ring-white/15 shadow-[inset_0_4px_14px_rgba(0,0,0,0.9),0_16px_40px_rgba(0,0,0,0.5)] font-display font-bold tabular-nums text-6xl sm:text-7xl md:text-8xl select-none"
      >
        {wheels.map((w) => (
          <OdometerWheel
            key={`${w.idx}-${year}`}
            targetDigit={w.char}
            steps={w.steps}
            durationMs={w.durationMs}
            isAccent={w.isAccent}
            landed={landed}
            replayNonce={replayNonce}
          />
        ))}
      </span>
    </button>
  );
}

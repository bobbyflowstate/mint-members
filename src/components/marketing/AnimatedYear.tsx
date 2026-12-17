"use client";

import { useEffect, useMemo, useState } from "react";

interface AnimatedYearProps {
  year: string;
}

const WHEEL_HEIGHT_EM = 1.32;

interface OdometerWheelProps {
  targetDigit: string;
  steps: number;
  durationMs: number;
  delayMs: number;
  isAccent: boolean;
  rolled: boolean;
  landed: boolean;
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
  delayMs,
  isAccent,
  rolled,
  landed,
}: OdometerWheelProps) {
  const strip = useMemo(
    () => buildDigitStrip(targetDigit, steps),
    [targetDigit, steps]
  );
  const finalOffsetEm = (strip.length - 1) * WHEEL_HEIGHT_EM;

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
      {/* Rotating vertical drum strip */}
      <span
        className="flex flex-col will-change-transform"
        style={{
          transform: rolled
            ? `translate3d(0, -${finalOffsetEm}em, 0)`
            : "translate3d(0, 0, 0)",
          transitionProperty: rolled ? "transform" : "none",
          transitionDuration: rolled ? `${durationMs}ms` : "0ms",
          transitionDelay: rolled ? `${delayMs}ms` : "0ms",
          transitionTimingFunction: "cubic-bezier(0.16, 1, 0.24, 1)",
        }}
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
  const [rolled, setRolled] = useState(false);
  const [landed, setLanded] = useState(false);

  // Configure each wheel to spin progressively longer left-to-right,
  // like an analog RV odometer rolling miles until the final wheel clicks in.
  const wheels = useMemo(() => {
    const chars = year.split("");
    const total = chars.length;
    return chars.map((char, idx) => {
      const isLast = idx === total - 1;
      const steps = isLast ? 11 : 3 + idx * 2;
      const durationMs = 950 + idx * 320;
      const delayMs = idx * 90;
      return {
        idx,
        char,
        steps,
        durationMs,
        delayMs,
        isAccent: isLast,
      };
    });
  }, [year]);

  const totalAnimMs = useMemo(() => {
    const last = wheels[wheels.length - 1];
    return last ? last.durationMs + last.delayMs : 0;
  }, [wheels]);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      setRolled(true);
      setLanded(true);
      return;
    }

    setRolled(false);
    setLanded(false);

    let raf1 = 0;
    let raf2 = 0;
    let landedTimer: ReturnType<typeof setTimeout> | undefined;

    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setRolled(true);
        landedTimer = setTimeout(() => setLanded(true), totalAnimMs - 180);
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (landedTimer) clearTimeout(landedTimer);
    };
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
            delayMs={w.delayMs}
            isAccent={w.isAccent}
            rolled={rolled}
            landed={landed}
          />
        ))}
      </span>
    </button>
  );
}

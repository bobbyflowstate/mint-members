"use client";

import { CSSProperties, useEffect, useMemo, useState } from "react";

interface AnimatedYearProps {
  year: string;
}

const WHEEL_HEIGHT_EM = 1.24;

interface OdometerWheelProps {
  targetDigit: string;
  steps: number;
  durationMs: number;
  isTenthsWheel: boolean;
  replayNonce: number;
}

function buildDigitStrip(targetDigit: string, steps: number): string[] {
  const numeric = parseInt(targetDigit, 10);
  if (!Number.isFinite(numeric)) {
    return [targetDigit];
  }
  // Build an ascending strip ending on targetDigit so each wheel rolls
  // upward like a mechanical car/RV odometer counting up miles.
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
  isTenthsWheel,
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
      className={`relative inline-block overflow-hidden ${
        isTenthsWheel
          ? "bg-[#e5efe6]"
          : "bg-[#111411]"
      }`}
      style={{
        height: `${WHEEL_HEIGHT_EM}em`,
        width: "0.86em",
      }}
    >
      {/* Pure CSS keyframe strip starts mid-spin on frame 0 */}
      <span
        key={replayNonce}
        className="animate-odometer-roll flex flex-col will-change-transform"
        style={stripStyle}
      >
        {strip.map((digit, index) => (
          <span
            key={index}
            className={`flex shrink-0 items-center justify-center leading-none font-mono font-semibold ${
              isTenthsWheel ? "text-[#101611]" : "text-[#eef2ea]"
            }`}
            style={{ height: `${WHEEL_HEIGHT_EM}em` }}
          >
            {digit}
          </span>
        ))}
      </span>

      {/* Top cylindrical drum shadow */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[30%] ${
          isTenthsWheel
            ? "bg-gradient-to-b from-black/45 via-black/15 to-transparent"
            : "bg-gradient-to-b from-black/85 via-black/35 to-transparent"
        }`}
      />
      {/* Bottom cylindrical drum shadow */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[30%] ${
          isTenthsWheel
            ? "bg-gradient-to-t from-black/45 via-black/15 to-transparent"
            : "bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        }`}
      />
      {/* Subtle wheel edge depth shading (gives cylindrical drum separation) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[10%] bg-gradient-to-r from-black/35 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-[10%] bg-gradient-to-l from-black/35 to-transparent"
      />
    </span>
  );
}

export function AnimatedYear({ year }: AnimatedYearProps) {
  const [replayNonce, setReplayNonce] = useState(0);
  const [landed, setLanded] = useState(false);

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
        isTenthsWheel: isLast,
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
    const timer = setTimeout(
      () => setLanded(true),
      Math.max(0, totalAnimMs - 180)
    );
    return () => clearTimeout(timer);
  }, [year, replayNonce, totalAnimMs]);

  return (
    <button
      type="button"
      onClick={() => setReplayNonce((n) => n + 1)}
      title={`Burning Man ${year} — click to roll odometer`}
      className="group relative inline-flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4ed6a0]/70 rounded-md"
    >
      <span className="sr-only">{year}</span>

      {/* Classic dashboard cutout frame */}
      <span
        aria-hidden="true"
        className={`relative inline-flex items-center rounded-md border bg-[#1c231c] p-1.5 sm:p-2 shadow-[0_14px_32px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors duration-500 ${
          landed ? "border-[#4ed6a0]/35" : "border-[#d8e0cf]/20"
        }`}
      >
        {/* Recessed rectangular mechanical slot holding flush side-by-side drums */}
        <span className="relative inline-flex items-center divide-x divide-black/90 overflow-hidden rounded-[3px] border border-black/90 bg-black shadow-[inset_0_4px_10px_rgba(0,0,0,0.95)] tabular-nums text-5xl sm:text-6xl md:text-7xl select-none">
          {wheels.map((w) => (
            <OdometerWheel
              key={`${w.idx}-${year}`}
              targetDigit={w.char}
              steps={w.steps}
              durationMs={w.durationMs}
              isTenthsWheel={w.isTenthsWheel}
              replayNonce={replayNonce}
            />
          ))}
          {/* Subtle glass cover glint across the whole recessed window */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[42%] bg-gradient-to-b from-white/[0.06] to-transparent"
          />
        </span>
      </span>
    </button>
  );
}

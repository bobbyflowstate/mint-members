"use client";

import { CSSProperties, useMemo, useState } from "react";

interface AnimatedYearProps {
  year: string;
}

const WHEEL_HEIGHT_EM = 1.2;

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
        isTenthsWheel ? "bg-[#cfd6c9]" : "bg-[#111511]"
      }`}
      style={{
        height: `${WHEEL_HEIGHT_EM}em`,
        width: "0.88em",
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
            className={`flex shrink-0 items-center justify-center leading-none font-display font-bold ${
              isTenthsWheel ? "text-[#101410]" : "text-[#edf0e8]"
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
        className={`pointer-events-none absolute inset-x-0 top-0 h-[32%] ${
          isTenthsWheel
            ? "bg-gradient-to-b from-black/45 via-black/15 to-transparent"
            : "bg-gradient-to-b from-black/85 via-black/35 to-transparent"
        }`}
      />
      {/* Bottom cylindrical drum shadow */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-[32%] ${
          isTenthsWheel
            ? "bg-gradient-to-t from-black/45 via-black/15 to-transparent"
            : "bg-gradient-to-t from-black/85 via-black/35 to-transparent"
        }`}
      />
      {/* Subtle wheel edge depth shading */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-[9%] bg-gradient-to-r from-black/35 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-[9%] bg-gradient-to-l from-black/35 to-transparent"
      />
    </span>
  );
}

export function AnimatedYear({ year }: AnimatedYearProps) {
  const [replayNonce, setReplayNonce] = useState(0);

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

  return (
    <button
      type="button"
      onClick={() => setReplayNonce((n) => n + 1)}
      title={`Burning Man ${year} — click to roll odometer`}
      className="group relative inline-flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#4ed6a0]/70 rounded"
    >
      <span className="sr-only">{year}</span>

      {/* Single flush recessed mechanical slot (no outer bezel or green border) */}
      <span
        aria-hidden="true"
        className="relative inline-flex items-center divide-x divide-black/95 overflow-hidden rounded-[4px] border border-[#d8e0cf]/16 bg-[#0a0d0a] shadow-[inset_0_4px_12px_rgba(0,0,0,0.95)] tabular-nums text-5xl sm:text-6xl md:text-7xl select-none"
      >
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
        {/* Subtle recessed glass glint */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[40%] bg-gradient-to-b from-white/[0.05] to-transparent"
        />
      </span>
    </button>
  );
}

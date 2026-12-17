"use client";

import { useEffect, useMemo, useState } from "react";

interface AnimatedYearProps {
  year: string;
}

type TileStage = "prev" | "flip-top" | "flip-bottom" | "landed";

interface SplitFlapDigitProps {
  prevDigit: string;
  nextDigit: string;
  shouldFlip: boolean;
  delayMs: number;
  replayNonce: number;
}

function SplitFlapDigit({
  prevDigit,
  nextDigit,
  shouldFlip,
  delayMs,
  replayNonce,
}: SplitFlapDigitProps) {
  const [stage, setStage] = useState<TileStage>(shouldFlip ? "prev" : "landed");

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!shouldFlip || prefersReducedMotion) {
      setStage("landed");
      return;
    }

    setStage("prev");
    const t1 = setTimeout(() => setStage("flip-top"), delayMs);
    const t2 = setTimeout(() => setStage("flip-bottom"), delayMs + 230);
    const t3 = setTimeout(() => setStage("landed"), delayMs + 520);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [shouldFlip, delayMs, replayNonce, prevDigit, nextDigit]);

  const isHighlighted = shouldFlip && (stage === "flip-bottom" || stage === "landed");
  const topUnderDigit = stage === "prev" ? prevDigit : nextDigit;
  const bottomUnderDigit = stage === "landed" ? nextDigit : prevDigit;

  const digitColor = (accent: boolean) =>
    accent
      ? "bg-gradient-to-b from-emerald-200 via-teal-200 to-amber-300 bg-clip-text text-transparent"
      : "text-white";

  return (
    <span
      className={`relative inline-block h-[1.32em] w-[0.94em] rounded-xl sm:rounded-2xl bg-slate-950/90 shadow-[0_14px_34px_rgba(0,0,0,0.55)] ring-1 transition-all duration-500 [perspective:700px] ${
        isHighlighted
          ? "ring-emerald-400/55 shadow-[0_14px_38px_rgba(16,185,129,0.28)]"
          : "ring-white/15"
      }`}
    >
      {/* Top static half (shows old digit before flip, new digit underneath during/after flip) */}
      <span className="absolute inset-x-0 top-0 h-1/2 overflow-hidden rounded-t-xl sm:rounded-t-2xl bg-gradient-to-b from-slate-800/95 to-slate-900/95">
        <span
          className={`flex h-[200%] w-full items-center justify-center leading-none ${digitColor(
            shouldFlip && stage !== "prev"
          )}`}
        >
          {topUnderDigit}
        </span>
      </span>

      {/* Bottom static half (shows old digit until bottom flap lands, then new digit) */}
      <span className="absolute inset-x-0 bottom-0 h-1/2 overflow-hidden rounded-b-xl sm:rounded-b-2xl bg-gradient-to-b from-slate-900/95 to-slate-950">
        <span
          className={`flex h-[200%] -translate-y-1/2 w-full items-center justify-center leading-none ${digitColor(
            shouldFlip && stage === "landed"
          )}`}
        >
          {bottomUnderDigit}
        </span>
      </span>

      {/* Animated falling top flap (previous digit folding down) */}
      {stage === "flip-top" && (
        <span
          key={`top-${replayNonce}`}
          className="animate-flap-top absolute inset-x-0 top-0 z-20 h-1/2 overflow-hidden rounded-t-xl sm:rounded-t-2xl bg-gradient-to-b from-slate-800 to-slate-900 shadow-md"
        >
          <span className="flex h-[200%] w-full items-center justify-center leading-none text-slate-300">
            {prevDigit}
          </span>
        </span>
      )}

      {/* Animated unfolding bottom flap (new digit snapping down into place) */}
      {stage === "flip-bottom" && (
        <span
          key={`bottom-${replayNonce}`}
          className="animate-flap-bottom absolute inset-x-0 bottom-0 z-20 h-1/2 overflow-hidden rounded-b-xl sm:rounded-b-2xl bg-gradient-to-b from-slate-900 to-slate-950 shadow-lg"
        >
          <span
            className={`flex h-[200%] -translate-y-1/2 w-full items-center justify-center leading-none ${digitColor(
              true
            )}`}
          >
            {nextDigit}
          </span>
        </span>
      )}

      {/* Center mechanical split hinge + subtle side notches */}
      <span className="pointer-events-none absolute inset-x-0 top-1/2 z-30 h-[2px] -translate-y-1/2 bg-slate-950/95 shadow-[0_1px_0_rgba(255,255,255,0.08)]" />
      <span className="pointer-events-none absolute left-0 top-1/2 z-30 h-2 w-[3px] -translate-y-1/2 rounded-r bg-slate-700/80" />
      <span className="pointer-events-none absolute right-0 top-1/2 z-30 h-2 w-[3px] -translate-y-1/2 rounded-l bg-slate-700/80" />
    </span>
  );
}

export function AnimatedYear({ year }: AnimatedYearProps) {
  const [replayNonce, setReplayNonce] = useState(0);

  const digits = useMemo(() => {
    const numeric = parseInt(year, 10);
    const prevYear =
      Number.isFinite(numeric) && numeric > 1
        ? String(numeric - 1).padStart(year.length, "0")
        : year;

    let changedIndex = 0;
    return year.split("").map((nextDigit, idx) => {
      const prevDigit = prevYear[idx] ?? nextDigit;
      const shouldFlip = prevDigit !== nextDigit;
      const delayMs = 620 + changedIndex * 150;
      if (shouldFlip) changedIndex += 1;
      return { idx, prevDigit, nextDigit, shouldFlip, delayMs };
    });
  }, [year]);

  return (
    <button
      type="button"
      onClick={() => setReplayNonce((n) => n + 1)}
      title={`Burning Man ${year} — click to flip again`}
      className="group relative inline-flex items-center justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 rounded-2xl p-1"
    >
      <span className="sr-only">{year}</span>

      {/* Soft mint-playa ambient glow behind the departure board */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-8 -inset-y-3 rounded-full bg-gradient-to-r from-emerald-500/20 via-teal-400/15 to-amber-400/20 blur-2xl opacity-90 transition-opacity duration-500 group-hover:opacity-100"
      />

      <span
        aria-hidden="true"
        className="relative inline-flex items-center gap-2 sm:gap-3 font-display font-bold tabular-nums text-6xl sm:text-7xl md:text-8xl select-none"
      >
        {digits.map((d) => (
          <SplitFlapDigit
            key={`${d.idx}-${year}`}
            prevDigit={d.prevDigit}
            nextDigit={d.nextDigit}
            shouldFlip={d.shouldFlip}
            delayMs={d.delayMs}
            replayNonce={replayNonce}
          />
        ))}
      </span>
    </button>
  );
}

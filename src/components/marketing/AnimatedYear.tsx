"use client";

import { useEffect, useMemo, useState } from "react";

interface AnimatedYearProps {
  year: string;
}

type Phase = "idle-prev" | "deleting" | "typing" | "landed";

function computeYearDiff(year: string) {
  const numeric = parseInt(year, 10);
  if (!Number.isFinite(numeric) || numeric <= 1) {
    return {
      prevYear: year,
      prefix: "",
      deleteCount: 0,
      newSuffix: year,
    };
  }

  const prevYear = String(numeric - 1);
  let shared = 0;
  while (
    shared < prevYear.length &&
    shared < year.length &&
    prevYear[shared] === year[shared]
  ) {
    shared += 1;
  }

  return {
    prevYear,
    prefix: year.slice(0, shared),
    deleteCount: prevYear.length - shared,
    newSuffix: year.slice(shared),
  };
}

export function AnimatedYear({ year }: AnimatedYearProps) {
  const { prevYear, prefix, deleteCount, newSuffix } = useMemo(
    () => computeYearDiff(year),
    [year]
  );

  const [replayNonce, setReplayNonce] = useState(0);
  const [displayed, setDisplayed] = useState(prevYear);
  const [phase, setPhase] = useState<Phase>("idle-prev");

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion || deleteCount === 0) {
      setDisplayed(year);
      setPhase("landed");
      return;
    }

    const timers: ReturnType<typeof setTimeout>[] = [];
    setDisplayed(prevYear);
    setPhase("idle-prev");

    let elapsed = 650;

    // Backspace differing trailing digits from previous year (e.g. "2026" -> "202")
    for (let i = 1; i <= deleteCount; i++) {
      const nextText = prevYear.slice(0, prevYear.length - i);
      timers.push(
        setTimeout(() => {
          setPhase("deleting");
          setDisplayed(nextText);
        }, elapsed)
      );
      elapsed += 220;
    }

    // Brief mechanical pause at the cursor before typing the new year
    elapsed += 240;

    // Type new trailing digits (e.g. "202" -> "2027")
    for (let i = 1; i <= newSuffix.length; i++) {
      const nextText = prefix + newSuffix.slice(0, i);
      const isFinal = i === newSuffix.length;
      timers.push(
        setTimeout(() => {
          setDisplayed(nextText);
          setPhase(isFinal ? "landed" : "typing");
        }, elapsed)
      );
      elapsed += 230;
    }

    return () => {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    };
  }, [year, prevYear, prefix, deleteCount, newSuffix, replayNonce]);

  const isLanded = phase === "landed";
  const isTypingOrLanded = phase === "typing" || phase === "landed";
  const staticPart = displayed.slice(0, prefix.length);
  const dynamicPart = displayed.slice(prefix.length);

  return (
    <button
      type="button"
      onClick={() => setReplayNonce((n) => n + 1)}
      title={`Burning Man ${year} — click to replay`}
      className="group relative inline-flex items-baseline justify-center cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 rounded-2xl px-3 py-1"
    >
      <span className="sr-only">{year}</span>

      {/* Ambient mint-gold bloom that lights up once the new year lands */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -inset-x-6 -inset-y-2 rounded-full blur-2xl transition-opacity duration-700 ${
          isLanded
            ? "opacity-100 bg-gradient-to-r from-emerald-400/25 via-teal-300/20 to-amber-300/25"
            : "opacity-0"
        }`}
      />

      <span
        aria-hidden="true"
        className="relative inline-flex items-baseline font-display font-bold tabular-nums tracking-tight text-7xl sm:text-8xl md:text-9xl leading-none select-none"
      >
        <span
          className={`transition-colors duration-500 ${
            isLanded
              ? "bg-gradient-to-b from-white via-emerald-100 to-emerald-300 bg-clip-text text-transparent"
              : "text-slate-400"
          }`}
        >
          {staticPart}
        </span>
        {dynamicPart && (
          <span
            key={`${replayNonce}-${phase}-${dynamicPart}`}
            className={
              isTypingOrLanded
                ? "inline-block animate-year-pop bg-gradient-to-br from-emerald-300 via-teal-200 to-amber-300 bg-clip-text text-transparent drop-shadow-[0_0_24px_rgba(52,211,153,0.45)]"
                : "text-slate-500"
            }
          >
            {dynamicPart}
          </span>
        )}
        <span
          className={`ml-1.5 inline-block h-[0.78em] w-[0.07em] rounded-full align-baseline transition-colors duration-300 ${
            isLanded
              ? "animate-year-caret bg-emerald-300/80 shadow-[0_0_12px_rgba(52,211,153,0.7)]"
              : "bg-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.8)]"
          }`}
        />
      </span>
    </button>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { Authenticated, Unauthenticated, AuthLoading } from "convex/react";
import { LandingContent } from "@/config/content";
import { AnimatedYear } from "./AnimatedYear";

interface HeroProps {
  content: LandingContent;
}

export function Hero({ content }: HeroProps) {
  return (
    <section className="relative overflow-hidden py-16 sm:py-28">
      {/* Background decoration */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/20 via-transparent to-amber-500/20" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-emerald-500/10 rounded-full blur-3xl" />

        {/* Oversized DeMentha mint leaf bleeding off the top-left edge, pointing inward */}
        <div
          aria-hidden="true"
          className="absolute -left-24 -top-6 sm:-left-28 sm:-top-8 lg:-left-24 lg:-top-6 xl:-left-20 w-[340px] sm:w-[480px] lg:w-[620px] xl:w-[700px] rotate-3 select-none opacity-25 sm:opacity-35 lg:opacity-45"
        >
          <Image
            src="/logo.png"
            alt=""
            width={2794}
            height={1923}
            priority
            sizes="(min-width: 1280px) 700px, (min-width: 1024px) 620px, (min-width: 640px) 480px, 340px"
            className="h-auto w-full drop-shadow-[0_24px_64px_rgba(16,185,129,0.28)]"
          />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          {/* Season pill */}
          <div className="mb-8 flex justify-center">
            <div className="relative inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-4 py-1.5 text-sm leading-6 text-emerald-300 ring-1 ring-emerald-400/35 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-emerald-200">
                {content.year} Season
              </span>
              <span className="text-slate-500">•</span>
              <span className="text-slate-300">{content.burningManDates}</span>
            </div>
          </div>

          {/* Main heading with oversized split-flap year */}
          <h1 className="font-display text-4xl font-semibold tracking-tight text-white sm:text-6xl leading-[1.08]">
            <span className="block">
              Join {content.campName} at Burning Man
            </span>
            <span className="mt-5 block">
              <AnimatedYear year={content.year} />
            </span>
          </h1>

          {/* Subtitle */}
          <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-slate-300">
            {content.heroSubtitle}
          </p>

          {/* CTA buttons */}
          <div className="mt-10 flex items-center justify-center gap-x-6">
            <Unauthenticated>
              <Link
                href="/profile"
                className="rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-sm hover:bg-emerald-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 transition-all"
              >
                Member Sign In
              </Link>
            </Unauthenticated>
            <Authenticated>
              <Link
                href="/profile"
                className="rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-sm hover:bg-emerald-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 transition-all"
              >
                My Profile
              </Link>
            </Authenticated>
            <AuthLoading>
              <span className="rounded-lg bg-emerald-500/50 px-6 py-3 text-sm font-semibold text-white/70">
                Member Sign In
              </span>
            </AuthLoading>
            <Link
              href="/culture"
              className="text-sm font-semibold leading-6 text-slate-300 hover:text-white transition-colors"
            >
              Learn more <span aria-hidden="true">→</span>
            </Link>
          </div>

          {/* Key info */}
          <div className="mt-16 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl bg-white/5 backdrop-blur-sm p-6 ring-1 ring-white/10">
              <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Reservation Fee
              </p>
              <p className="mt-2 font-display text-2xl font-semibold text-white">
                {content.reservationFeeFormatted}
              </p>
            </div>
            <div className="rounded-xl bg-white/5 backdrop-blur-sm p-6 ring-1 ring-white/10">
              <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Camp Dates
              </p>
              <p className="mt-2 font-display text-2xl font-semibold text-white">
                {content.campDates}
              </p>
            </div>
            <div className="rounded-xl bg-white/5 backdrop-blur-sm p-6 ring-1 ring-white/10">
              <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
                Location
              </p>
              <p className="mt-2 font-display text-2xl font-semibold text-white">
                Black Rock City
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

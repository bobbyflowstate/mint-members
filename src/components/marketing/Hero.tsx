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
    <section className="relative overflow-hidden py-10 sm:py-20 lg:py-28">
      {/* Ambient background glow */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/15 via-transparent to-amber-500/15" />
        <div className="absolute -top-24 left-1/4 w-[640px] h-[640px] bg-emerald-500/10 rounded-full blur-3xl" />
        <div className="absolute top-1/4 -right-24 w-[560px] h-[560px] bg-emerald-400/15 rounded-full blur-3xl" />
      </div>

      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Top split hero: left content + right vibrant DeMentha leaf */}
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
          {/* Left column: season badge, headline, split-flap 2027, CTAs */}
          <div className="text-center lg:col-span-7 lg:text-left">
            {/* Compact vibrant leaf on mobile/tablet */}
            <div className="mb-5 flex justify-center lg:hidden">
              <Image
                src="/logo.png"
                alt={`${content.campName} logo`}
                width={2794}
                height={1923}
                priority
                sizes="(min-width: 640px) 240px, 200px"
                className="w-48 sm:w-60 h-auto -rotate-3 drop-shadow-[0_14px_36px_rgba(16,185,129,0.32)]"
              />
            </div>

            {/* Season pill */}
            <div className="mb-6 sm:mb-7 flex justify-center lg:justify-start">
              <div className="relative inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full bg-emerald-500/10 px-3.5 py-1.5 text-xs sm:text-sm leading-5 sm:leading-6 text-emerald-300 ring-1 ring-emerald-400/35 backdrop-blur-sm">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  <span className="font-mono text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-200">
                    {content.year} Season
                  </span>
                </span>
                <span className="text-slate-500">•</span>
                <span className="text-slate-300 whitespace-nowrap">
                  {content.burningManDates}
                </span>
              </div>
            </div>

            {/* Main heading with orphan-free lines + split-flap year */}
            <h1 className="font-display tracking-tight text-white">
              <span className="block text-2xl sm:text-3xl font-medium text-emerald-200/90">
                Join {content.campName} at
              </span>
              <span className="mt-1 block text-5xl sm:text-6xl xl:text-7xl font-semibold leading-[1.04]">
                Burning Man
              </span>
              <span className="mt-5 flex justify-center lg:justify-start">
                <AnimatedYear year={content.year} />
              </span>
            </h1>

            {/* Subtitle */}
            <p className="mx-auto mt-6 max-w-xl text-lg leading-8 text-slate-300 lg:mx-0">
              {content.heroSubtitle}
            </p>

            {/* CTA buttons */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-x-6 gap-y-4 lg:justify-start">
              <Unauthenticated>
                <Link
                  href="/profile"
                  className="rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:bg-emerald-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 transition-all"
                >
                  Member Sign In
                </Link>
              </Unauthenticated>
              <Authenticated>
                <Link
                  href="/profile"
                  className="rounded-lg bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_24px_rgba(16,185,129,0.35)] hover:bg-emerald-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 transition-all"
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
          </div>

          {/* Right column (desktop): vibrant oversized DeMentha leaf overflowing slightly past right margin */}
          <div className="relative hidden lg:flex lg:col-span-5 items-center justify-start">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-8 rounded-full bg-gradient-to-tr from-emerald-500/25 via-teal-400/15 to-amber-300/15 blur-3xl"
            />
            <div className="relative w-[500px] xl:w-[580px] max-w-none -mr-24 xl:-mr-36 -rotate-6 select-none transition-transform duration-500 hover:-rotate-3">
              <Image
                src="/logo.png"
                alt={`${content.campName} camp mint leaf logo`}
                width={2794}
                height={1923}
                priority
                sizes="(min-width: 1280px) 580px, 500px"
                className="h-auto w-full drop-shadow-[0_24px_48px_rgba(0,0,0,0.55)]"
              />
            </div>
          </div>
        </div>

        {/* Key info strip */}
        <div className="mt-16 lg:mt-20 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex flex-col justify-center rounded-xl bg-white/5 backdrop-blur-sm p-6 ring-1 ring-white/10 text-center">
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Reservation Fee
            </p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-white">
              {content.reservationFeeFormatted}
            </p>
          </div>
          <div className="flex flex-col justify-center rounded-xl bg-white/5 backdrop-blur-sm p-6 ring-1 ring-white/10 text-center">
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Camp Dates
            </p>
            <p className="mt-2 font-display text-xl sm:text-2xl font-semibold text-white text-balance">
              {content.campDates}
            </p>
          </div>
          <div className="flex flex-col justify-center rounded-xl bg-white/5 backdrop-blur-sm p-6 ring-1 ring-white/10 text-center">
            <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
              Location
            </p>
            <p className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-white">
              Black Rock City
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

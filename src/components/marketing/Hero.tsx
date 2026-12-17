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
    <section className="relative overflow-hidden py-10 sm:py-20 lg:py-24">
      {/* Subtle expedition coordinate grid + warm olive/brass ambient light */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.055]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(216,224,207,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(216,224,207,0.6) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse 80% 70% at 50% 35%, black 35%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 80% 70% at 50% 35%, black 35%, transparent 100%)",
          }}
        />
        <div className="absolute -top-32 left-1/4 w-[620px] h-[620px] bg-[#339936]/[0.09] rounded-full blur-3xl" />
        <div className="absolute top-1/4 -right-24 w-[520px] h-[520px] bg-[#c99b52]/[0.08] rounded-full blur-3xl" />
      </div>

      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        {/* Top split hero: left content + right vibrant DeMentha leaf */}
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
          {/* Left column: field-spec tag, headline, RV odometer 2027, CTAs */}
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
                className="w-48 sm:w-60 h-auto -rotate-3 drop-shadow-[0_14px_36px_rgba(0,0,0,0.55)]"
              />
            </div>

            {/* Minimal utilitarian season spec tag */}
            <div className="mb-6 sm:mb-7 flex justify-center lg:justify-start">
              <div className="relative inline-flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-sm border border-[#59be5c]/35 bg-[#172018]/90 px-3.5 py-1.5 font-mono text-[11px] sm:text-xs leading-5 text-[#9fb196]">
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#59be5c] shadow-[0_0_8px_rgba(89,190,92,0.9)]" />
                  <span className="font-semibold uppercase tracking-[0.14em] text-[#e5f5e5]">
                    {content.year} Season
                  </span>
                </span>
                <span className="hidden sm:inline text-[#4c5847]">{"//"}</span>
                <span className="text-[#c5cebe] whitespace-nowrap">
                  {content.burningManDates}
                </span>
              </div>
            </div>

            {/* Main heading with orphan-free lines + RV odometer year */}
            <h1 className="font-display tracking-tight text-[#f1f4ec]">
              <span className="block text-2xl sm:text-3xl font-medium text-[#a8b89f]">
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
            <p className="mx-auto mt-6 max-w-xl text-base sm:text-lg leading-7 sm:leading-8 text-[#a4b09d] lg:mx-0">
              {content.heroSubtitle}
            </p>

            {/* Utilitarian CTA controls anchored on exact DeMentha logo green (#339936) */}
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5 lg:justify-start">
              <Unauthenticated>
                <Link
                  href="/profile"
                  className="rounded-md bg-[#339936] px-6 py-3 text-sm font-semibold tracking-tight text-white shadow-[0_1px_0_rgba(255,255,255,0.18)_inset,0_10px_28px_rgba(51,153,54,0.3)] hover:bg-[#3ead41] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#59be5c] transition-all"
                >
                  Member Sign In
                </Link>
              </Unauthenticated>
              <Authenticated>
                <Link
                  href="/profile"
                  className="rounded-md bg-[#339936] px-6 py-3 text-sm font-semibold tracking-tight text-white shadow-[0_1px_0_rgba(255,255,255,0.18)_inset,0_10px_28px_rgba(51,153,54,0.3)] hover:bg-[#3ead41] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#59be5c] transition-all"
                >
                  My Profile
                </Link>
              </Authenticated>
              <AuthLoading>
                <span className="rounded-md bg-[#339936]/50 px-6 py-3 text-sm font-semibold text-white/75">
                  Member Sign In
                </span>
              </AuthLoading>
              <Link
                href="/culture"
                className="rounded-md border border-[#d8e0cf]/18 bg-[#182018]/75 px-5 py-3 text-sm font-medium text-[#d5ddd0] hover:border-[#d8e0cf]/38 hover:bg-[#1f291f] hover:text-[#f1f4ec] transition-colors"
              >
                Camp Ethos <span aria-hidden="true" className="ml-1 text-[#8a9682]">→</span>
              </Link>
            </div>
          </div>

          {/* Right column (desktop): vibrant oversized DeMentha leaf against matte olive */}
          <div className="relative hidden lg:flex lg:col-span-5 items-center justify-start">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-10 rounded-full bg-gradient-to-tr from-[#339936]/20 via-[#3d6b47]/14 to-[#d4a359]/10 blur-3xl"
            />
            <div className="relative w-[500px] xl:w-[580px] max-w-none -mr-24 xl:-mr-36 -rotate-6 select-none transition-transform duration-500 hover:-rotate-3">
              <Image
                src="/logo.png"
                alt={`${content.campName} camp mint leaf logo`}
                width={2794}
                height={1923}
                priority
                sizes="(min-width: 1280px) 580px, 500px"
                className="h-auto w-full drop-shadow-[0_26px_52px_rgba(0,0,0,0.65)]"
              />
            </div>
          </div>
        </div>

        {/* Unified hairline field-spec strip */}
        {(() => {
          const specs = [
            ...(content.hasReservationFee
              ? [
                  {
                    label: "Reservation Fee",
                    value: content.reservationFeeFormatted,
                    valueClass: "text-2xl sm:text-3xl",
                  },
                ]
              : []),
            {
              label: "Camp Dates",
              value: content.campDates,
              valueClass: "text-xl sm:text-2xl text-balance",
            },
            {
              label: "Location",
              value: "Black Rock City",
              valueClass: "text-2xl sm:text-3xl",
            },
          ];
          return (
            <div
              className={`mt-16 lg:mt-20 grid grid-cols-1 divide-y divide-[#d8e0cf]/12 rounded-lg border border-[#d8e0cf]/14 bg-[#161c16]/85 backdrop-blur-sm ${
                specs.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3"
              } sm:divide-y-0 sm:divide-x`}
            >
              {specs.map((spec, idx) => (
                <div key={spec.label} className="flex flex-col justify-start p-6 sm:px-7">
                  <p className="font-mono text-xs sm:text-[13px] font-medium uppercase tracking-[0.12em] text-[#a5b39e]">
                    <span className="text-[#e0b36a] mr-2">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    {spec.label}
                  </p>
                  <p
                    className={`mt-2.5 font-display font-semibold text-[#f1f4ec] ${spec.valueClass}`}
                  >
                    {spec.value}
                  </p>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    </section>
  );
}

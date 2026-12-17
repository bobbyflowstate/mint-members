"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Spinner } from "@/components/Spinner";
import { isFlagEnabled } from "@/lib/config/flags";

interface SeasonApplicationCalloutProps {
  /** Which member area the user landed on before applying for the active season. */
  context: "dashboard" | "profile" | "training";
  /** Optional values when the parent page already fetched config. */
  year?: string;
  campName?: string;
  applicationsOpen?: boolean;
}

const CONTEXT_COPY: Record<
  SeasonApplicationCalloutProps["context"],
  (year: string, campName: string) => string
> = {
  dashboard: (year, campName) =>
    `Welcome back to Camp HQ! Get started by submitting your ${year} application to unlock the camp roster, shifts, and logistics — if you camped with ${campName} before, we'll pre-fill your details.`,
  profile: (year, campName) =>
    `Welcome back to Camp HQ! Get started by submitting your ${year} application first — if you camped with ${campName} before, we'll carry over your profile details automatically.`,
  training: (year) =>
    `Get started by submitting your ${year} application first — once you're in, member training will unlock right here.`,
};

export function SeasonApplicationCallout({
  context,
  year: yearProp,
  campName: campNameProp,
  applicationsOpen: applicationsOpenProp,
}: SeasonApplicationCalloutProps) {
  const shouldFetch =
    yearProp === undefined ||
    campNameProp === undefined ||
    applicationsOpenProp === undefined;
  const config = useQuery(api.config.getConfig, shouldFetch ? {} : "skip");

  if (shouldFetch && config === undefined) {
    return <Spinner />;
  }

  const year = yearProp ?? config?.year ?? "";
  const campName = campNameProp ?? config?.campName ?? "DeMentha";
  const applicationsOpen =
    applicationsOpenProp ??
    (config ? isFlagEnabled(config.applicationsOpen) : false);

  const seasonLabel = year ? `${year} Season` : "Current Season";

  if (!applicationsOpen) {
    return (
      <div className="rounded-lg border border-[#d8e0cf]/14 bg-[#161c16]/85 px-6 py-10 text-center sm:px-10">
        <div className="inline-flex items-center gap-2 rounded-sm border border-[#d8e0cf]/20 bg-[#101510] px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-slate-300">
          <span>{seasonLabel}</span>
          <span className="text-slate-600">{"//"}</span>
          <span>Opening Soon</span>
        </div>
        <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight text-[#f1f4ec] sm:text-3xl">
          {year ? `${year} applications aren't open yet` : "Applications aren't open yet"}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-300 sm:text-base">
          We&apos;ll announce in WhatsApp as soon as{" "}
          {year ? `${year} applications` : "applications"} open. In the
          meantime, you can browse past seasons above or review camp ethos.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/culture"
            className="rounded-md border border-[#d8e0cf]/18 bg-[#182018]/75 px-5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-[#d8e0cf]/35 hover:bg-[#1f291f] hover:text-white"
          >
            Read Camp Ethos →
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-[#d8e0cf]/16 bg-[#161c16]/90 px-6 py-10 text-center sm:px-10">
      <div className="inline-flex items-center gap-2 rounded-sm border border-emerald-400/35 bg-emerald-500/15 px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-200">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(89,190,92,0.9)]" />
        <span>{seasonLabel}</span>
        <span className="text-emerald-300/40">{"//"}</span>
        <span>Applications Open</span>
      </div>
      <h2 className="mt-5 font-display text-2xl font-semibold tracking-tight text-[#f1f4ec] sm:text-3xl">
        {year ? `${year} applications are open!` : "Applications are open!"}
      </h2>
      <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-300 sm:text-base">
        {CONTEXT_COPY[context](year || "this season's", campName)}
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/apply"
          className="rounded-md bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-emerald-400"
        >
          {year ? `Start ${year} Application →` : "Start Application →"}
        </Link>
        <Link
          href="/culture"
          className="rounded-md border border-[#d8e0cf]/18 bg-[#182018]/75 px-5 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-[#d8e0cf]/35 hover:bg-[#1f291f] hover:text-white"
        >
          Camp Ethos
        </Link>
      </div>
    </div>
  );
}

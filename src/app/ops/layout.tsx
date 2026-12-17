"use client";

import { ReactNode, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthGate } from "@/components/ops/AuthGate";
import { OpsSeasonProvider, useOpsSeason } from "@/components/ops/OpsSeasonContext";
import { Id } from "../../../convex/_generated/dataModel";
import clsx from "clsx";

interface OpsLayoutProps {
  children: ReactNode;
}

const navigation = [
  { name: "Dashboard", href: "/ops" },
  { name: "Seasons", href: "/ops/seasons" },
  { name: "Members", href: "/ops/members" },
  { name: "Profiles", href: "/ops/profiles" },
  { name: "Shifts", href: "/ops/shifts" },
  { name: "Training", href: "/ops/training" },
  { name: "Review Queue", href: "/ops/review" },
  { name: "Invites", href: "/ops/invites" },
  { name: "Event Logs", href: "/ops/logs" },
  { name: "Allowlist", href: "/ops/allowlist" },
];

function OpsSeasonHeaderControl() {
  const { seasons, selectedSeason, setSelectedSeasonId } = useOpsSeason();

  if (seasons.length === 0) {
    return (
      <Link
        href="/ops/seasons"
        className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition-colors"
      >
        Setup Seasons
      </Link>
    );
  }

  return (
    <label className="flex items-center gap-1.5 text-xs text-slate-400">
      <span className="sr-only">Selected season</span>
      <select
        aria-label="Ops season selector"
        value={selectedSeason?._id ?? ""}
        onChange={(event) =>
          setSelectedSeasonId(event.target.value as Id<"seasons">)
        }
        className="rounded-md border border-[#d8e0cf]/18 bg-[#171e17] px-2.5 py-1.5 font-mono text-xs font-medium text-[#edf0e8] focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
      >
        {seasons.map((season) => (
          <option key={season._id} value={season._id}>
            {season.year}
            {season.isActive ? " (Active)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

function OpsArchivedSeasonBanner() {
  const { selectedSeason, activeSeason, isArchivedSeason, resetToActiveSeason } =
    useOpsSeason();

  if (!isArchivedSeason || !selectedSeason) {
    return null;
  }

  return (
    <div className="border-b border-amber-400/30 bg-amber-500/10">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm text-amber-200 sm:px-6 lg:px-8">
        <span>
          Viewing non-active season <strong>{selectedSeason.name}</strong> (
          {selectedSeason.year}). Active season is{" "}
          <strong>{activeSeason?.year}</strong>.
        </span>
        <button
          type="button"
          onClick={resetToActiveSeason}
          className="rounded-md bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-100 hover:bg-amber-400/30 transition-colors"
        >
          Switch back to {activeSeason?.year}
        </button>
      </div>
    </div>
  );
}

function OpsShell({ children }: OpsLayoutProps) {
  const pathname = usePathname();
  const [mobileMenuPath, setMobileMenuPath] = useState<string | null>(null);
  const isMobileMenuOpen = mobileMenuPath === pathname;

  const toggleMobileMenu = () => {
    setMobileMenuPath((currentPath) => (currentPath === pathname ? null : pathname));
  };

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="border-b border-[#d8e0cf]/12 bg-[#0f140f]/85 backdrop-blur-sm sticky top-0 z-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <Link
                href="/"
                className="font-display text-lg font-semibold tracking-tight text-[#f1f4ec] hover:text-white transition-colors"
              >
                DeMentha
              </Link>
              <Link
                href="/ops"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-sm border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300 hover:bg-emerald-500/25 transition-colors"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Ops
              </Link>
              <OpsSeasonHeaderControl />
            </div>
            <nav className="hidden lg:flex items-center gap-4">
              {navigation.map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className={clsx(
                    "text-sm font-medium transition-colors whitespace-nowrap",
                    pathname === item.href
                      ? "text-[#f1f4ec]"
                      : "text-slate-400 hover:text-[#f1f4ec]"
                  )}
                >
                  {item.name}
                </Link>
              ))}
            </nav>
            <button
              type="button"
              onClick={toggleMobileMenu}
              aria-expanded={isMobileMenuOpen}
              aria-controls="ops-mobile-navigation"
              aria-label="Toggle ops navigation menu"
              className="inline-flex items-center justify-center rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors lg:hidden"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
              >
                {isMobileMenuOpen ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6 18L18 6M6 6l12 12"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                  />
                )}
              </svg>
            </button>
          </div>
          {isMobileMenuOpen && (
            <nav
              id="ops-mobile-navigation"
              className="lg:hidden border-t border-white/10 py-3"
            >
              <div className="grid gap-1">
                {navigation.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileMenuPath(null)}
                    className={clsx(
                      "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      pathname === item.href
                        ? "bg-white/10 text-white"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    )}
                  >
                    {item.name}
                  </Link>
                ))}
              </div>
            </nav>
          )}
        </div>
      </header>

      <OpsArchivedSeasonBanner />

      {/* Main content */}
      <main className="py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    </div>
  );
}

export default function OpsLayout({ children }: OpsLayoutProps) {
  return (
    <AuthGate>
      <OpsSeasonProvider>
        <OpsShell>{children}</OpsShell>
      </OpsSeasonProvider>
    </AuthGate>
  );
}

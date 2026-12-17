"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Hero, Stats, Expectations } from "@/components/marketing";
import { getLandingContent } from "@/config/content";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { AppConfig } from "@/config/content";

export default function Home() {
  const config = useQuery(api.config.getConfig, {});
  const { isAuthenticated } = useConvexAuth();
  const router = useRouter();

  // Signed-in members land on the camp dashboard, not the marketing page.
  useEffect(() => {
    if (isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isAuthenticated, router]);

  // Show loading state while config loads
  if (!config || isAuthenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
      </main>
    );
  }

  const content = getLandingContent(config as AppConfig);

  return (
    <main className="min-h-screen text-[#edf0e8]">
      {/* Minimal field-spec top strip */}
      <header className="border-b border-[#d8e0cf]/12 bg-[#0f140f]/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3 lg:px-8 font-mono text-[11px] uppercase tracking-[0.16em] text-[#8a9682]">
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#59be5c]" />
            <span className="text-[#cfd7c7]">{content.campName}</span>
            <span className="hidden sm:inline text-[#5c6756]">{"//"}</span>
            <span className="hidden sm:inline">Camp HQ</span>
          </span>
          <span className="text-[#7c8875]">
            40°46.6&apos;N 119°12.0&apos;W
            <span className="hidden sm:inline">
              <span className="mx-1.5 text-[#4f594a]">·</span> BRC
            </span>
          </span>
        </div>
      </header>

      <Hero content={content} />
      <Stats content={content} />
      <Expectations content={content} />

      {/* Footer */}
      <footer className="border-t border-[#d8e0cf]/12 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 sm:flex-row lg:px-8 font-mono text-[11px] uppercase tracking-[0.14em] text-[#737f6c]">
          <p>
            &copy; {new Date().getFullYear()} {content.campName}
          </p>
          <p className="text-[#5e6a58]">Black Rock City · Nevada</p>
        </div>
      </footer>
    </main>
  );
}

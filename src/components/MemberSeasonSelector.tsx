"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";

export interface MemberSeasonSelectorProps {
  selectedSeasonId: Id<"seasons"> | undefined;
  onSelect: (seasonId: Id<"seasons"> | undefined) => void;
  /** Optional subtitle when viewing a past season (e.g. "read-only"). */
  pastSeasonNote?: string;
}

/**
 * Allows returning members who have participated in multiple seasons to switch
 * between the active season and their past seasons (read-only).
 * Hidden automatically when a member only has 0 or 1 season.
 */
export function MemberSeasonSelector({
  selectedSeasonId,
  onSelect,
  pastSeasonNote = "read-only",
}: MemberSeasonSelectorProps) {
  const seasons = useQuery(api.seasons.listMine);

  if (!seasons || seasons.length <= 1) {
    return null;
  }

  const activeSeason = seasons.find((s) => s.isActive) ?? seasons[0];
  const currentSeasonId = selectedSeasonId ?? activeSeason?._id;
  const currentSeason =
    seasons.find((s) => s._id === currentSeasonId) ?? activeSeason;
  const isPastSeason = Boolean(currentSeason && !currentSeason.isActive);

  return (
    <div className="mb-6 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400 mr-1">
          Season:
        </span>
        <div className="inline-flex flex-wrap rounded-lg bg-white/5 p-1 ring-1 ring-white/10">
          {seasons.map((season) => {
            const isSelected = season._id === currentSeason?._id;
            return (
              <button
                key={season._id}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  onSelect(season.isActive ? undefined : season._id)
                }
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isSelected
                    ? "bg-emerald-500 text-white shadow-sm"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                {season.year}
                {season.isActive ? " (Current)" : ""}
              </button>
            );
          })}
        </div>
      </div>

      {isPastSeason && currentSeason && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <span>
            Viewing <strong>{currentSeason.name}</strong> (past season &mdash;{" "}
            {pastSeasonNote}).
          </span>
          {activeSeason && (
            <button
              type="button"
              onClick={() => onSelect(undefined)}
              className="shrink-0 rounded-md bg-amber-400/20 px-3 py-1 text-xs font-semibold text-amber-100 hover:bg-amber-400/30 transition-colors"
            >
              Back to {activeSeason.year}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

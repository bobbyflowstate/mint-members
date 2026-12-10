"use client";

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { useQuery } from "convex/react";
import { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import { Id } from "../../../convex/_generated/dataModel";

const OPS_PASSWORD_KEY = "ops_password";
const OPS_SELECTED_SEASON_KEY = "ops_selected_season_id";

export type OpsSeasonItem = FunctionReturnType<
  typeof api.seasons.listForOps
>[number];

export interface OpsSeasonContextValue {
  seasons: OpsSeasonItem[];
  isLoading: boolean;
  activeSeason: OpsSeasonItem | null;
  selectedSeason: OpsSeasonItem | null;
  /** Undefined when no seasons have been bootstrapped yet (legacy fallback). */
  selectedSeasonId: Id<"seasons"> | undefined;
  /** True when ops is viewing a non-active (historical or draft) season. */
  isArchivedSeason: boolean;
  setSelectedSeasonId: (seasonId: Id<"seasons">) => void;
  resetToActiveSeason: () => void;
  opsPassword: string | null;
}

const DEFAULT_CONTEXT: OpsSeasonContextValue = {
  seasons: [],
  isLoading: false,
  activeSeason: null,
  selectedSeason: null,
  selectedSeasonId: undefined,
  isArchivedSeason: false,
  setSelectedSeasonId: () => {},
  resetToActiveSeason: () => {},
  opsPassword: null,
};

const OpsSeasonContext = createContext<OpsSeasonContextValue>(DEFAULT_CONTEXT);

export function OpsSeasonProvider({ children }: { children: ReactNode }) {
  const [opsPassword] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem(OPS_PASSWORD_KEY);
    }
    return null;
  });

  const [storedSeasonId, setStoredSeasonId] = useState<string | null>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem(OPS_SELECTED_SEASON_KEY);
    }
    return null;
  });

  const rawSeasons = useQuery(
    api.seasons.listForOps,
    opsPassword ? { opsPassword } : "skip"
  );

  const setSelectedSeasonId = useCallback((seasonId: Id<"seasons">) => {
    setStoredSeasonId(seasonId);
    if (typeof window !== "undefined") {
      sessionStorage.setItem(OPS_SELECTED_SEASON_KEY, seasonId);
    }
  }, []);

  const resetToActiveSeason = useCallback(() => {
    setStoredSeasonId(null);
    if (typeof window !== "undefined") {
      sessionStorage.removeItem(OPS_SELECTED_SEASON_KEY);
    }
  }, []);

  const value = useMemo<OpsSeasonContextValue>(() => {
    const seasons = rawSeasons ?? [];
    const activeSeason =
      seasons.find((season) => season.isActive) ?? seasons[0] ?? null;
    const matchedStored = storedSeasonId
      ? seasons.find((season) => season._id === storedSeasonId) ?? null
      : null;
    const selectedSeason = matchedStored ?? activeSeason;
    const selectedSeasonId = selectedSeason?._id;
    const isArchivedSeason = Boolean(
      selectedSeason && activeSeason && selectedSeason._id !== activeSeason._id
    );

    return {
      seasons,
      isLoading: rawSeasons === undefined,
      activeSeason,
      selectedSeason,
      selectedSeasonId,
      isArchivedSeason,
      setSelectedSeasonId,
      resetToActiveSeason,
      opsPassword,
    };
  }, [rawSeasons, storedSeasonId, setSelectedSeasonId, resetToActiveSeason, opsPassword]);

  return (
    <OpsSeasonContext.Provider value={value}>
      {children}
    </OpsSeasonContext.Provider>
  );
}

export function useOpsSeason(): OpsSeasonContextValue {
  return useContext(OpsSeasonContext);
}

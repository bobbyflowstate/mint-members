import { Doc, Id } from "../_generated/dataModel";
import { QueryCtx } from "../_generated/server";
import { CONFIG_DEFAULTS, mergeConfigValues, parseMaxMembers } from "../configPolicy";

export const LEGACY_DEFAULT_YEAR = CONFIG_DEFAULTS.year;

export interface ResolvedSeasonSettings {
  seasonId: Id<"seasons"> | null;
  campName: string;
  year: string;
  burningManStartDate: string;
  burningManEndDate: string;
  earliestArrival: string;
  latestDeparture: string;
  departureCutoff: string;
  reservationFeeCents: number;
  maxMembers: number;
  applicationsOpen: boolean;
  paymentsEnabled: boolean;
  newbieInvitesEnabled: boolean;
  allowlistEnabled: boolean;
}

/**
 * Look up the single active season (isActive === true).
 * Returns null if the seasons table has not been bootstrapped yet.
 */
export async function getActiveSeason(
  ctx: Pick<QueryCtx, "db">
): Promise<Doc<"seasons"> | null> {
  return await ctx.db
    .query("seasons")
    .withIndex("by_isActive", (q) => q.eq("isActive", true))
    .first();
}

/**
 * Resolve a target season: use requestedSeasonId if given, otherwise active season.
 */
export async function resolveSeason(
  ctx: Pick<QueryCtx, "db">,
  requestedSeasonId?: Id<"seasons">
): Promise<Doc<"seasons"> | null> {
  if (requestedSeasonId) {
    return await ctx.db.get(requestedSeasonId);
  }
  return await getActiveSeason(ctx);
}

/**
 * True when a record's optional seasonId belongs to targetSeason.
 *
 * Zero-downtime compatibility rule:
 * - Before seasons are bootstrapped (targetSeason === null), unscoped rows match.
 * - While querying the legacy 2026 season before backfill finishes, unscoped
 *   rows still match 2026 so nothing disappears mid-cutover.
 * - For any season other than 2026 (e.g., 2027+), unscoped rows NEVER match.
 */
export function matchesSeason(
  recordSeasonId: Id<"seasons"> | undefined,
  targetSeason: Pick<Doc<"seasons">, "_id" | "year"> | null
): boolean {
  if (!targetSeason) {
    return recordSeasonId === undefined;
  }
  if (recordSeasonId === targetSeason._id) {
    return true;
  }
  return recordSeasonId === undefined && targetSeason.year === LEGACY_DEFAULT_YEAR;
}

/**
 * True when unscoped legacy rows should also be considered for this season.
 */
export function includesLegacyUnscoped(
  targetSeason: Pick<Doc<"seasons">, "year"> | null
): boolean {
  return !targetSeason || targetSeason.year === LEGACY_DEFAULT_YEAR;
}

/**
 * Convert a season document into the legacy string-map config shape used by
 * frontend helpers like getLandingContent(config).
 */
export function seasonToConfigMap(
  season: Doc<"seasons">,
  campName = CONFIG_DEFAULTS.campName
): Record<string, string> {
  return {
    campName,
    year: season.year,
    burningManStartDate: season.burningManStartDate,
    burningManEndDate: season.burningManEndDate,
    earliestArrival: season.earliestArrival,
    latestDeparture: season.latestDeparture,
    departureCutoff: season.departureCutoff,
    reservationFeeCents: String(season.reservationFeeCents),
    maxMembers: String(season.maxMembers),
    applicationsOpen: String(season.applicationsOpen),
    paymentsEnabled: String(season.paymentsEnabled),
    newbieInvitesEnabled: String(season.newbieInvitesEnabled),
    allowlistEnabled: String(season.allowlistEnabled),
  };
}

/**
 * Resolve typed operational settings for a season, falling back to the legacy
 * config table + CONFIG_DEFAULTS if no seasons have been created yet.
 */
export async function getSeasonSettings(
  ctx: Pick<QueryCtx, "db">,
  requestedSeason?: Doc<"seasons"> | null
): Promise<ResolvedSeasonSettings> {
  const season =
    requestedSeason !== undefined ? requestedSeason : await getActiveSeason(ctx);

  const campNameConfig = await ctx.db
    .query("config")
    .withIndex("by_key", (q) => q.eq("key", "campName"))
    .first();
  const campName = campNameConfig?.value ?? CONFIG_DEFAULTS.campName;

  if (season) {
    return {
      seasonId: season._id,
      campName,
      year: season.year,
      burningManStartDate: season.burningManStartDate,
      burningManEndDate: season.burningManEndDate,
      earliestArrival: season.earliestArrival,
      latestDeparture: season.latestDeparture,
      departureCutoff: season.departureCutoff,
      reservationFeeCents: season.reservationFeeCents,
      maxMembers: season.maxMembers,
      applicationsOpen: season.applicationsOpen,
      paymentsEnabled: season.paymentsEnabled,
      newbieInvitesEnabled: season.newbieInvitesEnabled,
      allowlistEnabled: season.allowlistEnabled,
    };
  }

  const dbConfigs = await ctx.db.query("config").collect();
  const dbConfigMap: Record<string, string> = {};
  for (const entry of dbConfigs) {
    dbConfigMap[entry.key] = entry.value;
  }
  const merged = mergeConfigValues(CONFIG_DEFAULTS, dbConfigMap);

  return {
    seasonId: null,
    campName: merged.campName,
    year: merged.year,
    burningManStartDate: merged.burningManStartDate,
    burningManEndDate: merged.burningManEndDate,
    earliestArrival: merged.earliestArrival,
    latestDeparture: merged.latestDeparture,
    departureCutoff: merged.departureCutoff,
    reservationFeeCents: parseInt(merged.reservationFeeCents, 10),
    maxMembers: parseMaxMembers(merged.maxMembers),
    applicationsOpen: merged.applicationsOpen.trim().toLowerCase() === "true",
    paymentsEnabled: merged.paymentsEnabled.trim().toLowerCase() === "true",
    newbieInvitesEnabled: merged.newbieInvitesEnabled.trim().toLowerCase() === "true",
    allowlistEnabled: merged.allowlistEnabled.trim().toLowerCase() === "true",
  };
}

/**
 * Find a user's application for a specific season (or active season if omitted).
 * Handles both season-scoped records and legacy unscoped 2026 records.
 */
export async function findUserApplicationForSeason(
  ctx: Pick<QueryCtx, "db">,
  userId: Id<"users">,
  targetSeason: Doc<"seasons"> | null
): Promise<Doc<"applications"> | null> {
  if (targetSeason) {
    const scoped = await ctx.db
      .query("applications")
      .withIndex("by_season_userId", (q) =>
        q.eq("seasonId", targetSeason._id).eq("userId", userId)
      )
      .first();
    if (scoped) {
      return scoped;
    }
    if (!includesLegacyUnscoped(targetSeason)) {
      return null;
    }
  }

  const allForUser = await ctx.db
    .query("applications")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .collect();
  return (
    allForUser.find((app) => matchesSeason(app.seasonId, targetSeason)) ?? null
  );
}

/**
 * Find an application by email for a specific season.
 */
export async function findEmailApplicationForSeason(
  ctx: Pick<QueryCtx, "db">,
  email: string,
  targetSeason: Doc<"seasons"> | null
): Promise<Doc<"applications"> | null> {
  const normalized = email.trim().toLowerCase();
  if (targetSeason) {
    const scoped = await ctx.db
      .query("applications")
      .withIndex("by_season_email", (q) =>
        q.eq("seasonId", targetSeason._id).eq("email", normalized)
      )
      .first();
    if (scoped) {
      return scoped;
    }
    if (!includesLegacyUnscoped(targetSeason)) {
      return null;
    }
  }

  const allForEmail = await ctx.db
    .query("applications")
    .withIndex("by_email", (q) => q.eq("email", normalized))
    .collect();
  return (
    allForEmail.find((app) => matchesSeason(app.seasonId, targetSeason)) ?? null
  );
}

/**
 * Find a user's application for a specific season, falling back to normalized
 * email if the auth user record was recreated under a new userId.
 */
export async function findUserApplicationForSeasonWithEmailFallback(
  ctx: Pick<QueryCtx, "db">,
  userId: Id<"users">,
  email: string | undefined,
  targetSeason: Doc<"seasons"> | null
): Promise<Doc<"applications"> | null> {
  const byUser = await findUserApplicationForSeason(ctx, userId, targetSeason);
  if (byUser) {
    return byUser;
  }
  if (!email) {
    return null;
  }
  return await findEmailApplicationForSeason(ctx, email, targetSeason);
}

/**
 * Resolve the season an existing application belongs to. Unlike resolveSeason,
 * an un-backfilled legacy application (`seasonId === undefined`) resolves to
 * the LEGACY_DEFAULT_YEAR ("2026") season rather than whatever season happens
 * to be active now.
 */
export async function resolveApplicationSeason(
  ctx: Pick<QueryCtx, "db">,
  applicationSeasonId?: Id<"seasons">
): Promise<Doc<"seasons"> | null> {
  if (applicationSeasonId) {
    return await ctx.db.get(applicationSeasonId);
  }
  const legacySeason = await ctx.db
    .query("seasons")
    .withIndex("by_year", (q) => q.eq("year", LEGACY_DEFAULT_YEAR))
    .first();
  if (legacySeason) {
    return legacySeason;
  }
  return await getActiveSeason(ctx);
}

/**
 * Find all applications for a user from strictly earlier seasons than
 * `excludeSeason`, sorted newest-first (by season year descending, preferring
 * non-cancelled applications within the same year, then createdAt descending).
 * Matches by userId first, falling back to normalized email in case an auth
 * user record was ever recreated for the same email address.
 */
export async function findPriorApplications(
  ctx: Pick<QueryCtx, "db">,
  userId: Id<"users">,
  email: string | undefined,
  excludeSeason: Doc<"seasons"> | null
): Promise<
  Array<{
    application: Doc<"applications">;
    season: Doc<"seasons"> | null;
    yearNum: number;
  }>
> {
  const byUser = await ctx.db
    .query("applications")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .collect();

  const seenIds = new Set(byUser.map((a) => a._id));
  const candidates = [...byUser];

  if (email) {
    const normalized = email.trim().toLowerCase();
    const byEmail = await ctx.db
      .query("applications")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .collect();
    for (const app of byEmail) {
      if (!seenIds.has(app._id)) {
        candidates.push(app);
        seenIds.add(app._id);
      }
    }
  }

  const excludeYearNum = excludeSeason ? Number(excludeSeason.year) : null;

  const nonExcluded = candidates.filter(
    (app) => !matchesSeason(app.seasonId, excludeSeason)
  );
  if (nonExcluded.length === 0) {
    return [];
  }

  // Enrich with season year so we only consider strictly earlier years when
  // excludeSeason is known, and sort newest-first.
  const enriched = await Promise.all(
    nonExcluded.map(async (application) => {
      const season = application.seasonId
        ? await ctx.db.get(application.seasonId)
        : null;
      const yearNum = Number(season?.year ?? LEGACY_DEFAULT_YEAR);
      return { application, season, yearNum };
    })
  );

  const strictlyEarlier =
    excludeYearNum !== null && Number.isFinite(excludeYearNum)
      ? enriched.filter((entry) => entry.yearNum < excludeYearNum)
      : enriched;

  strictlyEarlier.sort(
    (a, b) =>
      b.yearNum - a.yearNum ||
      (a.application.cancelled ? 1 : 0) - (b.application.cancelled ? 1 : 0) ||
      b.application.createdAt - a.application.createdAt
  );

  return strictlyEarlier;
}

/**
 * Find a user's most recent application from any strictly earlier season than
 * excludeSeason.
 */
export async function findMostRecentPriorApplication(
  ctx: Pick<QueryCtx, "db">,
  userId: Id<"users">,
  email: string | undefined,
  excludeSeason: Doc<"seasons"> | null
): Promise<{
  application: Doc<"applications">;
  season: Doc<"seasons"> | null;
} | null> {
  const priors = await findPriorApplications(ctx, userId, email, excludeSeason);
  if (priors.length === 0) {
    return null;
  }
  return {
    application: priors[0].application,
    season: priors[0].season,
  };
}

import { mutation, query, MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { Doc, Id } from "./_generated/dataModel";
import { getCurrentUserEmail, requireOpsPassword } from "./lib/auth";
import { CONFIG_DEFAULTS, mergeConfigValues, parseMaxMembers } from "./configPolicy";
import {
  getActiveSeason,
  LEGACY_DEFAULT_YEAR,
  matchesSeason,
} from "./lib/seasons";
import { countsTowardCapacity } from "./lib/capacity";
import { buildAllowlistEmailsAddedPayload, logEvent } from "./lib/events";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_RE = /^\d{4}$/;
const EVENT_LOG_BACKFILL_BATCH_SIZE = 500;

function validateSeasonDates(args: {
  year: string;
  burningManStartDate: string;
  burningManEndDate: string;
  earliestArrival: string;
  latestDeparture: string;
  departureCutoff: string;
  maxMembers: number;
  reservationFeeCents: number;
}) {
  if (!YEAR_RE.test(args.year.trim())) {
    throw new Error("Season year must be a 4-digit year (e.g., 2027)");
  }
  const dateFields: Array<[string, string]> = [
    ["burningManStartDate", args.burningManStartDate],
    ["burningManEndDate", args.burningManEndDate],
    ["earliestArrival", args.earliestArrival],
    ["latestDeparture", args.latestDeparture],
    ["departureCutoff", args.departureCutoff],
  ];
  for (const [label, value] of dateFields) {
    if (!ISO_DATE_RE.test(value)) {
      throw new Error(`${label} must be in YYYY-MM-DD format`);
    }
  }
  if (args.burningManEndDate < args.burningManStartDate) {
    throw new Error("Burning Man end date cannot be before start date");
  }
  if (args.latestDeparture < args.earliestArrival) {
    throw new Error("Latest departure cannot be before earliest arrival");
  }
  if (!Number.isInteger(args.maxMembers) || args.maxMembers < 0) {
    throw new Error("maxMembers must be a non-negative integer");
  }
  if (!Number.isInteger(args.reservationFeeCents) || args.reservationFeeCents < 0) {
    throw new Error("reservationFeeCents must be a non-negative integer");
  }
}

async function readLegacyMergedConfig(ctx: Pick<QueryCtx, "db">) {
  const dbConfigs = await ctx.db.query("config").collect();
  const dbConfigMap: Record<string, string> = {};
  for (const entry of dbConfigs) {
    dbConfigMap[entry.key] = entry.value;
  }
  return mergeConfigValues(CONFIG_DEFAULTS, dbConfigMap);
}

/**
 * Public active season metadata (safe non-secret settings).
 */
export const getActive = query({
  args: {},
  handler: async (ctx) => {
    return await getActiveSeason(ctx);
  },
});

/**
 * Seasons visible to the signed-in member:
 * - Always includes the active season (if bootstrapped)
 * - Includes any past season where the member (by userId or email) has an application
 * Ordered newest year first.
 */
export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    const activeSeason = await getActiveSeason(ctx);

    if (!userId) {
      return activeSeason
        ? [
            {
              _id: activeSeason._id,
              year: activeSeason.year,
              name: activeSeason.name,
              isActive: true,
              hasApplication: false,
              applicationStatus: null as string | null,
              cancelled: false,
            },
          ]
        : [];
    }

    const user = await ctx.db.get(userId);
    const userEmail = user?.email?.toLowerCase();

    const byUser = await ctx.db
      .query("applications")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    const appsMap = new Map<Id<"applications">, Doc<"applications">>();
    for (const app of byUser) {
      appsMap.set(app._id, app);
    }

    if (userEmail) {
      const byEmail = await ctx.db
        .query("applications")
        .withIndex("by_email", (q) => q.eq("email", userEmail))
        .collect();
      for (const app of byEmail) {
        if (!appsMap.has(app._id)) {
          appsMap.set(app._id, app);
        }
      }
    }

    const allSeasons = await ctx.db.query("seasons").collect();
    const seasonsById = new Map(allSeasons.map((s) => [s._id, s]));
    const legacySeason =
      allSeasons.find((s) => s.year === LEGACY_DEFAULT_YEAR) ?? null;

    const memberSeasons = new Map<
      Id<"seasons">,
      {
        _id: Id<"seasons">;
        year: string;
        name: string;
        isActive: boolean;
        hasApplication: boolean;
        applicationStatus: string | null;
        cancelled: boolean;
      }
    >();

    if (activeSeason) {
      memberSeasons.set(activeSeason._id, {
        _id: activeSeason._id,
        year: activeSeason.year,
        name: activeSeason.name,
        isActive: true,
        hasApplication: false,
        applicationStatus: null,
        cancelled: false,
      });
    }

    for (const app of appsMap.values()) {
      const season = app.seasonId
        ? seasonsById.get(app.seasonId) ?? null
        : legacySeason;
      if (!season) {
        continue;
      }
      const existingEntry = memberSeasons.get(season._id);
      const isCancelled = app.cancelled === true;
      const isDirectUserMatch = app.userId === userId;
      // Preserve an existing direct-user non-cancelled entry if a duplicate email-fallback
      // or cancelled record exists for the same season.
      if (
        existingEntry?.hasApplication &&
        !existingEntry.cancelled &&
        (isCancelled || !isDirectUserMatch)
      ) {
        continue;
      }
      memberSeasons.set(season._id, {
        _id: season._id,
        year: season.year,
        name: season.name,
        isActive: season.isActive,
        hasApplication: true,
        applicationStatus: app.status,
        cancelled: isCancelled,
      });
    }

    return [...memberSeasons.values()].sort((a, b) =>
      b.year.localeCompare(a.year)
    );
  },
});

/**
 * List all seasons with year-over-year summary stats for the ops portal.
 */
export const listForOps = query({
  args: {
    opsPassword: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    if (!args.opsPassword) {
      return [];
    }
    requireOpsPassword(args.opsPassword);

    const [seasons, applications, allowlistEntries] = await Promise.all([
      ctx.db.query("seasons").collect(),
      ctx.db.query("applications").collect(),
      ctx.db.query("email_allowlist").collect(),
    ]);

    return seasons
      .sort((a, b) => b.year.localeCompare(a.year))
      .map((season) => {
        const seasonApps = applications.filter((app) =>
          matchesSeason(app.seasonId, season)
        );
        const activeApps = seasonApps.filter(
          (app) => !app.cancelled && app.status !== "rejected"
        );
        const confirmedCount = seasonApps.filter(countsTowardCapacity).length;
        const cancelledCount = seasonApps.filter((app) => app.cancelled).length;
        const pendingReviewCount = seasonApps.filter(
          (app) => app.status === "needs_ops_review" && !app.cancelled
        ).length;
        const alumniCount = activeApps.filter(
          (app) => (app.memberType ?? "alumni") === "alumni"
        ).length;
        const newbieCount = activeApps.filter(
          (app) => app.memberType === "newbie"
        ).length;
        const earlyDepartureCount = activeApps.filter(
          (app) => app.earlyDepartureRequested
        ).length;
        const allowlistCount = allowlistEntries.filter((entry) =>
          matchesSeason(entry.seasonId, season)
        ).length;

        return {
          ...season,
          stats: {
            totalSignups: seasonApps.length,
            activeSignups: activeApps.length,
            confirmedCount,
            cancelledCount,
            pendingReviewCount,
            alumniCount,
            newbieCount,
            earlyDepartureCount,
            allowlistCount,
          },
        };
      });
  },
});

/**
 * Create a new Burning Man season (ops only).
 * Defaults to inactive with applications closed so ops can seed/trim allowlist first.
 */
export const createSeason = mutation({
  args: {
    opsPassword: v.string(),
    year: v.string(),
    name: v.optional(v.string()),
    burningManStartDate: v.string(),
    burningManEndDate: v.string(),
    earliestArrival: v.string(),
    latestDeparture: v.string(),
    departureCutoff: v.string(),
    reservationFeeCents: v.number(),
    maxMembers: v.number(),
    applicationsOpen: v.optional(v.boolean()),
    paymentsEnabled: v.optional(v.boolean()),
    newbieInvitesEnabled: v.optional(v.boolean()),
    allowlistEnabled: v.optional(v.boolean()),
    setActive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const year = args.year.trim();
    validateSeasonDates({
      year,
      burningManStartDate: args.burningManStartDate,
      burningManEndDate: args.burningManEndDate,
      earliestArrival: args.earliestArrival,
      latestDeparture: args.latestDeparture,
      departureCutoff: args.departureCutoff,
      maxMembers: args.maxMembers,
      reservationFeeCents: args.reservationFeeCents,
    });

    const existing = await ctx.db
      .query("seasons")
      .withIndex("by_year", (q) => q.eq("year", year))
      .first();
    if (existing) {
      throw new Error(`Season ${year} already exists`);
    }

    const now = Date.now();
    const shouldActivate = args.setActive === true;

    if (shouldActivate) {
      const currentActive = await ctx.db
        .query("seasons")
        .withIndex("by_isActive", (q) => q.eq("isActive", true))
        .collect();
      for (const s of currentActive) {
        await ctx.db.patch(s._id, { isActive: false, updatedAt: now });
      }
    }

    const seasonId = await ctx.db.insert("seasons", {
      year,
      name: args.name?.trim() || `Burning Man ${year}`,
      isActive: shouldActivate,
      burningManStartDate: args.burningManStartDate,
      burningManEndDate: args.burningManEndDate,
      earliestArrival: args.earliestArrival,
      latestDeparture: args.latestDeparture,
      departureCutoff: args.departureCutoff,
      reservationFeeCents: args.reservationFeeCents,
      maxMembers: args.maxMembers,
      applicationsOpen: args.applicationsOpen ?? false,
      paymentsEnabled: args.paymentsEnabled ?? false,
      newbieInvitesEnabled: args.newbieInvitesEnabled ?? true,
      allowlistEnabled: args.allowlistEnabled ?? true,
      createdAt: now,
      updatedAt: now,
    });

    return { seasonId, year, isActive: shouldActivate };
  },
});

/**
 * Update settings on an existing season (ops only).
 */
export const updateSeason = mutation({
  args: {
    opsPassword: v.string(),
    seasonId: v.id("seasons"),
    name: v.optional(v.string()),
    burningManStartDate: v.optional(v.string()),
    burningManEndDate: v.optional(v.string()),
    earliestArrival: v.optional(v.string()),
    latestDeparture: v.optional(v.string()),
    departureCutoff: v.optional(v.string()),
    reservationFeeCents: v.optional(v.number()),
    maxMembers: v.optional(v.number()),
    applicationsOpen: v.optional(v.boolean()),
    paymentsEnabled: v.optional(v.boolean()),
    newbieInvitesEnabled: v.optional(v.boolean()),
    allowlistEnabled: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const existing = await ctx.db.get(args.seasonId);
    if (!existing) {
      throw new Error("Season not found");
    }

    const next = {
      year: existing.year,
      name: args.name?.trim() || existing.name,
      burningManStartDate: args.burningManStartDate ?? existing.burningManStartDate,
      burningManEndDate: args.burningManEndDate ?? existing.burningManEndDate,
      earliestArrival: args.earliestArrival ?? existing.earliestArrival,
      latestDeparture: args.latestDeparture ?? existing.latestDeparture,
      departureCutoff: args.departureCutoff ?? existing.departureCutoff,
      reservationFeeCents: args.reservationFeeCents ?? existing.reservationFeeCents,
      maxMembers: args.maxMembers ?? existing.maxMembers,
      applicationsOpen: args.applicationsOpen ?? existing.applicationsOpen,
      paymentsEnabled: args.paymentsEnabled ?? existing.paymentsEnabled,
      newbieInvitesEnabled: args.newbieInvitesEnabled ?? existing.newbieInvitesEnabled,
      allowlistEnabled: args.allowlistEnabled ?? existing.allowlistEnabled,
    };

    validateSeasonDates(next);

    await ctx.db.patch(args.seasonId, {
      name: next.name,
      burningManStartDate: next.burningManStartDate,
      burningManEndDate: next.burningManEndDate,
      earliestArrival: next.earliestArrival,
      latestDeparture: next.latestDeparture,
      departureCutoff: next.departureCutoff,
      reservationFeeCents: next.reservationFeeCents,
      maxMembers: next.maxMembers,
      applicationsOpen: next.applicationsOpen,
      paymentsEnabled: next.paymentsEnabled,
      newbieInvitesEnabled: next.newbieInvitesEnabled,
      allowlistEnabled: next.allowlistEnabled,
      updatedAt: Date.now(),
    });

    return { success: true, seasonId: args.seasonId };
  },
});

/**
 * Switch the active season (ops only). Guarantees exactly one season has isActive: true.
 */
export const setActiveSeason = mutation({
  args: {
    opsPassword: v.string(),
    seasonId: v.id("seasons"),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const target = await ctx.db.get(args.seasonId);
    if (!target) {
      throw new Error("Season not found");
    }

    const now = Date.now();
    const allSeasons = await ctx.db.query("seasons").collect();
    for (const season of allSeasons) {
      const shouldBeActive = season._id === args.seasonId;
      if (season.isActive !== shouldBeActive) {
        await ctx.db.patch(season._id, {
          isActive: shouldBeActive,
          updatedAt: now,
        });
      }
    }

    return { success: true, activeSeasonId: args.seasonId, year: target.year };
  },
});

/**
 * Seed a target season's email_allowlist from a prior season.
 *
 * Rule:
 * - Includes EVERYONE who was on the source season's allowlist (including people
 *   who cancelled or didn't apply) PLUS anyone who applied in the source season
 *   (in case allowlist was disabled that year).
 * - Anyone who had a confirmed, non-cancelled application in the source season is
 *   promoted to `memberType: "alumni"` (even if they were a newbie that year).
 * - Everyone else preserves their prior `memberType` (defaulting to "alumni").
 * - Skips emails already present on the target season's allowlist.
 * - Supports `dryRun: true` (default) to preview counts before writing.
 */
export const seedAllowlistFromSeason = mutation({
  args: {
    opsPassword: v.string(),
    sourceSeasonId: v.id("seasons"),
    targetSeasonId: v.id("seasons"),
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    if (args.sourceSeasonId === args.targetSeasonId) {
      throw new Error("Source and target seasons must be different");
    }

    const [sourceSeason, targetSeason] = await Promise.all([
      ctx.db.get(args.sourceSeasonId),
      ctx.db.get(args.targetSeasonId),
    ]);
    if (!sourceSeason) {
      throw new Error("Source season not found");
    }
    if (!targetSeason) {
      throw new Error("Target season not found");
    }

    const dryRun = args.dryRun ?? true;
    const [allAllowlist, allApplications] = await Promise.all([
      ctx.db.query("email_allowlist").collect(),
      ctx.db.query("applications").collect(),
    ]);

    const sourceAllowlist = allAllowlist.filter((entry) =>
      matchesSeason(entry.seasonId, sourceSeason)
    );
    const targetAllowlist = allAllowlist.filter((entry) =>
      matchesSeason(entry.seasonId, targetSeason)
    );
    const sourceApps = allApplications.filter((app) =>
      matchesSeason(app.seasonId, sourceSeason)
    );

    const existingTargetEmails = new Set(
      targetAllowlist.map((entry) => entry.email.trim().toLowerCase())
    );
    const confirmedSourceEmails = new Set(
      sourceApps
        .filter((app) => app.status === "confirmed" && !app.cancelled)
        .map((app) => app.email.trim().toLowerCase())
    );

    // Map normalized email -> { memberType, promotedFromNewbie }
    const candidates = new Map<
      string,
      { memberType: "alumni" | "newbie"; promotedFromNewbie: boolean }
    >();

    for (const entry of sourceAllowlist) {
      const email = entry.email.trim().toLowerCase();
      if (!email) continue;
      const priorType = entry.memberType ?? "alumni";
      const isConfirmedAttended = confirmedSourceEmails.has(email);
      const nextType: "alumni" | "newbie" = isConfirmedAttended
        ? "alumni"
        : priorType;
      candidates.set(email, {
        memberType: nextType,
        promotedFromNewbie: priorType === "newbie" && nextType === "alumni",
      });
    }

    // Also include anyone who applied in the source season even if allowlist was off.
    for (const app of sourceApps) {
      const email = app.email.trim().toLowerCase();
      if (!email || candidates.has(email)) continue;
      const priorType = app.memberType ?? "alumni";
      const isConfirmedAttended = confirmedSourceEmails.has(email);
      const nextType: "alumni" | "newbie" = isConfirmedAttended
        ? "alumni"
        : priorType;
      candidates.set(email, {
        memberType: nextType,
        promotedFromNewbie: priorType === "newbie" && nextType === "alumni",
      });
    }

    let added = 0;
    let alreadyPresent = 0;
    let promotedToAlumni = 0;

    const opsEmail = await getCurrentUserEmail(ctx);
    const now = Date.now();

    for (const [email, info] of candidates.entries()) {
      if (existingTargetEmails.has(email)) {
        alreadyPresent += 1;
        continue;
      }
      if (info.promotedFromNewbie) {
        promotedToAlumni += 1;
      }
      if (!dryRun) {
        await ctx.db.insert("email_allowlist", {
          seasonId: targetSeason._id,
          email,
          addedBy: opsEmail,
          addedAt: now,
          memberType: info.memberType,
          source: "ops",
          notes: `Seeded from ${sourceSeason.year}`,
        });
      }
      added += 1;
    }

    if (!dryRun && added > 0) {
      await logEvent(ctx, {
        seasonId: targetSeason._id,
        eventType: "allowlist_emails_added",
        payload: buildAllowlistEmailsAddedPayload({
          addedBy: opsEmail,
          totalAdded: added,
          duplicates: alreadyPresent,
          invalid: 0,
        }),
        actor: opsEmail,
      });
    }

    return {
      success: true,
      dryRun,
      sourceYear: sourceSeason.year,
      targetYear: targetSeason.year,
      totalCandidates: candidates.size,
      added,
      alreadyPresent,
      promotedToAlumni,
    };
  },
});

async function backfillTable(
  ctx: MutationCtx,
  table:
    | "applications"
    | "attendee_profiles"
    | "confirmed_members"
    | "ops_signup_rows"
    | "ops_authorizations"
    | "email_allowlist"
    | "ops_manual_invites"
    | "newbie_invites"
    | "published_shift_schedules",
  seasonId: Id<"seasons"> | null,
  dryRun: boolean
) {
  const rows = await ctx.db.query(table).collect();
  let missingSeasonId = 0;
  let patched = 0;

  for (const row of rows) {
    if (row.seasonId === undefined) {
      missingSeasonId += 1;
      if (!dryRun && seasonId) {
        await ctx.db.patch(row._id, { seasonId });
        patched += 1;
      }
    }
  }

  return {
    total: rows.length,
    missingSeasonId,
    patched,
  };
}

/**
 * Idempotent one-step migration for existing production data:
 * 1. Ensures the initial configured year (2026) season exists in `seasons`
 *    (snapshotted from live `config` + CONFIG_DEFAULTS).
 * 2. Stamps `seasonId` on all unscoped rows across every yearly table without
 *    ever overwriting an existing `seasonId`.
 *
 * Defaults to `dryRun: true` so it never mutates without explicit opt-in.
 */
export const bootstrapAndBackfill = mutation({
  args: {
    opsPassword: v.string(),
    year: v.optional(v.string()),
    dryRun: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const dryRun = args.dryRun ?? true;
    const legacyConfig = await readLegacyMergedConfig(ctx);
    const targetYear = (args.year ?? legacyConfig.year ?? LEGACY_DEFAULT_YEAR).trim();

    if (!YEAR_RE.test(targetYear)) {
      throw new Error("Season year must be a 4-digit year");
    }

    let season = await ctx.db
      .query("seasons")
      .withIndex("by_year", (q) => q.eq("year", targetYear))
      .first();

    let createdSeason = false;
    if (!season) {
      const existingActive = await getActiveSeason(ctx);
      if (!dryRun) {
        const now = Date.now();
        const seasonId = await ctx.db.insert("seasons", {
          year: targetYear,
          name: `Burning Man ${targetYear}`,
          isActive: !existingActive,
          burningManStartDate: legacyConfig.burningManStartDate,
          burningManEndDate: legacyConfig.burningManEndDate,
          earliestArrival: legacyConfig.earliestArrival,
          latestDeparture: legacyConfig.latestDeparture,
          departureCutoff: legacyConfig.departureCutoff,
          reservationFeeCents: parseInt(legacyConfig.reservationFeeCents, 10),
          maxMembers: parseMaxMembers(legacyConfig.maxMembers),
          applicationsOpen:
            legacyConfig.applicationsOpen.trim().toLowerCase() === "true",
          paymentsEnabled:
            legacyConfig.paymentsEnabled.trim().toLowerCase() === "true",
          newbieInvitesEnabled:
            legacyConfig.newbieInvitesEnabled.trim().toLowerCase() === "true",
          allowlistEnabled:
            legacyConfig.allowlistEnabled.trim().toLowerCase() === "true",
          createdAt: now,
          updatedAt: now,
        });
        season = await ctx.db.get(seasonId);
      }
      createdSeason = true;
    }

    const seasonId = season?._id ?? null;

    const tables = {
      applications: await backfillTable(ctx, "applications", seasonId, dryRun),
      attendee_profiles: await backfillTable(ctx, "attendee_profiles", seasonId, dryRun),
      confirmed_members: await backfillTable(ctx, "confirmed_members", seasonId, dryRun),
      ops_signup_rows: await backfillTable(ctx, "ops_signup_rows", seasonId, dryRun),
      ops_authorizations: await backfillTable(ctx, "ops_authorizations", seasonId, dryRun),
      email_allowlist: await backfillTable(ctx, "email_allowlist", seasonId, dryRun),
      ops_manual_invites: await backfillTable(ctx, "ops_manual_invites", seasonId, dryRun),
      newbie_invites: await backfillTable(ctx, "newbie_invites", seasonId, dryRun),
      published_shift_schedules: await backfillTable(
        ctx,
        "published_shift_schedules",
        seasonId,
        dryRun
      ),
    };

    // Batch event_logs in indexed chunks so large audit tables never exceed transaction limits.
    const unscopedSample = await ctx.db
      .query("event_logs")
      .withIndex("by_season_createdAt", (q) => q.eq("seasonId", undefined))
      .take(EVENT_LOG_BACKFILL_BATCH_SIZE + 1);
    const hasMoreUnscoped = unscopedSample.length > EVENT_LOG_BACKFILL_BATCH_SIZE;
    const batch = unscopedSample.slice(0, EVENT_LOG_BACKFILL_BATCH_SIZE);
    let patchedLogs = 0;
    if (!dryRun && seasonId) {
      for (const log of batch) {
        await ctx.db.patch(log._id, { seasonId });
        patchedLogs += 1;
      }
    }

    return {
      success: true,
      dryRun,
      year: targetYear,
      seasonId,
      wouldCreateSeason: dryRun && createdSeason,
      createdSeason: !dryRun && createdSeason,
      tables,
      event_logs: {
        total: unscopedSample.length,
        missingSeasonId: batch.length + (hasMoreUnscoped ? 1 : 0),
        patched: patchedLogs,
        hasMore: hasMoreUnscoped && !dryRun,
      },
    };
  },
});

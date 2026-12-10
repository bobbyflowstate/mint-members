import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { getCurrentUserEmail, requireOpsPassword } from "./lib/auth";
import {
  logEvent,
  buildFormSubmittedPayload,
  buildInvalidDeparturePayload,
  buildOpsOverrideGrantedPayload,
  buildOpsOverrideDeniedPayload,
  buildMutationFailedPayload,
} from "./lib/events";
import { upsertOpsSignupRow } from "./opsSignupRows";
import { seedReturningMemberProfileIfNeeded } from "./attendeeProfiles";
import { normalizeSignupViewState } from "../src/lib/opsSignupsView/types";
import {
  compareSignups,
  matchesSignupFilters,
} from "../src/lib/opsSignupsView/evaluate";
import { countsTowardCapacity } from "./lib/capacity";
import {
  findEmailApplicationForSeason,
  findMostRecentPriorApplication,
  findUserApplicationForSeason,
  getActiveSeason,
  getSeasonSettings,
  LEGACY_DEFAULT_YEAR,
  matchesSeason,
  resolveSeason,
} from "./lib/seasons";

/**
 * Time of arrival/departure options
 */
const arrivalDepartureTime = v.union(
  v.literal("12:01 am to 11.00 am"),
  v.literal("11.01 am to 6.00 pm"),
  v.literal("6.01 pm to 12.00 am")
);

/**
 * Create a draft application from form submission for the active season.
 * Requires authentication. Links application to the authenticated user.
 */
export const createDraftApplication = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    phone: v.string(),
    arrival: v.string(),
    arrivalTime: arrivalDepartureTime,
    departure: v.string(),
    departureTime: arrivalDepartureTime,
    dietaryPreference: v.string(),
    allergyFlag: v.boolean(),
    allergyNotes: v.optional(v.string()),
    earlyDepartureReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Require authentication
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("You must be signed in to submit an application");
    }

    // Get user data to get their email
    const user = await ctx.db.get(userId);
    if (!user || !user.email) {
      throw new Error("Unable to retrieve user email. Please ensure your account has an email associated.");
    }
    const userEmail = user.email.toLowerCase();

    const activeSeason = await getActiveSeason(ctx);
    const settings = await getSeasonSettings(ctx, activeSeason);

    if (!settings.applicationsOpen) {
      throw new Error("Applications are currently closed for this season.");
    }

    // Check allowlist enforcement for the active season
    const emailEntries = await ctx.db
      .query("email_allowlist")
      .withIndex("by_email", (q) => q.eq("email", userEmail))
      .collect();
    const emailEntry =
      emailEntries.find((entry) => matchesSeason(entry.seasonId, activeSeason)) ??
      null;

    if (settings.allowlistEnabled && !emailEntry) {
      throw new Error(
        "Applications are currently only open to approved alumni or sponsored newbies."
      );
    }

    // Check if user already has an application for the active season
    const existingApplication = await findUserApplicationForSeason(
      ctx,
      userId,
      activeSeason
    );

    if (existingApplication) {
      throw new Error("You already have an application for this season. Please contact us if you need to make changes.");
    }

    const now = Date.now();
    const departureCutoff = settings.departureCutoff;

    // Check if departure is before cutoff (requires ops review)
    const departureDate = new Date(args.departure);
    const cutoffDate = new Date(departureCutoff);
    const requiresOpsReview = departureDate < cutoffDate;

    // Determine initial status and payment allowed
    const status = requiresOpsReview ? "needs_ops_review" : "pending_payment";
    const paymentAllowed = !requiresOpsReview;
    const memberType = emailEntry?.memberType ?? "alumni";

    try {
      // Insert the application scoped to the active season
      const applicationId = await ctx.db.insert("applications", {
        seasonId: activeSeason?._id,
        userId,
        firstName: args.firstName.trim(),
        lastName: args.lastName.trim(),
        email: userEmail,
        phone: args.phone.trim(),
        arrival: args.arrival,
        arrivalTime: args.arrivalTime,
        departure: args.departure,
        departureTime: args.departureTime,
        status,
        dietaryPreference: args.dietaryPreference,
        allergyFlag: args.allergyFlag,
        allergyNotes: args.allergyNotes?.trim(),
        earlyDepartureRequested: requiresOpsReview,
        earlyDepartureReason: requiresOpsReview ? args.earlyDepartureReason?.trim() : undefined,
        paymentAllowed,
        memberType,
        createdAt: now,
        updatedAt: now,
      });

      if (memberType === "newbie") {
        const invites = await ctx.db
          .query("newbie_invites")
          .withIndex("by_newbieEmail", (q) => q.eq("newbieEmail", userEmail))
          .collect();
        const invite = invites.find(
          (inv) => matchesSeason(inv.seasonId, activeSeason) && !inv.applicationId
        );

        if (invite) {
          await ctx.db.patch(invite._id, {
            applicationId,
            updatedAt: now,
          });
        }
      }
      const createdApp = await ctx.db.get(applicationId);
      if (createdApp) {
        await seedReturningMemberProfileIfNeeded(ctx, createdApp);
      }
      await upsertOpsSignupRow(ctx, applicationId);

      // Log form submitted event
      await logEvent(ctx, {
        seasonId: activeSeason?._id,
        applicationId,
        eventType: "form_submitted",
        payload: buildFormSubmittedPayload({
          email: userEmail,
          firstName: args.firstName,
          lastName: args.lastName,
          arrival: args.arrival,
          departure: args.departure,
        }),
        actor: "system",
      });

      // Log invalid departure event if early departure requested
      if (requiresOpsReview) {
        await logEvent(ctx, {
          seasonId: activeSeason?._id,
          applicationId,
          eventType: "invalid_departure",
          payload: buildInvalidDeparturePayload({
            email: userEmail,
            requestedDeparture: args.departure,
            cutoffDate: departureCutoff,
          }),
          actor: "system",
        });
      }

      return {
        applicationId,
        status,
        paymentAllowed,
        requiresOpsReview,
      };
    } catch (error) {
      // Log mutation failure
      await logEvent(ctx, {
        seasonId: activeSeason?._id,
        eventType: "mutation_failed",
        payload: buildMutationFailedPayload({
          mutationName: "createDraftApplication",
          error: error instanceof Error ? error.message : "Unknown error",
          input: { email: userEmail },
        }),
        actor: "system",
      });
      throw error;
    }
  },
});

/**
 * Returning-member prefill for the active season's application form.
 * Returns durable contact/dietary fields from the member's most recent
 * prior-season application; arrival/departure dates are intentionally omitted.
 */
export const getPrefillForActiveSeason = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    const user = await ctx.db.get(userId);
    const activeSeason = await getActiveSeason(ctx);
    const prior = await findMostRecentPriorApplication(
      ctx,
      userId,
      user?.email,
      activeSeason
    );

    if (!prior) {
      return null;
    }

    return {
      sourceYear: prior.season?.year ?? LEGACY_DEFAULT_YEAR,
      firstName: prior.application.firstName,
      lastName: prior.application.lastName,
      phone: prior.application.phone,
      dietaryPreference: prior.application.dietaryPreference || "omnivore",
      allergyFlag: prior.application.allergyFlag,
      allergyNotes: prior.application.allergyNotes ?? "",
    };
  },
});

/**
 * One-off admin backfill:
 * Re-evaluate existing applications for a season against its departure cutoff and
 * move eligible pending_payment applications into needs_ops_review.
 */
export const backfillNeedsOpsReviewFromCutoff = mutation({
  args: {
    opsPassword: v.string(),
    dryRun: v.optional(v.boolean()),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const dryRun = args.dryRun ?? false;
    const now = Date.now();
    const actor = await getCurrentUserEmail(ctx);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const settings = await getSeasonSettings(ctx, targetSeason);
    const departureCutoff = settings.departureCutoff;

    const allApplications = (await ctx.db.query("applications").collect()).filter(
      (app) => matchesSeason(app.seasonId, targetSeason)
    );

    let eligibleForReview = 0;
    let alreadyNeedsReview = 0;
    let skippedNonPendingPayment = 0;
    let wouldUpdate = 0;
    let updated = 0;

    const cutoffDate = new Date(departureCutoff);

    for (const application of allApplications) {
      const departureDate = new Date(application.departure);
      const requiresOpsReview = departureDate < cutoffDate;

      if (!requiresOpsReview) {
        continue;
      }

      eligibleForReview += 1;

      if (application.status === "needs_ops_review") {
        alreadyNeedsReview += 1;
        continue;
      }

      if (application.status !== "pending_payment") {
        skippedNonPendingPayment += 1;
        continue;
      }

      wouldUpdate += 1;

      if (dryRun) {
        continue;
      }

      await ctx.db.patch(application._id, {
        status: "needs_ops_review",
        earlyDepartureRequested: true,
        paymentAllowed: false,
        updatedAt: now,
      });
      await upsertOpsSignupRow(ctx, application._id);

      await logEvent(ctx, {
        seasonId: application.seasonId,
        applicationId: application._id,
        eventType: "invalid_departure",
        payload: buildInvalidDeparturePayload({
          email: application.email,
          requestedDeparture: application.departure,
          cutoffDate: departureCutoff,
        }),
        actor,
      });

      updated += 1;
    }

    return {
      success: true,
      dryRun,
      departureCutoff,
      scanned: allApplications.length,
      eligibleForReview,
      alreadyNeedsReview,
      skippedNonPendingPayment,
      wouldUpdate,
      updated,
    };
  },
});

/**
 * Set ops override for an application (approve or deny early departure)
 */
export const setOpsOverride = mutation({
  args: {
    applicationId: v.id("applications"),
    approved: v.boolean(),
    approverEmail: v.string(),
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();

    // Get the application
    const application = await ctx.db.get(args.applicationId);
    if (!application) {
      throw new Error("Application not found");
    }

    if (!application.earlyDepartureRequested) {
      throw new Error("Application does not require ops review");
    }

    const isReviewableStatus =
      application.status === "needs_ops_review" ||
      application.status === "pending_payment" ||
      application.status === "rejected";
    if (!isReviewableStatus) {
      throw new Error("Application cannot be reviewed in its current status");
    }

    // Create ops authorization record
    await ctx.db.insert("ops_authorizations", {
      seasonId: application.seasonId,
      applicationId: args.applicationId,
      approverEmail: args.approverEmail,
      status: args.approved ? "approved" : "denied",
      notes: args.notes,
      createdAt: now,
      updatedAt: now,
    });

    if (args.approved) {
      // Update application to allow payment
      await ctx.db.patch(args.applicationId, {
        status: "pending_payment",
        paymentAllowed: true,
        updatedAt: now,
      });
      await upsertOpsSignupRow(ctx, args.applicationId);

      // Log approval event
      await logEvent(ctx, {
        seasonId: application.seasonId,
        applicationId: args.applicationId,
        eventType: "ops_override_granted",
        payload: buildOpsOverrideGrantedPayload({
          email: application.email,
          approverEmail: args.approverEmail,
          requestedDeparture: application.departure,
          notes: args.notes,
        }),
        actor: args.approverEmail,
      });
    } else {
      // Update application to rejected
      await ctx.db.patch(args.applicationId, {
        status: "rejected",
        paymentAllowed: false,
        updatedAt: now,
      });
      await upsertOpsSignupRow(ctx, args.applicationId);

      // Log denial event
      await logEvent(ctx, {
        seasonId: application.seasonId,
        applicationId: args.applicationId,
        eventType: "ops_override_denied",
        payload: buildOpsOverrideDeniedPayload({
          email: application.email,
          approverEmail: args.approverEmail,
          requestedDeparture: application.departure,
          reason: args.notes,
        }),
        actor: args.approverEmail,
      });
    }

    return {
      success: true,
      newStatus: args.approved ? "pending_payment" : "rejected",
      paymentAllowed: args.approved,
    };
  },
});

/**
 * Get capacity status for a season (defaults to active season) —
 * how many confirmed reservations vs. the max.
 */
export const getCapacityStatus = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const settings = await getSeasonSettings(ctx, targetSeason);
    const maxMembers = settings.maxMembers;

    // Count confirmed applications for this season only
    const confirmed = await ctx.db
      .query("applications")
      .withIndex("by_status", (q) => q.eq("status", "confirmed"))
      .collect();
    const confirmedCount = confirmed.filter(
      (app) => matchesSeason(app.seasonId, targetSeason) && countsTowardCapacity(app)
    ).length;

    // 0 means unlimited
    const isFull = maxMembers > 0 && confirmedCount >= maxMembers;
    const spotsRemaining = maxMembers > 0 ? Math.max(0, maxMembers - confirmedCount) : null;

    return { confirmedCount, maxMembers, isFull, spotsRemaining };
  },
});

/**
 * Get application by ID
 */
export const getById = query({
  args: { applicationId: v.id("applications") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.applicationId);
  },
});

/**
 * Get the current user's application for the requested season (defaults to active season)
 */
export const getMyApplication = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const byUser = await findUserApplicationForSeason(ctx, userId, targetSeason);
    if (byUser) {
      return byUser;
    }

    // Fallback by email for historical viewing if auth record was recreated
    if (args.seasonId) {
      const user = await ctx.db.get(userId);
      if (user?.email) {
        return await findEmailApplicationForSeason(ctx, user.email, targetSeason);
      }
    }

    return null;
  },
});

/**
 * Get application by email for the requested season (defaults to active season)
 */
export const getByEmail = query({
  args: {
    email: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    return await findEmailApplicationForSeason(ctx, args.email, targetSeason);
  },
});

/**
 * List review queue applications (pending and reviewed early departure requests)
 */
export const listReviewQueue = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const [needsReview, approved, denied] = await Promise.all([
      ctx.db
        .query("applications")
        .withIndex("by_status", (q) => q.eq("status", "needs_ops_review"))
        .collect(),
      ctx.db
        .query("applications")
        .withIndex("by_status", (q) => q.eq("status", "pending_payment"))
        .collect(),
      ctx.db
        .query("applications")
        .withIndex("by_status", (q) => q.eq("status", "rejected"))
        .collect(),
    ]);

    return [...needsReview, ...approved, ...denied]
      .filter(
        (application) =>
          application.earlyDepartureRequested &&
          matchesSeason(application.seasonId, targetSeason)
      )
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * List applications needing ops review for a season (defaults to active season)
 */
export const listNeedingReview = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const rows = await ctx.db
      .query("applications")
      .withIndex("by_status", (q) => q.eq("status", "needs_ops_review"))
      .order("desc")
      .collect();
    return rows.filter((app) => matchesSeason(app.seasonId, targetSeason));
  },
});

/**
 * List all signups for a season ordered by creation date (newest first)
 */
export const listSignups = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const signups = (
      await ctx.db
        .query("applications")
        .withIndex("by_createdAt")
        .order("desc")
        .collect()
    ).filter((app) => matchesSeason(app.seasonId, targetSeason));

    return signups.map((signup) => ({
      _id: signup._id,
      firstName: signup.firstName,
      lastName: signup.lastName,
      memberType: signup.memberType ?? "alumni",
      email: signup.email,
      phone: signup.phone,
      arrival: signup.arrival,
      arrivalTime: signup.arrivalTime,
      departure: signup.departure,
      departureTime: signup.departureTime,
      createdAt: signup.createdAt,
    }));
  },
});

const MAX_OPS_SIGNUPS_VIEW_LIMIT = 5000;

/**
 * List ops signup projection rows using normalized view-state filtering/sorting,
 * scoped to a season (defaults to active season).
 */
export const listSignupsForOpsView = query({
  args: {
    opsPassword: v.string(),
    viewState: v.optional(v.any()),
    limit: v.optional(v.number()),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const normalizedViewState = normalizeSignupViewState(args.viewState ?? {});
    const requestedLimit = args.limit ?? normalizedViewState.limit;
    const limit = Math.max(
      1,
      Math.min(MAX_OPS_SIGNUPS_VIEW_LIMIT, Math.floor(requestedLimit))
    );
    const queryLimit = limit + 1;

    const allProjectionRows = await ctx.db
      .query("ops_signup_rows")
      .withIndex("by_createdAt")
      .order("desc")
      .collect();

    const seasonProjectionRows = allProjectionRows.filter((row) =>
      matchesSeason(row.seasonId, targetSeason)
    );
    const projectionRowsWithExtra = seasonProjectionRows.slice(0, queryLimit);
    const truncated = projectionRowsWithExtra.length > limit;
    const projectionRows = truncated
      ? projectionRowsWithExtra.slice(0, limit)
      : projectionRowsWithExtra;

    const rowsWithCreatedAt = projectionRows.map((row) => ({
      ...row,
      createdAt: row.applicationCreatedAt,
    }));
    const filteredRows = rowsWithCreatedAt.filter((row) =>
      matchesSignupFilters(row, normalizedViewState.filters)
    );
    const sortedRows = [...filteredRows].sort((a, b) =>
      compareSignups(normalizedViewState.sort, a, b)
    );

    return {
      rows: sortedRows,
      totalBeforeFilter: projectionRows.length,
      totalAfterFilter: sortedRows.length,
      truncated,
    };
  },
});

export const list = query({
  args: {
    status: v.optional(
      v.union(
        v.literal("draft"),
        v.literal("pending_payment"),
        v.literal("needs_ops_review"),
        v.literal("payment_processing"),
        v.literal("confirmed"),
        v.literal("rejected")
      )
    ),
    limit: v.optional(v.number()),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 50;
    const targetSeason = await resolveSeason(ctx, args.seasonId);

    const rawApplications = args.status
      ? await ctx.db
          .query("applications")
          .withIndex("by_status", (q) => q.eq("status", args.status!))
          .order("desc")
          .collect()
      : await ctx.db.query("applications").order("desc").collect();

    const applications = rawApplications
      .filter((app) => matchesSeason(app.seasonId, targetSeason))
      .slice(0, limit);

    const newbieInvites = (await ctx.db.query("newbie_invites").collect()).filter(
      (invite) => matchesSeason(invite.seasonId, targetSeason)
    );
    const invitesByEmail = new Map(
      newbieInvites.map((invite) => [invite.newbieEmail, invite])
    );

    return applications.map((application) => ({
      ...application,
      memberType: application.memberType ?? "alumni",
      sponsorName:
        (application.memberType ?? "alumni") === "newbie"
          ? invitesByEmail.get(application.email)?.sponsorName
          : undefined,
    }));
  },
});

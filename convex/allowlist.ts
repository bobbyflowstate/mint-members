import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import {
  logEvent,
  buildAllowlistEmailsAddedPayload,
  buildAllowlistEmailRemovedPayload,
  buildAllowlistEmailsRemovedBulkPayload,
} from "./lib/events";
import { requireOpsPassword, getCurrentUserEmail } from "./lib/auth";
import {
  getActiveSeason,
  matchesSeason,
  resolveSeason,
} from "./lib/seasons";

/**
 * Add emails to the allowlist in bulk for a season (defaults to active season).
 * Normalizes emails to lowercase and skips duplicates within that season.
 * Requires ops password.
 */
export const addEmails = mutation({
  args: {
    emails: v.array(v.string()),
    notes: v.optional(v.string()),
    opsPassword: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const opsEmail = await getCurrentUserEmail(ctx);
    const now = Date.now();

    const uniqueEmails = [
      ...new Set(args.emails.map((email) => email.toLowerCase().trim()).filter(Boolean)),
    ];

    let addedCount = 0;
    let duplicateCount = 0;

    for (const email of uniqueEmails) {
      const candidates = await ctx.db
        .query("email_allowlist")
        .withIndex("by_email", (q) => q.eq("email", email))
        .collect();
      const existing = candidates.find((entry) =>
        matchesSeason(entry.seasonId, targetSeason)
      );

      if (existing) {
        duplicateCount++;
      } else {
        await ctx.db.insert("email_allowlist", {
          seasonId: targetSeason?._id,
          email,
          addedBy: opsEmail,
          addedAt: now,
          memberType: "alumni",
          source: "ops",
          notes: args.notes,
        });
        addedCount++;
      }
    }

    await logEvent(ctx, {
      seasonId: targetSeason?._id,
      eventType: "allowlist_emails_added",
      payload: buildAllowlistEmailsAddedPayload({
        addedBy: opsEmail,
        totalAdded: addedCount,
        duplicates: duplicateCount,
        invalid: 0,
      }),
      actor: opsEmail,
    });

    return {
      added: addedCount,
      duplicates: duplicateCount,
      total: uniqueEmails.length,
    };
  },
});

/**
 * Remove a single email from a season's allowlist (defaults to active season).
 * Requires ops password.
 */
export const removeEmail = mutation({
  args: {
    email: v.string(),
    opsPassword: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const opsEmail = await getCurrentUserEmail(ctx);
    const normalizedEmail = args.email.toLowerCase().trim();

    const candidates = await ctx.db
      .query("email_allowlist")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .collect();
    const entry = candidates.find((row) =>
      matchesSeason(row.seasonId, targetSeason)
    );

    if (!entry) {
      throw new Error("Email not found in allowlist");
    }

    await ctx.db.delete(entry._id);

    await logEvent(ctx, {
      seasonId: targetSeason?._id,
      eventType: "allowlist_email_removed",
      payload: buildAllowlistEmailRemovedPayload({
        email: normalizedEmail,
        removedBy: opsEmail,
      }),
      actor: opsEmail,
    });

    return { success: true };
  },
});

/**
 * Remove multiple emails from a season's allowlist (defaults to active season).
 * Requires ops password.
 */
export const removeEmails = mutation({
  args: {
    emails: v.array(v.string()),
    opsPassword: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const opsEmail = await getCurrentUserEmail(ctx);
    const normalizedEmails = args.emails.map((email) => email.toLowerCase().trim());
    let removedCount = 0;

    for (const email of normalizedEmails) {
      const candidates = await ctx.db
        .query("email_allowlist")
        .withIndex("by_email", (q) => q.eq("email", email))
        .collect();
      const entry = candidates.find((row) =>
        matchesSeason(row.seasonId, targetSeason)
      );

      if (entry) {
        await ctx.db.delete(entry._id);
        removedCount++;
      }
    }

    await logEvent(ctx, {
      seasonId: targetSeason?._id,
      eventType: "allowlist_emails_removed_bulk",
      payload: buildAllowlistEmailsRemovedBulkPayload({
        count: removedCount,
        removedBy: opsEmail,
      }),
      actor: opsEmail,
    });

    return {
      removed: removedCount,
      total: normalizedEmails.length,
    };
  },
});

/**
 * List all allowlisted emails for a season (defaults to active season).
 * Requires ops password.
 */
export const listAllowedEmails = query({
  args: {
    opsPassword: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const entries = await ctx.db
      .query("email_allowlist")
      .withIndex("by_addedAt")
      .order("desc")
      .collect();

    return entries.filter((entry) => matchesSeason(entry.seasonId, targetSeason));
  },
});

/**
 * Check if an email is allowlisted for the active season.
 * Only allows checking your own authenticated email.
 */
export const isEmailAllowed = query({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("Authentication required");
    }

    const user = await ctx.db.get(userId);
    if (!user || !user.email) {
      throw new Error("User email not found");
    }

    const userEmail = user.email.toLowerCase();
    const requestedEmail = args.email.toLowerCase().trim();

    if (userEmail !== requestedEmail) {
      throw new Error("Can only check your own email");
    }

    const activeSeason = await getActiveSeason(ctx);
    const entries = await ctx.db
      .query("email_allowlist")
      .withIndex("by_email", (q) => q.eq("email", requestedEmail))
      .collect();

    return entries.some((entry) => matchesSeason(entry.seasonId, activeSeason));
  },
});

/**
 * Get count of allowlisted emails for a season (defaults to active season).
 * Requires ops password.
 */
export const count = query({
  args: {
    opsPassword: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const entries = await ctx.db.query("email_allowlist").collect();
    return entries.filter((entry) => matchesSeason(entry.seasonId, targetSeason)).length;
  },
});

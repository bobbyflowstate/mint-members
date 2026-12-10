import { query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { requireOpsPassword } from "./lib/auth";
import {
  getSeasonSettings,
  LEGACY_DEFAULT_YEAR,
  matchesSeason,
  resolveSeason,
} from "./lib/seasons";

/**
 * Debug query to check allowlist status
 * Requires ops password
 */
export const checkAllowlistStatus = query({
  args: {
    opsPassword: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    // Verify ops password
    requireOpsPassword(args.opsPassword);

    // Get current user
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return { error: "Not authenticated" };
    }

    const user = await ctx.db.get(userId);
    if (!user || !user.email) {
      return { error: "No email found for user" };
    }

    const userEmail = user.email.toLowerCase();
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const settings = await getSeasonSettings(ctx, targetSeason);
    const allowlistEnabled = settings.allowlistEnabled;

    // Check if email is in allowlist for this season
    const emailEntries = await ctx.db
      .query("email_allowlist")
      .withIndex("by_email", (q) => q.eq("email", userEmail))
      .collect();
    const emailEntry =
      emailEntries.find((entry) => matchesSeason(entry.seasonId, targetSeason)) ??
      null;

    // Get all allowlisted emails for this season (ops only)
    const allAllowlisted = (await ctx.db.query("email_allowlist").collect()).filter(
      (entry) => matchesSeason(entry.seasonId, targetSeason)
    );

    return {
      userEmail,
      seasonYear: targetSeason?.year ?? LEGACY_DEFAULT_YEAR,
      allowlistEnabled,
      allowlistConfigValue: allowlistEnabled ? "true" : "false",
      isEmailInAllowlist: emailEntry !== null,
      emailEntry,
      totalAllowlistedEmails: allAllowlisted.length,
      allAllowlistedEmails: allAllowlisted.map((e) => e.email),
    };
  },
});

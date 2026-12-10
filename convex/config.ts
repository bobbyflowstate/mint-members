import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requireOpsPassword } from "./lib/auth";
import {
  CONFIG_DEFAULTS,
  isRuntimeConfigOverrideAllowed,
  mergeConfigValues,
  parseMaxMembers,
} from "./configPolicy";
import { resolveSeason, seasonToConfigMap } from "./lib/seasons";

export {
  CONFIG_DEFAULTS,
  isRuntimeConfigOverrideAllowed,
  mergeConfigValues,
  parseMaxMembers,
};

/**
 * Get all configuration values for a season (defaults to active season).
 * Once seasons are bootstrapped, the season document is the source of truth;
 * otherwise falls back to CONFIG_DEFAULTS merged with database overrides.
 */
export const getConfig = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const dbConfigs = await ctx.db.query("config").collect();
    const dbConfigMap: Record<string, string> = {};
    for (const config of dbConfigs) {
      dbConfigMap[config.key] = config.value;
    }

    const season = await resolveSeason(ctx, args.seasonId);
    if (season) {
      const campName = dbConfigMap.campName ?? CONFIG_DEFAULTS.campName;
      return {
        ...mergeConfigValues(CONFIG_DEFAULTS, dbConfigMap),
        ...seasonToConfigMap(season, campName),
      };
    }

    return mergeConfigValues(CONFIG_DEFAULTS, dbConfigMap);
  },
});

/**
 * Get a single configuration value by key.
 * Returns active-season value if seasons are bootstrapped, otherwise DB override or default.
 */
export const getConfigByKey = query({
  args: {
    key: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const season = await resolveSeason(ctx, args.seasonId);
    if (season) {
      let campName: string | undefined;
      if (args.key === "campName") {
        const dbCampName = await ctx.db
          .query("config")
          .withIndex("by_key", (q) => q.eq("key", "campName"))
          .first();
        campName = dbCampName?.value;
      }
      const map = seasonToConfigMap(season, campName);
      if (args.key in map) {
        return map[args.key];
      }
    }

    if (!isRuntimeConfigOverrideAllowed(args.key)) {
      return CONFIG_DEFAULTS[args.key] ?? null;
    }

    const dbConfig = await ctx.db
      .query("config")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();

    return dbConfig?.value ?? CONFIG_DEFAULTS[args.key] ?? null;
  },
});

/**
 * Set a configuration value (ops only).
 * When seasons are bootstrapped, season-scoped flags/dates are also patched
 * directly on the target (or active) season document.
 */
export const setConfig = mutation({
  args: {
    key: v.string(),
    value: v.string(),
    description: v.optional(v.string()),
    opsPassword: v.string(),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    if (!isRuntimeConfigOverrideAllowed(args.key)) {
      throw new Error(
        `Config key "${args.key}" cannot be overridden at runtime. ` +
        "Edit CONFIG_DEFAULTS in convex/config.ts instead."
      );
    }

    const now = Date.now();
    const season = await resolveSeason(ctx, args.seasonId);
    if (season) {
      const boolVal = args.value.trim().toLowerCase() === "true";
      const patch: Record<string, unknown> = {};
      switch (args.key) {
        case "paymentsEnabled":
          patch.paymentsEnabled = boolVal;
          break;
        case "newbieInvitesEnabled":
          patch.newbieInvitesEnabled = boolVal;
          break;
        case "allowlistEnabled":
          patch.allowlistEnabled = boolVal;
          break;
        case "applicationsOpen":
          patch.applicationsOpen = boolVal;
          break;
        case "maxMembers":
          patch.maxMembers = parseMaxMembers(args.value);
          break;
        case "departureCutoff":
          patch.departureCutoff = args.value;
          break;
        case "burningManStartDate":
          patch.burningManStartDate = args.value;
          break;
        case "burningManEndDate":
          patch.burningManEndDate = args.value;
          break;
        case "earliestArrival":
          patch.earliestArrival = args.value;
          break;
        case "latestDeparture":
          patch.latestDeparture = args.value;
          break;
      }

      if (Object.keys(patch).length > 0) {
        await ctx.db.patch(season._id, {
          ...patch,
          updatedAt: now,
        });
        // If explicitly targeting a non-active season, don't overwrite legacy global config.
        if (args.seasonId && !season.isActive) {
          return season._id;
        }
      }
    }

    const existing = await ctx.db
      .query("config")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        value: args.value,
        description: args.description,
        updatedAt: now,
      });
      return existing._id;
    } else {
      return await ctx.db.insert("config", {
        key: args.key,
        value: args.value,
        description: args.description,
        updatedAt: now,
      });
    }
  },
});

/**
 * Delete a configuration override (reverts to convex/config.ts default)
 * Requires ops password
 */
export const deleteConfig = mutation({
  args: {
    key: v.string(),
    opsPassword: v.string(),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const existing = await ctx.db
      .query("config")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
      return true;
    }
    return false;
  },
});

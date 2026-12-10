import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  getActiveSeason,
  LEGACY_DEFAULT_YEAR,
  resolveSeason,
} from "./lib/seasons";

/**
 * Maximum payload size in characters (to prevent oversized logs)
 */
const MAX_PAYLOAD_SIZE = 10000;

/**
 * Store an event in the event_logs table
 */
export const storeEvent = mutation({
  args: {
    seasonId: v.optional(v.id("seasons")),
    applicationId: v.optional(v.id("applications")),
    stripeSessionId: v.optional(v.string()),
    eventType: v.union(
      v.literal("form_submitted"),
      v.literal("invalid_departure"),
      v.literal("payment_initiated"),
      v.literal("payment_success"),
      v.literal("payment_failed"),
      v.literal("capacity_exceeded"),
      v.literal("ops_override_granted"),
      v.literal("ops_override_denied"),
      v.literal("webhook_error"),
      v.literal("mutation_failed")
    ),
    payload: v.string(),
    actor: v.string(),
  },
  handler: async (ctx, args) => {
    // Truncate payload if too large
    let payload = args.payload;
    if (payload.length > MAX_PAYLOAD_SIZE) {
      payload = payload.substring(0, MAX_PAYLOAD_SIZE) + "...[truncated]";
    }

    let seasonId = args.seasonId;
    if (!seasonId && args.applicationId) {
      const app = await ctx.db.get(args.applicationId);
      seasonId = app?.seasonId;
    }
    if (!seasonId) {
      seasonId = (await getActiveSeason(ctx))?._id;
    }

    const eventId = await ctx.db.insert("event_logs", {
      seasonId,
      applicationId: args.applicationId,
      stripeSessionId: args.stripeSessionId,
      eventType: args.eventType,
      payload,
      actor: args.actor,
      createdAt: Date.now(),
    });

    return eventId;
  },
});

/**
 * Query events by application ID
 */
export const getByApplicationId = query({
  args: { applicationId: v.id("applications") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("event_logs")
      .withIndex("by_applicationId", (q) =>
        q.eq("applicationId", args.applicationId)
      )
      .order("desc")
      .collect();
  },
});

/**
 * Query recent events with pagination, optionally filtered by season
 */
export const listRecent = query({
  args: {
    limit: v.optional(v.number()),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 50;
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    if (!targetSeason) {
      return await ctx.db
        .query("event_logs")
        .withIndex("by_createdAt")
        .order("desc")
        .take(limit);
    }

    const seasonEvents = await ctx.db
      .query("event_logs")
      .withIndex("by_season_createdAt", (q) => q.eq("seasonId", targetSeason._id))
      .order("desc")
      .take(limit);

    if (targetSeason.year !== LEGACY_DEFAULT_YEAR) {
      return seasonEvents;
    }

    const legacyEvents = await ctx.db
      .query("event_logs")
      .withIndex("by_season_createdAt", (q) => q.eq("seasonId", undefined))
      .order("desc")
      .take(limit);

    return [...seasonEvents, ...legacyEvents]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },
});

/**
 * Query events by type, optionally filtered by season
 */
export const getByEventType = query({
  args: {
    eventType: v.union(
      v.literal("form_submitted"),
      v.literal("invalid_departure"),
      v.literal("payment_initiated"),
      v.literal("payment_success"),
      v.literal("payment_failed"),
      v.literal("capacity_exceeded"),
      v.literal("ops_override_granted"),
      v.literal("ops_override_denied"),
      v.literal("webhook_error"),
      v.literal("mutation_failed"),
      v.literal("training_marked_complete"),
      v.literal("training_override_cleared")
    ),
    limit: v.optional(v.number()),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const limit = args.limit ?? 50;
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    if (!targetSeason) {
      return await ctx.db
        .query("event_logs")
        .withIndex("by_eventType", (q) => q.eq("eventType", args.eventType))
        .order("desc")
        .take(limit);
    }

    const seasonEvents = await ctx.db
      .query("event_logs")
      .withIndex("by_season_eventType_createdAt", (q) =>
        q.eq("seasonId", targetSeason._id).eq("eventType", args.eventType)
      )
      .order("desc")
      .take(limit);

    if (targetSeason.year !== LEGACY_DEFAULT_YEAR) {
      return seasonEvents;
    }

    const legacyEvents = await ctx.db
      .query("event_logs")
      .withIndex("by_season_eventType_createdAt", (q) =>
        q.eq("seasonId", undefined).eq("eventType", args.eventType)
      )
      .order("desc")
      .take(limit);

    return [...seasonEvents, ...legacyEvents]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },
});

import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  getActiveApplication,
  listActiveProfiles,
  requireActiveApplication,
} from "./lib/profileValidators";
import { buildSleepingGroupCreatedPayload, logEvent } from "./lib/events";
import {
  findPriorApplications,
  matchesSeason,
  resolveSeason,
} from "./lib/seasons";

/**
 * Shared shiftpod/tent list, same cross-season pattern as vehicles.
 */
export const list = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const application = await getActiveApplication(ctx, args.seasonId);
    if (!application) {
      return [];
    }

    const targetSeason = await resolveSeason(ctx, args.seasonId ?? application.seasonId);
    const groups = await ctx.db.query("sleeping_groups").collect();
    // Only profiles with a live application in this season count toward occupancy.
    const seasonProfiles = await listActiveProfiles(ctx, args.seasonId);

    const allProfiles = await ctx.db.query("attendee_profiles").collect();
    const lockedGroupIds = new Set<string>();
    for (const p of allProfiles) {
      if (p.sleepingGroupId && !matchesSeason(p.seasonId, targetSeason)) {
        lockedGroupIds.add(p.sleepingGroupId);
      }
    }

    let priorGroupId: string | undefined;
    const priors = await findPriorApplications(
      ctx,
      application.userId,
      application.email,
      targetSeason
    );
    for (const prior of priors) {
      const priorProfile = await ctx.db
        .query("attendee_profiles")
        .withIndex("by_applicationId", (q) =>
          q.eq("applicationId", prior.application._id)
        )
        .first();
      if (priorProfile?.sleepingGroupId) {
        priorGroupId = priorProfile.sleepingGroupId;
        break;
      }
    }

    return groups
      .map((group) => {
        const sleeperCount = seasonProfiles.filter(
          (profile) => profile.sleepingGroupId === group._id
        ).length;
        return {
          _id: group._id,
          name: group.name,
          sleeperCount,
          createdByMe: group.createdByUserId === application.userId,
          usedInCurrentSeason: sleeperCount > 0,
          usedByMePreviously: priorGroupId === group._id,
          lockedByPastSeason: lockedGroupIds.has(group._id),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const application = await requireActiveApplication(ctx);

    const name = args.name.trim();
    if (!name) {
      throw new Error("Shiftpod / tent name is required");
    }

    const existing = await ctx.db.query("sleeping_groups").collect();
    const duplicate = existing.find(
      (group) => group.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error(
        `A shiftpod/tent named "${duplicate.name}" already exists — select it from the list instead`
      );
    }

    const now = Date.now();
    const groupId = await ctx.db.insert("sleeping_groups", {
      name,
      createdByUserId: application.userId,
      createdAt: now,
      updatedAt: now,
    });

    await logEvent(ctx, {
      seasonId: application.seasonId,
      applicationId: application._id,
      eventType: "sleeping_group_created",
      payload: buildSleepingGroupCreatedPayload({
        email: application.email,
        groupName: name,
      }),
      actor: application.email,
    });

    return groupId;
  },
});

/**
 * Whoever added a shiftpod/tent can rename it later — unless referenced by a
 * past season's record.
 */
export const update = mutation({
  args: {
    groupId: v.id("sleeping_groups"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const application = await requireActiveApplication(ctx);

    const group = await ctx.db.get(args.groupId);
    if (!group) {
      throw new Error("Shiftpod/tent no longer exists");
    }
    if (group.createdByUserId !== application.userId) {
      throw new Error("Only whoever added this shiftpod/tent can rename it");
    }

    const currentSeason = await resolveSeason(ctx, application.seasonId);
    const allProfiles = await ctx.db.query("attendee_profiles").collect();
    const usedInOtherSeason = allProfiles.some(
      (profile) =>
        profile.sleepingGroupId === args.groupId &&
        !matchesSeason(profile.seasonId, currentSeason)
    );
    if (usedInOtherSeason) {
      throw new Error(
        "This shiftpod/tent is on a past season's record — add a new one instead so previous year records stay accurate"
      );
    }

    const name = args.name.trim();
    if (!name) {
      throw new Error("Shiftpod / tent name is required");
    }

    const existing = await ctx.db.query("sleeping_groups").collect();
    const duplicate = existing.find(
      (other) =>
        other._id !== args.groupId && other.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`A shiftpod/tent named "${duplicate.name}" already exists`);
    }

    await ctx.db.patch(args.groupId, {
      name,
      updatedAt: Date.now(),
    });

    await logEvent(ctx, {
      seasonId: application.seasonId,
      applicationId: application._id,
      eventType: "sleeping_group_updated",
      payload: {
        type: "sleeping_group_updated" as const,
        email: application.email,
        groupName: name,
        previousName: group.name,
        timestamp: new Date().toISOString(),
      },
      actor: application.email,
    });
  },
});

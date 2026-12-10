import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getAuthUserId } from "@convex-dev/auth/server";
import { normalizeConfirmedMemberDetails } from "../src/lib/confirmedMembers/normalize";
import { buildConfirmedMemberUpdatedPayload, logEvent } from "./lib/events";
import { requireOpsPassword } from "./lib/auth";
import { upsertOpsSignupRow } from "./opsSignupRows";
import {
  findUserApplicationForSeasonWithEmailFallback,
  getActiveSeason,
  matchesSeason,
  resolveSeason,
} from "./lib/seasons";

export const getMine = query({
  args: {
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return null;
    }

    const user = await ctx.db.get(userId);
    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const confirmedApplication = await findUserApplicationForSeasonWithEmailFallback(
      ctx,
      userId,
      user?.email,
      targetSeason
    );

    if (
      !confirmedApplication ||
      confirmedApplication.status !== "confirmed" ||
      confirmedApplication.cancelled
    ) {
      return null;
    }

    const existingRecord = await ctx.db
      .query("confirmed_members")
      .withIndex("by_applicationId", (q) =>
        q.eq("applicationId", confirmedApplication._id)
      )
      .first();

    return {
      hasBurningManTicket: existingRecord?.hasBurningManTicket ?? false,
      hasVehiclePass: existingRecord?.hasVehiclePass ?? false,
      requests: existingRecord?.requests ?? existingRecord?.notes,
      memberType: confirmedApplication.memberType ?? "alumni",
    };
  },
});

export const listForOps = query({
  args: {
    opsPassword: v.optional(v.string()),
    seasonId: v.optional(v.id("seasons")),
  },
  handler: async (ctx, args) => {
    if (!args.opsPassword) {
      return [];
    }

    requireOpsPassword(args.opsPassword);

    const targetSeason = await resolveSeason(ctx, args.seasonId);
    const confirmedApplications = (
      await ctx.db
        .query("applications")
        .withIndex("by_status", (q) => q.eq("status", "confirmed"))
        .order("desc")
        .collect()
    ).filter((app) => matchesSeason(app.seasonId, targetSeason));

    const confirmedMembers = await ctx.db.query("confirmed_members").collect();
    const membersByApplicationId = new Map(
      confirmedMembers.map((member) => [member.applicationId, member])
    );
    const newbieInvites = (
      await ctx.db.query("newbie_invites").collect()
    ).filter((invite) => matchesSeason(invite.seasonId, targetSeason));
    const invitesByEmail = new Map(
      newbieInvites.map((invite) => [invite.newbieEmail, invite])
    );

    return confirmedApplications.map((application) => {
      const memberRecord = membersByApplicationId.get(application._id);
      const requests = memberRecord?.requests ?? memberRecord?.notes ?? "";
      const memberType = application.memberType ?? "alumni";
      const sponsor = memberType === "newbie" ? invitesByEmail.get(application.email) : undefined;

      return {
        _id: application._id,
        fullName: `${application.firstName} ${application.lastName}`.trim(),
        email: application.email,
        phone: application.phone,
        requests,
        memberType,
        sponsorName: sponsor?.sponsorName,
        arrival: application.arrival,
        arrivalTime: application.arrivalTime,
        departure: application.departure,
        departureTime: application.departureTime,
        hasBurningManTicket: memberRecord?.hasBurningManTicket ?? false,
        hasVehiclePass: memberRecord?.hasVehiclePass ?? false,
      };
    });
  },
});

export const setFullPayment = mutation({
  args: {
    opsPassword: v.string(),
    applicationId: v.id("applications"),
    hasFullPayment: v.boolean(),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);
    const now = Date.now();
    const cm = await ctx.db
      .query("confirmed_members")
      .withIndex("by_applicationId", (q) => q.eq("applicationId", args.applicationId))
      .first();
    if (cm) {
      await ctx.db.patch(cm._id, { hasFullPayment: args.hasFullPayment, updatedAt: now });
    } else {
      const app = await ctx.db.get(args.applicationId);
      if (!app) throw new Error("Application not found");
      await ctx.db.insert("confirmed_members", {
        seasonId: app.seasonId,
        userId: app.userId,
        applicationId: args.applicationId,
        hasBurningManTicket: false,
        hasVehiclePass: false,
        hasFullPayment: args.hasFullPayment,
        createdAt: now,
        updatedAt: now,
      });
    }
    await upsertOpsSignupRow(ctx, args.applicationId);
  },
});

export const setCancelledForOps = mutation({
  args: {
    opsPassword: v.string(),
    applicationId: v.id("applications"),
    cancelled: v.boolean(),
  },
  handler: async (ctx, args) => {
    requireOpsPassword(args.opsPassword);

    const application = await ctx.db.get(args.applicationId);
    if (!application) {
      throw new Error("Application not found");
    }

    await ctx.db.patch(args.applicationId, {
      cancelled: args.cancelled,
      updatedAt: Date.now(),
    });
    await upsertOpsSignupRow(ctx, args.applicationId);

    return { success: true };
  },
});

export const upsertMine = mutation({
  args: {
    hasBurningManTicket: v.optional(v.boolean()),
    hasVehiclePass: v.optional(v.boolean()),
    requests: v.optional(v.string()),
    // Backward compatibility while client regenerates types.
    notes: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      throw new Error("You must be signed in to update confirmed-member details");
    }

    const user = await ctx.db.get(userId);
    const activeSeason = await getActiveSeason(ctx);
    const confirmedApplication = await findUserApplicationForSeasonWithEmailFallback(
      ctx,
      userId,
      user?.email,
      activeSeason
    );

    if (
      !confirmedApplication ||
      confirmedApplication.status !== "confirmed" ||
      confirmedApplication.cancelled
    ) {
      throw new Error("Only confirmed members can update this information");
    }

    const normalized = normalizeConfirmedMemberDetails(args);
    const now = Date.now();
    const existingRecord = await ctx.db
      .query("confirmed_members")
      .withIndex("by_applicationId", (q) =>
        q.eq("applicationId", confirmedApplication._id)
      )
      .first();

    if (existingRecord) {
      await ctx.db.patch(existingRecord._id, {
        ...normalized,
        updatedAt: now,
      });

      await logEvent(ctx, {
        seasonId: confirmedApplication.seasonId,
        applicationId: confirmedApplication._id,
        eventType: "confirmed_member_updated",
        payload: buildConfirmedMemberUpdatedPayload({
          email: confirmedApplication.email,
          hasBurningManTicket: normalized.hasBurningManTicket,
          hasVehiclePass: normalized.hasVehiclePass,
          requests: normalized.requests,
        }),
        actor: confirmedApplication.email,
      });
      await upsertOpsSignupRow(ctx, confirmedApplication._id);
      return existingRecord._id;
    }

    const recordId = await ctx.db.insert("confirmed_members", {
      seasonId: confirmedApplication.seasonId,
      userId,
      applicationId: confirmedApplication._id,
      ...normalized,
      createdAt: now,
      updatedAt: now,
    });

    await logEvent(ctx, {
      seasonId: confirmedApplication.seasonId,
      applicationId: confirmedApplication._id,
      eventType: "confirmed_member_updated",
      payload: buildConfirmedMemberUpdatedPayload({
        email: confirmedApplication.email,
        hasBurningManTicket: normalized.hasBurningManTicket,
        hasVehiclePass: normalized.hasVehiclePass,
        requests: normalized.requests,
      }),
      actor: confirmedApplication.email,
    });
    await upsertOpsSignupRow(ctx, confirmedApplication._id);

    return recordId;
  },
});

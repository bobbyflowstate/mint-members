import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import {
  getActiveApplication,
  listActiveProfiles,
  requireActiveApplication,
  vehicleTypeValidator,
} from "./lib/profileValidators";
import { buildVehicleCreatedPayload, logEvent } from "./lib/events";
import {
  findPriorApplications,
  matchesSeason,
  resolveSeason,
} from "./lib/seasons";

function validateVehicleFields(args: {
  name: string;
  vehicleType: string;
  lengthFt: number;
  description: string;
  trailerName?: string;
}) {
  if (!args.name.trim()) {
    throw new Error("Vehicle name is required");
  }
  if (!args.description.trim()) {
    throw new Error("Vehicle description is required");
  }
  if (!Number.isFinite(args.lengthFt) || args.lengthFt <= 0) {
    throw new Error("Vehicle length must be a positive number");
  }
  if (args.trailerName?.trim() && args.vehicleType !== "vehicle_with_trailer") {
    throw new Error("Trailer name only applies to a vehicle with a towable trailer");
  }
}

/**
 * Shared vehicle list for the profile pickers. Gated to members with an
 * active application since entries include license plates.
 * Vehicles stay cross-season; occupancy is calculated for the requested/active
 * season, and vehicles referenced by another season are flagged as locked.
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
    const vehicles = await ctx.db.query("vehicles").collect();
    // Only profiles with a live application in this season count toward occupancy.
    const seasonProfiles = await listActiveProfiles(ctx, args.seasonId);

    // Check which vehicles are referenced in other seasons (to protect historical records)
    const allProfiles = await ctx.db.query("attendee_profiles").collect();
    const lockedVehicleIds = new Set<string>();
    for (const p of allProfiles) {
      if (!matchesSeason(p.seasonId, targetSeason)) {
        if (p.vehicleId) lockedVehicleIds.add(p.vehicleId);
        if (p.sleepingVehicleId) lockedVehicleIds.add(p.sleepingVehicleId);
      }
    }

    // Check which vehicle(s) this member used in their most recent prior season with a vehicle
    const priorVehicleIds = new Set<string>();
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
      if (priorProfile?.vehicleId || priorProfile?.sleepingVehicleId) {
        if (priorProfile.vehicleId) priorVehicleIds.add(priorProfile.vehicleId);
        if (priorProfile.sleepingVehicleId) {
          priorVehicleIds.add(priorProfile.sleepingVehicleId);
        }
        break;
      }
    }

    return vehicles
      .map((vehicle) => {
        const riderCount = seasonProfiles.filter(
          (profile) => profile.vehicleId === vehicle._id
        ).length;
        const sleeperCount = seasonProfiles.filter(
          (profile) => profile.sleepingVehicleId === vehicle._id
        ).length;
        return {
          _id: vehicle._id,
          name: vehicle.name,
          vehicleType: vehicle.vehicleType,
          lengthFt: vehicle.lengthFt,
          description: vehicle.description,
          trailerName: vehicle.trailerName,
          licensePlate: vehicle.licensePlate,
          riderCount,
          sleeperCount,
          createdByMe: vehicle.createdByUserId === application.userId,
          usedInCurrentSeason: riderCount > 0 || sleeperCount > 0,
          usedByMePreviously: priorVehicleIds.has(vehicle._id),
          lockedByPastSeason: lockedVehicleIds.has(vehicle._id),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    vehicleType: vehicleTypeValidator,
    lengthFt: v.number(),
    description: v.string(),
    trailerName: v.optional(v.string()),
    licensePlate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const application = await requireActiveApplication(ctx);

    validateVehicleFields(args);
    const name = args.name.trim();

    const existing = await ctx.db.query("vehicles").collect();
    const duplicate = existing.find(
      (vehicle) => vehicle.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error(
        `A vehicle named "${duplicate.name}" already exists — select it from the list instead`
      );
    }

    const now = Date.now();
    const vehicleId = await ctx.db.insert("vehicles", {
      name,
      vehicleType: args.vehicleType,
      lengthFt: args.lengthFt,
      description: args.description.trim(),
      trailerName: args.trailerName?.trim() || undefined,
      licensePlate: args.licensePlate?.trim() || undefined,
      createdByUserId: application.userId,
      createdAt: now,
      updatedAt: now,
    });

    await logEvent(ctx, {
      seasonId: application.seasonId,
      applicationId: application._id,
      eventType: "vehicle_created",
      payload: buildVehicleCreatedPayload({
        email: application.email,
        vehicleName: name,
        vehicleType: args.vehicleType,
      }),
      actor: application.email,
    });

    return vehicleId;
  },
});

/**
 * Whoever added a vehicle can fix its name and details later — unless the
 * vehicle is referenced by a past season's profile, in which case editing
 * in place would alter historical records.
 */
export const update = mutation({
  args: {
    vehicleId: v.id("vehicles"),
    name: v.string(),
    vehicleType: vehicleTypeValidator,
    lengthFt: v.number(),
    description: v.string(),
    trailerName: v.optional(v.string()),
    licensePlate: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const application = await requireActiveApplication(ctx);

    const vehicle = await ctx.db.get(args.vehicleId);
    if (!vehicle) {
      throw new Error("Vehicle no longer exists");
    }
    if (vehicle.createdByUserId !== application.userId) {
      throw new Error("Only whoever added this vehicle can edit it");
    }

    // Protect historical seasons: block in-place edit if referenced by another season
    const currentSeason = await resolveSeason(ctx, application.seasonId);
    const allProfiles = await ctx.db.query("attendee_profiles").collect();
    const usedInOtherSeason = allProfiles.some(
      (profile) =>
        (profile.vehicleId === args.vehicleId ||
          profile.sleepingVehicleId === args.vehicleId) &&
        !matchesSeason(profile.seasonId, currentSeason)
    );
    if (usedInOtherSeason) {
      throw new Error(
        "This vehicle is on a past season's record — add a new vehicle instead so previous year records stay accurate"
      );
    }

    validateVehicleFields(args);
    const name = args.name.trim();

    const existing = await ctx.db.query("vehicles").collect();
    const duplicate = existing.find(
      (other) =>
        other._id !== args.vehicleId &&
        other.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`A vehicle named "${duplicate.name}" already exists`);
    }

    await ctx.db.patch(args.vehicleId, {
      name,
      vehicleType: args.vehicleType,
      lengthFt: args.lengthFt,
      description: args.description.trim(),
      // Clear the trailer name when the type no longer has a trailer.
      trailerName:
        args.vehicleType === "vehicle_with_trailer"
          ? args.trailerName?.trim() || undefined
          : undefined,
      licensePlate: args.licensePlate?.trim() || undefined,
      updatedAt: Date.now(),
    });

    await logEvent(ctx, {
      seasonId: application.seasonId,
      applicationId: application._id,
      eventType: "vehicle_updated",
      payload: {
        type: "vehicle_updated" as const,
        email: application.email,
        vehicleName: name,
        previousName: vehicle.name,
        timestamp: new Date().toISOString(),
      },
      actor: application.email,
    });
  },
});

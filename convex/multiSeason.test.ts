import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "./_generated/dataModel";

const { getAuthUserId } = vi.hoisted(() => ({
  getAuthUserId: vi.fn(),
}));

vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId,
}));

vi.mock("./opsSignupRows", () => ({
  upsertOpsSignupRow: vi.fn().mockResolvedValue({ operation: "updated", rowId: "row_1" }),
}));

vi.mock("./lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./lib/auth")>();
  return {
    ...actual,
    getCurrentUserEmail: vi.fn().mockResolvedValue("ops@example.com"),
  };
});

import {
  createDraftApplication,
  getCapacityStatus,
  getPrefillForActiveSeason,
} from "./applications";
import { handleCheckoutSuccess } from "./payments";
import { getMine, saveBurnsEmergency, savePhoto } from "./attendeeProfiles";
import { list as listVehicles, update as updateVehicle } from "./vehicles";
import { publish as publishShifts, getPublished as getPublishedShifts } from "./shifts";

type Handler = (ctx: unknown, args: Record<string, unknown>) => Promise<unknown>;
type Row = Record<string, unknown> & { _id: string };

function getHandler(fn: unknown): Handler {
  const h =
    (fn as { handler?: unknown }).handler ??
    (fn as { _handler?: unknown })._handler;
  if (typeof h !== "function") throw new Error("Handler not found");
  return h as Handler;
}

function makeInMemoryCtx(initial: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = {
    seasons: [],
    config: [],
    users: [],
    applications: [],
    confirmed_members: [],
    attendee_profiles: [],
    vehicles: [],
    sleeping_groups: [],
    email_allowlist: [],
    newbie_invites: [],
    published_shift_schedules: [],
    event_logs: [],
    ...initial,
  };

  let idSeq = 1;
  const storageFiles = new Map<string, { contentType: string; size: number }>();
  const deletedStorageIds: string[] = [];

  const db = {
    system: {
      get: vi.fn(async (id: string) => storageFiles.get(id) ?? null),
    },
    get: vi.fn(async (id: string) => {
      for (const rows of Object.values(tables)) {
        const found = rows.find((r) => r._id === id);
        if (found) return found;
      }
      return null;
    }),
    insert: vi.fn(async (table: string, doc: Record<string, unknown>) => {
      if (!tables[table]) tables[table] = [];
      const _id = `${table}_${idSeq++}`;
      tables[table].push({ _id, ...doc });
      return _id;
    }),
    patch: vi.fn(async (id: string, updates: Record<string, unknown>) => {
      for (const rows of Object.values(tables)) {
        const found = rows.find((r) => r._id === id);
        if (found) {
          Object.assign(found, updates);
          return;
        }
      }
      throw new Error(`Document not found: ${id}`);
    }),
    delete: vi.fn(async (id: string) => {
      for (const [table, rows] of Object.entries(tables)) {
        const idx = rows.findIndex((r) => r._id === id);
        if (idx >= 0) {
          tables[table].splice(idx, 1);
          return;
        }
      }
    }),
    query: vi.fn((table: string) => {
      const getRows = () => [...(tables[table] ?? [])];
      const makeChain = (rows: Row[]) => ({
        collect: async () => rows,
        first: async () => rows[0] ?? null,
        take: async (n: number) => rows.slice(0, n),
        order: (dir: "asc" | "desc" = "asc") =>
          makeChain(dir === "desc" ? [...rows].reverse() : rows),
      });

      return {
        ...makeChain(getRows()),
        withIndex: (
          _index: string,
          cb?: (q: { eq: (field: string, value: unknown) => unknown }) => unknown
        ) => {
          const filters: Array<{ field: string; value: unknown }> = [];
          const qObj = {
            eq: (field: string, value: unknown) => {
              filters.push({ field, value });
              return qObj;
            },
          };
          cb?.(qObj);
          const filtered = getRows().filter((row) =>
            filters.every((f) => row[f.field] === f.value)
          );
          return makeChain(filtered);
        },
      };
    }),
  };

  const storage = {
    getUrl: vi.fn(async (id: string) => `https://files.example/${id}`),
    delete: vi.fn(async (id: string) => {
      deletedStorageIds.push(id);
    }),
  };

  return { tables, storageFiles, deletedStorageIds, ctx: { db, storage } };
}

const SEASON_2026: Row = {
  _id: "season_2026",
  year: "2026",
  name: "Burning Man 2026",
  isActive: false,
  burningManStartDate: "2026-08-30",
  burningManEndDate: "2026-09-07",
  earliestArrival: "2026-08-24",
  latestDeparture: "2026-09-09",
  departureCutoff: "2026-09-06",
  reservationFeeCents: 20000,
  maxMembers: 2,
  applicationsOpen: true,
  paymentsEnabled: true,
  newbieInvitesEnabled: true,
  allowlistEnabled: true,
  createdAt: 100,
  updatedAt: 100,
};

const SEASON_2027: Row = {
  _id: "season_2027",
  year: "2027",
  name: "Burning Man 2027",
  isActive: true,
  burningManStartDate: "2027-08-29",
  burningManEndDate: "2027-09-06",
  earliestArrival: "2027-08-23",
  latestDeparture: "2027-09-08",
  departureCutoff: "2027-09-05",
  reservationFeeCents: 25000,
  maxMembers: 2,
  applicationsOpen: true,
  paymentsEnabled: true,
  newbieInvitesEnabled: true,
  allowlistEnabled: true,
  createdAt: 200,
  updatedAt: 200,
};

describe("multi-season member & logistics isolation", () => {
  const originalOpsPwd = process.env.OPS_PWD;

  beforeEach(() => {
    process.env.OPS_PWD = "secret-ops";
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalOpsPwd === undefined) delete process.env.OPS_PWD;
    else process.env.OPS_PWD = originalOpsPwd;
  });

  it("allows returning member to apply in 2027 with durable prefill while blocking duplicate 2027 applications", async () => {
    getAuthUserId.mockResolvedValue("user_1");
    const { tables, ctx } = makeInMemoryCtx({
      seasons: [SEASON_2026, SEASON_2027],
      users: [{ _id: "user_1", email: "alice@example.com" }],
      email_allowlist: [
        { _id: "al_2027", seasonId: "season_2027", email: "alice@example.com", memberType: "alumni" },
      ],
      applications: [
        {
          _id: "app_2026",
          seasonId: "season_2026",
          userId: "user_1",
          firstName: "Alice",
          lastName: "Burner",
          email: "alice@example.com",
          phone: "+15551234567",
          arrival: "2026-08-25",
          arrivalTime: "11.01 am to 6.00 pm",
          departure: "2026-09-07",
          departureTime: "11.01 am to 6.00 pm",
          dietaryPreference: "vegan",
          allergyFlag: true,
          allergyNotes: "Peanuts",
          status: "confirmed",
          earlyDepartureRequested: false,
          paymentAllowed: true,
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
    });

    // Prefill carries durable fields without dates
    const prefill = (await getHandler(getPrefillForActiveSeason)(ctx, {})) as Record<string, unknown>;
    expect(prefill).toEqual({
      sourceYear: "2026",
      firstName: "Alice",
      lastName: "Burner",
      phone: "+15551234567",
      dietaryPreference: "vegan",
      allergyFlag: true,
      allergyNotes: "Peanuts",
    });

    // Can create 2027 application even though 2026 exists
    const createHandler = getHandler(createDraftApplication);
    const created = (await createHandler(ctx, {
      firstName: "Alice",
      lastName: "Burner",
      phone: "+15551234567",
      arrival: "2027-08-25",
      arrivalTime: "11.01 am to 6.00 pm",
      departure: "2027-09-06",
      departureTime: "11.01 am to 6.00 pm",
      dietaryPreference: "vegan",
      allergyFlag: true,
      allergyNotes: "Peanuts",
    })) as { applicationId: string; status: string };

    expect(created.status).toBe("pending_payment");
    expect(tables.applications).toHaveLength(2);
    expect(tables.applications[1].seasonId).toBe("season_2027");

    // Duplicate 2027 application is rejected
    await expect(
      createHandler(ctx, {
        firstName: "Alice",
        lastName: "Burner",
        phone: "+15551234567",
        arrival: "2027-08-25",
        arrivalTime: "11.01 am to 6.00 pm",
        departure: "2027-09-06",
        departureTime: "11.01 am to 6.00 pm",
        dietaryPreference: "vegan",
        allergyFlag: false,
      })
    ).rejects.toThrow("already have an application");
  });

  it("blocks new applications when active season has applicationsOpen = false", async () => {
    getAuthUserId.mockResolvedValue("user_1");
    const { ctx } = makeInMemoryCtx({
      seasons: [{ ...SEASON_2027, applicationsOpen: false }],
      users: [{ _id: "user_1", email: "alice@example.com" }],
      email_allowlist: [
        { _id: "al_2027", seasonId: "season_2027", email: "alice@example.com", memberType: "alumni" },
      ],
    });

    await expect(
      getHandler(createDraftApplication)(ctx, {
        firstName: "Alice",
        lastName: "Burner",
        phone: "+15551234567",
        arrival: "2027-08-25",
        arrivalTime: "11.01 am to 6.00 pm",
        departure: "2027-09-06",
        departureTime: "11.01 am to 6.00 pm",
        dietaryPreference: "omnivore",
        allergyFlag: false,
      })
    ).rejects.toThrow("currently closed");
  });

  it("isolates capacity checks and Stripe payment hard cap per season", async () => {
    const { tables, ctx } = makeInMemoryCtx({
      seasons: [SEASON_2026, SEASON_2027],
      applications: [
        // 2026 is FULL (2/2 confirmed)
        { _id: "app_26_1", seasonId: "season_2026", status: "confirmed", email: "a@x.com" },
        { _id: "app_26_2", seasonId: "season_2026", status: "confirmed", email: "b@x.com" },
        // 2027 has 0 confirmed, 1 pending checkout
        {
          _id: "app_27_1",
          seasonId: "season_2027",
          status: "payment_processing",
          checkoutSessionId: "cs_2027",
          email: "c@x.com",
        },
      ],
    });

    const cap2026 = await getHandler(getCapacityStatus)(ctx, { seasonId: "season_2026" });
    expect(cap2026).toEqual({
      confirmedCount: 2,
      maxMembers: 2,
      isFull: true,
      spotsRemaining: 0,
    });

    const cap2027 = await getHandler(getCapacityStatus)(ctx, { seasonId: "season_2027" });
    expect(cap2027).toEqual({
      confirmedCount: 0,
      maxMembers: 2,
      isFull: false,
      spotsRemaining: 2,
    });

    const payRes = await getHandler(handleCheckoutSuccess)(ctx, {
      stripeSessionId: "cs_2027",
      amountCents: 25000,
      stripePaymentIntentId: "pi_2027",
    });
    expect(payRes).toEqual({ success: true, applicationId: "app_27_1" });
    expect(tables.applications.find((a) => a._id === "app_27_1")?.status).toBe("confirmed");
  });

  it("pre-fills returning profile with numBurnsAttended = lastYear + 1 when confirmed, unchanged when cancelled, and guards shared photo deletion", async () => {
    getAuthUserId.mockResolvedValue("user_1");
    const { tables, storageFiles, deletedStorageIds, ctx } = makeInMemoryCtx({
      seasons: [SEASON_2026, SEASON_2027],
      users: [{ _id: "user_1", email: "alice@example.com" }],
      applications: [
        {
          _id: "app_2026",
          seasonId: "season_2026",
          userId: "user_1",
          email: "alice@example.com",
          status: "confirmed",
          arrival: "2026-08-25",
          arrivalTime: "11.01 am to 6.00 pm",
          departure: "2026-09-07",
          departureTime: "11.01 am to 6.00 pm",
          dietaryPreference: "vegan",
          allergyFlag: false,
          earlyDepartureRequested: false,
          createdAt: 1000,
        },
        {
          _id: "app_2027",
          seasonId: "season_2027",
          userId: "user_1",
          email: "alice@example.com",
          status: "confirmed",
          arrival: "2027-08-25",
          arrivalTime: "11.01 am to 6.00 pm",
          departure: "2027-09-06",
          departureTime: "11.01 am to 6.00 pm",
          dietaryPreference: "vegan",
          allergyFlag: false,
          earlyDepartureRequested: false,
          createdAt: 2000,
        },
      ],
      attendee_profiles: [
        {
          _id: "prof_2026",
          seasonId: "season_2026",
          userId: "user_1",
          applicationId: "app_2026",
          playaName: "Dusty",
          profilePhotoStorageId: "photo_2026",
          numBurnsAttended: 4,
          emergencyContactName: "Bob",
          emergencyContactPhone: "+15559998888",
          emergencyContactEmail: "bob@example.com",
        },
      ],
    });

    // Before first save in 2027, getMine previews seeded durable fields with numBurns = 4 + 1 = 5
    const preview = (await getHandler(getMine)(ctx, {})) as {
      isReadOnly: boolean;
      seededFromYear: string;
      numBurnsAutoIncremented: boolean;
      profile: Record<string, unknown>;
    };
    expect(preview.isReadOnly).toBe(false);
    expect(preview.seededFromYear).toBe("2026");
    expect(preview.numBurnsAutoIncremented).toBe(true);
    expect(preview.profile).toMatchObject({
      playaName: "Dusty",
      profilePhotoStorageId: "photo_2026",
      profilePhotoUrl: "https://files.example/photo_2026",
      numBurnsAttended: 5,
      emergencyContactName: "Bob",
      emergencyContactPhone: "+15559998888",
      emergencyContactEmail: "bob@example.com",
    });

    // Viewing 2026 is read-only and shows original 2026 numBurns = 4
    const pastView = (await getHandler(getMine)(ctx, { seasonId: "season_2026" })) as {
      isReadOnly: boolean;
      profile: Record<string, unknown>;
    };
    expect(pastView.isReadOnly).toBe(true);
    expect(pastView.profile.numBurnsAttended).toBe(4);

    // First save creates 2027 profile seeded with photo_2026
    await getHandler(saveBurnsEmergency)(ctx, {
      numBurnsAttended: 5,
      emergencyContactName: "Bob",
      emergencyContactPhone: "+15559998888",
    });
    expect(tables.attendee_profiles).toHaveLength(2);
    const prof2027 = tables.attendee_profiles.find((p) => p.applicationId === "app_2027")!;
    expect(prof2027.profilePhotoStorageId).toBe("photo_2026");

    // Replacing photo in 2027 MUST NOT delete photo_2026 because 2026 profile still uses it
    storageFiles.set("photo_2027_a", { contentType: "image/jpeg", size: 1024 });
    storageFiles.set("photo_2027_b", { contentType: "image/jpeg", size: 1024 });

    await getHandler(savePhoto)(ctx, { storageId: "photo_2027_a" as Id<"_storage"> });
    expect(deletedStorageIds).toEqual([]);

    // Replacing 2027-only photo DOES delete photo_2027_a
    await getHandler(savePhoto)(ctx, { storageId: "photo_2027_b" as Id<"_storage"> });
    expect(deletedStorageIds).toEqual(["photo_2027_a"]);

    // Verify cancelled prior season does NOT increment numBurnsAttended
    tables.applications[0].cancelled = true;
    tables.attendee_profiles = [tables.attendee_profiles[0]]; // remove 2027 profile
    const cancelledPreview = (await getHandler(getMine)(ctx, {})) as {
      numBurnsAutoIncremented: boolean;
      profile: Record<string, unknown>;
    };
    expect(cancelledPreview.numBurnsAutoIncremented).toBe(false);
    expect(cancelledPreview.profile.numBurnsAttended).toBe(4);
  });

  it("computes per-season vehicle occupancy, flags prior vehicle, and locks edits on past-season vehicles", async () => {
    getAuthUserId.mockResolvedValue("user_1");
    const { ctx } = makeInMemoryCtx({
      seasons: [SEASON_2026, SEASON_2027],
      users: [{ _id: "user_1", email: "alice@example.com" }],
      applications: [
        { _id: "app_2026", seasonId: "season_2026", userId: "user_1", email: "alice@example.com", status: "confirmed", createdAt: 100 },
        { _id: "app_2027", seasonId: "season_2027", userId: "user_1", email: "alice@example.com", status: "confirmed", createdAt: 200 },
      ],
      attendee_profiles: [
        {
          _id: "prof_2026",
          seasonId: "season_2026",
          userId: "user_1",
          applicationId: "app_2026",
          vehicleId: "veh_old",
        },
      ],
      vehicles: [
        {
          _id: "veh_old",
          name: "Old Van",
          vehicleType: "vehicle_no_trailer",
          lengthFt: 18,
          description: "White sprinter",
          createdByUserId: "user_1",
        },
        {
          _id: "veh_new",
          name: "New Truck",
          vehicleType: "vehicle_no_trailer",
          lengthFt: 20,
          description: "Blue F-150",
          createdByUserId: "user_1",
        },
      ],
    });

    const list2027 = (await getHandler(listVehicles)(ctx, {})) as Array<Record<string, unknown>>;
    const oldVeh = list2027.find((v) => v._id === "veh_old")!;
    const newVeh = list2027.find((v) => v._id === "veh_new")!;

    expect(oldVeh).toMatchObject({
      riderCount: 0, // 2026 rider does NOT count in 2027
      usedInCurrentSeason: false,
      usedByMePreviously: true,
      lockedByPastSeason: true,
    });
    expect(newVeh).toMatchObject({
      riderCount: 0,
      usedByMePreviously: false,
      lockedByPastSeason: false,
    });

    // Editing past-season vehicle in 2027 is blocked
    await expect(
      getHandler(updateVehicle)(ctx, {
        vehicleId: "veh_old",
        name: "Renamed Van",
        vehicleType: "vehicle_no_trailer",
        lengthFt: 19,
        description: "Changed",
      })
    ).rejects.toThrow("past season's record");

    // Editing non-locked vehicle succeeds
    await expect(
      getHandler(updateVehicle)(ctx, {
        vehicleId: "veh_new",
        name: "Renamed Truck",
        vehicleType: "vehicle_no_trailer",
        lengthFt: 21,
        description: "Updated",
      })
    ).resolves.toBeUndefined();
  });

  it("publishes shift schedules per season without overwriting prior years", async () => {
    getAuthUserId.mockResolvedValue("user_1");
    const { ctx } = makeInMemoryCtx({
      seasons: [SEASON_2026, SEASON_2027],
    });

    const row2026 = {
      date: "2026-08-31",
      task: "Kitchen",
      startTime: "9:00 am",
      endTime: "11:00 am",
      firstName: "Alice",
      lastName: "Burner",
    };
    const row2027 = {
      date: "2027-08-30",
      task: "Bar",
      startTime: "4:00 pm",
      endTime: "6:00 pm",
      firstName: "Alice",
      lastName: "Burner",
    };

    await getHandler(publishShifts)(ctx, {
      opsPassword: "secret-ops",
      seasonId: "season_2026",
      rows: [row2026],
    });
    await getHandler(publishShifts)(ctx, {
      opsPassword: "secret-ops",
      seasonId: "season_2027",
      rows: [row2027],
    });

    const pub2026 = (await getHandler(getPublishedShifts)(ctx, {
      seasonId: "season_2026",
    })) as { rows: unknown[] };
    const pub2027 = (await getHandler(getPublishedShifts)(ctx, {
      seasonId: "season_2027",
    })) as { rows: unknown[] };

    expect(pub2026.rows).toEqual([row2026]);
    expect(pub2027.rows).toEqual([row2027]);
  });

  it("walks past a profile-less cancelled season to recover earlier durable profile and vehicle", async () => {
    getAuthUserId.mockResolvedValue("user_1");
    const SEASON_2028: Row = {
      ...SEASON_2027,
      _id: "season_2028",
      year: "2028",
      name: "Burning Man 2028",
      isActive: true,
      burningManStartDate: "2028-08-27",
      burningManEndDate: "2028-09-04",
      earliestArrival: "2028-08-21",
      latestDeparture: "2028-09-06",
      departureCutoff: "2028-09-03",
    };

    const { ctx } = makeInMemoryCtx({
      seasons: [SEASON_2026, { ...SEASON_2027, isActive: false }, SEASON_2028],
      users: [{ _id: "user_1", email: "alice@example.com" }],
      applications: [
        {
          _id: "app_2026",
          seasonId: "season_2026",
          userId: "user_1",
          email: "alice@example.com",
          status: "confirmed",
          cancelled: false,
          memberType: "alumni",
          createdAt: 1000,
        },
        {
          _id: "app_2027",
          seasonId: "season_2027",
          userId: "user_1",
          email: "alice@example.com",
          status: "pending_payment",
          cancelled: true,
          memberType: "alumni",
          createdAt: 2000,
        },
        {
          _id: "app_2028",
          seasonId: "season_2028",
          userId: "user_1",
          email: "alice@example.com",
          status: "pending_payment",
          memberType: "alumni",
          arrival: "2028-08-26",
          arrivalTime: "11.01 am to 6.00 pm",
          departure: "2028-09-04",
          departureTime: "11.01 am to 6.00 pm",
          dietaryPreference: "omnivore",
          allergyFlag: false,
          earlyDepartureRequested: false,
          paymentAllowed: true,
          createdAt: 3000,
        },
      ],
      attendee_profiles: [
        {
          _id: "prof_2026",
          seasonId: "season_2026",
          userId: "user_1",
          applicationId: "app_2026",
          playaName: "Sparkle",
          profilePhotoStorageId: "storage_2026",
          numBurnsAttended: 3,
          emergencyContactName: "Bob",
          emergencyContactPhone: "+14155550199",
          vehicleId: "veh_2026",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      vehicles: [
        {
          _id: "veh_2026",
          name: "Minty Van",
          vehicleType: "vehicle_no_trailer",
          lengthFt: 18,
          description: "White sprinter",
          createdByUserId: "user_1",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
    });

    const mine2028 = (await getHandler(getMine)(ctx, {})) as {
      seededFromYear?: string;
      numBurnsAutoIncremented?: boolean;
      profile: {
        playaName?: string;
        profilePhotoStorageId?: string;
        numBurnsAttended?: number;
      };
    };

    expect(mine2028.seededFromYear).toBe("2026");
    expect(mine2028.numBurnsAutoIncremented).toBe(true);
    expect(mine2028.profile.playaName).toBe("Sparkle");
    expect(mine2028.profile.profilePhotoStorageId).toBe("storage_2026");
    expect(mine2028.profile.numBurnsAttended).toBe(4);

    const vehicles = (await getHandler(listVehicles)(ctx, {})) as Array<{
      _id: string;
      usedByMePreviously: boolean;
    }>;
    expect(vehicles[0].usedByMePreviously).toBe(true);
  });

  it("materializes returning member attendee_profiles on createDraftApplication and guards cross-userId photo deletion", async () => {
    getAuthUserId.mockResolvedValue("user_new");
    const { ctx, tables, storageFiles, deletedStorageIds } = makeInMemoryCtx({
      seasons: [SEASON_2026, SEASON_2027],
      users: [{ _id: "user_new", email: "alice@example.com" }],
      email_allowlist: [
        {
          _id: "allow_2027",
          seasonId: "season_2027",
          email: "alice@example.com",
          memberType: "alumni",
          addedBy: "ops@example.com",
          addedAt: 2000,
        },
      ],
      applications: [
        {
          _id: "app_2026",
          seasonId: "season_2026",
          userId: "user_old",
          email: "alice@example.com",
          firstName: "Alice",
          lastName: "Burner",
          phone: "+14155550100",
          arrival: "2026-08-29",
          arrivalTime: "11.01 am to 6.00 pm",
          departure: "2026-09-07",
          departureTime: "11.01 am to 6.00 pm",
          status: "confirmed",
          cancelled: false,
          dietaryPreference: "vegan",
          allergyFlag: false,
          earlyDepartureRequested: false,
          paymentAllowed: true,
          memberType: "alumni",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
      attendee_profiles: [
        {
          _id: "prof_2026",
          seasonId: "season_2026",
          userId: "user_old",
          applicationId: "app_2026",
          playaName: "Dusty",
          profilePhotoStorageId: "storage_shared",
          numBurnsAttended: 2,
          emergencyContactName: "Mom",
          emergencyContactPhone: "+14155550199",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
    });

    storageFiles.set("storage_replacement", { contentType: "image/jpeg", size: 50_000 });

    await getHandler(createDraftApplication)(ctx, {
      firstName: "Alice",
      lastName: "Burner",
      phone: "+14155550100",
      arrival: "2027-08-28",
      arrivalTime: "11.01 am to 6.00 pm",
      departure: "2027-09-06",
      departureTime: "11.01 am to 6.00 pm",
      dietaryPreference: "vegan",
      allergyFlag: false,
    });

    // Returning member profile should already be materialized in attendee_profiles
    const prof2027 = tables.attendee_profiles.find(
      (p) => p.seasonId === "season_2027"
    );
    expect(prof2027).toBeDefined();
    expect(prof2027?.playaName).toBe("Dusty");
    expect(prof2027?.profilePhotoStorageId).toBe("storage_shared");
    expect(prof2027?.numBurnsAttended).toBe(3);
    expect(prof2027?.seededFromYear).toBe("2026");

    // Uploading a new photo under user_new must NOT delete storage_shared still used by user_old's 2026 profile
    await getHandler(savePhoto)(ctx, {
      storageId: "storage_replacement" as Id<"_storage">,
    });
    expect(deletedStorageIds).toEqual([]);
  });
});

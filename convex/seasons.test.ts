import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "./_generated/dataModel";

const { getAuthUserId } = vi.hoisted(() => ({
  getAuthUserId: vi.fn(),
}));

vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId,
}));

vi.mock("./lib/auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./lib/auth")>();
  return {
    ...actual,
    getCurrentUserEmail: vi.fn().mockResolvedValue("ops@example.com"),
  };
});

import {
  bootstrapAndBackfill,
  createSeason,
  listForOps,
  listMine,
  seedAllowlistFromSeason,
  setActiveSeason,
  updateSeason,
} from "./seasons";

type Handler = (ctx: unknown, args: Record<string, unknown>) => Promise<unknown>;
type Row = Record<string, unknown> & { _id: string };

function getHandler(fn: unknown): Handler {
  const h =
    (fn as { handler?: unknown }).handler ??
    (fn as { _handler?: unknown })._handler;
  if (typeof h !== "function") throw new Error("Handler not found");
  return h as Handler;
}

function makeInMemoryDb(initial: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = {
    seasons: [],
    config: [],
    applications: [],
    confirmed_members: [],
    attendee_profiles: [],
    ops_signup_rows: [],
    ops_authorizations: [],
    email_allowlist: [],
    ops_manual_invites: [],
    newbie_invites: [],
    published_shift_schedules: [],
    event_logs: [],
    users: [],
    ...initial,
  };

  let idSeq = 1;

  const db = {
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

  return { tables, ctx: { db } };
}

describe("seasons management & migration", () => {
  const originalOpsPwd = process.env.OPS_PWD;
  const OPS_PWD = "secret-ops";

  beforeEach(() => {
    process.env.OPS_PWD = OPS_PWD;
    vi.clearAllMocks();
  });

  afterEach(() => {
    if (originalOpsPwd === undefined) delete process.env.OPS_PWD;
    else process.env.OPS_PWD = originalOpsPwd;
  });

  it("creates, updates, and activates a new season while syncing legacy config", async () => {
    const { tables, ctx } = makeInMemoryDb({
      seasons: [
        {
          _id: "season_2026",
          year: "2026",
          name: "Burning Man 2026",
          isActive: true,
          burningManStartDate: "2026-08-30",
          burningManEndDate: "2026-09-07",
          earliestArrival: "2026-08-24",
          latestDeparture: "2026-09-09",
          departureCutoff: "2026-09-06",
          reservationFeeCents: 20000,
          maxMembers: 70,
          applicationsOpen: true,
          paymentsEnabled: true,
          newbieInvitesEnabled: true,
          allowlistEnabled: true,
          createdAt: 100,
          updatedAt: 100,
        },
      ],
    });

    const createHandler = getHandler(createSeason);
    const created = (await createHandler(ctx, {
      opsPassword: OPS_PWD,
      year: "2027",
      name: "Burning Man 2027",
      burningManStartDate: "2027-08-29",
      burningManEndDate: "2027-09-06",
      earliestArrival: "2027-08-23",
      latestDeparture: "2027-09-08",
      departureCutoff: "2027-09-05",
      reservationFeeCents: 25000,
      maxMembers: 80,
    })) as { seasonId: string };

    expect(tables.seasons).toHaveLength(2);
    const season2027 = tables.seasons.find((s) => s._id === created.seasonId)!;
    expect(season2027.isActive).toBe(false);
    expect(season2027.applicationsOpen).toBe(false);
    expect(season2027.paymentsEnabled).toBe(false);

    // Duplicate year rejected
    await expect(
      createHandler(ctx, {
        opsPassword: OPS_PWD,
        year: "2027",
        burningManStartDate: "2027-08-29",
        burningManEndDate: "2027-09-06",
        earliestArrival: "2027-08-23",
        latestDeparture: "2027-09-08",
        departureCutoff: "2027-09-05",
        reservationFeeCents: 25000,
        maxMembers: 80,
      })
    ).rejects.toThrow("already exists");

    // Update season
    const updateHandler = getHandler(updateSeason);
    await updateHandler(ctx, {
      opsPassword: OPS_PWD,
      seasonId: created.seasonId,
      maxMembers: 85,
      applicationsOpen: true,
    });
    expect(season2027.maxMembers).toBe(85);
    expect(season2027.applicationsOpen).toBe(true);

    // Activate 2027
    const activateHandler = getHandler(setActiveSeason);
    await activateHandler(ctx, {
      opsPassword: OPS_PWD,
      seasonId: created.seasonId,
    });

    expect(tables.seasons.find((s) => s._id === "season_2026")?.isActive).toBe(false);
    expect(season2027.isActive).toBe(true);
  });

  it("bootstraps 2026 from live config and backfills all yearly tables idempotently without touching 2027 rows", async () => {
    const { tables, ctx } = makeInMemoryDb({
      config: [
        { _id: "cfg_1", key: "maxMembers", value: "65", updatedAt: 10 },
        { _id: "cfg_2", key: "paymentsEnabled", value: "true", updatedAt: 10 },
        { _id: "cfg_3", key: "departureCutoff", value: "2026-09-06", updatedAt: 10 },
      ],
      applications: [
        { _id: "app_legacy", email: "a@example.com", status: "confirmed" },
        { _id: "app_2027", seasonId: "season_2027", email: "b@example.com", status: "confirmed" },
      ],
      attendee_profiles: [{ _id: "prof_legacy", applicationId: "app_legacy" }],
      confirmed_members: [{ _id: "cm_legacy", applicationId: "app_legacy" }],
      ops_signup_rows: [{ _id: "row_legacy", applicationId: "app_legacy" }],
      email_allowlist: [{ _id: "allow_legacy", email: "a@example.com" }],
      ops_manual_invites: [{ _id: "man_legacy", email: "c@example.com" }],
      newbie_invites: [{ _id: "new_legacy", newbieEmail: "d@example.com" }],
      published_shift_schedules: [{ _id: "shift_legacy", rows: [] }],
      ops_authorizations: [{ _id: "auth_legacy", applicationId: "app_legacy" }],
      event_logs: [
        { _id: "ev_1", eventType: "application_created" },
        { _id: "ev_2", eventType: "payment_success" },
      ],
    });

    const handler = getHandler(bootstrapAndBackfill);

    // 1. Dry run should report counts without modifying anything
    const dry = (await handler(ctx, { opsPassword: OPS_PWD, dryRun: true })) as {
      dryRun: boolean;
      wouldCreateSeason: boolean;
      createdSeason: boolean;
      tables: Record<string, { total: number; missingSeasonId: number; patched: number }>;
      event_logs: { total: number; missingSeasonId: number; patched: number; hasMore: boolean };
    };
    expect(dry.dryRun).toBe(true);
    expect(dry.wouldCreateSeason).toBe(true);
    expect(dry.createdSeason).toBe(false);
    expect(dry.tables.applications).toEqual({ total: 2, missingSeasonId: 1, patched: 0 });
    expect(dry.event_logs).toEqual({ total: 2, missingSeasonId: 2, patched: 0, hasMore: false });
    expect(tables.seasons).toHaveLength(0);
    expect(tables.applications[0].seasonId).toBeUndefined();

    // 2. Live run creates 2026 season and backfills all unscoped rows
    const live = (await handler(ctx, { opsPassword: OPS_PWD, dryRun: false })) as {
      dryRun: boolean;
      createdSeason: boolean;
      seasonId: string;
      tables: Record<string, { total: number; missingSeasonId: number; patched: number }>;
      event_logs: { total: number; missingSeasonId: number; patched: number; hasMore: boolean };
    };
    expect(live.dryRun).toBe(false);
    expect(live.createdSeason).toBe(true);
    expect(live.event_logs.hasMore).toBe(false);
    expect(live.event_logs.patched).toBe(2);
    expect(tables.seasons).toHaveLength(1);
    expect(tables.seasons[0]).toMatchObject({
      year: "2026",
      isActive: true,
      maxMembers: 65,
      paymentsEnabled: true,
    });
    expect(tables.applications[0].seasonId).toBe(live.seasonId);
    // 2027 row untouched!
    expect(tables.applications[1].seasonId).toBe("season_2027");
    expect(tables.attendee_profiles[0].seasonId).toBe(live.seasonId);
    expect(tables.email_allowlist[0].seasonId).toBe(live.seasonId);
    expect(tables.event_logs.every((e) => e.seasonId === live.seasonId)).toBe(true);

    // 3. Re-running is idempotent: 0 missing, 0 patched
    const secondRun = (await handler(ctx, { opsPassword: OPS_PWD, dryRun: false })) as {
      createdSeason: boolean;
      tables: Record<string, { total: number; missingSeasonId: number; patched: number }>;
      event_logs: { missingSeasonId: number; patched: number };
    };
    expect(secondRun.createdSeason).toBe(false);
    for (const stat of Object.values(secondRun.tables)) {
      expect(stat.missingSeasonId).toBe(0);
      expect(stat.patched).toBe(0);
    }
    expect(secondRun.event_logs.missingSeasonId).toBe(0);
    expect(secondRun.event_logs.patched).toBe(0);
  });

  it("seeds allowlist from previous season including cancelled/non-applicants and promotes confirmed newbies to alumni", async () => {
    const season2026 = "season_2026" as Id<"seasons">;
    const season2027 = "season_2027" as Id<"seasons">;

    const { tables, ctx } = makeInMemoryDb({
      seasons: [
        { _id: season2026, year: "2026", name: "2026", isActive: true },
        { _id: season2027, year: "2027", name: "2027", isActive: false },
      ],
      email_allowlist: [
        // Confirmed alumni
        { _id: "a1", seasonId: season2026, email: "alumni@example.com", memberType: "alumni" },
        // Confirmed newbie -> should promote to alumni!
        { _id: "a2", seasonId: season2026, email: "confirmed.newbie@example.com", memberType: "newbie" },
        // Cancelled alumni -> STILL invited!
        { _id: "a3", seasonId: season2026, email: "cancelled@example.com", memberType: "alumni" },
        // Cancelled newbie -> STILL invited, stays newbie
        { _id: "a4", seasonId: season2026, email: "cancelled.newbie@example.com", memberType: "newbie" },
        // Never applied -> STILL invited!
        { _id: "a5", seasonId: season2026, email: "never.applied@example.com", memberType: "alumni" },
        // Already on 2027 allowlist -> skipped
        { _id: "a6", seasonId: season2027, email: "alumni@example.com", memberType: "alumni" },
      ],
      applications: [
        { _id: "app1", seasonId: season2026, email: "alumni@example.com", status: "confirmed", memberType: "alumni" },
        { _id: "app2", seasonId: season2026, email: "confirmed.newbie@example.com", status: "confirmed", memberType: "newbie" },
        { _id: "app3", seasonId: season2026, email: "cancelled@example.com", status: "confirmed", cancelled: true, memberType: "alumni" },
        { _id: "app4", seasonId: season2026, email: "cancelled.newbie@example.com", status: "confirmed", cancelled: true, memberType: "newbie" },
        // Applied when allowlist was off (not in 2026 allowlist) -> still seeded!
        { _id: "app5", seasonId: season2026, email: "open.applicant@example.com", status: "confirmed", memberType: "newbie" },
      ],
    });

    const handler = getHandler(seedAllowlistFromSeason);

    // Dry run preview
    const preview = (await handler(ctx, {
      opsPassword: OPS_PWD,
      sourceSeasonId: season2026,
      targetSeasonId: season2027,
      dryRun: true,
    })) as {
      dryRun: boolean;
      totalCandidates: number;
      alreadyPresent: number;
      promotedToAlumni: number;
      added: number;
    };

    expect(preview).toMatchObject({
      dryRun: true,
      totalCandidates: 6,
      alreadyPresent: 1,
      added: 5,
      promotedToAlumni: 2, // confirmed.newbie + open.applicant
    });
    // Dry run must not have written any rows
    expect(tables.email_allowlist.filter((e) => e.seasonId === season2027)).toHaveLength(1);

    // Live seed
    const result = (await handler(ctx, {
      opsPassword: OPS_PWD,
      sourceSeasonId: season2026,
      targetSeasonId: season2027,
      dryRun: false,
    })) as { added: number; promotedToAlumni: number };

    expect(result.added).toBe(5);
    expect(result.promotedToAlumni).toBe(2);

    const allowlist2027 = tables.email_allowlist.filter((e) => e.seasonId === season2027);
    expect(allowlist2027.map((e) => e.email).sort()).toEqual([
      "alumni@example.com",
      "cancelled.newbie@example.com",
      "cancelled@example.com",
      "confirmed.newbie@example.com",
      "never.applied@example.com",
      "open.applicant@example.com",
    ]);

    const byEmail = new Map(allowlist2027.map((e) => [e.email, e]));
    expect(byEmail.get("confirmed.newbie@example.com")?.memberType).toBe("alumni");
    expect(byEmail.get("open.applicant@example.com")?.memberType).toBe("alumni");
    expect(byEmail.get("cancelled.newbie@example.com")?.memberType).toBe("newbie");
    expect(byEmail.get("cancelled@example.com")?.memberType).toBe("alumni");
    expect(byEmail.get("never.applied@example.com")?.memberType).toBe("alumni");
  });

  it("computes year-over-year summary stats in listForOps and returns member seasons in listMine", async () => {
    const season2026 = "season_2026" as Id<"seasons">;
    const season2027 = "season_2027" as Id<"seasons">;

    const { ctx } = makeInMemoryDb({
      users: [{ _id: "user_1", email: "member@example.com" }],
      seasons: [
        { _id: season2026, year: "2026", name: "Burning Man 2026", isActive: false },
        { _id: season2027, year: "2027", name: "Burning Man 2027", isActive: true },
      ],
      applications: [
        {
          _id: "app_2026",
          seasonId: season2026,
          userId: "user_1",
          email: "member@example.com",
          status: "confirmed",
          memberType: "newbie",
          earlyDepartureRequested: true,
        },
        {
          _id: "app_2026_c",
          seasonId: season2026,
          userId: "user_2",
          email: "other@example.com",
          status: "confirmed",
          cancelled: true,
          memberType: "alumni",
        },
        {
          _id: "app_2027",
          seasonId: season2027,
          userId: "user_1",
          email: "member@example.com",
          status: "pending_payment",
          memberType: "alumni",
        },
      ],
      email_allowlist: [
        { _id: "al_1", seasonId: season2026, email: "member@example.com" },
        { _id: "al_2", seasonId: season2026, email: "other@example.com" },
        { _id: "al_3", seasonId: season2027, email: "member@example.com" },
      ],
    });

    const opsList = (await getHandler(listForOps)(ctx, { opsPassword: OPS_PWD })) as Array<{
      year: string;
      stats: Record<string, number>;
    }>;

    expect(opsList.map((s) => s.year)).toEqual(["2027", "2026"]);
    expect(opsList[0].stats).toEqual({
      totalSignups: 1,
      activeSignups: 1,
      confirmedCount: 0,
      pendingReviewCount: 0,
      alumniCount: 1,
      newbieCount: 0,
      earlyDepartureCount: 0,
      cancelledCount: 0,
      allowlistCount: 1,
    });
    expect(opsList[1].stats).toEqual({
      totalSignups: 2,
      activeSignups: 1,
      confirmedCount: 1,
      pendingReviewCount: 0,
      alumniCount: 0,
      newbieCount: 1,
      earlyDepartureCount: 1,
      cancelledCount: 1,
      allowlistCount: 2,
    });

    getAuthUserId.mockResolvedValue("user_1");
    const mySeasons = (await getHandler(listMine)(ctx, {})) as Array<{
      year: string;
      isActive: boolean;
      hasApplication: boolean;
      applicationStatus?: string;
    }>;

    expect(mySeasons).toHaveLength(2);
    expect(mySeasons[0]).toMatchObject({
      year: "2027",
      isActive: true,
      hasApplication: true,
      applicationStatus: "pending_payment",
    });
    expect(mySeasons[1]).toMatchObject({
      year: "2026",
      isActive: false,
      hasApplication: true,
      applicationStatus: "confirmed",
    });
  });
});

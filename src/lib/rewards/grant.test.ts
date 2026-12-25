import { beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({
  env: {} as Record<string, string>,
  held: [] as string[],
  own: {} as Record<string, unknown>,
  social: { friend: false, traded: false, tradedThisWeek: false, tracked: false },
  tombstone: false,
  written: [] as { externalId: string; source: string; units: number; userId: string; expiresAt?: Date }[],
  taken: new Set<string>(),
  reads: 0,
  order: [] as string[],
}));
vi.mock("../flags/snapshot", () => ({ resolveFlags: async () => s.env }));
vi.mock("../invites/send", () => ({ lockSenderIn: async () => { s.order.push("lock"); } }));
vi.mock("../account/purge", () => ({ tombstoneHash: (id: string) => `hash:${id}` }));
vi.mock("../social/reward-facts", () => ({ readSocialRewardFacts: async () => { s.reads += 1; return s.social; } }));
vi.mock("../../db", () => {
  const tx = {
    select: () => ({ from: () => ({ where: async () => { s.order.push("tombstone"); return s.tombstone ? [{ id: "h" }] : []; } }) }),
    insert: () => ({ values: (rows: typeof s.written) => {
      s.order.push("insert");
      s.written = rows;
      return { onConflictDoNothing: () => ({ returning: async () => rows.filter((r) => !s.taken.has(r.externalId)).map((r) => ({ externalId: r.externalId })) }) };
    } }),
  };
  return { db: {
    select: () => ({ from: () => ({ where: async () => s.held.map((externalId) => ({ externalId })) }) }),
    execute: async () => ({ rows: [s.own] }),
    transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
  } };
});

import { LAUNCH_AT } from "./launch";
import { grantLaunchBonus, grantRewards } from "./grant";

const NOW = new Date("2026-12-24T18:00:00Z");
beforeEach(() => {
  Object.assign(s, {
    env: { REWARD_CREDITS_ENABLED: "true" }, held: [], own: { scanned: true, tracked: false, feedback: true, logged_this_week: true, features: [] },
    social: { friend: false, traded: false, tradedThisWeek: false, tracked: false }, tombstone: false, written: [], taken: new Set(), reads: 0, order: [],
  });
});

describe("grantRewards", () => {
  it("writes one never-expiring credit per reward, under the account's lock with its tombstone read first", async () => {
    expect(await grantRewards("user_a", NOW)).toEqual(["scan", "feedback", "week-2026-12-21"]);
    expect(s.order).toEqual(["lock", "tombstone", "insert"]);
    expect(s.written).toEqual(["scan", "feedback", "week-2026-12-21"].map((k) => ({ userId: "user_a", source: "earned", units: 1, externalId: `earned:${k}:user_a` })));
  });

  it("reads and writes nothing while the reader's switch is off", async () => {
    s.env = {};
    expect(await grantRewards("user_a", NOW)).toEqual([]);
    expect([s.reads, s.order]).toEqual([0, []]);
  });

  it("grants only what is not held, and this week's again after last week's", async () => {
    s.held = ["earned:scan:user_a", "earned:week-2026-12-14:user_a"];
    expect(await grantRewards("user_a", NOW)).toEqual(["feedback", "week-2026-12-21"]);
  });

  it("reads no facts for a reader who holds every reward open to them", async () => {
    s.held = ["scan", "tracker", "trade", "feedback", "friend", "tools", "week-2026-12-21"].map((k) => `earned:${k}:user_a`);
    expect(await grantRewards("user_a", NOW)).toEqual([]);
    expect(s.reads).toBe(0);
  });

  it("answers only what this call landed when another check got there first", async () => {
    s.taken = new Set(["earned:scan:user_a"]);
    expect(await grantRewards("user_a", NOW)).toEqual(["feedback", "week-2026-12-21"]);
  });

  it("writes nothing for a deleted account", async () => {
    s.tombstone = true;
    expect(await grantRewards("user_a", NOW)).toEqual([]);
    expect(s.written).toEqual([]);
  });

  it("counts a game tracked at a table as a game tracked alone", async () => {
    s.own = {};
    s.social = { ...s.social, tracked: true };
    expect(await grantRewards("user_a", NOW)).toEqual(["tracker"]);
  });
});

describe("grantLaunchBonus", () => {
  beforeEach(() => { s.own = { here: true, visit_days: 7 }; });

  it("writes one gift lot from launch day: 5 and one for each day", async () => {
    expect(await grantLaunchBonus("user_a", LAUNCH_AT)).toBe(true);
    expect(s.order).toEqual(["lock", "tombstone", "insert"]);
    expect(s.written).toEqual([{ userId: "user_a", source: "gift", units: 12, externalId: "gift:launch:user_a" }]);
  });

  it("writes nothing before launch, with the switch off, twice, or for an account made after", async () => {
    expect(await grantLaunchBonus("user_a", new Date(LAUNCH_AT.getTime() - 1))).toBe(false);
    s.env = {};
    expect(await grantLaunchBonus("user_a", LAUNCH_AT)).toBe(false);
    s.env = { REWARD_CREDITS_ENABLED: "true" };
    s.held = ["gift:launch:user_a"];
    expect(await grantLaunchBonus("user_a", LAUNCH_AT)).toBe(false);
    s.held = [];
    s.own = { here: false, visit_days: 0 };
    expect(await grantLaunchBonus("user_a", LAUNCH_AT)).toBe(false);
    expect(s.written).toEqual([]);
  });

  it("answers false when another check got there first, and for a deleted account", async () => {
    s.taken = new Set(["gift:launch:user_a"]);
    expect(await grantLaunchBonus("user_a", LAUNCH_AT)).toBe(false);
    s.taken = new Set();
    s.tombstone = true;
    expect(await grantLaunchBonus("user_a", LAUNCH_AT)).toBe(false);
  });
});

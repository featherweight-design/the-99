import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ execute: vi.fn(), claimed: [] as string[], where: null as unknown, held: [] as string[] }));
vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  const real = drizzle(async () => ({ rows: [] }));
  return { db: {
    insert: real.insert.bind(real),
    execute: s.execute,
    update: () => ({ set: () => ({ where: (w: unknown) => { s.where = w; return { returning: async () => s.claimed.map((externalId) => ({ externalId })) }; } }) }),
    select: () => ({ from: () => ({ where: async () => s.held.map((externalId) => ({ externalId })) }) }),
  } };
});

import { claimLanded, hideRewardsWrite, readRewardsState, rewardsStateQuery } from "./read";
import { landedOf } from "./rule";

const NOW = new Date("2026-12-24T18:00:00Z");
const ON = { REWARD_CREDITS_ENABLED: "true" } as unknown as NodeJS.ProcessEnv;
const id = (key: string) => `earned:${key}:user_a`;
beforeEach(() => {
  s.execute.mockReset();
  s.claimed = [];
  s.held = [];
});

describe("readRewardsState", () => {
  it("ticks what has a lot, counts the tools and this week's, and says when the list was hidden", async () => {
    s.execute.mockResolvedValue({ rows: [{ earned: [id("friend"), id("week-2026-12-21")], features: ["tuning", "suggested_changes_v2", "synopsis"], hidden: true }] });
    expect(await readRewardsState("user_a", ON, NOW)).toEqual({ state: { done: ["friend"], toolsTried: 2, weekDone: true }, hidden: true });
  });

  it("does not count last week's as this week's", async () => {
    s.execute.mockResolvedValue({ rows: [{ earned: [id("week-2026-12-14")], features: [], hidden: false }] });
    expect((await readRewardsState("user_a", ON, NOW))?.state.weekDone).toBe(false);
  });

  it("reads nothing while the switch is off", async () => {
    expect(await readRewardsState("user_a", {} as NodeJS.ProcessEnv, NOW)).toBeNull();
    expect(s.execute).not.toHaveBeenCalled();
  });

  it("qualifies its subqueries, and hides only while the column is null", () => {
    const { sql } = new PgDialect().sqlToQuery(rewardsStateQuery("user_a"));
    for (const part of ["cg.user_id = $", "mc.user_id = $", "up.user_id = $"]) expect(sql).toContain(part);
    expect(hideRewardsWrite("user_a").toSQL().sql).toMatch(/ where "user_prefs"\."rewards_hidden_at" is null$/);
  });
});

describe("claimLanded", () => {
  it("names what it claimed and how many of the six are held", async () => {
    s.claimed = [id("scan"), id("week-2026-12-21")];
    s.held = [id("scan"), id("friend"), id("week-2026-12-21")];
    const got = await claimLanded("user_a");
    expect(got.earned).toBe(2);
    expect(landedOf("user_a", got.keys)).toEqual(["scan", "week"]);
  });

  it("claims only what has not been told, so no credit is named twice", async () => {
    await claimLanded("user_a");
    expect(new PgDialect().sqlToQuery(s.where as never).sql).toContain('"credit_grants"."announced_at" is null');
  });

  it("answers nothing when another tab claimed them", async () => {
    expect(await claimLanded("user_a")).toEqual({ keys: [], earned: 0 });
  });
});

// Card search for the stack guide: signed in, only while the switch is on for the reader, and the select joined on the card.
import { beforeEach, describe, expect, it, vi } from "vitest";

const run = vi.hoisted(() => ({ flags: {} as Record<string, string>, asked: [] as string[], rows: [] as unknown[] }));
vi.mock("../../lib/auth", () => ({ requireUserId: async () => "u1" }));
vi.mock("../../lib/flags/request", () => ({ requestFlags: async () => run.flags }));
vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: drizzle(async (sql) => { run.asked.push(sql); return { rows: run.rows }; }) };
});
import { SPLIT_SECOND } from "../../lib/rules/stack-card";
import { searchStackCards } from "./stack-actions";

beforeEach(() => {
  run.flags = { STACK_GUIDE_ENABLED: "true" };
  run.asked = [];
  run.rows = [["Krosan Grip", "https://cards.scryfall.io/art_crop/front/a/a/a.jpg", "Destroy target artifact or enchantment.", [SPLIT_SECOND], "Instant"]];
});

describe("searchStackCards", () => {
  it("answers with the card and what its text says", async () => {
    expect(await searchStackCards("krosan")).toEqual([{ name: "Krosan Grip", art: "https://cards.scryfall.io/art_crop/front/a/a/a.jpg", counters: false, permanent: false, splitSecond: true }]);
    expect(run.asked).toHaveLength(1);
    expect(run.asked[0]).toMatch(/left join .* on .*"oracle_id" = "cards"\."oracle_id"/);
    expect(run.asked[0]).toContain("limit");
  });
  it("asks nothing while the switch is off, for one letter, or for something that isn't text", async () => {
    expect(await searchStackCards("k")).toEqual([]);
    expect(await searchStackCards(7 as unknown as string)).toEqual([]);
    run.flags = {};
    expect(await searchStackCards("krosan")).toEqual([]);
    expect(run.asked).toEqual([]);
  });
});

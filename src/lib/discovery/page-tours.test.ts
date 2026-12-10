import { describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { type PageToursSeen, catchUpOwed, claimCatchUpWrite, isPageTourKey, spendPageTour, spendTourWrite } from "./page-tours";

const NEVER: PageToursSeen = {
  collection: null,
  deck: null,
  friends: null,
  friendPage: null,
  commanders: null,
  pods: null,
  friendDecks: null,
  friendSpares: null,
  collectionUpdate: null,
};
const seen = new Date("2026-11-29T00:00:00Z");

describe("spendTourWrite", () => {
  const { sql, params } = spendTourWrite("user_1", "friendPage", ["friendDecks", "friendSpares"], db).toSQL();

  it("writes the tour and the stops it showed in one statement, each keeping its first date", () => {
    expect(sql).toContain(`on conflict ("user_id") do update set "friend_page_tour_seen_at" = coalesce(`);
    expect(sql).toMatch(/"friend_decks_stop_seen_at" = coalesce\("user_prefs"\."friend_decks_stop_seen_at", now\(\)\)/);
    expect(sql).toMatch(/"friend_spares_stop_seen_at" = coalesce\("user_prefs"\."friend_spares_stop_seen_at", now\(\)\)/);
    expect(params).toContain("user_1");
  });

  it("updates only while one of the marks is still null, so a repeat spend writes nothing", () => {
    expect(sql).toMatch(
      / where \("user_prefs"\."friend_page_tour_seen_at" is null or "user_prefs"\."friend_decks_stop_seen_at" is null or "user_prefs"\."friend_spares_stop_seen_at" is null\) returning /,
    );
  });

  it("claims only when this statement set the tour's mark", () => {
    expect(sql).toMatch(/ returning "friend_page_tour_seen_at" = now\(\)$/);
  });

  it("writes the tour's column alone when it showed no stop", () => {
    const { sql: lone } = spendTourWrite("user_1", "deck", [], db).toSQL();
    expect(lone).toMatch(/ do update set "deck_tour_seen_at" = coalesce\("user_prefs"\."deck_tour_seen_at", now\(\)\) where "user_prefs"\."deck_tour_seen_at" is null returning /);
  });

  it("spends Commanders' tour on its own column (discovery r4)", () => {
    const { sql: commanders } = spendTourWrite("user_1", "commanders", [], db).toSQL();
    expect(commanders).toMatch(
      / do update set "commanders_tour_seen_at" = coalesce\("user_prefs"\."commanders_tour_seen_at", now\(\)\) where "user_prefs"\."commanders_tour_seen_at" is null returning "commanders_tour_seen_at" = now\(\)$/,
    );
  });
});

describe("claimCatchUpWrite", () => {
  const { sql } = claimCatchUpWrite("user_1", "pods", db).toSQL();

  it("updates an existing row only, never inserting one", () => {
    expect(sql).toMatch(/^update "user_prefs" set "pods_stop_seen_at" = now\(\)/);
  });

  it("claims only while the stop's tour is spent and the stop's mark is null", () => {
    expect(sql).toContain(`"user_prefs"."friends_tour_seen_at" is not null and "user_prefs"."pods_stop_seen_at" is null`);
    expect(sql).toMatch(/ returning "pods_stop_seen_at"$/);
  });
});

/** A writer whose insert and update chains resolve to the given rows, recording which one ran and with what. */
function fakeWriter(rows: unknown[]) {
  const calls: string[] = [];
  const chain = (kind: string) => {
    const link = {
      values: () => link,
      onConflictDoUpdate: () => link,
      set: () => link,
      where: () => link,
      returning: async () => rows,
    };
    calls.push(kind);
    return link;
  };
  return { calls, q: { insert: vi.fn(() => chain("insert")), update: vi.fn(() => chain("update")) } as never };
}

describe("spendPageTour", () => {
  it("spends a tour with one upsert and reports the claim it returned", async () => {
    const won = fakeWriter([{ claimed: true }]);
    expect(await spendPageTour("user_1", "friendPage", ["friendDecks"], won.q)).toBe(true);
    expect(won.calls).toEqual(["insert"]);
    expect(await spendPageTour("user_1", "friendPage", ["friendDecks"], fakeWriter([{ claimed: false }]).q)).toBe(false);
    expect(await spendPageTour("user_1", "deck", [], fakeWriter([]).q)).toBe(false);
  });

  it("claims a catch-up with an update alone, true only when it wrote a row", async () => {
    const won = fakeWriter([{ seenAt: seen }]);
    expect(await spendPageTour("user_1", "pods", [], won.q)).toBe(true);
    expect(won.calls).toEqual(["update"]);
    expect(await spendPageTour("user_1", "pods", [], fakeWriter([]).q)).toBe(false);
  });

  it("refuses a stop the tour cannot show, before any write", async () => {
    await expect(spendPageTour("user_1", "collection", ["pods"])).rejects.toThrow();
    await expect(spendPageTour("user_1", "friends", ["friendDecks"])).rejects.toThrow();
    await expect(spendPageTour("user_1", "pods", ["pods"])).rejects.toThrow();
    await expect(spendPageTour("user_1", "commanders", ["pods"])).rejects.toThrow();
  });
});

describe("catchUpOwed", () => {
  it("owes nothing to a reader whose tour is not spent", () => {
    expect(catchUpOwed(NEVER, "pods")).toBe(false);
  });

  it("owes the stop once its tour is spent and its mark is null", () => {
    expect(catchUpOwed({ ...NEVER, friends: seen }, "pods")).toBe(true);
    expect(catchUpOwed({ ...NEVER, friendPage: seen }, "friendSpares")).toBe(true);
    expect(catchUpOwed({ ...NEVER, collection: seen }, "collectionUpdate")).toBe(true);
    expect(catchUpOwed(NEVER, "collectionUpdate")).toBe(false);
    expect(catchUpOwed({ ...NEVER, collection: seen, collectionUpdate: seen }, "collectionUpdate")).toBe(false);
  });

  it("owes nothing once the stop is stamped", () => {
    expect(catchUpOwed({ ...NEVER, friendPage: seen, friendDecks: seen }, "friendDecks")).toBe(false);
  });
});

describe("isPageTourKey", () => {
  it("names the eight keys and nothing else", () => {
    expect(isPageTourKey("deck")).toBe(true);
    expect(isPageTourKey("commanders")).toBe(true);
    expect(isPageTourKey("friendSpares")).toBe(true);
    expect(isPageTourKey("home")).toBe(false);
    expect(isPageTourKey(1)).toBe(false);
  });
});

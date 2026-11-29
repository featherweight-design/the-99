import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { type PageToursSeen, catchUpOwed, claimPageTourWrite, isPageTourKey, spendPageTour, stampStopsWrite } from "./page-tours";

const NEVER: PageToursSeen = {
  collection: null,
  deck: null,
  friends: null,
  friendPage: null,
  pods: null,
  friendDecks: null,
  friendSpares: null,
};
const seen = new Date("2026-11-29T00:00:00Z");

describe("claimPageTourWrite", () => {
  const { sql, params } = claimPageTourWrite("user_1", "friends", db).toSQL();

  it("stamps the reader's row with the time of the spend, in the tour's own column", () => {
    expect(sql).toContain(`on conflict ("user_id") do update set "friends_tour_seen_at" = now()`);
    expect(params).toContain("user_1");
  });

  it("updates only while the mark is null, so a second spend moves no stamp", () => {
    expect(sql).toMatch(/ where "user_prefs"\."friends_tour_seen_at" is null returning /);
  });

  it("returns a row only from the write that set the mark", () => {
    expect(sql).toMatch(/ returning "friends_tour_seen_at"$/);
  });

  it("claims a catch-up in the stop's own column", () => {
    const { sql: stop } = claimPageTourWrite("user_1", "friendSpares", db).toSQL();
    expect(stop).toMatch(/ where "user_prefs"\."friend_spares_stop_seen_at" is null returning "friend_spares_stop_seen_at"$/);
  });
});

describe("stampStopsWrite", () => {
  const { sql } = stampStopsWrite("user_1", ["friendDecks", "friendSpares"], db).toSQL();

  it("keeps each stop's first date", () => {
    expect(sql).toMatch(/"friend_decks_stop_seen_at" = coalesce\(("user_prefs"\.)?"friend_decks_stop_seen_at", now\(\)\)/);
    expect(sql).toMatch(/"friend_spares_stop_seen_at" = coalesce\(("user_prefs"\.)?"friend_spares_stop_seen_at", now\(\)\)/);
  });

  it("updates only while one of the stops is still null", () => {
    expect(sql).toMatch(
      / where \(?"user_prefs"\."friend_decks_stop_seen_at" is null or "user_prefs"\."friend_spares_stop_seen_at" is null\)?$/,
    );
  });

  it("refuses an empty list", () => {
    expect(() => stampStopsWrite("user_1", [], db)).toThrow();
  });
});

describe("spendPageTour", () => {
  it("refuses a stop the tour cannot show, before any write", async () => {
    await expect(spendPageTour("user_1", "collection", ["pods"])).rejects.toThrow();
    await expect(spendPageTour("user_1", "friends", ["friendDecks"])).rejects.toThrow();
  });
});

describe("catchUpOwed", () => {
  it("owes nothing to a reader whose tour is not spent", () => {
    expect(catchUpOwed(NEVER, "pods")).toBe(false);
  });

  it("owes the stop once its tour is spent and its mark is null", () => {
    expect(catchUpOwed({ ...NEVER, friends: seen }, "pods")).toBe(true);
    expect(catchUpOwed({ ...NEVER, friendPage: seen }, "friendSpares")).toBe(true);
  });

  it("owes nothing once the stop is stamped", () => {
    expect(catchUpOwed({ ...NEVER, friendPage: seen, friendDecks: seen }, "friendDecks")).toBe(false);
  });
});

describe("isPageTourKey", () => {
  it("names the seven keys and nothing else", () => {
    expect(isPageTourKey("deck")).toBe(true);
    expect(isPageTourKey("friendSpares")).toBe(true);
    expect(isPageTourKey("home")).toBe(false);
    expect(isPageTourKey(1)).toBe(false);
  });
});

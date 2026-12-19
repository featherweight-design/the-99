import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { loadTakeoverView, markReleaseSeenWrite, plausibleLocalDate, releasesKindOn } from "./takeover";
import { localDateOf, releaseByCode, releaseOnDay } from "./records";

const NAU = releaseByCode("nau")!;

/** A select that answers one row, or none. */
const reading = (row: { declined: string[] } | null) =>
  ({ select: () => ({ from: () => ({ where: () => ({ limit: async () => (row ? [row] : []) }) }) }) }) as unknown as Pick<typeof db, "select">;

describe("the release-day takeover's day and seen state (Set release R13 T1, C28)", () => {
  it("finds a release only on its street date, in the reader's own date", () => {
    expect(releaseOnDay("2027-02-05")?.code).toBe("nau");
    expect(releaseOnDay("2027-02-04")).toBeNull();
    expect(releaseOnDay("2027-02-06")).toBeNull();
    expect(releaseOnDay("Feb 5")).toBeNull();
    // Local, not UTC: 11pm on Feb 4 in the browser's zone is Feb 4.
    expect(localDateOf(new Date(2027, 1, 4, 23, 0))).toBe("2027-02-04");
    expect(localDateOf(new Date(2027, 1, 5, 0, 30))).toBe("2027-02-05");
  });

  it("is on unless the Releases kind is turned off (it is default on)", async () => {
    expect(await releasesKindOn("u", reading(null))).toBe(true);
    expect(await releasesKindOn("u", reading({ declined: [] }))).toBe(true);
    expect(await releasesKindOn("u", reading({ declined: ["release"] }))).toBe(false);
  });

  it("takes a browser date only when it can be today somewhere (a wrong clock gets nothing early)", () => {
    const now = new Date("2027-02-05T03:00:00Z");
    expect(plausibleLocalDate("2027-02-05", now)).toBe(true);
    expect(plausibleLocalDate("2027-02-04", now)).toBe(true);
    expect(plausibleLocalDate("2027-02-06", now)).toBe(true);
    expect(plausibleLocalDate("2027-02-07", now)).toBe(false);
    expect(plausibleLocalDate("2026-12-18", now)).toBe(false);
  });

  it("reads the hero, the headliner's art and Home's line from the same inputs as the feed", async () => {
    const seen: string[] = [];
    const hero = [
      { set_code: "nau", collector_number: "70", oracle_id: "a", name: "A", image: "a.jpg", art: "a-art.jpg" },
      { set_code: "nau", collector_number: "234", oracle_id: "h", name: "H", image: "h.jpg", art: "h-art.jpg" },
      { set_code: "nau", collector_number: "121", oracle_id: "b", name: "B", image: "b.jpg", art: "b-art.jpg" },
    ];
    const q = (heroRows: typeof hero) => ({
      execute: async (query: { queryChunks?: unknown[] }) => {
        const text = JSON.stringify(query);
        seen.push(text);
        if (text.includes("from (values")) return { rows: heroRows };
        if (text.includes("from precons")) return { rows: [{ n: 4 }] };
        return { rows: [] };
      },
    }) as unknown as Pick<typeof db, "execute">;
    const view = await loadTakeoverView("u", NAU, q(hero));
    expect(view.cards?.map((c) => c.oracleId)).toEqual(["a", "h", "b"]);
    expect(view.art).toBe("h-art.jpg");
    expect(view.theme).toBe("nauctis");
    expect(seen.some((t) => t.includes("twin_of is null") && t.includes("lower(set_code) = any("))).toBe(true);
    const gap = await loadTakeoverView("u", NAU, q(hero.slice(0, 2)));
    expect(gap).toMatchObject({ cards: null, art: null });
  });

  it("unions the code into the reader's row, and writes only when it adds it", () => {
    const { sql, params } = markReleaseSeenWrite("user_1", "nau", db).toSQL();
    expect(sql).toContain(`on conflict ("user_id") do update set "releases_seen" = array(select distinct unnest("user_prefs"."releases_seen" || excluded.releases_seen))`);
    expect(sql).toMatch(/ where not \(excluded\.releases_seen <@ "user_prefs"\.releases_seen\)$/);
    expect(params).toContain("user_1");
  });
});

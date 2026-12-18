import { describe, expect, it } from "vitest";
import { db } from "../../db";
import { markReleaseSeenWrite, takeoverOwed } from "./takeover";
import { localDateOf, releaseByCode, releaseOnDay } from "./records";

const NAU = releaseByCode("nau")!;

/** A select that answers one row, or none. */
const reading = (row: { seen: string[]; declined: string[] } | null) =>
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

  it("is owed until seen on any device, and not when the Releases kind is turned off", async () => {
    expect(await takeoverOwed("u", NAU, reading(null))).toBe(true);
    expect(await takeoverOwed("u", NAU, reading({ seen: [], declined: [] }))).toBe(true);
    expect(await takeoverOwed("u", NAU, reading({ seen: ["nau"], declined: [] }))).toBe(false);
    expect(await takeoverOwed("u", NAU, reading({ seen: [], declined: ["release"] }))).toBe(false);
  });

  it("unions the code into the reader's row, and writes only when it adds it", () => {
    const { sql, params } = markReleaseSeenWrite("user_1", "nau", db).toSQL();
    expect(sql).toContain(`on conflict ("user_id") do update set "releases_seen" = array(select distinct unnest("user_prefs"."releases_seen" || excluded.releases_seen))`);
    expect(sql).toMatch(/ where not \(excluded\.releases_seen <@ "user_prefs"\.releases_seen\)$/);
    expect(params).toContain("user_1");
  });
});

import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({ rows: [] as unknown[], admin: false, owner: null as string | null, execute: vi.fn() }));
vi.mock("../../db", async () => {
  const { drizzle } = await import("drizzle-orm/pg-proxy");
  return { db: Object.assign(drizzle(async () => ({ rows: [] })), { execute: (q: unknown) => s.execute(q) }) };
});
vi.mock("../admin/access", () => ({ isAdmin: () => s.admin }));
vi.mock("../model/allowance", () => ({ modelOwnerUserId: () => s.owner }));

import { LAUNCH_AT, LAUNCH_NOTE_FROM } from "./launch";
import { launchNotePreviewRequested, launchNoteQuery, readLaunchNote, spendLaunchNoteWrite } from "./launch-note";
import { LAUNCH_NOTE_PREVIEW } from "./launch-note-preview";

const DURING = new Date(LAUNCH_NOTE_FROM.getTime() + 60_000);
beforeEach(() => {
  Object.assign(s, { rows: [{ due: true, visit_days: 7, keeps: false }], admin: false, owner: null });
  s.execute.mockReset();
  s.execute.mockImplementation(async () => ({ rows: s.rows }));
});

describe("readLaunchNote", () => {
  it("gives the reader's own bonus, and the weekly line", async () => {
    expect(await readLaunchNote("user_a", DURING)).toEqual({ bonus: 12, weekly: true });
  });

  it("reads nothing outside its week", async () => {
    expect(await readLaunchNote("user_a", new Date(LAUNCH_NOTE_FROM.getTime() - 1))).toBeNull();
    expect(await readLaunchNote("user_a", LAUNCH_AT)).toBeNull();
    expect(s.execute).not.toHaveBeenCalled();
  });

  it("is null once seen, and leaves the weekly line out for a group with its own credits and for the owner", async () => {
    s.rows = [{ due: false, visit_days: 7, keeps: false }];
    expect(await readLaunchNote("user_a", DURING)).toBeNull();
    s.rows = [{ due: true, visit_days: 0, keeps: true }];
    expect(await readLaunchNote("user_a", DURING)).toEqual({ bonus: 5, weekly: false });
    s.rows = [{ due: true, visit_days: 0, keeps: false }];
    s.owner = "user_a";
    expect((await readLaunchNote("user_a", DURING))?.weekly).toBe(false);
  });

  it("draws for a preview whatever the date and the seen mark say", async () => {
    s.rows = [{ due: false, visit_days: 3, keeps: false }];
    expect(await readLaunchNote("user_a", new Date("2026-12-25T00:00:00Z"), true)).toEqual({ bonus: 8, weekly: true });
  });
});

describe("the query and the spend", () => {
  it("qualifies every subquery on its alias, and stays clear of the testers' note and the tour", () => {
    const { sql } = new PgDialect().sqlToQuery(launchNoteQuery("user_a", DURING));
    for (const part of ["ci.user_id = $", "cg.user_id = $", "up.user_id = $", "up.launch_note_seen_at is not null", "up.tester_note_seen_at > $", "up.tour_seen_at > $", "fc.group_id = g.id"]) {
      expect(sql).toContain(part);
    }
  });

  it("stamps only while the column is null", () => {
    const { sql } = spendLaunchNoteWrite("user_a").toSQL();
    expect(sql).toMatch(/ where "user_prefs"\."launch_note_seen_at" is null returning /);
  });

  it("previews for an admin alone", () => {
    expect(launchNotePreviewRequested("user_a", LAUNCH_NOTE_PREVIEW.value)).toBe(false);
    s.admin = true;
    expect(launchNotePreviewRequested("user_a", LAUNCH_NOTE_PREVIEW.value)).toBe(true);
    expect(launchNotePreviewRequested("user_a", "tester-note")).toBe(false);
  });
});

import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

vi.mock("../../db", () => ({ db: {} }));

import { loadCandidateRows, loadNewIn, loadRecentSet, loadSetCandidates, NEW_SET_PACK_MAX, pickNewIn } from "./new-in";
import { NEW_IN_WINDOW_DAYS, newInDaysLeft } from "./new-in-days";

const row = (o: Partial<{ code: string; set_name: string; released: string; last_day: string; oracle_id: string; rank: number }>) => ({
  code: "tla", set_name: "Avatar", released: "2026-12-05", last_day: "2027-01-03", oracle_id: "a", rank: 1, ...o,
});

describe("pickNewIn", () => {
  it("takes the newest set with a card the deck does not hold, its cards in newcards order", () => {
    const read = pickNewIn([
      // Newest first, as the statement orders: every SPM card is already in the deck, so TLA's shelf is drawn.
      row({ code: "spm", set_name: "Spider-Man", released: "2026-12-12", oracle_id: "held" }),
      row({ oracle_id: "c", rank: 3 }),
      row({ oracle_id: "b", rank: 1 }),
      row({ oracle_id: "cmd", rank: 2 }),
    ], ["cmd"], new Set(["held"]));
    expect(read).toEqual({ set: { code: "tla", name: "Avatar", lastDay: "2027-01-03" }, oracleIds: ["b", "c"] });
  });

  it("draws a set and its Commander decks, out the same day, as one shelf named for the first (the expansion)", () => {
    const read = pickNewIn([
      row({ code: "tla", set_name: "Avatar", oracle_id: "x", rank: 2 }),
      row({ code: "tle", set_name: "Avatar Commander", oracle_id: "y", rank: 1 }),
      row({ code: "tle", set_name: "Avatar Commander", oracle_id: "x", rank: 5 }),
    ], [], new Set());
    expect(read).toEqual({ set: { code: "tla", name: "Avatar", lastDay: "2027-01-03" }, oracleIds: ["y", "x"] });
  });

  it("names a same-day release for its expansion even when the deck holds every expansion card", () => {
    const read = pickNewIn([
      row({ code: "tla", set_name: "Avatar", oracle_id: "held" }),
      row({ code: "tle", set_name: "Avatar Commander", oracle_id: "y" }),
    ], [], new Set(["held"]));
    expect(read?.set.name).toBe("Avatar");
    expect(read?.oracleIds).toEqual(["y"]);
  });

  it("is null when no set has a card for the deck", () => {
    expect(pickNewIn([row({ oracle_id: "x" })], [], new Set(["x"]))).toBeNull();
    expect(pickNewIn([], ["cmd"], new Set())).toBeNull();
  });
});

describe("newInDaysLeft", () => {
  it("counts today, reads 1 on the last day and 0 after it", () => {
    expect(newInDaysLeft("2027-01-03", "2026-12-18")).toBe(17);
    expect(newInDaysLeft("2027-01-03", "2027-01-03")).toBe(1);
    expect(newInDaysLeft("2027-01-03", "2027-01-04")).toBe(0);
    expect(newInDaysLeft("", "2027-01-04")).toBe(0);
    expect(NEW_IN_WINDOW_DAYS).toBe(30);
  });
});

describe("loadNewIn", () => {
  it("reads nothing for a deck with no commander", async () => {
    const execute = vi.fn();
    expect(await loadNewIn([], new Set(), "2026-12-18", { execute } as never)).toBeNull();
    expect(execute).not.toHaveBeenCalled();
  });

  it("reads the window, the newcards list, both commanders' colours, no basics, legal cards", async () => {
    // Probed against Postgres in the PR; this pins each rule so a revert fails here.
    const execute = vi.fn(async () => ({ rows: [] }));
    await loadNewIn(["c1", "c2"], new Set(), "2026-12-18", { execute } as never);
    const sql = new PgDialect().sqlToQuery((execute.mock.calls[0] as unknown as [SQL])[0]).sql;
    expect(sql).toContain("sf.baseline = false and s.digital = false");
    // Cast, or Postgres resolves no operator for an untyped bind parameter beside a date.
    expect(sql).toMatch(/s\.released_at > \$\d+::date - \$\d+::int/);
    expect(sql).toMatch(/s\.released_at \+ \$\d+::int/);
    expect(sql).toContain("l.list ->> 'tag' = 'newcards'");
    expect(sql).toContain("c.color_identity <@ ci.ci");
    expect(sql).toContain("c.type_line not like 'Basic %'");
    expect(sql).toContain("where c.commander_legal");
    expect(sql).toContain("order by ws.released_at desc, (ws.set_type = 'expansion') desc");
  });
});

const sqlOf = (execute: ReturnType<typeof vi.fn>) => new PgDialect().sqlToQuery((execute.mock.calls[0] as unknown as [SQL])[0]);

describe("loadRecentSet", () => {
  it("reads the same window and order as the shelf, the newest one", async () => {
    const execute = vi.fn(async () => ({ rows: [{ code: "fxt", name: "Fixture Set", last_day: "2027-01-12" }] }));
    expect(await loadRecentSet("2026-12-18", { execute } as never)).toEqual({ code: "fxt", name: "Fixture Set", lastDay: "2027-01-12" });
    const { sql } = sqlOf(execute);
    expect(sql).toContain("sf.baseline = false and s.digital = false");
    expect(sql).toMatch(/s\.released_at > \$\d+::date - \$\d+::int/);
    expect(sql).toMatch(/s\.released_at \+ \$\d+::int/);
    expect(sql).toContain("order by s.released_at desc, (s.set_type = 'expansion') desc, s.code");
    expect(sql).toContain("limit 1");
    expect(await loadRecentSet("2026-12-18", { execute: vi.fn(async () => ({ rows: [] })) } as never)).toBeNull();
  });
});

describe("loadSetCandidates and loadCandidateRows", () => {
  it("reads the release's new cards (no earlier printing) in the deck's colours, not basics, not held, rarest first, capped", async () => {
    const execute = vi.fn(async () => ({ rows: [{ oracle_id: "x", name: "X", type_line: "Creature", oracle_text: null }] }));
    expect(await loadSetCandidates("fxt", ["c1"], new Set(["held"]), null, { execute } as never)).toEqual([{ oracleId: "x", name: "X", typeLine: "Creature" }]);
    const { sql, params } = sqlOf(execute);
    // The release: every release-type set out the same day as the named one.
    expect(sql).toContain("where s.released_at = (select r.released_at from sets r where r.code = $");
    expect(sql).toContain("s2.released_at < rl.released_at");
    expect(sql).toContain("c.color_identity <@ ci.ci");
    expect(sql).toContain("c.type_line not like 'Basic %'");
    expect(sql).toContain("where c.commander_legal");
    expect(sql).toContain("not (c.oracle_id = any(");
    expect(sql).toContain("min(case pr.rarity when 'mythic' then 0");
    expect(sql).toMatch(/::text is null or exists \(\s*select 1 from collection_items own where own\.user_id = \$\d+::text/);
    expect(sql).toMatch(/limit \$\d+::int/);
    expect(params).toContainEqual(expect.arrayContaining(["c1", "held"]));
    expect(params).toContain(NEW_SET_PACK_MAX);
    const none = vi.fn();
    expect(await loadSetCandidates("fxt", [], new Set(), null, { execute: none } as never)).toEqual([]);
    expect(none).not.toHaveBeenCalled();
  });

  it("filters to the reader's cards on an owned-only run", async () => {
    const execute = vi.fn(async () => ({ rows: [] }));
    await loadSetCandidates("fxt", ["c1"], new Set(), "u1", { execute } as never);
    expect(sqlOf(execute).params).toContain("u1");
  });

  it("keeps the ids' order and drops what the catalog lacks", async () => {
    const execute = vi.fn(async () => ({ rows: [
      { oracle_id: "b", name: "B", type_line: "Instant", oracle_text: "Draw a card." },
      { oracle_id: "a", name: "A", type_line: "Sorcery", oracle_text: null },
    ] }));
    expect(await loadCandidateRows(["a", "gone", "b"], { execute } as never)).toEqual([
      { oracleId: "a", name: "A", typeLine: "Sorcery" },
      { oracleId: "b", name: "B", typeLine: "Instant", text: "Draw a card." },
    ]);
  });
});

// The loader is too wide to run in a unit test (the Top picks pin in suggestions-read.test.ts reads its source the same
// way), so these read its source: the New in cards leave the pools BEFORE the shelves are cut, and a failed pass is
// served but never stored.
describe("loadDeckSuggestions and the New in pass", () => {
  const src = readFileSync(join(process.cwd(), "src/lib/decks/suggestions-read.ts"), "utf8");
  const loader = src.slice(src.indexOf("export async function loadDeckSuggestions"));

  it("takes the New in cards out of the owned pool and Top picks before either is cut", () => {
    expect(loader).toContain("ownedPool: available.filter((c) => !newInSet.has(c.oracleId))");
    expect(loader).toContain("const excludeIds = new Set([...commanders.map((c) => c.oracleId), ...inDeck, ...newInSet]);");
    expect(loader.indexOf("const newInSet")).toBeLessThan(loader.indexOf("suggestDeck("));
  });

  it("marks a failed read or failed tiles, and the deck page does not store that payload", () => {
    expect(loader).toContain('return "failed" as const;');
    expect(loader).toMatch(/catch \(error\) \{\s+captureServerError\("deck-suggestions\.new-in", error\);\s+newInFellBack = true;/);
    const page = readFileSync(join(process.cwd(), "src/app/decks/[id]/page.tsx"), "utf8");
    expect(page).toContain("store: (v) => !v.buildFellBack && !v.newInFellBack");
  });

  it("hands the shell the newest set in its window, soft-failing, for Suggested changes' New in chip (G2)", () => {
    const page = readFileSync(join(process.cwd(), "src/app/decks/[id]/page.tsx"), "utf8");
    expect(page).toMatch(/const recentSetRead = early\(restTurn\.then\(\(\) => perf\.timed\("recentSet", \(\) => loadRecentSet\([\s\S]*?\)\)\)\.catch\(\(error\) => \{\s+reportSurvived\("deck\.recent-set", error\);\s+recordSoftFailure\(\);\s+return null;/);
    expect(page).toContain("recentSet: recentSet ? { name: recentSet.name, lastDay: recentSet.lastDay } : null,");
  });
});

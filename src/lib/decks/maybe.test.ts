import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
const transaction = vi.fn();
vi.mock("../../db", () => ({ db: { execute: (q: SQL) => execute(q), transaction: (fn: unknown) => transaction(fn) } }));
vi.mock("./add-card", () => ({ addCardToDeckFor: vi.fn() }));
vi.mock("./remove-card", () => ({ removeOneCopyIn: vi.fn() }));
vi.mock("./read", () => ({ requireDeck: vi.fn() }));

import { isMaybeSource, MAYBE_LIMIT, parkManyFor, parseMaybeUndo, readMaybe, sendOutFor } from "./maybe";
import { removeOneCopyIn } from "./remove-card";
import { maybeCopy } from "../copy/maybe";

const UUID = "11111111-1111-4111-8111-111111111111";

describe("parseMaybeUndo", () => {
  it("accepts each op with a valid source and date", () => {
    for (const op of ["unpark", "park", "promote", "sendOut"] as const) {
      expect(parseMaybeUndo({ op, oracleId: UUID, source: "cuts", addedAt: "2026-12-04T10:00:00.000Z" })).toEqual(
        { op, oracleId: UUID, source: "cuts", addedAt: "2026-12-04T10:00:00.000Z" },
      );
    }
    expect(parseMaybeUndo({ op: "park", oracleId: UUID, source: "search", addedAt: null })?.addedAt).toBeNull();
  });

  it("refuses a malformed token, field by field", () => {
    const ok = { op: "park", oracleId: UUID, source: "search", addedAt: null };
    expect(parseMaybeUndo(null)).toBeNull();
    expect(parseMaybeUndo("park")).toBeNull();
    expect(parseMaybeUndo({ ...ok, op: "delete" })).toBeNull();
    expect(parseMaybeUndo({ ...ok, oracleId: "not-a-uuid" })).toBeNull();
    expect(parseMaybeUndo({ ...ok, oracleId: [UUID] })).toBeNull();
    expect(parseMaybeUndo({ ...ok, source: "elsewhere" })).toBeNull();
    expect(parseMaybeUndo({ ...ok, addedAt: "yesterday" })).toBeNull();
    expect(parseMaybeUndo({ ...ok, addedAt: 5 })).toBeNull();
    expect(parseMaybeUndo({ ...ok, addedAt: "9999-01-01T00:00:00.000Z" })).toBeNull();
    expect(parseMaybeUndo({ ...ok, addedAt: "1900-01-01T00:00:00.000Z" })).toBeNull();
    expect(parseMaybeUndo({ ...ok, addedAt: undefined })).toBeNull();
  });
});

describe("isMaybeSource", () => {
  it("is the six sources and nothing else", () => {
    for (const s of ["search", "details", "cuts", "suggested", "list", "fits"]) expect(isMaybeSource(s)).toBe(true);
    expect(isMaybeSource("tuning")).toBe(false);
    expect(isMaybeSource(undefined)).toBe(false);
  });
});

describe("readMaybe", () => {
  beforeEach(() => execute.mockReset());

  it("qualifies every correlated column, scopes to the owner and leaves out commanders and held cards", async () => {
    execute.mockResolvedValue({ rows: [{ oracle_id: UUID, source: "cuts", added_at: new Date("2026-12-04T10:00:00Z") }] });
    const rows = await readMaybe("user_1", "deck_1");
    const { sql: text, params } = new PgDialect().sqlToQuery(execute.mock.calls[0][0] as SQL);
    expect(text).toContain("join decks d on d.id = m.deck_id");
    expect(text).toContain("d.user_id = $2");
    expect(text).toContain("m.oracle_id <> d.commander_oracle_id");
    expect(text).toContain("m.oracle_id <> d.partner_oracle_id");
    expect(text).toContain("dc.deck_id = m.deck_id and dc.oracle_id = m.oracle_id");
    expect(params).toEqual(["deck_1", "user_1"]);
    expect(rows).toEqual([{ oracleId: UUID, source: "cuts", addedAt: "2026-12-04T10:00:00.000Z" }]);
  });
});

describe("migration 0291", () => {
  const sqlText = readFileSync(join(process.cwd(), "drizzle/0291_maybeboard.sql"), "utf8");
  const journal = JSON.parse(readFileSync(join(process.cwd(), "drizzle/meta/_journal.json"), "utf8"));

  it("is journaled at idx 291", () => {
    const entry = journal.entries.find((e: { idx: number }) => e.idx === 291);
    expect(entry?.tag).toBe("0291_maybeboard");
  });

  it("creates the table keyed on (deck, card) and the insert trigger that clears the box row", () => {
    expect(sqlText).toContain('CREATE TABLE "deck_maybe_cards"');
    expect(sqlText).toContain('PRIMARY KEY("deck_id","oracle_id")');
    expect(sqlText).toContain("ON DELETE cascade");
    expect(sqlText).toContain("AFTER INSERT ON \"deck_cards\"");
    expect(sqlText).toContain("DELETE FROM deck_maybe_cards");
  });
});

describe("sendOutFor", () => {
  beforeEach(() => {
    transaction.mockReset();
    vi.mocked(removeOneCopyIn).mockReset();
  });

  /** A transaction whose selects answer in order: the deck row's stack, then the box's count. */
  function txAnswering(...answers: unknown[][]) {
    const insert = vi.fn(() => ({ values: () => ({ onConflictDoNothing: async () => undefined }) }));
    const execute = vi.fn(async () => ({ rows: [] }));
    const tx = { execute, select: () => ({ from: () => ({ where: async () => answers.shift() }) }), insert };
    transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
    return tx;
  }

  it("refuses on a full box before the 99 loses the card", async () => {
    const tx = txAnswering([{ quantity: 1 }], [{ n: MAYBE_LIMIT }]);
    await expect(sendOutFor("user_1", UUID, UUID, "list")).resolves.toEqual({ ok: false, message: maybeCopy.error.full });
    expect(removeOneCopyIn).not.toHaveBeenCalled();
    expect(tx.insert).not.toHaveBeenCalled();
  });

  it("takes the deck row's lock before it reads the stack or the box's count", async () => {
    const tx = txAnswering([{ quantity: 1 }], [{ n: MAYBE_LIMIT }]);
    await sendOutFor("user_1", UUID, UUID, "list");
    expect(tx.execute).toHaveBeenCalledTimes(1);
    const q = (tx.execute.mock.calls[0] as unknown[])[0] as SQL;
    expect(new PgDialect().sqlToQuery(q).sql).toMatch(/from "decks" where "decks"\."id" = \$1 for update$/);
  });

  it("moves a card with room on the box, and hands back the promote that undoes it", async () => {
    const tx = txAnswering([{ quantity: 1 }], [{ n: MAYBE_LIMIT - 1 }]);
    vi.mocked(removeOneCopyIn).mockResolvedValue("removed");
    await expect(sendOutFor("user_1", UUID, UUID, "list")).resolves.toMatchObject({ ok: true, undo: { op: "promote", source: "list" } });
    expect(tx.insert).toHaveBeenCalledTimes(1);
  });
});

// Found by tag, not number: the migration takes the next free number when it lands.
describe("the maybe source migration", () => {
  const journal = JSON.parse(readFileSync(join(process.cwd(), "drizzle/meta/_journal.json"), "utf8"));
  const entry = journal.entries.find((e: { tag: string }) => /^\d{4}_maybe_source_list$/.test(e.tag));
  const sqlText = entry ? readFileSync(join(process.cwd(), `drizzle/${entry.tag}.sql`), "utf8") : "";

  it("is journaled once", () => {
    expect(entry).toBeTruthy();
    expect(journal.entries.filter((e: { tag: string }) => e.tag.endsWith("_maybe_source_list"))).toHaveLength(1);
  });

  it("widens the source check to the deck row's ⋮ (list), keeping the other four", () => {
    expect(sqlText).toContain('DROP CONSTRAINT "deck_maybe_cards_source_check"');
    expect(sqlText).toContain("in ('search', 'details', 'cuts', 'suggested', 'list')");
  });
});

describe("migration: maybe_source_fits (Maybeboard addendum-fits)", () => {
  const journal = JSON.parse(readFileSync(join(process.cwd(), "drizzle/meta/_journal.json"), "utf8"));
  const entry = journal.entries.find((e: { tag: string }) => /^\d{4}_maybe_source_fits$/.test(e.tag));
  const sqlText = entry ? readFileSync(join(process.cwd(), `drizzle/${entry.tag}.sql`), "utf8") : "";

  it("is journaled once", () => {
    expect(entry).toBeTruthy();
    expect(journal.entries.filter((e: { tag: string }) => e.tag.endsWith("_maybe_source_fits"))).toHaveLength(1);
  });

  it("widens the source check to Find a deck for it (fits), keeping the other five", () => {
    expect(sqlText).toContain('DROP CONSTRAINT "deck_maybe_cards_source_check"');
    expect(sqlText).toContain("in ('search', 'details', 'cuts', 'suggested', 'list', 'fits')");
  });
});

describe("several cards at once (Refine strategy)", () => {
  const [A, B, C, D] = ["a", "b", "c", "d"].map((x) => x.repeat(8) + UUID.slice(8));
  // What the transaction finds: the catalog's cards, the deck's, then the box's.
  const found = (known: string[], held: string[], boxed: string[], partner: string | null = null) => {
    const reads = [known, held, boxed].map((ids) => ids.map((oracleId) => ({ oracleId })));
    const values = vi.fn((_rows: { oracleId: string }[]) => ({ onConflictDoNothing: async () => undefined }));
    transaction.mockImplementation((fn: (tx: unknown) => unknown) => fn({
      execute: async () => ({ rows: [{ commander_oracle_id: UUID, partner_oracle_id: partner }] }),
      select: () => ({ from: () => ({ where: async () => reads.shift() }) }),
      insert: () => ({ values }),
    }));
    return values;
  };

  it("sends the cards in neither place, and passes over the deck's own, its commanders and one the catalog lacks", async () => {
    const values = found([A, B, C, D, UUID], [B], [C], D);
    expect(await parkManyFor("u1", "deck_1", [A, B, C, D, UUID], "suggested")).toMatchObject({ ok: true, changed: true, deckChanged: false, sent: [A] });
    expect(values.mock.calls[0]![0]).toEqual([{ deckId: "deck_1", oracleId: A, source: "suggested" }]);
  });

  it("writes nothing with none left to send", async () => {
    const values = found([A], [A], []);
    expect(await parkManyFor("u1", "deck_1", [A], "suggested")).toMatchObject({ ok: true, changed: false });
    expect(values).not.toHaveBeenCalled();
  });

  it("refuses them all when they don't all fit", async () => {
    const values = found([A, B], [], Array.from({ length: MAYBE_LIMIT - 1 }, (_, i) => `x${i}`));
    expect(await parkManyFor("u1", "deck_1", [A, B], "suggested")).toEqual({ ok: false, message: maybeCopy.error.full });
    expect(values).not.toHaveBeenCalled();
  });
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const execute = vi.fn();
vi.mock("../../db", () => ({ db: { execute: (q: SQL) => execute(q) } }));
vi.mock("./add-card", () => ({ addCardToDeckFor: vi.fn() }));
vi.mock("./remove-card", () => ({ removeOneCopyIn: vi.fn() }));
vi.mock("./read", () => ({ requireDeck: vi.fn() }));

import { isMaybeSource, parseMaybeUndo, readMaybe } from "./maybe";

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
  it("is the four sources and nothing else", () => {
    for (const s of ["search", "details", "cuts", "suggested"]) expect(isMaybeSource(s)).toBe(true);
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

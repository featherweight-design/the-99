import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

// A fake db: each select answers the next queued rows; `execute` answers the artist count.
const q = vi.hoisted(() => ({ rows: [] as unknown[][], executed: 0 }));
vi.mock("../../db", () => {
  const chain = (): Record<string, unknown> => {
    const self: Record<string, unknown> = {};
    for (const k of ["from", "where", "orderBy"]) self[k] = () => self;
    self.limit = async () => q.rows.shift() ?? [];
    self.then = (ok: (v: unknown) => unknown) => Promise.resolve(q.rows.shift() ?? []).then(ok);
    return self;
  };
  return { db: { select: () => chain(), execute: async () => { q.executed += 1; return { rows: [{ n: 4 }] }; } } };
});

import { artistCardsQuery, decksWithCardWhere, readLoreYours } from "./yours";

const render = (q: SQL | undefined) => new PgDialect().sqlToQuery(q!);
const flat = (s: string) => s.replace(/\s+/g, " ");

describe("the reader's own lore lines", () => {
  it("finds the reader's decks that run the card as commander, partner or in the list (aliased, qualified)", () => {
    const { sql, params } = render(decksWithCardWhere("user_1", "o-1"));
    const q = flat(sql);
    expect(q).toContain(`"decks"."user_id" = $1`);
    expect(q).toContain(`"decks".commander_oracle_id = $2 or "decks".partner_oracle_id = $3`);
    expect(q).toContain(`exists (select 1 from "deck_cards" ldc where ldc.deck_id = "decks".id and ldc.oracle_id = $4)`);
    expect(params).toEqual(["user_1", "o-1", "o-1", "o-1"]);
  });

  it("counts the reader's distinct cards whose known printing shares an artist", () => {
    const { sql, params } = render(artistCardsQuery("user_1", ["a-1"]));
    const q = flat(sql);
    expect(q).toContain(`select count(distinct ci.oracle_id)::int as n from "collection_items" ci join "printings" pr on pr.scryfall_id = ci.scryfall_id`);
    expect(q).toContain(`where ci.user_id = $1 and ci.quantity > 0 and pr.artist_ids && $2::uuid[]`);
    expect(params).toEqual(["user_1", ["a-1"]]);
  });

  it("adds up copies, names the decks, and counts the artist's cards", async () => {
    q.rows = [[{ oracleId: "o-1", artistIds: ["a-1"] }], [{ n: 3 }], [{ name: "Izzet" }]];
    q.executed = 0;
    expect(await readLoreYours("user_1", "p-1")).toEqual({ copies: 3, decks: ["Izzet"], artistCards: 4 });
    expect(q.executed).toBe(1);
  });

  it("counts no artist cards for a printing with no artist ids, and is null for an unknown printing", async () => {
    q.rows = [[{ oracleId: "o-1", artistIds: null }], [{ n: 0 }], []];
    q.executed = 0;
    expect(await readLoreYours("user_1", "p-1")).toEqual({ copies: 0, decks: [], artistCards: 0 });
    expect(q.executed).toBe(0);
    q.rows = [[]];
    expect(await readLoreYours("user_1", "p-2")).toBeNull();
  });
});

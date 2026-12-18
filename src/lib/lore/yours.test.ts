import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../db", () => ({ db: {} }));

import { artistCardsQuery, decksWithCardWhere } from "./yours";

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
});

import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import { foldReleaseFits, releaseColourFitsQuery, type ReleaseFitRow } from "./fits";

const row = (deck: string, name: string, rank: number | null, cents: number | null): ReleaseFitRow => ({
  deck_id: deck, deck_name: `Deck ${deck}`, commander: `Commander ${deck}`, oracle_id: `o-${name}`, name, identity: ["U"],
  image: `i-${name}`, art: null, scryfall_id: `s-${name}`, collector_number: "1", rarity: "rare", edhrec_rank: rank, cents,
});

describe("release-day fits by colour (Set release R3, readiness C11)", () => {
  it("ranks a deck's cards by EDHREC rank, unranked last, then dearer first, then name (Q2 as drawn)", () => {
    const [d] = foldReleaseFits([
      row("a", "Zeta", null, 500), row("a", "Alpha", null, 500), row("a", "Cheap", null, 100),
      row("a", "Ranked 20", 20, null), row("a", "Ranked 3", 3, 50), row("a", "No price", null, null),
    ]);
    expect(d.cards.map((c) => c.name)).toEqual(["Ranked 3", "Ranked 20", "Alpha", "Zeta", "Cheap", "No price"]);
    expect(d).toMatchObject({ deckId: "a", deckName: "Deck a", commander: "Commander a" });
  });

  it("keeps one entry per deck, a deck with no rows absent", () => {
    expect(foldReleaseFits([row("a", "X", 1, 1), row("b", "Y", 1, 1), row("a", "Z", 2, 1)]).map((d) => [d.deckId, d.cards.length])).toEqual([["a", 2], ["b", 1]]);
    expect(foldReleaseFits([])).toEqual([]);
  });

  it("reads only the reader's decks, new cards only (first printed in the release), inside the deck's colours and not already in it", () => {
    const q = new PgDialect().sqlToQuery(releaseColourFitsQuery("user_1", ["nau", "nac"]));
    const s = q.sql.replace(/\s+/g, " ");
    expect(s).toContain("from decks d where d.user_id = $1");
    expect(s).toContain("join new_cards nc on nc.color_identity <@ dci.ci");
    expect(s).toContain("os.released_at < (select min(rs.released_at) from sets rs where rs.code = any(");
    expect(s).toContain("not exists (select 1 from in_deck i where i.deck_id = dci.id and i.oracle_id = nc.oracle_id)");
    expect(q.params).toContainEqual(["nau", "nac"]);
  });

  it("does not count a promo or side-product printing dated before the release as an earlier printing", () => {
    const q = new PgDialect().sqlToQuery(releaseColourFitsQuery("user_1", ["nau", "nac"]));
    expect(q.sql.replace(/\s+/g, " ")).toMatch(/and os\.digital = false and not \(os\.set_type = any\(\$\d+::text\[\]\)\)/);
    expect(q.params).toContainEqual(["promo", "token", "memorabilia", "alchemy", "minigame"]);
  });
});

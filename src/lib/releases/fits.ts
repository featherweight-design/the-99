// Set release, release day (handoff R3, readiness C11): the release's NEW cards that sit inside each of the reader's
// decks' colour identities and are not already in the deck. EDHREC has no lists for a set until about two weeks after its
// street date, so release day reads colours alone; from `edhrecOn` the page reads EDHREC's `newcards` picks instead (R4,
// `lib/feed/new-set-fits.ts`).
//
// A NEW card is one whose first printing is in the release's codes: a reprint in a Commander deck is not new. Ranked by
// EDHREC rank (Scryfall's `edhrec_rank`, `cards.edhrec_rank`; null last), then Mana Pool's cheapest non-foil price (dearer
// first; Q2 as drawn), then name. Basics never count, and a card with no image yet waits, as the new-set row's rule.

import { sql, type SQL } from "drizzle-orm";
import type { db } from "../../db";

type Reader = Pick<typeof db, "execute">;

export type ReleaseFitRow = {
  deck_id: string;
  deck_name: string;
  commander: string;
  oracle_id: string;
  name: string;
  identity: string[] | null;
  image: string | null;
  art: string | null;
  scryfall_id: string;
  collector_number: string;
  rarity: string | null;
  edhrec_rank: number | null;
  cents: number | null;
};

export type ReleaseFitCard = {
  oracleId: string; name: string; identity: string[]; image: string | null; art: string | null;
  scryfallId: string; collectorNumber: string; rarity: string | null;
};

/** One deck's release-day fits: every fitting card, best first; the page draws the first few and counts the rest. */
export type ReleaseDeckFits = { deckId: string; deckName: string; commander: string; cards: ReleaseFitCard[] };

/** Set types whose printings never make a card a reprint: promos and side products can come out ahead of their set. */
export const NOT_FIRST_PRINTING_TYPES = ["promo", "token", "memorabilia", "alchemy", "minigame"] as const;

/**
 * The card on alias `c` is NEW in the release: no printing outside `codes` in a set dated before the release's earliest
 * set. A prerelease, store or bundle promo of a new card can be dated before the release: not a first printing.
 */
export function firstPrintedIn(codes: readonly string[]): SQL {
  return sql`not exists (
          select 1 from printings op join sets os on os.code = op.set_code
          where op.oracle_id = c.oracle_id and not (op.set_code = any(${sql.param([...codes])}::text[]))
            and os.digital = false and not (os.set_type = any(${sql.param([...NOT_FIRST_PRINTING_TYPES])}::text[]))
            and os.released_at < (select min(rs.released_at) from sets rs where rs.code = any(${sql.param([...codes])}::text[])))`;
}

/** A new card that might lead a deck, with what `canLeadADeck` reads; the release's own printing (main before variant). */
export type ReleaseLegendRow = {
  scryfall_id: string; oracle_id: string; name: string; commander_legal: boolean; type_line: string;
  oracle_text: string | null; mana_cost: string | null; layout: string | null;
};

/** The release's new legendary cards (New commanders, R5/C14); `canLeadADeck` makes the final call. */
export function releaseLegendsQuery(codes: readonly string[]) {
  return sql`
    select distinct on (c.oracle_id)
           pr.scryfall_id, c.oracle_id, c.name, c.commander_legal, c.type_line, c.oracle_text, c.mana_cost, c.layout
    from printings pr
    join cards c on c.oracle_id = pr.oracle_id
    where pr.set_code = any(${sql.param([...codes])}::text[])
      and c.type_line like '%Legendary%'
      and ${firstPrintedIn(codes)}
    order by c.oracle_id, pr.is_variant, (pr.set_code <> ${codes[0] ?? ""}), pr.collector_number`;
}

/** The SQL, apart so a test can pin it. `codes` are the release's set codes (lower case). Decks by name. */

export function releaseColourFitsQuery(userId: string, codes: readonly string[]) {
  return sql`
    with my_decks as (
      select d.id, d.name, d.commander_oracle_id, d.partner_oracle_id from decks d where d.user_id = ${userId}
    ),
    deck_ci as (
      select md.id, md.name, c.name as commander,
             array(select distinct x from unnest(c.color_identity || coalesce(p.color_identity, '{}'::text[])) x) as ci
      from my_decks md
      join cards c on c.oracle_id = md.commander_oracle_id
      left join cards p on p.oracle_id = md.partner_oracle_id
    ),
    new_cards as (
      -- The release's own printing per card (its main printing before a variant), for cards first printed in the release.
      select distinct on (c.oracle_id)
             c.oracle_id, c.name, c.color_identity, c.edhrec_rank,
             coalesce(pr.image_uri, c.image_uri) as image, coalesce(pr.art_crop_uri, c.art_crop_uri) as art,
             pr.scryfall_id, pr.collector_number, pr.rarity, pp.price_cents as cents
      from printings pr
      join cards c on c.oracle_id = pr.oracle_id
      left join printing_prices pp on pp.scryfall_id = pr.scryfall_id
      where pr.set_code = any(${sql.param([...codes])}::text[])
        and c.type_line not like 'Basic %'
        and coalesce(pr.image_uri, c.image_uri) is not null
        and ${firstPrintedIn(codes)}
      order by c.oracle_id, pr.is_variant, (pr.set_code <> ${codes[0] ?? ""}), pr.collector_number
    ),
    in_deck as (
      select dc.deck_id, dc.oracle_id from deck_cards dc join my_decks md on md.id = dc.deck_id
      union select md.id, md.commander_oracle_id from my_decks md
      union select md.id, md.partner_oracle_id from my_decks md where md.partner_oracle_id is not null
    )
    select dci.id as deck_id, dci.name as deck_name, dci.commander, nc.oracle_id, nc.name, nc.color_identity as identity,
           nc.image, nc.art, nc.scryfall_id, nc.collector_number, nc.rarity, nc.edhrec_rank, nc.cents
    from deck_ci dci
    join new_cards nc on nc.color_identity <@ dci.ci
    where not exists (select 1 from in_deck i where i.deck_id = dci.id and i.oracle_id = nc.oracle_id)
    order by dci.name, dci.id`;
}

/** Each deck's fits, decks by name (the query's order), a deck with none left out. */
export async function loadReleaseColourFits(userId: string, codes: readonly string[], q: Reader): Promise<ReleaseDeckFits[]> {
  if (codes.length === 0) return [];
  const result = await q.execute(releaseColourFitsQuery(userId, codes));
  return foldReleaseFits((result as unknown as { rows: ReleaseFitRow[] }).rows);
}

/** Rows into one entry per deck: cards by EDHREC rank (null last), then price (dearer first, null last), then name. Pure. */
export function foldReleaseFits(rows: readonly ReleaseFitRow[]): ReleaseDeckFits[] {
  const decks = new Map<string, { deck: Omit<ReleaseDeckFits, "cards">; cards: { card: ReleaseFitCard; rank: number | null; cents: number | null }[] }>();
  for (const r of rows) {
    let d = decks.get(r.deck_id);
    if (!d) {
      d = { deck: { deckId: r.deck_id, deckName: r.deck_name, commander: r.commander }, cards: [] };
      decks.set(r.deck_id, d);
    }
    d.cards.push({
      card: { oracleId: r.oracle_id, name: r.name, identity: r.identity ?? [], image: r.image, art: r.art, scryfallId: r.scryfall_id, collectorNumber: r.collector_number, rarity: r.rarity },
      rank: r.edhrec_rank === null ? null : Number(r.edhrec_rank),
      cents: r.cents === null ? null : Number(r.cents),
    });
  }
  const byRank = (a: number | null, b: number | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a - b);
  const byPrice = (a: number | null, b: number | null) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : b - a);
  return [...decks.values()].map(({ deck, cards }) => ({
    ...deck,
    cards: cards.sort((a, b) => byRank(a.rank, b.rank) || byPrice(a.cents, b.cents) || a.card.name.localeCompare(b.card.name)).map((c) => c.card),
  }));
}

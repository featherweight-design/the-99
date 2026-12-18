// New cards for your decks on Home (handoff `design_handoff_the99_new_cards_decks`, H1/H2, F1): for each new set in
// What's new, the set's cards that suit the reader's decks, by the EDHREC `newcards` list.
//
// A card suits a deck when it is on the deck's commander's EDHREC page's `newcards` list (either commander's, for a
// pair), inside the deck's colour identity, and not already in the deck (nor its commander). The set page's Deck ▾
// (`lib/sets/deck-fits.ts`) reads every list on the page; a new set's row reads only `newcards`, in its order, so what
// Home fans first is what EDHREC ranks first.
//
// Cached data only (READINESS clarification 1): `edhrec_cache` rows, never a live fetch. Until EDHREC lists the set on a
// commander's page (cached pages refresh about 14 days after a release), that deck has no fits and the row is the
// shipped one. Read only when What's new holds a new-set item, in one statement for every such set.

import { sql } from "drizzle-orm";
import type { db } from "../../db";
import type { FeedCard } from "./home";

type Reader = Pick<typeof db, "execute">;

/** One new set's fits: its cards, best EDHREC rank first, and the decks they suit, most cards first. */
export type NewSetFits = { cards: FeedCard[]; decks: string[] };

export type NewSetFitRow = {
  set_code: string;
  deck_id: string;
  deck_name: string;
  oracle_id: string;
  rank: number;
  name: string;
  identity: string[] | null;
  image: string | null;
  art: string | null;
  layout: string | null;
};

/** Each set's fits, by set code (lowercase, as `sets.code`). A set no deck fits is absent. */
export async function loadNewSetFits(userId: string, codes: readonly string[], q: Reader): Promise<Map<string, NewSetFits>> {
  if (codes.length === 0) return new Map();
  const result = await q.execute(newSetFitsQuery(userId, codes));
  return foldNewSetFits((result as unknown as { rows: NewSetFitRow[] }).rows);
}

/** One row per set, deck and card EDHREC's `newcards` list names for the deck's commander, with its rank on that list. */
export function newSetFitsQuery(userId: string, codes: readonly string[]) {
  return sql`
    with my_decks as (
      select d.id, d.name, d.commander_oracle_id, d.partner_oracle_id
      from decks d
      where d.user_id = ${userId}
    ),
    deck_ci as (
      select md.id,
             array(select distinct x from unnest(c.color_identity || coalesce(p.color_identity, '{}'::text[])) x) as ci
      from my_decks md
      join cards c on c.oracle_id = md.commander_oracle_id
      left join cards p on p.oracle_id = md.partner_oracle_id
    ),
    set_cards as (
      -- One printing per card and set: the set's own art, its main printing before a variant.
      select distinct on (pr.set_code, c.oracle_id)
             pr.set_code, c.oracle_id, c.name, lower(c.name) as full_name, lower(split_part(c.name, ' // ', 1)) as front_name,
             c.color_identity, coalesce(pr.image_uri, c.image_uri) as image, coalesce(pr.art_crop_uri, c.art_crop_uri) as art,
             c.layout
      from printings pr
      join cards c on c.oracle_id = pr.oracle_id
      where pr.set_code = any(${sql.param([...codes])}::text[])
        -- Basics (snow ones too) say nothing about a deck (the set page's rule).
        and c.type_line not like 'Basic %'
        -- Drawn as the row's picture and fan, so a card with no image yet waits, as the set's showcase card does.
        and coalesce(pr.image_uri, c.image_uri) is not null
      order by pr.set_code, c.oracle_id, pr.is_variant, pr.collector_number
    ),
    page_names as (
      select md.id as deck_id, lower(v.view ->> 'name') as name, v.ord as rank
      from my_decks md
      join edhrec_cache e on e.commander_oracle_id = md.commander_oracle_id or e.commander_oracle_id = md.partner_oracle_id
      cross join lateral jsonb_array_elements(coalesce(e.payload -> 'container' -> 'json_dict' -> 'cardlists', '[]'::jsonb)) l(list)
      cross join lateral jsonb_array_elements(coalesce(l.list -> 'cardviews', '[]'::jsonb)) with ordinality v(view, ord)
      where l.list ->> 'tag' = 'newcards'
    ),
    in_deck as (
      select dc.deck_id, dc.oracle_id
      from deck_cards dc
      join my_decks md on md.id = dc.deck_id
      union
      select md.id, md.commander_oracle_id from my_decks md
      union
      select md.id, md.partner_oracle_id from my_decks md where md.partner_oracle_id is not null
    ),
    fits as (
      select pn.deck_id, sc.set_code, sc.oracle_id, min(pn.rank) as rank
      from page_names pn
      join set_cards sc on sc.full_name = pn.name or sc.front_name = pn.name
      join deck_ci dci on dci.id = pn.deck_id
      where sc.color_identity <@ dci.ci
        and not exists (select 1 from in_deck i where i.deck_id = pn.deck_id and i.oracle_id = sc.oracle_id)
      group by pn.deck_id, sc.set_code, sc.oracle_id
    )
    select f.set_code, f.deck_id, md.name as deck_name, f.oracle_id, f.rank::int as rank,
           sc.name, sc.color_identity as identity, sc.image, sc.art, sc.layout
    from fits f
    join my_decks md on md.id = f.deck_id
    join set_cards sc on sc.set_code = f.set_code and sc.oracle_id = f.oracle_id
  `;
}

/**
 * Rows (one per set, deck and card) into one entry per set. Cards once each, by their best rank on any deck's list, then
 * name; decks by how many of the set's cards suit them, then name. Pure, so the order is pinned without a database.
 */
export function foldNewSetFits(rows: readonly NewSetFitRow[]): Map<string, NewSetFits> {
  const bySet = new Map<string, { cards: Map<string, { card: FeedCard; rank: number }>; decks: Map<string, { name: string; n: number }> }>();
  for (const r of rows) {
    let set = bySet.get(r.set_code);
    if (!set) {
      set = { cards: new Map(), decks: new Map() };
      bySet.set(r.set_code, set);
    }
    const rank = Number(r.rank);
    const seen = set.cards.get(r.oracle_id);
    if (!seen) {
      set.cards.set(r.oracle_id, {
        card: { oracleId: r.oracle_id, name: r.name, image: r.image, art: r.art, colorIdentity: r.identity ?? null, ...(r.layout ? { layout: r.layout } : {}) },
        rank,
      });
    } else if (rank < seen.rank) seen.rank = rank;
    const deck = set.decks.get(r.deck_id);
    if (deck) deck.n += 1;
    else set.decks.set(r.deck_id, { name: r.deck_name, n: 1 });
  }
  const out = new Map<string, NewSetFits>();
  for (const [code, set] of bySet) {
    out.set(code, {
      cards: [...set.cards.values()].sort((a, b) => a.rank - b.rank || a.card.name.localeCompare(b.card.name)).map((c) => c.card),
      decks: [...set.decks.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((d) => d.name),
    });
  }
  return out;
}

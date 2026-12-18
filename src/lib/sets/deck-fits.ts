// Which of a set's cards suit each of the reader's decks (handoff `design_handoff_the99_new_cards_decks`, F1/F2, S1-S5).
//
// A card of the set FITS a deck when it is on the deck's commander's EDHREC page (either commander's, for a pair), inside
// the deck's colour identity, and not already in the deck. A card of the set the deck already plays is IN it. Both come
// from cached data only: `edhrec_cache` pages, never a live EDHREC fetch per deck (READINESS clarification 1), so a deck
// whose commander has no cached page has no fits and reads only what it already plays.
//
// Cards are matched by oracle, so a reprint the deck already plays is IN it whichever printing it holds.
//
// One statement for every deck the reader owns: the pages' names are expanded and matched in SQL, so what comes back is
// one row per deck and matched card (plus one bare row per deck), never the payloads.

import { sql } from "drizzle-orm";
import { db } from "../../db";

/** One of the reader's decks, against one set. `fits` and `inDeck` are oracle ids of the set's cards, disjoint. */
export type SetDeckFit = {
  id: string;
  name: string;
  fits: string[];
  inDeck: string[];
};

type Reader = Pick<typeof db, "execute">;

type Row = { deck_id: string; deck_name: string; oracle_id: string | null; in_deck: boolean | null };

/**
 * Every deck of the reader's, by name, with the set's cards that fit it and the set's cards it plays. A deck with
 * neither still comes back (with two empty lists): Deck ▾ lists every deck, a deck with nothing here dimmed.
 */
export async function loadSetDeckFits(userId: string, setCode: string, q: Reader = db): Promise<SetDeckFit[]> {
  const result = await q.execute(sql`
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
      select distinct c.oracle_id, lower(c.name) as full_name, lower(split_part(c.name, ' // ', 1)) as front_name,
             c.color_identity
      from printings pr
      join cards c on c.oracle_id = pr.oracle_id
      where pr.set_code = ${setCode.toLowerCase()}
        -- Basics are on every page and in every deck; they say nothing about a deck (topCardCut's rule).
        and c.type_line not like 'Basic %'
    ),
    page_names as (
      select distinct md.id as deck_id, lower(n #>> '{}') as name
      from my_decks md
      join edhrec_cache e on e.commander_oracle_id = md.commander_oracle_id or e.commander_oracle_id = md.partner_oracle_id
      cross join lateral jsonb_path_query(e.payload, '$.container.json_dict.cardlists[*].cardviews[*].name') n
    ),
    in_deck as (
      select dc.deck_id, sc.oracle_id
      from deck_cards dc
      join my_decks md on md.id = dc.deck_id
      join set_cards sc on sc.oracle_id = dc.oracle_id
      union
      select md.id, sc.oracle_id
      from my_decks md
      join set_cards sc on sc.oracle_id = md.commander_oracle_id or sc.oracle_id = md.partner_oracle_id
    ),
    fits as (
      select distinct pn.deck_id, sc.oracle_id
      from page_names pn
      join set_cards sc on sc.full_name = pn.name or sc.front_name = pn.name
      join deck_ci dci on dci.id = pn.deck_id
      where sc.color_identity <@ dci.ci
        and not exists (select 1 from in_deck i where i.deck_id = pn.deck_id and i.oracle_id = sc.oracle_id)
    ),
    marks as (
      select deck_id, oracle_id, true as in_deck from in_deck
      union all
      select deck_id, oracle_id, false from fits
    )
    select md.id as deck_id, md.name as deck_name, m.oracle_id, m.in_deck
    from my_decks md
    left join marks m on m.deck_id = md.id
    order by md.name, md.id
  `);
  return foldFits((result as unknown as { rows: Row[] }).rows);
}

/** Rows (one per deck and card, or one bare row for a deck with neither) into one entry per deck, in the rows' order. */
export function foldFits(rows: readonly Row[]): SetDeckFit[] {
  const byId = new Map<string, SetDeckFit>();
  for (const r of rows) {
    let deck = byId.get(r.deck_id);
    if (!deck) {
      deck = { id: r.deck_id, name: r.deck_name, fits: [], inDeck: [] };
      byId.set(r.deck_id, deck);
    }
    if (r.oracle_id === null) continue;
    (r.in_deck ? deck.inDeck : deck.fits).push(r.oracle_id);
  }
  return [...byId.values()];
}

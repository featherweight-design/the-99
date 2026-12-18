// Consider's New in {set} shelf (handoff `design_handoff_the99_new_cards_decks`, C1; READINESS clarifications 3, 4, 6).
//
// For 30 days after a set comes out, the set's cards that EDHREC's `newcards` list names for this deck's commander
// (either commander's single page, for a pair), inside the deck's colours and not already in it, in that list's order,
// owned or not. New cards rank low on a commander page, so the shipped shelves' caps drop them: this is its own pass, and
// the deck page's loader takes its cards out of every other shelf (a card sits on one shelf).
//
// Cached data only: `edhrec_cache` rows, never a live fetch. With two sets in the window, the newest set with fits for
// the deck; a deck no set fits has no shelf. Until EDHREC lists the set (cached pages refresh about 14 days after a
// release) the shelf is simply absent.

import { sql } from "drizzle-orm";
import { db } from "../../db";
import { RELEASE_SET_TYPES } from "../catalog/index-due";
import { NEW_IN_WINDOW_DAYS } from "./new-in-days";

type Reader = Pick<typeof db, "execute">;

/** The set a deck's New in shelf is for: its name, and the last day (UTC, `YYYY-MM-DD`) the shelf is drawn. */
export type NewInSet = { code: string; name: string; lastDay: string };

/** The shelf's cards in EDHREC's `newcards` order, and its set. Null when no set in the window fits the deck. */
export type NewInRead = { set: NewInSet; oracleIds: string[] } | null;

type Row = { code: string; set_name: string; released: string; last_day: string; oracle_id: string; rank: number };

/**
 * The deck's New in read, as of `today` (UTC `YYYY-MM-DD`). `commanderIds` are the deck's commander and partner;
 * `inDeck` its cards. The window is the feed's new-set rule (an arrival, not the baseline; a release type; not digital;
 * out by today) plus 30 days from release.
 */
export async function loadNewIn(
  commanderIds: readonly string[], inDeck: ReadonlySet<string>, today: string, q: Reader = db,
): Promise<NewInRead> {
  if (commanderIds.length === 0) return null;
  const result = await q.execute(sql`
    -- Day counts are cast: an untyped bind parameter beside a date resolves no operator (early-list-read's rule).
    with window_sets as (
      select s.code, s.name, s.released_at, s.set_type,
             (s.released_at + ${NEW_IN_WINDOW_DAYS - 1}::int)::text as last_day
      from sets s
      join catalog_first_seen sf on sf.kind = 'set' and sf.key = s.code
      where sf.baseline = false and s.digital = false
        and s.set_type = any(${sql.param([...RELEASE_SET_TYPES])}::text[])
        and s.released_at <= ${today}::date
        and s.released_at > ${today}::date - ${NEW_IN_WINDOW_DAYS}::int
    ),
    ci as (
      -- A pair's identity is the union of both commanders'.
      select array(
        select distinct x from cards c, unnest(c.color_identity) x
        where c.oracle_id = any(${sql.param([...commanderIds])}::uuid[])
      ) as ci
    ),
    page_names as (
      select lower(v.view ->> 'name') as name, min(v.ord) as rank
      from edhrec_cache e
      cross join lateral jsonb_array_elements(coalesce(e.payload -> 'container' -> 'json_dict' -> 'cardlists', '[]'::jsonb)) l(list)
      cross join lateral jsonb_array_elements(coalesce(l.list -> 'cardviews', '[]'::jsonb)) with ordinality v(view, ord)
      where e.commander_oracle_id = any(${sql.param([...commanderIds])}::uuid[]) and l.list ->> 'tag' = 'newcards'
      group by 1
    )
    select ws.code, ws.name as set_name, ws.released_at::text as released, ws.last_day, c.oracle_id, min(pn.rank)::int as rank
    from window_sets ws
    join printings pr on pr.set_code = ws.code
    join cards c on c.oracle_id = pr.oracle_id
    join page_names pn on pn.name = lower(c.name) or pn.name = lower(split_part(c.name, ' // ', 1))
    cross join ci
    where c.commander_legal
      and c.type_line not like 'Basic %'
      and c.color_identity <@ ci.ci
    group by ws.code, ws.name, ws.last_day, ws.released_at, ws.set_type, c.oracle_id
    -- Newest release first; on one day (a set and its Commander decks), the main expansion first: it names the shelf.
    order by ws.released_at desc, (ws.set_type = 'expansion') desc, ws.code
  `);
  return pickNewIn((result as unknown as { rows: Row[] }).rows, commanderIds, inDeck);
}

/**
 * The newest release (the rows' order) with a card the deck does not already hold, and its cards by EDHREC rank, then
 * id. Sets out on one day (a main set and its Commander decks) are one release: one shelf, named for the first row's set
 * (the main expansion). Pure: the deck's own cards and commanders are left out here rather than in SQL, so the read
 * stays one statement.
 */
export function pickNewIn(rows: readonly Row[], commanderIds: readonly string[], inDeck: ReadonlySet<string>): NewInRead {
  const skip = new Set([...commanderIds, ...inDeck]);
  const byDay = new Map<string, { set: NewInSet; cards: Map<string, number> }>();
  for (const r of rows) {
    // The day's name is its first row's, held or not: the expansion names the shelf even when the deck holds its cards.
    let d = byDay.get(r.released);
    if (!d) {
      d = { set: { code: r.code, name: r.set_name, lastDay: r.last_day }, cards: new Map() };
      byDay.set(r.released, d);
    }
    if (skip.has(r.oracle_id)) continue;
    const rank = Number(r.rank);
    const seen = d.cards.get(r.oracle_id);
    if (seen === undefined || rank < seen) d.cards.set(r.oracle_id, rank);
  }
  // Map order is the rows' order: newest release first, the first with a card for the deck.
  const day = [...byDay.values()].find((d) => d.cards.size > 0);
  if (!day) return null;
  return { set: day.set, oracleIds: [...day.cards].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([id]) => id) };
}

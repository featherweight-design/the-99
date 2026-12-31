import { sql, type SQL } from "drizzle-orm";

import { db } from "../../db";
import type { Range } from "./range";

/**
 * WHICH CARDS ARE NEW (handoff C1), before asking which are free.
 *
 * Two sources, because neither is whole. `collection_items.added_at` says when a HOLDING arrived and keeps its date when a
 * later save raises its count, so a second copy of a card you already hold never looks new by it. The ledger
 * (`collection_history`) records that rise, but only for 90 days. So a card is new when either says so.
 *
 * Left out: basics, cards not legal in Commander, the file that filled an empty collection (`added_exact` false, and that
 * file's own ledger entry), a revert, an entry since reverted, and any card a deck of the reader's lists or is led by. A deck's
 * DRAFT counts: a sleeved deck claims its version, so a card added to its draft a minute ago still reads as free.
 *
 * A rise is counted per card across its printings, so correcting a set or a finish (two rows, one down and one up) brings
 * nothing new.
 */
export type NewArrival = { id: string; /** Epoch millis of the newest arrival. */ at: number };

const DAY_MS = 86_400_000;
/** How long after an upload's entry its holdings may be stamped, and the span one save covers when only `added_at` is left. */
const ONE_SAVE = sql`interval '5 minutes'`;

export function newArrivalsQuery(userId: string, range: Range, now: Date): SQL {
  const days = range === "last" ? 90 : Number(range);
  // ISO text cast to `timestamp`: the zone is dropped and the UTC digits kept, which is how both columns are written.
  const since = sql`${new Date(now.getTime() - days * DAY_MS).toISOString()}::timestamp`;
  return sql`
    with raised as (
      select h.seq, h.created_at as at, r.oracle_id
      from collection_history h
      cross join lateral (
        select (e ->> 'oracleId')::uuid as oracle_id
        from jsonb_array_elements(h.rows) e
        group by 1
        having sum(coalesce((e -> 'after' ->> 'quantity')::int, 0) - coalesce((e -> 'before' ->> 'quantity')::int, 0)) > 0
      ) r
      where h.user_id = ${userId}
        and h.created_at >= ${since}
        and h.rows is not null
        and h.kind <> 'revert'
        and h.reverted_by is null
        and not exists (
          select 1 from collection_items first_file
          where first_file.user_id = h.user_id and not first_file.added_exact
            and first_file.added_at between h.created_at - ${ONE_SAVE} and h.created_at + ${ONE_SAVE}
        )
    ),
    held as (
      select ci.oracle_id, ci.added_at as at
      from collection_items ci
      where ci.user_id = ${userId} and ci.added_exact and ci.added_at is not null
        ${range === "last" ? sql`` : sql`and ci.added_at >= ${since}`}
    ),
    arrived as (
      ${range === "last"
        // The newest save that brought something. Only a reader whose ledger has been pruned falls back to the holdings' dates.
        ? sql`select oracle_id, at from raised where seq = (select max(seq) from raised)
              union all
              select oracle_id, at from held
              where not exists (select 1 from raised) and at >= (select max(at) from held) - ${ONE_SAVE}`
        : sql`select oracle_id, at from raised union all select oracle_id, at from held`}
    )
    select a.oracle_id as id, (extract(epoch from max(a.at)) * 1000)::bigint as at
    from arrived a
    join cards c on c.oracle_id = a.oracle_id
    where c.commander_legal
      and c.type_line !~ '\\mBasic\\M'
      and exists (select 1 from collection_items own where own.user_id = ${userId} and own.oracle_id = a.oracle_id and own.quantity > 0)
      and not exists (
        select 1 from decks d
        where d.user_id = ${userId}
          and (d.commander_oracle_id = a.oracle_id or d.partner_oracle_id = a.oracle_id)
      )
      and not exists (
        select 1 from deck_cards dc join decks d on d.id = dc.deck_id
        where d.user_id = ${userId} and dc.oracle_id = a.oracle_id
      )
    group by a.oracle_id
  `;
}

export async function loadNewArrivals(userId: string, range: Range, now: Date = new Date()): Promise<NewArrival[]> {
  const { rows } = await db.execute<{ id: string; at: string | number }>(newArrivalsQuery(userId, range, now));
  return rows.map((r) => ({ id: r.id, at: Number(r.at) }));
}

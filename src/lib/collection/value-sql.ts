import { sql, type SQL } from "drizzle-orm";
import { cards, collectionItems, priceHistory, printings } from "../../db/schema";
import type { Store } from "../stores/rows";

/**
 * The collection value's SQL (see `value.ts` for the rule), apart from the writer and its table, so a cached page that
 * reads today's figure (`value-live.ts`, the Stats collection card) reaches only `collection_items` and the catalog's
 * price history, never `collection_value_days`.
 */

export type ValueRow = {
  user_id: string;
  value_cents: number;
  price_move_cents: number;
  priced_copies: number;
  copies: number;
};

/**
 * Every held copy (basic lands out) with the printing it resolves to, or a null `sid` when it names none or two.
 * `userId` narrows it to one account; without it, every account. Exported for its `.toSQL()` test.
 */
export function holdingsQuery(userId?: string): SQL {
  // A collector number with no set code names nothing (`priceFor` refuses it), so the number narrows only with a set.
  const one = userId === undefined ? sql`` : sql`and ci.user_id = ${userId}`;
  return sql`select ci.user_id, ci.oracle_id, ci.finish, ci.quantity,
      coalesce(px.scryfall_id, case when r.n = 1 then r.sid end) as sid
    from ${collectionItems} ci
    join ${cards} c on c.oracle_id = ci.oracle_id
    left join ${printings} px on px.scryfall_id = ci.scryfall_id
    left join lateral (
      select min(p.scryfall_id::text)::uuid as sid, count(*)::int as n
      from ${printings} p
      where px.scryfall_id is null
        and p.oracle_id = ci.oracle_id
        and (ci.set_code = '' or p.set_code = ci.set_code)
        and (ci.collector_number = '' or (ci.set_code <> '' and p.collector_number = ci.collector_number))
    ) r on true
    where ci.quantity > 0 and coalesce(c.type_line, '') !~ '\\mBasic\\M' ${one}`;
}

/**
 * Each account's value on `day` in `store`, and its price-only move since `prevDay` (the store's previous recorded
 * day): Σ copies × (price on day − price on prevDay), a missing figure counting 0, over the copies held NOW. With
 * `prevDay` null (the store's first day) the move is 0. So between two recorded days, value change = price move +
 * (the rest, which is cards added or removed). `who` is one account's id, or the query listing every account to write
 * (`valuesQuery`): each gets a row, 0 for one holding nothing priced. Exported for its `.toSQL()` test.
 */
export function valuesQueryFor(store: Store, day: string, prevDay: string | null, who: string | SQL): SQL {
  const userId = typeof who === "string" ? who : undefined;
  // The newest history row for the printing on or before `d`, under the alias `a` (inner alias `a` + "h").
  const at = (d: string, a: "cur" | "prv") => {
    const t = sql.raw(a), r = sql.raw(`${a}h`);
    return sql`left join lateral (
      select ${r}.price_cents as c0, ${r}.price_cents_foil as c1, ${r}.price_cents_etched as c2
      from ${priceHistory} ${r}
      where ${r}.scryfall_id = s.sid and ${r}.store = ${store} and ${r}.day <= ${d}::date
      order by ${r}.day desc
      limit 1
    ) ${t} on true`;
  };
  const prev = prevDay === null
    ? sql`select s.sid, null::int as p0, null::int as p1, null::int as p2, cur.c0, cur.c1, cur.c2 from s ${at(day, "cur")}`
    : sql`select s.sid, prv.c0 as p0, prv.c1 as p1, prv.c2 as p2, cur.c0, cur.c1, cur.c2
        from s ${at(day, "cur")} ${at(prevDay, "prv")}`;
  const move = prevDay === null ? sql`0` : sql`coalesce(v.now_c, 0) - coalesce(v.prev_c, 0)`;
  const accounts = typeof who === "string" ? sql`select ${who}::text as user_id` : who;
  return sql`with h as (${holdingsQuery(userId)}),
    u as (${accounts}),
    s as (select distinct h.sid from h where h.sid is not null),
    p as (${prev}),
    v as (
      select h.user_id, h.quantity,
        case h.finish when 'foil' then p.c1 when 'etched' then p.c2 else p.c0 end as now_c,
        case h.finish when 'foil' then p.p1 when 'etched' then p.p2 else p.p0 end as prev_c
      from h left join p on p.sid = h.sid
    )
    select u.user_id,
      coalesce(sum(v.quantity::bigint * v.now_c), 0)::bigint as value_cents,
      coalesce(sum(v.quantity::bigint * (${move})), 0)::bigint as price_move_cents,
      coalesce(sum(v.quantity) filter (where v.now_c is not null), 0)::int as priced_copies,
      coalesce(sum(v.quantity), 0)::int as copies
    from u left join v on v.user_id = u.user_id
    group by u.user_id`;
}


/**
 * One account's value today card by card (oracle id): its copies at their own printings and finishes on `day`, the
 * copies priced, and all its copies. The Stats collection card sums it for its figure, and prices a deck's share of a
 * card at that card's own average, so the share never exceeds the whole. Exported for its `.toSQL()` test.
 */
export function oracleValuesQuery(store: Store, day: string, userId: string): SQL {
  return sql`with h as (${holdingsQuery(userId)}),
    s as (select distinct h.sid from h where h.sid is not null),
    p as (
      select s.sid, cur.price_cents as c0, cur.price_cents_foil as c1, cur.price_cents_etched as c2
      from s
      left join lateral (
        select curh.price_cents, curh.price_cents_foil, curh.price_cents_etched
        from ${priceHistory} curh
        where curh.scryfall_id = s.sid and curh.store = ${store} and curh.day <= ${day}::date
        order by curh.day desc
        limit 1
      ) cur on true
    ),
    v as (
      select h.oracle_id, h.quantity,
        case h.finish when 'foil' then p.c1 when 'etched' then p.c2 else p.c0 end as now_c
      from h left join p on p.sid = h.sid
    )
    select v.oracle_id::text as oracle_id,
      coalesce(sum(v.quantity::bigint * v.now_c), 0)::bigint as value_cents,
      coalesce(sum(v.quantity) filter (where v.now_c is not null), 0)::int as priced_copies,
      sum(v.quantity)::int as copies
    from v
    group by v.oracle_id`;
}

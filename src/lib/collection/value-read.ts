import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { cards, collectionHistory, collectionValueDays, priceHistory, printingPrices, printingStorePrices, printings } from "../../db/schema";
import type { Store } from "../stores/rows";
import { holdingsQuery, valuesQueryFor, type ValueRow } from "./value-sql";

/**
 * The reader's collection value over time (design handoff `design_handoff_the99_collection_value`, V3–V11): the
 * recorded days from `collection_value_days`, with the newest day replaced by the same figure computed live, so a
 * card added this morning shows in today's figure. Server-side by its imports. Every read here is the reader's own.
 */

export type ValueRange = "30" | "90" | "365" | "all";
export type ValuePoint = { day: string; cents: number };
export type ValueDay = ValuePoint & { moveCents: number; pricedCopies: number; copies: number };
export type ValueMark = { day: string; kind: "added" | "removed" };
export type ValueMover = { id: string; name: string; set: string; finish: "nonfoil" | "foil" | "etched"; copies: number; fromCents: number; toCents: number };
export type ValueRangeRead = {
  from: string;
  to: string;
  changeCents: number;
  /** The change as a share of the start figure, or null when the start was 0. */
  pct: number | null;
  /** The change split: price moves on the copies held, and the rest (cards added or removed). They sum to the change. */
  split: { prices: number; cards: number };
};

const RANGE_DAYS: Record<Exclude<ValueRange, "all">, number> = { "30": 30, "90": 90, "365": 365 };

/** ISO day arithmetic in UTC, which is how the history's days are kept. */
function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * The recorded days with the live figure for `live.day` in place of a recorded one, or after the last. A live day
 * OLDER than the newest recorded one (a store whose feed went back) is dropped: the recorded line stands.
 */
export function mergeLive(days: readonly ValueDay[], live: ValueDay | null): ValueDay[] {
  if (live === null) return [...days];
  const last = days.at(-1);
  if (last === undefined || last.day < live.day) return [...days, live];
  if (last.day === live.day) return [...days.slice(0, -1), live];
  return [...days];
}

/**
 * One range's read, from the series alone: its start is the newest day on or before `to − N days` (`all`: the first
 * day), and the split's price part is the sum of the price moves recorded on each day after the start. A range the
 * series does not reach back to is null, so it is never offered with a start that is not its own.
 */
export function rangeRead(series: readonly ValueDay[], range: ValueRange): ValueRangeRead | null {
  const end = series.at(-1);
  if (end === undefined || series.length < 2) return null;
  let start: number;
  if (range === "all") start = 0;
  else {
    const cut = addDays(end.day, -RANGE_DAYS[range]);
    start = series.findLastIndex((p) => p.day <= cut);
    if (start < 0) return null;
  }
  const from = series[start];
  if (from === end) return null;
  const changeCents = end.cents - from.cents;
  const prices = series.slice(start + 1).reduce((sum, p) => sum + p.moveCents, 0);
  return {
    from: from.day,
    to: end.day,
    changeCents,
    pct: from.cents === 0 ? null : changeCents / from.cents,
    split: { prices, cards: changeCents - prices },
  };
}

/** The reader's recorded days in the store, oldest first. Exported for its `.toSQL()` test. */
export function valueDaysQuery(userId: string, store: Store): SQL {
  return sql`select d.day::text as day, d.value_cents, d.price_move_cents, d.priced_copies, d.copies
    from ${collectionValueDays} d
    where d.user_id = ${userId} and d.store = ${store}
    order by d.day`;
}

/**
 * The day the live figure is for, and the newest value day before it. The live day is the later of the store's newest
 * history day and its newest value day: a run that moved no price writes no history row but still writes its value
 * day, and the live figure must replace that day, not fall behind it. Exported for its `.toSQL()` test.
 */
export function liveDaysQuery(store: Store): SQL {
  return sql`select l.day::text as live_day,
      (select max(d.day)::text from ${collectionValueDays} d where d.store = ${store} and d.day < l.day) as prev_day
    from (select greatest(
      (select max(h.day) from ${priceHistory} h where h.store = ${store}),
      (select max(vd.day) from ${collectionValueDays} vd where vd.store = ${store})
    ) as day) l`;
}

/**
 * The days the reader's collection grew or shrank on or after `from`, both read in their time zone (`markKind` names
 * each). Exported for its `.toSQL()` test.
 */
export function marksQuery(userId: string, from: string, zone: string): SQL {
  return sql`select (ch.created_at at time zone 'UTC' at time zone ${zone})::date::text as day,
      sum(ch.raised)::int as raised, sum(ch.lowered)::int as lowered
    from ${collectionHistory} ch
    where ch.user_id = ${userId} and (ch.created_at at time zone 'UTC' at time zone ${zone})::date >= ${from}::date
    group by 1
    having sum(ch.raised) <> 0 or sum(ch.lowered) <> 0
    order by 1`;
}

/**
 * The reader's holdings whose value moved most on price between two days, held now: copies × (price on `to` − price
 * on `from`), both figures present, more than a dollar across the copies (`movers.none` says so), largest first. Exported for its `.toSQL()` test.
 */
export function moversQuery(userId: string, store: Store, from: string, to: string, limit = 5): SQL {
  const at = (d: string, a: "a" | "b") => {
    const t = sql.raw(a), r = sql.raw(`${a}h`);
    return sql`left join lateral (
      select case g.finish when 'foil' then ${r}.price_cents_foil when 'etched' then ${r}.price_cents_etched
        else ${r}.price_cents end as cents
      from ${priceHistory} ${r}
      where ${r}.scryfall_id = g.sid and ${r}.store = ${store} and ${r}.day <= ${d}::date
      order by ${r}.day desc
      limit 1
    ) ${t} on true`;
  };
  return sql`with h as (${holdingsQuery(userId)}),
    g as (select h.sid, h.finish, sum(h.quantity)::int as copies from h where h.sid is not null group by h.sid, h.finish)
    select g.sid::text as id, c.name, upper(p.set_code) as set, g.finish, g.copies, a.cents as from_cents, b.cents as to_cents
    from g
    join ${printings} p on p.scryfall_id = g.sid
    join ${cards} c on c.oracle_id = p.oracle_id
    ${at(from, "a")}
    ${at(to, "b")}
    where a.cents is not null and b.cents is not null and abs(g.copies::bigint * (b.cents - a.cents)) > 100
    order by abs(g.copies::bigint * (b.cents - a.cents)) desc, c.name
    limit ${limit}`;
}

function toDay(r: { day: string } & Omit<ValueRow, "user_id">): ValueDay {
  return {
    day: r.day,
    cents: Number(r.value_cents),
    moveCents: Number(r.price_move_cents),
    pricedCopies: Number(r.priced_copies),
    copies: Number(r.copies),
  };
}

/**
 * The series to draw: recorded days, then the live figure. Empty when nothing was ever recorded and nothing is priced
 * now, so the caller's empty state is `length === 0` (the live read always answers, 0 for an empty collection).
 */
export function seriesWithLive(recorded: readonly ValueDay[], live: ValueDay | null): ValueDay[] {
  if (recorded.length === 0 && live !== null && live.pricedCopies === 0) return [];
  return mergeLive(recorded, live);
}

/** A day's mark: more copies raised than lowered is an add; a tie (an even swap) counts as an add. */
export function markKind(raised: number, lowered: number): ValueMark["kind"] {
  return raised >= lowered ? "added" : "removed";
}

/** A zone Postgres and Intl both know, or UTC: a bad zone loses the dots' day, never the chart. */
export function safeZone(zone: string): string {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return zone === "" ? "UTC" : zone;
  } catch {
    return "UTC";
  }
}

/** The reader's series: recorded days plus today's live figure (see `seriesWithLive`). */
export async function readValueSeries(userId: string, store: Store): Promise<ValueDay[]> {
  const [{ rows: recorded }, { rows: [days] }] = await Promise.all([
    db.execute<{ day: string } & Omit<ValueRow, "user_id">>(valueDaysQuery(userId, store)),
    db.execute<{ live_day: string | null; prev_day: string | null }>(liveDaysQuery(store)),
  ]);
  let live: ValueDay | null = null;
  if (days?.live_day) {
    const { rows } = await db.execute<ValueRow>(valuesQueryFor(store, days.live_day, days.prev_day, userId));
    if (rows[0]) live = toDay({ ...rows[0], day: days.live_day });
  }
  return seriesWithLive(recorded.map(toDay), live);
}

/** The store's newest live `as_of`, for the box's "updated …" caption. Exported for its `.toSQL()` test. */
export function storeAsOfQuery(store: Store): SQL {
  return store === "manapool"
    ? sql`select max(m.as_of) as as_of from ${printingPrices} m`
    : sql`select max(m.as_of) as as_of from ${printingStorePrices} m where m.store = ${store}`;
}

/** The add and remove days since `from`, for the chart's dots (V5). */
export async function readValueMarks(userId: string, from: string, zone: string): Promise<ValueMark[]> {
  const { rows } = await db.execute<{ day: string; raised: number; lowered: number }>(marksQuery(userId, from, safeZone(zone)));
  return rows.map((r) => ({ day: r.day, kind: markKind(Number(r.raised), Number(r.lowered)) }));
}

/** The range's biggest price moves on cards held now (V7). */
export async function readValueMovers(userId: string, store: Store, read: ValueRangeRead): Promise<ValueMover[]> {
  const { rows } = await db.execute<{ id: string; name: string; set: string; finish: ValueMover["finish"]; copies: number; from_cents: number; to_cents: number }>(
    moversQuery(userId, store, read.from, read.to),
  );
  return rows.map((r) => ({
    id: r.id, name: r.name, set: r.set, finish: r.finish, copies: Number(r.copies), fromCents: Number(r.from_cents), toCents: Number(r.to_cents),
  }));
}

export type ValueBoxRead = {
  series: ValuePoint[];
  marks: ValueMark[];
  ranges: Partial<Record<ValueRange, ValueRangeRead & { movers: ValueMover[] }>>;
  pricedCopies: number;
  copies: number;
  /** The store's newest `as_of` (ISO), or null. */
  asOf: string | null;
};

/**
 * The marks the chart can place: inside the series, and a mark dated after its last point (cards added today, before
 * today's prices land, or a reader ahead of UTC) folded onto that last point, which already counts them. One mark a day,
 * the later entry's.
 */
export function foldMarks(marks: readonly ValueMark[], first: string, last: string): ValueMark[] {
  const byDay = new Map<string, ValueMark["kind"]>();
  for (const m of marks) {
    if (m.day < first) continue;
    byDay.set(m.day > last ? last : m.day, m.kind);
  }
  return [...byDay].map(([day, kind]) => ({ day, kind }));
}

/** The ranges a series of this span offers (V6): 30, 90 and 1 year once it reaches back that far, and All with any. */
export function readRanges(series: readonly ValueDay[]): Partial<Record<ValueRange, ValueRangeRead>> {
  const out: Partial<Record<ValueRange, ValueRangeRead>> = {};
  for (const r of ["30", "90", "365"] as const) {
    const read = rangeRead(series, r);
    if (read) out[r] = read;
  }
  const all = rangeRead(series, "all");
  if (all) out.all = all;
  return out;
}

/**
 * Everything the Value box draws, or null when nothing is priced today (V10: no box, whatever was recorded before).
 * Throws on a failed read; the page draws the box's failed line.
 */
export async function readValueBox(userId: string, store: Store, zone: string): Promise<ValueBoxRead | null> {
  const [series, { rows: [stamp] }] = await Promise.all([
    readValueSeries(userId, store),
    db.execute<{ as_of: string | Date | null }>(storeAsOfQuery(store)),
  ]);
  const last = series.at(-1);
  // V10: nothing priced today, no box (an emptied or basics-only collection still has its 0 day rows).
  if (last === undefined || last.pricedCopies === 0) return null;
  const reads = readRanges(series);
  const entries = Object.entries(reads) as [ValueRange, ValueRangeRead][];
  const [marks, movers] = await Promise.all([
    series.length < 2 ? Promise.resolve([]) : readValueMarks(userId, series[0].day, zone),
    Promise.all(entries.map(([, read]) => readValueMovers(userId, store, read))),
  ]);
  const ranges: ValueBoxRead["ranges"] = {};
  entries.forEach(([r, read], i) => { ranges[r] = { ...read, movers: movers[i] }; });
  const asOf = stamp?.as_of ? new Date(stamp.as_of).toISOString() : null;
  return {
    series: series.map(({ day, cents }) => ({ day, cents })),
    marks: foldMarks(marks, series[0].day, last.day),
    ranges,
    pricedCopies: last.pricedCopies,
    copies: last.copies,
    asOf,
  };
}

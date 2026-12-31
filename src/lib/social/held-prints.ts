/**
 * Which printings a trade's card could be (trade cards addendum, P1 to P6): the holder's own holdings of it, the one to
 * pick first leading. Read under the grant that shows the reader the friend's spares, in the same statement; a reader's own
 * copies need none. A friend's copies their decks are set to use are `kept`, and `forReader` leaves them out, so a trade never
 * says what a friend's decks hold.
 */
import { sql, type SQL } from "drizzle-orm";
import { db } from "../../db";
import { decks, deckCards, deckPrintings, friendLinks, printings, sets, tradeCards, trades } from "../../db/schema";
import { isFinish, type Finish } from "../collection/key";
import type { PriceRead } from "../decks/price-query";
import { isLive } from "../cards/price-fact";
import { spareGrantSql, type FriendSpareLine } from "./spares";
import type { TradePrint } from "./trade-print";
import { printKey } from "./trade-rules";

export type HeldPrint = Omit<TradePrint, "cents"> & {
  scryfallId: string | null;
  /** Every copy of it is one a deck of the holder's is set to use. */
  kept: boolean;
};
export type HeldPrints = ReadonlyMap<string, readonly HeldPrint[]>;

/**
 * The holdings of each card, with the copies the holder's other accepted trades already carry and the decks set to use that
 * printing. `exceptTrade` is the trade being confirmed, which does not count against itself.
 */
export function heldPrintsQuery(viewerId: string, holderId: string, oracleIds: readonly string[], exceptTrade: string | null = null): SQL {
  const grant = viewerId === holderId ? sql`` : sql`
      and exists (select 1 from ${friendLinks} hfl where hfl.user_id = ${viewerId} and hfl.friend_user_id = ${holderId})
      and ${spareGrantSql(sql`${viewerId}`, sql`${holderId}`)}`;
  const ids = sql`${sql.param([...oracleIds])}::uuid[]`;
  // The holder's promised copies and their decks' printings are each gathered once: read per holding, they scan every reader's.
  return sql`with hpr as materialized (
      select htc.oracle_id, htc.set_code, htc.collector_number, htc.finish, count(*)::int as n
      from ${trades} htr join ${tradeCards} htc on htc.trade_id = htr.id and htc.round = htr.round
      where htr.status = 'accepted' and htc.set_code is not null
        and htc.side = (case when htr.proposer_user_id = ${holderId} then 'proposer' else 'recipient' end)
        and (htr.proposer_user_id = ${holderId} or htr.recipient_user_id = ${holderId})
        and (case when htr.proposer_user_id = ${holderId} then htr.proposer_confirmed_at else htr.recipient_confirmed_at end) is null
        ${exceptTrade === null ? sql`` : sql`and htr.id <> ${exceptTrade}::uuid`}
      group by 1, 2, 3, 4),
    hdk as materialized (
      select hdp.oracle_id, hdp.set_code, hdp.collector_number, json_agg(hd.name order by hd.name, hd.id) as names
      from ${decks} hd join ${deckPrintings} hdp on hdp.deck_id = hd.id
      where hd.user_id = ${holderId} and hdp.oracle_id = any(${ids})
        and (hd.commander_oracle_id = hdp.oracle_id or hd.partner_oracle_id = hdp.oracle_id
          or exists (select 1 from ${deckCards} hdc where hdc.deck_id = hdp.deck_id and hdc.oracle_id = hdp.oracle_id))
      group by 1, 2, 3)
    select hci.oracle_id, hci.set_code, hci.collector_number, hci.finish, hci.quantity,
      hp.scryfall_id, hp.image_uri, coalesce(hs.name, upper(hci.set_code)) as set_name,
      coalesce(hpr.n, 0) as promised, coalesce(hdk.names, '[]'::json) as decks
    from collection_items hci
    left join lateral (select pr.scryfall_id, pr.image_uri from ${printings} pr
      where pr.oracle_id = hci.oracle_id and pr.set_code = hci.set_code and pr.collector_number = hci.collector_number
      order by (pr.scryfall_id = hci.scryfall_id) desc nulls last, pr.scryfall_id limit 1) hp on true
    left join ${sets} hs on hs.code = hci.set_code
    left join hpr on hpr.oracle_id = hci.oracle_id and hpr.set_code = hci.set_code
      and hpr.collector_number = hci.collector_number and hpr.finish = hci.finish
    left join hdk on hdk.oracle_id = hci.oracle_id and hdk.set_code = hci.set_code and hdk.collector_number = hci.collector_number
    where hci.user_id = ${holderId} and hci.oracle_id = any(${ids}) and hci.quantity > 0${grant}
    order by hci.oracle_id, hci.quantity desc, hci.added_at asc nulls last, hci.set_code, hci.collector_number, hci.finish`;
}

type Row = {
  oracle_id: string; set_code: string; collector_number: string; finish: string; quantity: number; scryfall_id: string | null;
  image_uri: string | null; set_name: string; promised: number; decks: string[] | string;
};

/** The rows, as printings to pick from: a copy no deck uses first, then the order the read gave (most copies, then oldest). */
export function heldPrintsOf(rows: readonly Row[]): Map<string, HeldPrint[]> {
  // A deck names a printing, never a finish, so its copies are taken from the non-foil holding first.
  const waiting = new Map<string, string[]>();
  const taken = new Map<Row, string[]>();
  const left = (r: Row) => Number(r.quantity) - Number(r.promised);
  const plainFirst = [...rows].sort((a, b) => Number(a.finish !== "nonfoil") - Number(b.finish !== "nonfoil"));
  for (const r of plainFirst) {
    const k = `${r.oracle_id}|${r.set_code}|${r.collector_number}`;
    const names = waiting.get(k) ?? [...((typeof r.decks === "string" ? JSON.parse(r.decks) : r.decks) as string[])];
    taken.set(r, names.splice(0, Math.max(0, left(r))));
    waiting.set(k, names);
  }
  const out = new Map<string, HeldPrint[]>();
  for (const r of rows) {
    if (left(r) <= 0 || !isFinish(r.finish)) continue;
    const by = taken.get(r) ?? [];
    const kept = by.length >= left(r);
    const print: HeldPrint = {
      key: printKey(r.set_code, r.collector_number, r.finish), setCode: r.set_code, setName: r.set_name, number: r.collector_number,
      finish: r.finish, imageUri: r.image_uri, scryfallId: r.scryfall_id, kept, ...(kept ? { deck: by[0] } : {}),
    };
    out.set(r.oracle_id, [...(out.get(r.oracle_id) ?? []), print]);
  }
  for (const [id, list] of out) {
    // A holding with no set recorded can't be told from the others: it stands only when it is all there is.
    const named = list.filter((p) => p.setCode !== "");
    out.set(id, (named.length ? named : list).sort((a, b) => Number(a.kept) - Number(b.kept)));
  }
  return out;
}

export async function loadHeldPrints(viewerId: string, holderId: string, oracleIds: readonly string[], exceptTrade: string | null = null): Promise<Map<string, HeldPrint[]>> {
  if (oracleIds.length === 0) return new Map();
  return heldPrintsOf((await db.execute<Row>(heldPrintsQuery(viewerId, holderId, oracleIds, exceptTrade))).rows);
}

/** What a reader may see of a friend's holdings: the copies no deck uses, or every one when decks use them all. Never which deck. */
export function forReader(list: readonly HeldPrint[]): HeldPrint[] {
  const free = list.filter((p) => !p.kept);
  return (free.length ? free : list).map(({ deck: _deck, ...p }) => p);
}

/** A printing's own figure in its finish, live only. Null when the store has none, or the printing is unknown. */
export function printCents(read: PriceRead | null, scryfallId: string | null, finish: Finish): number | null {
  const fact = scryfallId ? read?.named?.get(scryfallId) : undefined;
  if (!fact || !read?.newestAsOf || !isLive(fact, read.newestAsOf)) return null;
  return finish === "foil" ? fact.foilCents : finish === "etched" ? fact.etchedCents : fact.cents;
}

/** Every catalog id in the lists, for the one price read. */
export const printIds = (...lists: readonly HeldPrints[]): string[] =>
  [...new Set(lists.flatMap((m) => [...m.values()].flat().flatMap((p) => (p.scryfallId ? [p.scryfallId] : []))))];

/** A held printing as the sheet draws it. One the catalog does not name takes the card's own figure. */
export function toTradePrint({ scryfallId, kept: _kept, ...p }: HeldPrint, read: PriceRead | null, cardCents: number | null = null): TradePrint {
  return { ...p, cents: scryfallId ? printCents(read, scryfallId, p.finish) : cardCents };
}

/** The spares with the printings each could be. `theirs` says the lines are a friend's, so what their decks use stays out. */
export function withPrints<L extends FriendSpareLine>(lines: readonly L[], held: HeldPrints, read: PriceRead | null, cents: Readonly<Record<string, number | null>>, theirs: boolean): L[] {
  return lines.map((l) => {
    const list = held.get(l.oracleId);
    if (!list?.length) return l;
    return { ...l, prints: (theirs ? forReader(list) : list).map((p) => toTradePrint(p, read, cents[l.oracleId] ?? null)) };
  });
}

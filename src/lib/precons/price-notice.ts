/**
 * Sets off precon price alerts (`precon_alerts`), after the day's prices are saved (`scripts/seed-sealed-prices.ts`). An
 * alert goes off when its deck costs the reader's figure or less at the reader's store that day, once: the news item and
 * the alert's delete are one transaction, so neither happens without the other. The item is a `price-drop`, with the deck
 * in `data.precon` in place of a card.
 */
import { sql } from "drizzle-orm";
import { db } from "../../db";
import { resolveEnv } from "../flags/resolve";
import { readSwitchSnapshot } from "../flags/snapshot";
import { newBatchKey } from "../push/enqueue";
import { feedOrPushWanted } from "../push/kind-gate";
import { recordFeedItem } from "../social/feed-write";
import { storeOf } from "../stores/preference";
import type { Store } from "../stores/rows";
import { preconPricesEnabled } from "./price-flag";
import type { PriceEdition } from "./price-key";
import { utcDay } from "./upcoming";
import { preconFilesByKey } from "./price-read";

export type TodayPrice = { deck_key: string; edition: PriceEdition; store: Store; day: string; price_cents: number; market_cents: number | null; quantity: number | null; url: string; before_cents: number | null };
type Alert = { user_id: string; deck_key: string; edition: PriceEdition; deck_name: string; target_cents: number; preferred_store: string | null };

/**
 * Whether today's price is news for an alert. Not while none is for sale (Card Kingdom keeps a price at 0 copies), and not
 * at under half the going rate, which is a listing's mistake far more often than a sale.
 */
export function alertGoesOff(target: number, p: Pick<TodayPrice, "price_cents" | "market_cents" | "quantity">): boolean {
  if (p.quantity === 0 || p.price_cents > target) return false;
  return p.market_cents === null || p.price_cents * 2 >= p.market_cents;
}

/** Two days back at most: a store whose feed is down keeps its last prices, and an old one is no news. */
const MAX_AGE_MS = 2 * 86_400_000;

/** Each store's newest day, while it is recent, for the decks with an alert, with the last price before it that was for sale (the news' "was"). */
export function todayPricesQuery(now: Date) {
  return sql`with head as (select store, max(day) as day from precon_prices group by store)
    select pp.deck_key as deck_key, pp.edition as edition, pp.store as store, pp.day::text as day, pp.price_cents as price_cents,
      pp.market_cents as market_cents, pp.quantity as quantity, pp.url as url,
      (select pb.price_cents from precon_prices pb where pb.deck_key = pp.deck_key and pb.edition = pp.edition and pb.store = pp.store
        and pb.day < pp.day and pb.quantity is distinct from 0 order by pb.day desc limit 1) as before_cents
    from precon_prices pp join head hd on hd.store = pp.store and hd.day = pp.day
    where pp.day >= ${utcDay(new Date(now.getTime() - MAX_AGE_MS))}::date
      and exists (select 1 from precon_alerts pa where pa.deck_key = pp.deck_key and pa.edition = pp.edition)`;
}

/** Every alert whose reader hears of price drops at all: the news kind on, or a device with its push on. */
export function alertsQuery() {
  return sql`select pa.user_id as user_id, pa.deck_key as deck_key, pa.edition as edition, pa.deck_name as deck_name,
      pa.target_cents as target_cents, up.preferred_store as preferred_store
    from precon_alerts pa join user_prefs up on up.user_id = pa.user_id
    where ${feedOrPushWanted(sql`up`, sql`pa.user_id`, "price-drop")}
    order by pa.user_id, pa.created_at`;
}

/** Rolls an alert back when its item was refused (the reader turned the news off meanwhile): the alert stands. */
class NotWritten extends Error {}

export type AlertRun = { alerts: number; switchedOff: number; noticed: number; failed: number };

/** One run. `base` is the job's environment; each reader's switches are resolved on top of it, from one snapshot. */
export async function noticePreconAlerts(base: NodeJS.ProcessEnv, clock: () => Date = () => new Date()): Promise<AlertRun> {
  const run: AlertRun = { alerts: 0, switchedOff: 0, noticed: 0, failed: 0 };
  const alerts = (await db.execute<Alert>(alertsQuery())).rows;
  run.alerts = alerts.length;
  if (alerts.length === 0) return run;
  const today = new Map((await db.execute<TodayPrice>(todayPricesQuery(clock()))).rows.map((p) => [`${p.store}/${p.deck_key}/${p.edition}`, p]));
  const files = await preconFilesByKey([...new Set(alerts.map((a) => a.deck_key))]);
  const snapshot = await readSwitchSnapshot();
  const on = new Map<string, boolean>();
  const batchKey = newBatchKey("price-drop");
  for (const a of alerts) {
    if (!on.has(a.user_id)) on.set(a.user_id, preconPricesEnabled(resolveEnv(base, snapshot, a.user_id)));
    if (!on.get(a.user_id)) { run.switchedOff += 1; continue; }
    const store = storeOf(a.preferred_store);
    const p = today.get(`${store}/${a.deck_key}/${a.edition}`);
    if (!p || !alertGoesOff(a.target_cents, p)) continue;
    try {
      const told = await db.transaction(async (tx) => {
        // Only the alert as read, at the store as read: one changed or removed since is not this figure's any more, and the
        // news of a store the reader has left is never shown.
        const gone = await tx.execute(sql`delete from precon_alerts pa where pa.user_id = ${a.user_id} and pa.deck_key = ${a.deck_key}
          and pa.edition = ${a.edition} and pa.target_cents = ${a.target_cents}
          and exists (select 1 from user_prefs up where up.user_id = pa.user_id and up.preferred_store is not distinct from ${a.preferred_store}::text)`);
        if ((gone.rowCount ?? 0) === 0) return false;
        const wrote = await recordFeedItem(tx, {
          userId: a.user_id,
          kind: "price-drop",
          dedupeKey: `precon:${a.deck_key}:${a.edition}:${store}:${p.day}`,
          data: {
            // The store the figures are in: the feed and the push show the item only while it is the reader's.
            store,
            toCents: p.price_cents,
            // "Was" only when it was dearer: an alert set after a store change can be met by a price that rose to it.
            ...(p.before_cents !== null && p.before_cents > p.price_cents ? { fromCents: p.before_cents } : {}),
            precon: { name: a.deck_name, edition: a.edition, alertCents: a.target_cents, quantity: p.quantity, url: p.url, file: files.get(a.deck_key)?.fileName ?? null },
          },
          batchKey,
          now: clock(),
        });
        if (!wrote) throw new NotWritten();
        return true;
      });
      if (told) run.noticed += 1;
    } catch (error) {
      if (error instanceof NotWritten) continue;
      run.failed += 1;
      console.error(`precon price alert on ${a.deck_key} could not be told`, error);
    }
  }
  return run;
}

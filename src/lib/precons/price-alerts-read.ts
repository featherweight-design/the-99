/** A reader's standing price alerts as Wishlist's box draws them. Apart from `price-read.ts`, which the cached precon pages call beside their payloads. */
import { sql } from "drizzle-orm";
import { db } from "../../db";
import { preconCommandersQuery } from "../feed/home";
import type { Store } from "../stores/rows";
import type { PriceEdition } from "./price-key";
import { loadPreconPrices, preconFilesByKey } from "./price-read";
import type { PreconAlertRow } from "./price-view";

type Q = Pick<typeof db, "execute">;

/** Every alert the reader has, oldest first, with its price at `store` and its commander once the list is out. */
export async function loadPreconAlerts(userId: string, store: Store, now = new Date(), q: Q = db): Promise<PreconAlertRow[]> {
  const { rows: alerts } = await q.execute<{ deck_key: string; edition: PriceEdition; deck_name: string; target_cents: number }>(sql`
    select pa.deck_key as deck_key, pa.edition as edition, pa.deck_name as deck_name, pa.target_cents as target_cents
    from precon_alerts pa where pa.user_id = ${userId} order by pa.created_at, pa.deck_key, pa.edition`);
  if (alerts.length === 0) return [];
  const keys = [...new Set(alerts.map((a) => a.deck_key))];
  const [prices, files] = await Promise.all([loadPreconPrices(userId, store, keys, now, q), preconFilesByKey(keys, q)]);
  const names = [...files.values()].map((f) => f.fileName);
  const cards = names.length === 0 ? [] : (await q.execute<{ file_name: string; image: string | null; identity: string[] | null }>(preconCommandersQuery(names))).rows;
  const card = new Map(cards.map((c) => [c.file_name, c]));
  return alerts.map((a) => {
    const file = files.get(a.deck_key);
    const art = file && card.get(file.fileName);
    return {
      key: a.deck_key, edition: a.edition, deck: a.deck_name, image: art?.image ?? null, colorIdentity: art?.identity ?? null,
      // Not listed at this store (the reader changed store since): the alert still stands, and can be changed or removed.
      price: prices[a.deck_key]?.[a.edition] ?? { lowCents: null, quantity: 0, url: "", checked: "", alertCents: a.target_cents },
    };
  });
}

/**
 * A reader's price alerts on sealed precons (`precon_alerts`): set, changed, and removed from the alert's sheet, and ended
 * by adding the precon to the collection. What sets one off is `price-notice.ts`.
 */
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { preconAlerts } from "../../db/schema";
import { setFeedKinds } from "../feed/prefs";
import type { Store } from "../stores/rows";
import { deckPriceKey, foldDeckName, isDeckPriceKey, isPriceEdition, type PriceEdition } from "./price-key";
import { loadPreconPrices } from "./price-read";
import type { SaveAlertResult } from "./price-view";

export const MAX_ALERT_CENTS = 9_999_999;
/** Far past anyone's shelf, so a script cannot fill the table. */
export const MAX_ALERTS = 200;

export type AlertInput = { key: string; edition: PriceEdition; deck: string; cents: number | null };

/** What the browser sent, checked: the deck's name has to fold to the key's own, since it is what the reader's news will say. */
export function parseAlertInput(raw: unknown): AlertInput | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  if (!isDeckPriceKey(r.key) || !isPriceEdition(r.edition)) return null;
  if (typeof r.deck !== "string" || r.deck.length > 120 || foldDeckName(r.deck) !== r.key.slice(r.key.indexOf(":") + 1)) return null;
  if (r.cents !== null && (typeof r.cents !== "number" || !Number.isSafeInteger(r.cents) || r.cents < 1 || r.cents > MAX_ALERT_CENTS)) return null;
  return { key: r.key, edition: r.edition, deck: r.deck.trim(), cents: r.cents as number | null };
}

/**
 * Sets the alert, or moves it. Refused where the deck already costs that or less at the reader's store, which the sheet
 * says before sending, so only a price that moved under the open sheet reaches it. Setting one turns the reader's price
 * news on if it was off, in the same write, so no alert stands that can never be told: the sheet promises the news on Home, and Settings' checkbox is what shows it there.
 */
export async function savePreconAlert(userId: string, store: Store, input: AlertInput & { cents: number }): Promise<SaveAlertResult> {
  const known = await db.execute(sql`select 1 from precon_prices pp where pp.deck_key = ${input.key} and pp.edition = ${input.edition} limit 1`);
  if (known.rows.length === 0) return { ok: false, reason: "invalid" };
  const low = (await loadPreconPrices(userId, store, [input.key]))[input.key]?.[input.edition]?.lowCents ?? null;
  if (low !== null && input.cents >= low) return { ok: false, reason: "already", lowCents: low };
  const wrote = await db.transaction(async (tx) => {
    const done = await tx.execute(sql`
    insert into precon_alerts (user_id, deck_key, edition, deck_name, target_cents)
    select ${userId}, ${input.key}, ${input.edition}, ${input.deck}, ${input.cents}
    where (select count(*) from precon_alerts pc where pc.user_id = ${userId}) < ${MAX_ALERTS}
      or exists (select 1 from precon_alerts pe where pe.user_id = ${userId} and pe.deck_key = ${input.key} and pe.edition = ${input.edition})
    on conflict (user_id, deck_key, edition) do update set target_cents = excluded.target_cents, deck_name = excluded.deck_name`);
    if ((done.rowCount ?? 0) === 0) return false;
    await setFeedKinds(userId, ["price-drop"], new Date(), ["price-drop"], tx);
    return true;
  });
  return wrote ? { ok: true } : { ok: false, reason: "invalid" };
}

/** Removes the alert. One already gone (it went off) is removed too. */
export async function removePreconAlert(userId: string, key: string, edition: PriceEdition): Promise<void> {
  await db.delete(preconAlerts).where(and(eq(preconAlerts.userId, userId), eq(preconAlerts.deckKey, key), eq(preconAlerts.edition, edition)));
}

/** The precon is in the collection: every edition's alert on it is done. Never throws, since the cards are already added. */
export async function endPreconAlerts(userId: string, fileName: string): Promise<void> {
  try {
    const { rows: [deck] } = await db.execute<{ set_code: string; name: string }>(sql`
      select pn.set_code as set_code, coalesce(pl.name, pn.name) as name from precons pn left join precons pl on pl.file_name = pn.twin_of
      where pn.file_name = ${fileName}`);
    if (!deck) return;
    await db.delete(preconAlerts).where(and(eq(preconAlerts.userId, userId), eq(preconAlerts.deckKey, deckPriceKey(deck.set_code, deck.name))));
  } catch (error) {
    // not a fallback: the add has committed and is what the reader asked for; an alert left standing can be removed by hand.
    console.error("precons: a price alert could not be ended after the add", error);
  }
}

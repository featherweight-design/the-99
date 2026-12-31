"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";

import { requireUserId } from "../../../lib/auth";
import { maybeCopy } from "../../../lib/copy/maybe";
import { MAYBE_LIMIT, parkFor, parkManyFor, unparkFor, unparkManyFor, type MaybeResult } from "../../../lib/decks/maybe";
import { deckSurfaces } from "../../../lib/decks/revalidate";
import { requestFlags } from "../../../lib/flags/request";
import { newCardsEnabled } from "../../../lib/new-cards/flag";
import { isRange } from "../../../lib/new-cards/range";
import { loadNewCards } from "../../../lib/new-cards/read";
import type { NewCardsRead } from "../../../lib/new-cards/shape";
import { reportSurvived } from "../../../lib/sentry/survived";
import { isUuid } from "../../../lib/uuid";

/** The page's cards for another range, or for Try again. Null is the failed state: a bad range, the switch off, or a read that failed. */
export async function readNewCards(range: unknown): Promise<NewCardsRead | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!newCardsEnabled(env) || !isRange(range)) return null;
  try {
    return await loadNewCards(userId, range, env);
  } catch (error) {
    reportSurvived("new-cards.read", error);
    return null;
  }
}

/**
 * Send new cards to a deck's Maybeboard, or take them back off: one card's square, a box's Send all, and its Undo. The same
 * writes as the Maybeboard's other doors, with the deck's own page refreshed AFTER the reply: revalidating inside the action
 * would send this whole page back, its match read again, for a press that changes one square.
 */
export async function moveNewCards(deckId: string, oracleIds: string[], to: boolean): Promise<{ ok: true } | { ok: false; message: string }> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  const valid = isUuid(deckId) && Array.isArray(oracleIds) && oracleIds.length > 0 && oracleIds.every((id) => isUuid(id));
  if (!newCardsEnabled(env) || !valid) return { ok: false, message: maybeCopy.error.fallback };
  if (oracleIds.length > MAYBE_LIMIT) return { ok: false, message: maybeCopy.error.full };
  // One card is asked about by name, so a deck that has since taken it says so; several pass over it.
  const [only] = oracleIds;
  const one = oracleIds.length === 1;
  let result: MaybeResult;
  if (to) result = one ? await parkFor(userId, deckId, only, "fits") : await parkManyFor(userId, deckId, oracleIds, "fits");
  else result = one ? await unparkFor(userId, deckId, only) : await unparkManyFor(userId, deckId, oracleIds);
  if (!result.ok) return { ok: false, message: result.message };
  if (result.changed) after(() => { for (const path of deckSurfaces(deckId)) revalidatePath(path); });
  return { ok: true };
}

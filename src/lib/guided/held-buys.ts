/**
 * Held copies L3 (H6): which of a finished guided run's buys are second copies of cards another of the reader's decks
 * holds, so the Ready screen can name that deck ("4 cards this deck needs are in Elves. Pull them, or buy new copies."). Read
 * when the run is read, never stored: the claim moves whenever a deck commits, and a stored figure would go stale.
 *
 * SERVER-ONLY. A failed read answers null, and the line is not drawn.
 */
import { and, eq } from "drizzle-orm";

import { db } from "../../db";
import { deckCards, decks } from "../../db/schema";
import { hardDecks } from "../decks/availability";
import { loadAvailability } from "../decks/availability-query";
import { isHeldCopy } from "../decks/held-copy";
import { reportSurvived } from "../sentry/survived";

export type HeldBuys = { count: number; decks: string[] };

/** `pairs`: the run's swaps; a buy is an add with a price (`addCents > 0`). Null when none is held, or the read failed. */
export async function heldBuysOf(
  userId: string,
  deckId: string,
  pairs: readonly { addId: string; addCents: number }[],
): Promise<HeldBuys | null> {
  return heldAmong(userId, deckId, [...new Set(pairs.filter((p) => p.addCents > 0).map((p) => p.addId))]);
}

/**
 * Guided build v2: a draft run's held buys are over the WHOLE deck (the fill's cards and the draft's alike), since every card
 * another deck holds is a buy for this one (H1). Null when none is held, or the read failed.
 */
export async function heldBuysOfDeck(userId: string, deckId: string): Promise<HeldBuys | null> {
  try {
    // Owner-scoped in its own read: another reader's deck reads as no cards.
    const rows = await db.select({ oracleId: deckCards.oracleId }).from(deckCards)
      .innerJoin(decks, eq(decks.id, deckCards.deckId))
      .where(and(eq(deckCards.deckId, deckId), eq(decks.userId, userId)));
    return heldAmong(userId, deckId, rows.map((r) => r.oracleId), true);
  } catch (error) {
    reportSurvived("guided.held-buys", error);
    return null;
  }
}

/**
 * `inDeck`: the ids are this deck's own cards. `free` is read after this deck's ask, so such a card is covered at free 0 and a
 * held buy only when short (free < 0); a card not yet in the deck is held at free <= 0 (`isHeldCopy`).
 */
async function heldAmong(userId: string, deckId: string, buys: readonly string[], inDeck = false): Promise<HeldBuys | null> {
  if (buys.length === 0) return null;
  try {
    const seen = await loadAvailability(userId, { oracleIds: [...buys], excludeDeckId: deckId });
    const decks = new Map<string, string>();
    let count = 0;
    for (const id of buys) {
      const a = seen.get(id);
      if (!a || !(inDeck ? a.owned > 0 && a.free < 0 : isHeldCopy(a))) continue;
      const named = hardDecks(a);
      if (named.length === 0) continue;
      count++;
      for (const d of named) decks.set(d.id, d.name);
    }
    return count > 0 ? { count, decks: [...decks.values()] } : null;
  } catch (error) {
    reportSurvived("guided.held-buys", error);
    return null;
  }
}

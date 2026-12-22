// How many of the reader's decks still need a card (the Spares tab's `a deck needs it` line and Wanted filter). A deck
// needs a card when its Shopping list has a body row for it: the draft decklist wants more copies than the shelf holds
// for it. A commander or partner draws in a group of its own on that list, with no spare glyph, so it is left out here
// exactly as `loadToolFits` leaves it out.
import { asc, eq } from "drizzle-orm";
import { db } from "../../db";
import { decks } from "../../db/schema";
import { captureServerError } from "../sentry/capture";
import { loadDeckBuyRows, type DeckBuyRow } from "./availability-query";

type DeckSlots = { id: string; commander: string | null; partner: string | null };
type NamedDeckSlots = DeckSlots & { name: string };

/** The decks whose Shopping list has a body row for each card: the one rule both reads below share. */
function decksNeedingCard(rows: readonly DeckBuyRow[], slots: readonly DeckSlots[]): Map<string, Set<string>> {
  const byDeck = new Map(slots.map((d) => [d.id, d]));
  const needing = new Map<string, Set<string>>();
  for (const r of rows) {
    const deck = byDeck.get(r.deckId);
    if (!deck || r.oracleId === deck.commander || r.oracleId === deck.partner || r.quantity <= 0) continue;
    const set = needing.get(r.oracleId) ?? new Set<string>();
    set.add(r.deckId);
    needing.set(r.oracleId, set);
  }
  return needing;
}

/** Pure half: distinct decks per card over the body rows. */
export function deckNeedByCard(rows: readonly DeckBuyRow[], slots: readonly DeckSlots[]): Record<string, number> {
  return Object.fromEntries([...decksNeedingCard(rows, slots)].map(([id, set]) => [id, set.size]));
}

/** One read of the Shopping rows and the decks' commanders. A failed read is `{}`: the tab then draws no deck line. */
export async function loadDeckNeed(userId: string): Promise<Record<string, number>> {
  try {
    const [rows, slots] = await Promise.all([
      loadDeckBuyRows(userId),
      db.select({ id: decks.id, commander: decks.commanderOracleId, partner: decks.partnerOracleId }).from(decks).where(eq(decks.userId, userId)),
    ]);
    return deckNeedByCard(rows, slots);
  } catch (error) {
    captureServerError("deck-need", error);
    return {};
  }
}

/** One of the reader's own decks, as the Spares tab names and links it. */
export type DeckRef = { id: string; name: string };
/** The reader's decks that need each card, and every deck of theirs, both by name as the Wishlist's boxes are (`loadWishlistDeckNames`), then id. */
export type DecksNeeding = { byCard: Record<string, DeckRef[]>; decks: DeckRef[] };

/**
 * Pure half of the decks read: the reader's decks that need each card, in the order `slots` come in. Two decks may share
 * a name; each is kept. Same skip rules as `deckNeedByCard`.
 */
export function decksByCard(rows: readonly DeckBuyRow[], slots: readonly NamedDeckSlots[]): Record<string, DeckRef[]> {
  return Object.fromEntries([...decksNeedingCard(rows, slots)].map(([oracleId, ids]) => [oracleId, slots.filter((d) => ids.has(d.id)).map((d) => ({ id: d.id, name: d.name }))]));
}

/**
 * The same read as `loadDeckNeed`, with the decks themselves: the Spares sheet's deck line and the wanted boxes. The
 * reader's own decks only, so no read here crosses users. A failed read is empty: no line and no box is then drawn.
 */
export async function loadDecksNeeding(userId: string): Promise<DecksNeeding> {
  try {
    const [rows, slots] = await Promise.all([
      loadDeckBuyRows(userId),
      db
        .select({ id: decks.id, name: decks.name, commander: decks.commanderOracleId, partner: decks.partnerOracleId })
        .from(decks)
        .where(eq(decks.userId, userId))
        .orderBy(asc(decks.name), asc(decks.id)),
    ]);
    return { byCard: decksByCard(rows, slots), decks: slots.map((d) => ({ id: d.id, name: d.name })) };
  } catch (error) {
    captureServerError("deck-need", error);
    return { byCard: {}, decks: [] };
  }
}

// How many of the reader's decks still need a card (the Spares tab's `a deck needs it` line and Wanted filter). A deck
// needs a card when its Shopping list has a body row for it: the draft decklist wants more copies than the shelf holds
// for it. A commander or partner draws in a group of its own on that list, with no spare glyph, so it is left out here
// exactly as `loadToolFits` leaves it out.
import { asc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { decks } from "../../db/schema";
import { captureServerError } from "../sentry/capture";
import { loadDeckBuyRows, type DeckBuyRow } from "./availability-query";

type DeckSlots = { id: string; commander: string | null; partner: string | null };
type NamedDeckSlots = DeckSlots & { name: string };

/** Pure half: distinct decks per card over the body rows. */
export function deckNeedByCard(rows: readonly DeckBuyRow[], slots: readonly DeckSlots[]): Record<string, number> {
  const byDeck = new Map(slots.map((d) => [d.id, d]));
  const decksPerCard = new Map<string, Set<string>>();
  for (const r of rows) {
    const deck = byDeck.get(r.deckId);
    if (!deck || r.oracleId === deck.commander || r.oracleId === deck.partner || r.quantity <= 0) continue;
    const set = decksPerCard.get(r.oracleId) ?? new Set<string>();
    set.add(r.deckId);
    decksPerCard.set(r.oracleId, set);
  }
  return Object.fromEntries([...decksPerCard].map(([id, set]) => [id, set.size]));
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

/**
 * Pure half of the names read: the reader's decks that need each card, by name, in the order `slots` come in (the house
 * order, `lower(name)` then id). Two decks may share a name; each is kept, so the line stays honest. Same skip rules as
 * `deckNeedByCard`.
 */
export function deckNamesByCard(rows: readonly DeckBuyRow[], slots: readonly NamedDeckSlots[]): Record<string, string[]> {
  const needing = new Map<string, Set<string>>();
  const byDeck = new Map(slots.map((d) => [d.id, d]));
  for (const r of rows) {
    const deck = byDeck.get(r.deckId);
    if (!deck || r.oracleId === deck.commander || r.oracleId === deck.partner || r.quantity <= 0) continue;
    const set = needing.get(r.oracleId) ?? new Set<string>();
    set.add(r.deckId);
    needing.set(r.oracleId, set);
  }
  return Object.fromEntries([...needing].map(([oracleId, ids]) => [oracleId, slots.filter((d) => ids.has(d.id)).map((d) => d.name)]));
}

/**
 * The same read as `loadDeckNeed`, with each deck's name: the Spares sheet's deck line. The reader's own decks only, so no
 * read here crosses users. A failed read is `{}`: the sheet then draws no line.
 */
export async function loadDeckNeedNames(userId: string): Promise<Record<string, string[]>> {
  try {
    const [rows, slots] = await Promise.all([
      loadDeckBuyRows(userId),
      db
        .select({ id: decks.id, name: decks.name, commander: decks.commanderOracleId, partner: decks.partnerOracleId })
        .from(decks)
        .where(eq(decks.userId, userId))
        .orderBy(asc(sql`lower(${decks.name})`), asc(decks.id)),
    ]);
    return deckNamesByCard(rows, slots);
  } catch (error) {
    captureServerError("deck-need", error);
    return {};
  }
}

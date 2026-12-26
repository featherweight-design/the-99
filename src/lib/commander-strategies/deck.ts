import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { commanderSupport, deckCards, decks, printings } from "../../db/schema";
import { loadOpeningArt } from "../cards/opening-printing";
import { resolveOwnedPrintings } from "../collection/owned-printings";
import { loadAvailability } from "../decks/availability-query";
import { isSpareCopy } from "../decks/held-copy";
import { loadPrices } from "../decks/price-query";
import { readerStoreForPage } from "../stores/preference";
import { offeredStrategiesQuery } from "./build";
import { hasTypical, readCommanderStrategies, strategiesView, strategyCardIds, strategyCardsQuery, type StoredStrategies } from "./read";
import type { CommanderStrategiesView, DeckHolding } from "./types";

/** The strategies against a deck that exists (handoff items 12 and 13): Refine strategy, and Use it there on the commander's page. SERVER-ONLY. */

/** Whether Refine strategy has anything to measure for these commanders. A pair has its own strategies or none, and no typical one. */
export async function hasDeckStrategies(commanderIds: readonly string[]): Promise<boolean> {
  const [ideas, [support]] = await Promise.all([
    offeredStrategiesQuery(commanderIds, null),
    commanderIds.length > 1 ? [] : db.select({ decks: commanderSupport.deckCount, tags: commanderSupport.tags, line: commanderSupport.prose })
      .from(commanderSupport).where(eq(commanderSupport.commanderOracleId, commanderIds[0]!)).limit(1),
  ]);
  return ideas.length > 0 || hasTypical(support);
}

/** A pair's own strategies, in the shape a lone commander's are read in. */
async function readPairStrategies(userId: string, commanderIds: readonly string[]): Promise<StoredStrategies> {
  const ideas = await offeredStrategiesQuery(commanderIds, null);
  const ids = [...new Set(ideas.flatMap((i) => i.cards.map((c) => c.oracleId)))];
  const facts = ids.length === 0 ? [] : await strategyCardsQuery(userId, ids);
  return { support: null, keyCards: [], ideas, cards: new Map(facts.map(({ oracleId, ...fact }) => [oracleId, fact])) };
}

export type DeckStrategies = {
  strategies: CommanderStrategiesView; newestAsOf: Date | null;
  /** The sets each card was printed in, which a deck's Set limit is held to (`toward.ts`). */
  sets: Record<string, string[]>;
  /** The deck's commanders. */
  leads: string[];
};

/** Exported so a test can read its SQL. */
export function printedSetsQuery(ids: readonly string[]) {
  return db.select({ oracleId: printings.oracleId, sets: sql<string[]>`array_agg(distinct ${printings.setCode})` })
    .from(printings).where(inArray(printings.oracleId, [...ids])).groupBy(printings.oracleId);
}

/** Every strategy for the deck's commanders. `owned` is a copy free for this deck, as it is wherever a deck is changed (H1). Null when the
 *  deck isn't the reader's. */
export async function readDeckStrategies(userId: string, deckId: string): Promise<DeckStrategies | null> {
  const [deck] = await db.select({ commander: decks.commanderOracleId, partner: decks.partnerOracleId }).from(decks)
    .where(and(eq(decks.id, deckId), eq(decks.userId, userId))).limit(1);
  if (!deck) return null;
  const leads = [deck.commander, ...(deck.partner === null ? [] : [deck.partner])];
  const stored = await (deck.partner === null ? readCommanderStrategies(userId, deck.commander) : readPairStrategies(userId, [deck.commander, deck.partner]));
  const named = strategyCardIds(stored);
  const ids = named.map((c) => c.oracleId);
  if (ids.length === 0) return { strategies: strategiesView(stored, { art: new Map(), availability: new Map(), prices: new Map() }), newestAsOf: null, sets: {}, leads };
  const store = await readerStoreForPage(userId);
  const [availability, { prices, newestAsOf }, mine, opening, printed] = await Promise.all([
    loadAvailability(userId, { oracleIds: ids, excludeDeckId: deckId }),
    loadPrices(ids, [], [], store),
    // The printing the reader owns, or the one card details opens, as on the commander's page.
    resolveOwnedPrintings(userId, named.filter((c) => c.owned).map((c) => c.oracleId)),
    loadOpeningArt(named.filter((c) => !c.owned).map((c) => c.oracleId), store),
    printedSetsQuery(ids),
  ]);
  const art = new Map([...opening, ...[...mine].flatMap(([id, p]) => (p.imageUri ? [[id, p.imageUri] as const] : []))]);
  const cards = new Map([...stored.cards].map(([id, fact]) => [id, { ...fact, owned: isSpareCopy(availability.get(id)) }]));
  return {
    strategies: strategiesView({ ...stored, cards }, { art, availability, prices }), newestAsOf,
    sets: Object.fromEntries(printed.map((p) => [p.oracleId, p.sets])), leads,
  };
}

/** Exported so a test can read its SQL. */
export function decksRunningQuery(userId: string, commanderOracleId: string, ids: readonly string[]) {
  return db.select({ id: decks.id, name: decks.name, oracleId: deckCards.oracleId }).from(decks)
    .leftJoin(deckCards, and(eq(deckCards.deckId, decks.id), inArray(deckCards.oracleId, [...ids])))
    .where(and(eq(decks.userId, userId), eq(decks.commanderOracleId, commanderOracleId), isNull(decks.partnerOracleId)))
    .orderBy(desc(decks.lastEditedAt), asc(decks.id));
}

/** The reader's decks with this commander alone, last edited first, and which of these cards each runs. */
export async function readDecksRunning(userId: string, commanderOracleId: string, ids: readonly string[]): Promise<DeckHolding[]> {
  if (ids.length === 0) return [];
  const held = new Map<string, DeckHolding>();
  for (const { id, name, oracleId } of await decksRunningQuery(userId, commanderOracleId, ids)) {
    const deck = held.get(id) ?? { id, name, cardIds: [] };
    if (oracleId !== null) deck.cardIds.push(oracleId);
    held.set(id, deck);
  }
  return [...held.values()];
}

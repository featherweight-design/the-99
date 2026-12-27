import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "../../db";
import { cardBracketFlags, cards, collectionItems, commanderStrategies, commanderSupport, commanderSupportCards } from "../../db/schema";
import type { Availability } from "../decks/availability";
import type { PriceFact } from "../cards/price-fact";
import { strategyNeeds, type BracketMarks } from "./kept";
import { typicalName, typicalThemes, TYPICAL_CARDS } from "./typical";
import type { CommanderStrategiesView, StrategyCardView, StrategyToBuild } from "./types";

type CardFact = Pick<StrategyCardView, "name" | "imageUri" | "owned"> & { marks?: BracketMarks };
/** What the database holds of a commander's strategies, before the page's own art, claims and prices are laid over the cards. */
export type StoredStrategies = {
  support: { decks: number; tags: (typeof commanderSupport.$inferSelect)["tags"]; line: string | null } | null;
  keyCards: { oracleId: string; inclusion: number | null }[];
  ideas: (typeof commanderStrategies.$inferSelect)[];
  cards: ReadonlyMap<string, CardFact>;
};

/** One commander's strategies, for a page that shows them. A partner pair has its own rows, so a lone commander never reads them. */
export async function readCommanderStrategies(userId: string, commanderOracleId: string): Promise<StoredStrategies> {
  const [[support], keyCards, ideas] = await Promise.all([
    db.select({ decks: commanderSupport.deckCount, tags: commanderSupport.tags, line: commanderSupport.prose })
      .from(commanderSupport).where(eq(commanderSupport.commanderOracleId, commanderOracleId)).limit(1),
    db.select({ oracleId: commanderSupportCards.oracleId, inclusion: commanderSupportCards.inclusion })
      .from(commanderSupportCards)
      .where(and(eq(commanderSupportCards.commanderOracleId, commanderOracleId), isNotNull(commanderSupportCards.synergy)))
      .orderBy(desc(commanderSupportCards.synergy), asc(commanderSupportCards.oracleId))
      .limit(TYPICAL_CARDS),
    db.select().from(commanderStrategies)
      .where(and(eq(commanderStrategies.commanderOracleId, commanderOracleId), isNull(commanderStrategies.partnerOracleId)))
      .orderBy(asc(commanderStrategies.position)),
  ]);
  const ids = [...new Set([...keyCards.map((c) => c.oracleId), ...ideas.flatMap((i) => i.cards.map((c) => c.oracleId))])];
  const facts = ids.length === 0 ? [] : await readStrategyCards(userId, ids);
  return {
    support: support?.decks ? { ...support, decks: support.decks } : null,
    keyCards,
    ideas,
    cards: new Map(facts.map(({ oracleId, ...fact }) => [oracleId, fact])),
  };
}

/** The strategy New deck was asked to carry, or null when this commander has none by that id. */
export async function readStrategyToBuild(commanderOracleId: string, id: string): Promise<StrategyToBuild | null> {
  const [row] = await strategyToBuildQuery(commanderOracleId, id);
  return row ? { id: row.id, name: row.name, cardIds: row.cards.map((c) => c.oracleId) } : null;
}

/** Bound to the commander, so an address can't lay one commander's strategy on another. Exported so a test can read its SQL. */
export function strategyToBuildQuery(commanderOracleId: string, id: string) {
  return db.select({ id: commanderStrategies.id, name: commanderStrategies.name, cards: commanderStrategies.cards })
    .from(commanderStrategies)
    .where(and(eq(commanderStrategies.id, id), eq(commanderStrategies.commanderOracleId, commanderOracleId), isNull(commanderStrategies.partnerOracleId)))
    .limit(1);
}

/** What a catalog row says of a card's bracket, with `cardBracketFlags` joined. */
export const MARK_COLUMNS = {
  gameChanger: cards.gameChanger, category: cards.gameChangerCategory, landDenial: cardBracketFlags.massLandDenial, extraTurn: cardBracketFlags.extraTurn,
};
export const marksOf = (m: { gameChanger: boolean | null; category: string | null; landDenial: boolean | null; extraTurn: boolean | null }): BracketMarks => ({
  gameChanger: m.gameChanger === true, fastMana: m.gameChanger === true && m.category === "fastmana", landDenial: m.landDenial === true, extraTurn: m.extraTurn === true,
});

/** The strategies' cards as `strategiesView` lays them out. */
export async function readStrategyCards(userId: string, ids: string[]) {
  return (await strategyCardsQuery(userId, ids)).map(({ gameChanger, category, landDenial, extraTurn, ...card }) => ({ ...card, marks: marksOf({ gameChanger, category, landDenial, extraTurn }) }));
}

/** The cards' names and art, their bracket marks, and whether the reader owns each. Exported so a test can read its SQL. */
export function strategyCardsQuery(userId: string, ids: string[]) {
  return db.select({
    oracleId: cards.oracleId,
    name: cards.name,
    imageUri: cards.imageUri,
    // Aliased and qualified: Drizzle drops the table from a column inside a single-table select's projection.
    owned: sql<boolean>`exists (select 1 from ${collectionItems} ci where ci.user_id = ${userId} and ci.oracle_id = ${cards}.oracle_id and ci.quantity > 0)`,
    ...MARK_COLUMNS,
  }).from(cards).leftJoin(cardBracketFlags, eq(cardBracketFlags.oracleId, cards.oracleId)).where(inArray(cards.oracleId, ids));
}

/** Every card the strategies name, for the page's one art, claim and price read. */
export const strategyCardIds = (stored: StoredStrategies | null): { oracleId: string; owned: boolean }[] =>
  stored ? [...stored.cards].map(([oracleId, { owned }]) => ({ oracleId, owned })) : [];

/** The typical strategy needs EDHREC's deck count and something to say: a theme that names it, or our sentence. */
export const hasTypical = (support: { decks: number | null; tags: NonNullable<StoredStrategies["support"]>["tags"]; line: string | null } | null | undefined): boolean =>
  !!support?.decks && (support.line !== null || typicalName(typicalThemes(support.tags)) !== null);

/** The strategies as the page draws them. A card the catalog has lost since is left out; the typical one needs EDHREC's count and something to say. */
export function strategiesView(
  stored: StoredStrategies,
  over: { art: ReadonlyMap<string, string>; availability: ReadonlyMap<string, Availability>; prices: ReadonlyMap<string, PriceFact> },
): CommanderStrategiesView {
  const view = (oracleId: string): StrategyCardView[] => {
    const fact = stored.cards.get(oracleId);
    return fact ? [{
      oracleId, name: fact.name, owned: fact.owned, imageUri: over.art.get(oracleId) ?? fact.imageUri,
      availability: over.availability.get(oracleId) ?? null, price: over.prices.get(oracleId) ?? null,
    }] : [];
  };
  const { support } = stored;
  const themes = typicalThemes(support?.tags ?? []);
  const name = typicalName(themes);
  const keyCards = stored.keyCards.toSorted((a, b) => (b.inclusion ?? -1) - (a.inclusion ?? -1))
    .flatMap((k) => view(k.oracleId).map((c) => ({ ...c, inclusionPct: k.inclusion === null ? null : Math.round(k.inclusion) })));
  return {
    typical: support && hasTypical(support)
      ? { name, decks: support.decks, line: support.line, themes, cards: keyCards }
      : null,
    ideas: stored.ideas.map((i) => ({
      id: i.id, kind: i.kind, role: i.role, name: i.name, pitch: i.pitch, why: i.why, early: i.early, catch: i.catch,
      hingeOracleId: i.hingeOracleId,
      hinge: i.hingeOracleId ? (stored.cards.get(i.hingeOracleId)?.name ?? null) : null,
      needs: strategyNeeds(i, (id) => stored.cards.get(id)?.marks),
      cards: i.cards.flatMap((c) => view(c.oracleId).map((v) => ({ ...v, job: c.job }))),
    })),
  };
}

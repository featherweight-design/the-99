import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "../../db";
import { cardBracketFlags, cards, commanderStrategies, guidedBuilds } from "../../db/schema";
import { withOwnedCardArt } from "../collection/owned-printings";
import { loadAvailability } from "../decks/availability-query";
import { isSpareCopy } from "../decks/held-copy";
import { cheapestNow, loadPrices } from "../decks/price-query";
import { pullDeckIds } from "../guided/pull-deck-ids";
import type { GuidedPicks } from "../guided/run";
import { poolOwnership } from "../guided/v2/pull-ownership";
import { reportSurvived } from "../sentry/survived";
import { readerStoreForPage } from "../stores/preference";
import { strategyIdeasEnabled } from "./flag";
import { bracketSetBy, keptStrategyCards, type KeepLimits, type StrategyCardFacts } from "./kept";
import { MARK_COLUMNS, marksOf, readStrategyCards, strategiesView } from "./read";
import type { IdeaView, RunStrategy, StrategyNeeds } from "./types";

/** Guided build's side of the strategies (handoff items 6 to 9): what the Strategy step offers, and what a run is given. SERVER-ONLY. */

type Row = typeof commanderStrategies.$inferSelect;

/** The commander's own strategies, or the pair's. A pair is stored smaller id first. */
const ownRows = (commanderIds: readonly string[]) => {
  const [a, b] = [...commanderIds].sort();
  return and(eq(commanderStrategies.commanderOracleId, a!), b === undefined ? isNull(commanderStrategies.partnerOracleId) : eq(commanderStrategies.partnerOracleId, b));
};

/** Strategies by id that fit these commanders: their own, or one of theirs alone, carried in before a partner was picked. */
const rowsById = (commanderIds: readonly string[], ids: readonly string[]) => and(
  inArray(commanderStrategies.id, [...ids]),
  or(ownRows(commanderIds), and(inArray(commanderStrategies.commanderOracleId, [...commanderIds]), isNull(commanderStrategies.partnerOracleId))),
);

/** Exported so a test can read its SQL. */
export function offeredStrategiesQuery(commanderIds: readonly string[], carriedId: string | null) {
  return db.select().from(commanderStrategies)
    .where(carriedId === null ? ownRows(commanderIds) : or(ownRows(commanderIds), rowsById(commanderIds, [carriedId])))
    .orderBy(asc(commanderStrategies.position), asc(commanderStrategies.id));
}

/** What the Strategy step offers. `owned` is a copy free for this deck (H1: a held one is a buy, at a price). With the prices' newest date
 *  for their labels, and what the Cards step counts a strategy's kept cards by. `carriedId` is the one New deck brought along. */
export type OfferedIdeas = { ideas: IdeaView[]; newestAsOf: Date | null; facts: Record<string, StrategyCardFacts> };

const readMarks = async (ids: string[]) => new Map((await db.select({ oracleId: cards.oracleId, ...MARK_COLUMNS })
  .from(cards).leftJoin(cardBracketFlags, eq(cardBracketFlags.oracleId, cards.oracleId)).where(inArray(cards.oracleId, ids)))
  .map((m) => [m.oracleId, marksOf(m)] as const));

/** The bracket a run's strategies set, whatever the client sent (`bracketSetBy`). */
export async function bracketForRun(strategies: readonly RunStrategy[]): Promise<StrategyNeeds["bracket"] | null> {
  if (strategies.length === 0) return null;
  const marks = await readMarks([...new Set(strategies.flatMap((s) => s.cards.map((c) => c.oracleId)))]);
  return bracketSetBy(strategies, (id) => marks.get(id));
}

/** What the reader has and pays for each card, and its bracket marks: the same reads the run's pool makes. */
async function readCardFacts(userId: string, ids: string[]) {
  const [availability, prices, marks] = await Promise.all([
    loadAvailability(userId, { oracleIds: ids }),
    readerStoreForPage(userId).then((store) => loadPrices(ids, [], [], store)),
    readMarks(ids),
  ]);
  const facts = Object.fromEntries([...marks].map(([id, m]): [string, StrategyCardFacts] => [id, { cents: cheapestNow(prices, id), ...m }]));
  return { availability, prices, facts };
}

/** A carried strategy can hold a card the player made the partner: it is in the command zone, so no build keeps it in the 99. */
const withoutCommanders = (facts: Record<string, StrategyCardFacts>, commanderIds: readonly string[]) =>
  Object.fromEntries(Object.entries(facts).filter(([id]) => !commanderIds.includes(id)));

export async function readOfferedIdeas(userId: string, commanderIds: readonly string[], carriedId: string | null): Promise<OfferedIdeas> {
  const rows = await offeredStrategiesQuery(commanderIds, carriedId);
  const ids = [...new Set(rows.flatMap((r) => r.cards.map((c) => c.oracleId)))];
  if (ids.length === 0) return { ideas: [], newestAsOf: null, facts: {} };
  const [found, { availability, prices, facts }] = await Promise.all([
    readStrategyCards(userId, ids).then((named) => withOwnedCardArt(userId, named.map((f) => ({ ...f, artCropUri: null })))),
    readCardFacts(userId, ids),
  ]);
  const stored = { support: null, keyCards: [], ideas: rows, cards: new Map(found.map((f) => [f.oracleId, { name: f.name, imageUri: f.imageUri, marks: f.marks, owned: isSpareCopy(availability.get(f.oracleId)) }])) };
  return { ideas: strategiesView(stored, { art: new Map(), availability, prices: prices.prices }).ideas, newestAsOf: prices.newestAsOf, facts: withoutCommanders(facts, commanderIds) };
}

const toRun = ({ id, kind, name, pitch, wins, turns, early, catch: stops, hingeOracleId, cards }: Row): RunStrategy =>
  ({ id, kind, name, pitch, wins, turns, early, catch: stops, hingeOracleId, cards });

/** The ids a client sent, or null when they can't be a pick: at most one whole deck and one addition, so two at most. */
export function strategyIds(sent: unknown): string[] | null {
  if (sent === undefined || sent === null) return [];
  if (!Array.isArray(sent) || sent.length > 2 || !sent.every((s): s is string => typeof s === "string" && s.length > 0 && s.length <= 120)) return null;
  return new Set(sent).size === sent.length ? sent : null;
}

/** The strategies the ids name, whole deck first; null when one isn't found or two are of a kind. */
export function pickedStrategies(ids: readonly string[], found: readonly RunStrategy[]): RunStrategy[] | null {
  const picked = ids.flatMap((id) => found.find((f) => f.id === id) ?? []);
  if (picked.length !== ids.length || new Set(picked.map((p) => p.kind)).size !== picked.length) return null;
  return picked.sort((a, b) => Number(a.kind === "add") - Number(b.kind === "add"));
}

/**
 * The strategies a run is asked to follow, checked against its commanders. A deck's retry finds the ones its last run stored first, so it
 * builds what that run was given, with the switch off too. Null refuses the start: nothing is spent.
 */
export async function strategiesForRun(userId: string, commanderIds: readonly string[], sent: unknown, env: NodeJS.ProcessEnv, deckId: string | null = null): Promise<RunStrategy[] | null> {
  const ids = strategyIds(sent);
  if (ids === null || ids.length === 0) return ids === null ? null : [];
  if (deckId !== null) {
    const [last] = await db.select({ strategies: guidedBuilds.strategies }).from(guidedBuilds)
      .where(and(eq(guidedBuilds.deckId, deckId), eq(guidedBuilds.userId, userId))).orderBy(desc(guidedBuilds.createdAt)).limit(1);
    const again = pickedStrategies(ids, last?.strategies ?? []);
    if (again) return again;
  }
  if (!strategyIdeasEnabled(env)) return null;
  return pickedStrategies(ids, (await db.select().from(commanderStrategies).where(rowsById(commanderIds, ids))).map(toRun));
}

/**
 * The strategy cards a guided create puts down before its run, so a run that fails or is refused still leaves a deck that has them:
 * the ones the build keeps (`keptStrategyCards`), as the app's cards, which the run may take out again.
 */
export async function strategyCardsToPlace(userId: string, commanderIds: readonly string[], picks: GuidedPicks, env: NodeJS.ProcessEnv): Promise<string[]> {
  try {
    const strategies = await strategiesForRun(userId, commanderIds, picks.strategies, env);
    if (!strategies?.length) return [];
    const { availability, facts } = await readCardFacts(userId, [...new Set([...strategies.flatMap((s) => s.cards.map((c) => c.oracleId)), ...picks.kept])]);
    const inDeck = withoutCommanders(facts, commanderIds);
    const pullable = new Set(pullDeckIds(picks.pullDeckIds));
    // Untrusted still, but a pick that is neither mode nor bracket only decides what a start refused next leaves in the deck.
    const limits = { mode: picks.poolMode, bracket: bracketSetBy(strategies, (id) => facts[id]) ?? picks.bracket, budgetCents: picks.budgetCents, first: picks.kept } as KeepLimits;
    return [...keptStrategyCards(strategies, limits, (id) => poolOwnership(availability.get(id), false, pullable).spare, (id) => inDeck[id])];
  } catch (error) {
    reportSurvived("guided.strategy-cards", error);
    return [];
  }
}

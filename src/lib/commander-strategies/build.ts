import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db } from "../../db";
import { commanderStrategies, guidedBuilds } from "../../db/schema";
import { withOwnedCardArt } from "../collection/owned-printings";
import { loadAvailability } from "../decks/availability-query";
import { isSpareCopy } from "../decks/held-copy";
import { loadPrices } from "../decks/price-query";
import { reportSurvived } from "../sentry/survived";
import { readerStoreForPage } from "../stores/preference";
import { strategyIdeasEnabled } from "./flag";
import { strategiesView, strategyCardsQuery } from "./read";
import type { IdeaView, RunStrategy } from "./types";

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

/** What the Strategy step offers. `owned` is a copy free for this deck (H1: a held one is a buy, at a price). With the prices' newest date for their labels. `carriedId` is the one New deck brought along. */
export type OfferedIdeas = { ideas: IdeaView[]; newestAsOf: Date | null };

export async function readOfferedIdeas(userId: string, commanderIds: readonly string[], carriedId: string | null): Promise<OfferedIdeas> {
  const rows = await offeredStrategiesQuery(commanderIds, carriedId);
  const ids = [...new Set(rows.flatMap((r) => r.cards.map((c) => c.oracleId)))];
  if (ids.length === 0) return { ideas: [], newestAsOf: null };
  const [facts, availability, prices] = await Promise.all([
    strategyCardsQuery(userId, ids).then((found) => withOwnedCardArt(userId, found.map((f) => ({ ...f, artCropUri: null })))),
    loadAvailability(userId, { oracleIds: ids }),
    readerStoreForPage(userId).then((store) => loadPrices(ids, [], [], store)),
  ]);
  const stored = { support: null, keyCards: [], ideas: rows, cards: new Map(facts.map((f) => [f.oracleId, { name: f.name, imageUri: f.imageUri, owned: isSpareCopy(availability.get(f.oracleId)) }])) };
  return { ideas: strategiesView(stored, { art: new Map(), availability, prices: prices.prices }).ideas, newestAsOf: prices.newestAsOf };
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
 * The strategy cards a guided create puts down before its run, so a run that fails or is refused still leaves a deck that has them. The
 * run may take them out again (they are the app's cards). Only cards I own puts down the ones with a free copy.
 */
export async function strategyCardsToPlace(userId: string, commanderIds: readonly string[], sent: unknown, ownedOnly: boolean, env: NodeJS.ProcessEnv): Promise<string[]> {
  try {
    const ids = [...new Set((await strategiesForRun(userId, commanderIds, sent, env) ?? []).flatMap((s) => s.cards.map((c) => c.oracleId)))];
    if (!ownedOnly || ids.length === 0) return ids;
    const seen = await loadAvailability(userId, { oracleIds: ids });
    return ids.filter((id) => isSpareCopy(seen.get(id)));
  } catch (error) {
    reportSurvived("guided.strategy-cards", error);
    return [];
  }
}

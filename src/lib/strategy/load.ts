/**
 * The reads behind a deck's top strategies (`score.ts`): the catalog baseline, memoised per catalog generation, and one
 * deck's nonland cards with their label themes. No model call. On with the Analysis tab.
 */
import { and, eq, sql } from "drizzle-orm";

import { db } from "../../db";
import { cardLabels, cards, deckCards, decks, deckVersionCards, judgedLabels } from "../../db/schema";
import { newestVersion } from "../decks/versions";
import { catalogGeneration } from "../cache/catalog-generation";
import { cacheForCatalog } from "../cache/catalog-read-cache";
import { labelGeneration } from "../labels/generation";
import { isLandFace } from "../cards/facet";
import { isGameCard } from "../cards/game-card";
import { freshVerifiedThemes } from "../labels/judged-read";
import { freshJobsOf } from "../labels/read";
import type { Job, LabelTheme } from "../labels/types";
import type { StrategyTheme } from "./score";
import { parseFocus } from "./focus";
import { focusKeys } from "./focus-pick";
import {
  catalogBaseline, deckStrategy, pendingChanges, strategyAxis,
  type DeckStrategy, type KeyedStrategyCard, type PendingChange, type StrategyAxis, type StrategyBaseline, type StrategyCard, type StrategyKey,
} from "./score";

type Reader = Pick<typeof db, "select">;

/**
 * Everything a card's strategy axes and FRESH label themes need. The label row comes whole, with the card inputs its
 * freshness is judged against, so a stale or malformed label counts as no label (`freshJobsOf`, the rule every label
 * reader applies) while the card keeps its type-line axes.
 */
export const cardColumns = {
  oracleId: cards.oracleId,
  name: cards.name,
  manaCost: cards.manaCost,
  oracleText: cards.oracleText,
  layout: cards.layout,
  typeLine: cards.typeLine,
  manaValue: cards.cmc,
  keywords: cards.keywords,
  labels: cardLabels.labels,
  labelModel: cardLabels.model,
  promptVersion: cardLabels.promptVersion,
  inputHash: cardLabels.inputHash,
  // The judgement themes (`judged_labels`): only what survived the verifier is read, and only while fresh.
  verifiedThemes: judgedLabels.verifiedThemes,
  judgedModel: judgedLabels.model,
  judgedVersion: judgedLabels.promptVersion,
  judgedHash: judgedLabels.inputHash,
};

/** One card with its label row, or no label row. */
export type CardRow = {
  oracleId: string; name: string; manaCost: string | null; oracleText: string | null; layout: string; typeLine: string;
  manaValue: number; keywords: string[]; quantity: number;
  labels: unknown; labelModel: string | null; promptVersion: string | null; inputHash: string | null;
  verifiedThemes: unknown; judgedModel: string | null; judgedVersion: string | null; judgedHash: string | null;
};

/** A card's FRESH label jobs; null for a card with no label row or a stale one. */
export function freshJobs(r: CardRow): Job[] | null {
  if (r.labelModel === null || r.promptVersion === null || r.inputHash === null) return null;
  return freshJobsOf({
    oracle_id: r.oracleId, labels: r.labels, model: r.labelModel, prompt_version: r.promptVersion, input_hash: r.inputHash,
    name: r.name, mana_cost: r.manaCost, type_line: r.typeLine, oracle_text: r.oracleText, layout: r.layout,
  });
}

/** The theme kinds of a card's FRESH labels; none for a card with no label row or a stale one. */
function labelThemes(r: CardRow): LabelTheme[] {
  return (freshJobs(r) ?? []).filter((j) => j.space === "theme").map((j) => j.kind as LabelTheme);
}

/** The judgement themes a card's FRESH verified row serves; none for no row, an unverified one or a stale one. */
function judgedThemes(r: CardRow): StrategyTheme[] {
  if (r.judgedModel === null || r.judgedVersion === null || r.judgedHash === null) return [];
  return freshVerifiedThemes({
    oracleId: r.oracleId, verifiedThemes: r.verifiedThemes, model: r.judgedModel, promptVersion: r.judgedVersion, inputHash: r.judgedHash,
    name: r.name, manaCost: r.manaCost, typeLine: r.typeLine, oracleText: r.oracleText, layout: r.layout,
  });
}

/** A card's strategy themes: its FRESH label themes and its FRESH verified judgement themes. */
export function freshThemes(r: CardRow): StrategyTheme[] {
  return [...labelThemes(r), ...judgedThemes(r)];
}

/** A commander-legal game card that is not a land, as the strategy reads count it. */
export function toStrategyCard(r: CardRow): KeyedStrategyCard | null {
  if (!isGameCard({ layout: r.layout, typeLine: r.typeLine }) || isLandFace(r.typeLine)) return null;
  return { oracleId: r.oracleId, typeLine: r.typeLine, manaValue: r.manaValue, keywords: r.keywords, oracleText: r.oracleText, themes: freshThemes(r), quantity: r.quantity };
}

const strategyCards = (rows: readonly CardRow[]) => rows.map(toStrategyCard).filter((c): c is KeyedStrategyCard => c !== null);

/** Every commander-legal card with its themes; apart so a test can render its SQL. */
export function catalogQuery(q: Reader) {
  return q
    .select({ ...cardColumns, quantity: sql<number>`1` })
    .from(cards)
    .leftJoin(cardLabels, eq(cardLabels.oracleId, cards.oracleId))
    .leftJoin(judgedLabels, eq(judgedLabels.oracleId, cards.oracleId))
    .where(eq(cards.commanderLegal, true));
}

/** One deck's cards with their themes, scoped to its owner; apart so a test can render its SQL. Commanders are columns on `decks`, never rows here. */
export function deckCardsQuery(q: Reader, userId: string, deckId: string) {
  return q
    .select({ ...cardColumns, quantity: deckCards.quantity })
    .from(deckCards)
    .innerJoin(decks, eq(decks.id, deckCards.deckId))
    .innerJoin(cards, eq(cards.oracleId, deckCards.oracleId))
    .leftJoin(cardLabels, eq(cardLabels.oracleId, cards.oracleId))
    .leftJoin(judgedLabels, eq(judgedLabels.oracleId, cards.oracleId))
    .where(and(eq(deckCards.deckId, deckId), eq(decks.userId, userId)));
}

/** One committed version's cards with their themes; apart so a test can render its SQL. The version is the reader's own. */
export function versionCardsQuery(q: Reader, versionId: string) {
  return q
    .select({ ...cardColumns, quantity: deckVersionCards.quantity })
    .from(deckVersionCards)
    .innerJoin(cards, eq(cards.oracleId, deckVersionCards.oracleId))
    .leftJoin(cardLabels, eq(cardLabels.oracleId, cards.oracleId))
    .leftJoin(judgedLabels, eq(judgedLabels.oracleId, cards.oracleId))
    .where(eq(deckVersionCards.versionId, versionId));
}

/** The baseline from the catalog's rows, one copy each. */
export function baselineFromRows(rows: readonly CardRow[]): StrategyBaseline {
  return catalogBaseline(strategyCards(rows));
}

// Memoised per catalog generation AND label generation, the way `precons/link-read.ts` memoises the precon catalog. The
// labels publish on their own schedule without moving the catalog generation (`labels/generation.ts`), so a key on the
// catalog alone would score fresh deck themes against stale baseline ones. Only the counts are kept, not the rows.
const MEMO_MS = 10 * 60 * 1000;
let memo: { generation: string; at: number; ticket: number; value: Promise<StrategyBaseline> } | null = null;
let tickets = 0;

/** The baseline as plain JSON, and back: its counts are Maps, which JSON drops. */
type StoredBaseline = { fixed: [string, number][]; types: [string, number][]; changelings: number; total: number; themes: [string, number][] };

export function storeBaseline(b: StrategyBaseline): StoredBaseline {
  return { fixed: [...b.axes.fixed], types: [...b.axes.types], changelings: b.axes.changelings, total: b.axes.total, themes: [...b.themes] };
}

export function restoreBaseline(s: StoredBaseline): StrategyBaseline {
  return {
    axes: { fixed: new Map(s.fixed) as StrategyBaseline["axes"]["fixed"], types: new Map(s.types), changelings: s.changelings, total: s.total },
    themes: new Map(s.themes) as StrategyBaseline["themes"],
  };
}

/** The counts every server shares, behind the memo. A function of its own, so the build can fingerprint what it reads. */
const sharedBaseline = (generation: string): Promise<StrategyBaseline> =>
  cacheForCatalog(generation, "strategy-baseline", async () => storeBaseline(baselineFromRows(await catalogQuery(db)))).then(restoreBaseline);

export async function loadStrategyBaseline(
  now: number = Date.now(),
  /** The rows, read here and shared with no other server: a test's own. */
  read?: () => PromiseLike<readonly CardRow[]>,
): Promise<StrategyBaseline> {
  const ticket = ++tickets;
  const [catalog, labels] = await Promise.all([catalogGeneration(), labelGeneration()]);
  // An unreadable label generation has no key: read uncached, which is the answer with no key.
  if (labels === undefined) return Promise.resolve().then(read ?? (() => catalogQuery(db))).then(baselineFromRows);
  const generation = `${catalog}|${labels}`;
  if (memo && memo.generation === generation && now - memo.at < MEMO_MS) return memo.value;
  // Settled once: a Drizzle builder is a lazy thenable that would run its query on every `then`.
  const entry = { generation, at: now, ticket, value: read ? Promise.resolve().then(read).then(baselineFromRows) : sharedBaseline(generation) };
  // An older read finishing last never rolls the memo back.
  if (memo && memo.ticket > ticket) return entry.value;
  memo = entry;
  entry.value.catch(() => {
    if (memo === entry) memo = null;
  });
  return entry.value;
}

/** One strategy of the deck's focus, with its axis on the working list and whether the top five hold it. */
export type StrategyFocus = { key: StrategyKey; axis: StrategyAxis; inTop: boolean };

/** What the strategy block draws. */
export type StrategyRead = {
  strategy: DeckStrategy;
  /** The deck's focus, at most two (`FOCUS_MAX`), in the order they were picked; empty with none. */
  picks: StrategyFocus[];
  /**
   * Each drawn strategy's change since the newest committed version, a key with no change left out. Null for a deck
   * with no version yet: there is nothing to compare with (a precon start's v0 is a version, and is compared with).
   */
  pending: Partial<Record<StrategyKey, PendingChange>> | null;
};

/** The pure half of `loadDeckStrategy`, over rows already read. */
export function strategyRead(
  live: readonly CardRow[],
  committed: readonly CardRow[] | null,
  baseline: StrategyBaseline,
  storedFocus: string | null,
): StrategyRead {
  const cards: StrategyCard[] = strategyCards(live);
  const strategy = deckStrategy(cards, baseline);
  const top = strategy.state === "ok" ? strategy.axes : [];
  // A stored key the vocabulary no longer names (a theme retired since) is dropped.
  const picks = focusKeys(parseFocus(storedFocus)).map((key) => ({
    key,
    axis: top.find((a) => a.key === key) ?? strategyAxis(cards, baseline, key),
    inTop: top.some((a) => a.key === key),
  }));
  const keys = [...top.map((a) => a.key), ...picks.filter((p) => !p.inTop).map((p) => p.key)];
  const pending = committed === null ? null : pendingChanges(strategyCards(committed), strategyCards(live), keys);
  return { strategy, picks, pending };
}

/** A deck's top strategies, its focus and its pending changes, or null for a deck that is not the reader's. */
export async function loadDeckStrategy(userId: string, deckId: string): Promise<StrategyRead | null> {
  const [[deck], rows, baseline, version] = await Promise.all([
    db.select({ focus: decks.strategyFocus }).from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId))),
    deckCardsQuery(db, userId, deckId),
    loadStrategyBaseline(),
    newestVersion(deckId),
  ]);
  if (!deck) return null;
  // The version read is not scoped by owner on its own; the deck row above is, and it is checked first.
  const committed = version ? await versionCardsQuery(db, version.id) : null;
  return strategyRead(rows, committed, baseline, deck.focus);
}

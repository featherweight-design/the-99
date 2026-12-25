/**
 * The strategy focus inside a Suggested changes run (handoff `design_handoff_the99_strategy_focus`, Calls 2 and 3). The
 * run reads the deck's focus and top strategies off the SAME list the prompt was built from (the run's head), tells the
 * model through the evidence pack's `focus`, and after validation writes two chips the model never could: how far an
 * addition moves the focus, and a cut that sits on none of the top strategies. No model call of its own: Suggested
 * changes stays one credit.
 */
import { eq, inArray } from "drizzle-orm";

import { db } from "../../db";
import { cardLabels, cards, judgedLabels } from "../../db/schema";
import { deckTuningCopy } from "../copy/deck-tuning";
import { strategyName } from "../copy/strategy-focus";
import type { ProfileHead } from "../profile/load";
import type { FocusPack } from "../tuning/evidence";
import type { TuningCitation } from "../../db/schema";
import type { FocusCandidate } from "./candidates";
import { cardColumns, loadStrategyBaseline, toStrategyCard, type CardRow } from "./load";
import { focusKeys, type Focus } from "./focus-pick";
import { deckStrategy, onStrategy, strategyAxis, type KeyedStrategyCard, type StrategyKey } from "./score";

type Reader = Pick<typeof db, "select">;

/** Catalog rows with their label rows, for the ids given; apart so a test can render its SQL. */
export function cardRowsQuery(q: Reader, oracleIds: readonly string[]) {
  return q
    .select({ ...cardColumns, quantity: cards.cmc })
    .from(cards)
    .leftJoin(cardLabels, eq(cardLabels.oracleId, cards.oracleId))
    .leftJoin(judgedLabels, eq(judgedLabels.oracleId, cards.oracleId))
    .where(inArray(cards.oracleId, [...oracleIds]));
}

/** One strategy of a run's focus, with its count on the deck. */
export type RunPick = { key: StrategyKey; name: string; copies: number };

/** What a run knows of its focus: the strategy, its count on the deck (`also` the second pick's, when there are two), the
 *  top strategies and each nonland card. */
export type RunStrategy = RunPick & { also?: RunPick; top: StrategyKey[]; cards: KeyedStrategyCard[]; names: Map<string, string> };

/** The run's picks, in order: one, or two. */
export const runPicks = (run: RunStrategy): RunPick[] => [{ key: run.key, name: run.name, copies: run.copies }, ...(run.also ? [run.also] : [])];

/** Whether a card counts toward any of the run's picks. */
const onPicks = (card: KeyedStrategyCard, run: RunStrategy) => runPicks(run).some((p) => onStrategy(card, p.key));

/** The rows for these ids, each carrying the quantity given (the catalog read has none). */
async function rowsFor(quantities: ReadonlyMap<string, number>, read: Reader): Promise<CardRow[]> {
  if (quantities.size === 0) return [];
  const rows = await cardRowsQuery(read, [...quantities.keys()]);
  return rows.map((r) => ({ ...r, quantity: quantities.get(r.oracleId) ?? 1 }));
}

/** The deck's top strategies over the head a run read, for a run with no focus (`loadRunStrategy` carries them on one with). */
export async function loadTopStrategies(head: ProfileHead, read: Reader = db): Promise<StrategyKey[]> {
  const quantities = new Map(head.cards.map((c) => [c.oracleId, c.quantity]));
  const [rows, baseline] = await Promise.all([rowsFor(quantities, read), loadStrategyBaseline()]);
  const strategy = deckStrategy(rows.map(toStrategyCard).filter((c): c is KeyedStrategyCard => c !== null), baseline);
  return strategy.state === "ok" ? strategy.axes.map((a) => a.key) : [];
}

/**
 * The run's strategy over the head it read: `deck_cards` only (the commanders are columns, never rows, as on the
 * ring), so "before" here is the count the ring's legend shows.
 */
export async function loadRunStrategy(head: ProfileHead, focus: Focus, read: Reader = db): Promise<RunStrategy> {
  const quantities = new Map(head.cards.map((c) => [c.oracleId, c.quantity]));
  const [rows, baseline] = await Promise.all([rowsFor(quantities, read), loadStrategyBaseline()]);
  const keyed = rows.map(toStrategyCard).filter((c): c is KeyedStrategyCard => c !== null);
  const strategy = deckStrategy(keyed, baseline);
  const [first, second] = focusKeys(focus).map((key) => ({ key, name: strategyName(key), copies: strategyAxis(keyed, baseline, key).copies }));
  return {
    ...first,
    ...(second ? { also: second } : {}),
    top: strategy.state === "ok" ? strategy.axes.map((a) => a.key) : [],
    cards: keyed,
    names: new Map(rows.map((r) => [r.oracleId, r.name])),
  };
}

/** The deck's cards that count toward each pick, by oracle id: what Proposed cuts keeps. */
export const focusCarriers = (run: RunStrategy): { name: string; oracleIds: string[] }[] =>
  runPicks(run).map((p) => ({ name: p.name, oracleIds: run.cards.filter((c) => onStrategy(c, p.key)).map((c) => c.oracleId) }));

/** The focus as the prompt states it, from the run's strategy and the cards it could add toward it (plan 4c). */
export function focusPack(run: RunStrategy, candidates: readonly FocusCandidate[] = []): FocusPack {
  const name = (id: string) => run.names.get(id) ?? id;
  const on = (key: StrategyKey) => [...new Set(run.cards.filter((c) => onStrategy(c, key)).map((c) => name(c.oracleId)))].sort();
  const offTop = run.top.length === 0 ? [] : run.cards
    .filter((c) => !onPicks(c, run) && !run.top.some((k) => onStrategy(c, k)))
    .map((c) => name(c.oracleId));
  return {
    name: run.name,
    copies: run.copies,
    nonland: run.cards.reduce((n, c) => n + c.quantity, 0),
    on: on(run.key),
    ...(run.also ? { also: { name: run.also.name, copies: run.also.copies, on: on(run.also.key) } } : {}),
    top: run.top.map(strategyName),
    offTop: [...new Set(offTop)].sort(),
    candidates: candidates.map((c) => ({ name: c.name, typeLine: c.typeLine, roles: c.roles, ...(c.text === undefined ? {} : { text: c.text }), ...(run.also && c.toward ? { toward: c.toward.map(strategyName) } : {}) })),
  };
}

/** A model citation restating that a card is on none of the top strategies, which the app's own chip says. */
const RESTATES_OFF_TOP = /\bon none of (them|the top|its top|the deck's top|the strategies|the deck's strategies)\b/i;

type Line = { addOracleId: string | null; cutOracleId: string | null; evidence: TuningCitation[] };

/**
 * The two chips the app writes after validation. The model may cite the focus by name with no figure (prompt version 10),
 * never its count, which the validator's denominator rule would drop; this chip carries the figure, so it replaces the
 * model's. An ADDITION on the focus leads with `focus · Tokens 11 → 12`: the
 * figure before and after that ONE addition, never chained across additions, since a player applies them in any order;
 * one chip for each of two picks the card counts toward.
 * A nonland CUT on none of the top strategies nor the focus leads with `list · on none of the top 5`. `adds` are the
 * kept additions' catalog cards; a land or an unknown card gets no chip.
 */
export function strategyChips<T extends Line>(lines: readonly T[], run: RunStrategy, adds: ReadonlyMap<string, KeyedStrategyCard>): T[] {
  const deck = new Map(run.cards.map((c) => [c.oracleId, c]));
  return lines.map((line) => {
    if (line.addOracleId) {
      const card = adds.get(line.addOracleId);
      // The model's own focus citation names the focus with no figure (`validate.ts`). On a card that counts toward it, the
      // app's chip says the same with its figure, so the model's goes; on one that does not, the claim is false and goes
      // too, even when it is all the line cites: the suggestion stands, with no chip claiming what the card does not do.
      const rest = line.evidence.filter((c) => c.kind !== "focus");
      if (!card || !onPicks(card, run)) return rest.length < line.evidence.length ? { ...line, evidence: rest } : line;
      const chips: TuningCitation[] = runPicks(run).filter((p) => onStrategy(card, p.key))
        .map((p) => ({ kind: "focus", value: deckTuningCopy.card.focusChip(p.name, p.copies, p.copies + 1) }));
      return { ...line, evidence: [...chips, ...rest] };
    }
    if (line.cutOracleId && run.top.length > 0) {
      const card = deck.get(line.cutOracleId);
      if (!card || onPicks(card, run) || run.top.some((k) => onStrategy(card, k))) return line;
      const chip: TuningCitation = { kind: "decklist", value: deckTuningCopy.card.offTop(run.top.length) };
      // The model quotes the pack's own line back ("Ponder: on none of the top strategies") despite being told not to
      // (eval v4: 10 of 36 chipped cuts). The app's chip says it once.
      return { ...line, evidence: [chip, ...line.evidence.filter((c) => !RESTATES_OFF_TOP.test(c.value))] };
    }
    return line;
  });
}

/** The kept additions' catalog cards, keyed by id, for `strategyChips`. A land reads as no card. */
export async function loadAddCards(addIds: readonly string[], read: Reader = db): Promise<Map<string, KeyedStrategyCard>> {
  const rows = await rowsFor(new Map(addIds.map((id) => [id, 1])), read);
  return new Map(rows.map(toStrategyCard).filter((c): c is KeyedStrategyCard => c !== null).map((c) => [c.oracleId, c]));
}

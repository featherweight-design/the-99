import { priceOf, priceState } from "../cards/price-fact";
import { strategyIdeasCopy } from "../copy/strategy-ideas";
import type { DeckStrategies } from "./deck";
import type { StrategyCardView, StrategyKind, StrategyNeeds } from "./types";

/** Suggested changes aimed at a strategy (handoff item 15): which cards come in. PURE, and the one rule for the form's own words and the run. */

/** The typical strategy's id, which has no row of its own. */
export const TYPICAL = "typical";

export type TowardCard = StrategyCardView & { /** The sets it was printed in. */ sets: readonly string[]; /** Why it comes in. */ why: string };
export type Toward = {
  id: string; name: string;
  /** Null for the typical strategy. */
  kind: StrategyKind | null;
  line: string | null; cards: readonly TowardCard[]; newestAsOf: Date | null;
  /** The commanders it is a strategy for. */
  leads: readonly string[];
  needs?: StrategyNeeds | null;
};
/** Kept for this deck, as the form holds it and the run reads it. */
export type TowardLimits = { capCents: number | null; sets: readonly string[]; ownedOnly: boolean; otherDecks?: boolean };

/** One of a deck's strategies as something to aim at, or null when it has none by that id, or none of its cards. */
export function towardOf({ strategies: { typical, ideas }, newestAsOf, sets, leads }: DeckStrategies, id: string): Toward | null {
  const card = (c: StrategyCardView, why: string): TowardCard => ({ ...c, sets: sets[c.oracleId] ?? [], why });
  const idea = ideas.find((i) => i.id === id);
  const toward: Toward | null = idea
    ? { id, name: idea.name, kind: idea.kind, line: idea.pitch, cards: idea.cards.map((c) => card(c, c.job)), newestAsOf, leads, needs: idea.needs }
    : id === TYPICAL && typical
      ? {
        id, name: typical.name ?? strategyIdeasCopy.typical, kind: null, line: typical.line,
        cards: typical.cards.map((c) => card(c, strategyIdeasCopy.toward.typicalWhy(c.inclusionPct))), newestAsOf, leads,
      }
      : null;
  return toward && toward.cards.length > 0 ? toward : null;
}

/** Whether the deck's limits leave a card out. A spare copy costs nothing, so no cap touches it (`docs/agents/held-copies.md` H1). */
function leftOut(card: TowardCard, limits: TowardLimits, newestAsOf: Date | null): boolean {
  if (limits.sets.length > 0 && !limits.sets.some((s) => card.sets.includes(s.toLowerCase()))) return true;
  if (card.owned) return false;
  if (limits.ownedOnly && !(limits.otherDecks && (card.availability?.owned ?? 0) > 0)) return true;
  const cents = card.price ? priceOf(card.price, priceState(card.price, newestAsOf)) : null;
  return limits.capCents !== null && cents !== null && cents > limits.capCents;
}

/** The strategy's cards against the deck's list: what it has, what it is missing, and which of those the limits leave out. */
export function splitToward(toward: Toward, inDeck: ReadonlySet<string>, limits: TowardLimits) {
  const has = toward.cards.filter((c) => inDeck.has(c.oracleId));
  const missing = toward.cards.filter((c) => !inDeck.has(c.oracleId));
  const out = missing.filter((c) => leftOut(c, limits, toward.newestAsOf));
  return { has, missing, out, coming: missing.filter((c) => !out.includes(c)) };
}

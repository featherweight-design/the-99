import { strategyName } from "../copy/strategy-focus";
import { reportSurvived } from "../sentry/survived";
import { loadStrategyBaseline, toStrategyCard } from "../strategy/load";
import { cardRowsQuery } from "../strategy/run";
import { onStrategy, scoredAxes, MIN_NONLAND, type KeyedStrategyCard, type StrategyBaseline, type StrategyKey } from "../strategy/score";
import { deckNameIndex, normalizeName, type SynopsisFacts } from "../synopsis/facts";
import { db } from "../../db";
import type { WinPlan } from "./plan";

/**
 * The deck's cards counted by what they do, off the card labels (`strategy/score.ts`): what the deck holds more of than the game does,
 * most telling first. The model picked a few cards that stood out and left out whole strategies (seven cards that force attacks); the
 * count is what it must account for. `main` marks the ones a plan covers.
 */
/** Names a reader of the prompt takes the wrong way: the drain label holds burn too, and goad any forced attack. */
const PLAIN: Partial<Record<StrategyKey, string>> = {
  drain: "Damage or life loss dealt to players", goad: "Goad and forced attacks", stax: "Taxes and locks on opponents", pillowFort: "Keeping attackers away",
  doublers: "Doubling what you get", castFree: "Casting spells for free", recursion: "Getting cards back from the graveyard", tribal: "A creature type",
  theft: "Taking opponents' cards", clones: "Copying creatures", mill: "Putting libraries into graveyards", spellslinger: "Payoffs for casting instants and sorceries",
};

export type DeckGroup = { name: string; cards: { oracleId: string; name: string }[]; main: boolean };

/** Groups given, and how many of them a plan has to cover. A plan has at most four parts. */
const SHOWN = 8;
const MAIN = 3;
/** Fewer cards than this are a few good cards, not a strategy. */
const MAIN_CARDS = 5;
/** A few creatures share a type in any deck, so a type asks for more. */
const MAIN_TYPE_CARDS = 10;
/** What nearly every deck holds to help its plan along, which is not one. Shown, never asked for. */
const SUPPORT: ReadonlySet<StrategyKey> = new Set<StrategyKey>(["haste", "evasion", "protection", "draw", "etbDraw", "finisher", "treasure", "graveyardHate", "artifacts", "enchantments"]);

export function groupsOf(cards: readonly KeyedStrategyCard[], names: ReadonlyMap<string, string>, baseline: StrategyBaseline): DeckGroup[] {
  if (cards.reduce((n, c) => n + c.quantity, 0) < MIN_NONLAND) return [];
  let main = 0;
  return scoredAxes(cards, baseline).slice(0, SHOWN).map(({ key }) => {
    const on = cards.filter((c) => onStrategy(c, key)).map((c) => ({ oracleId: c.oracleId, name: names.get(c.oracleId) ?? "" })).filter((c) => c.name !== "");
    const isMain = main < MAIN && !SUPPORT.has(key) && on.length >= (key.startsWith("typal:") ? MAIN_TYPE_CARDS : MAIN_CARDS);
    if (isMain) main += 1;
    return { name: PLAIN[key] ?? strategyName(key), cards: on, main: isMain };
  });
}

/** Empty when the labels cannot be read: the plan is then written without the counts, as it was. */
export async function readGroups(facts: Pick<SynopsisFacts, "cards" | "commanders">): Promise<DeckGroup[]> {
  const deck = deckNameIndex(facts.cards);
  const commanders = new Set(facts.commanders.map((n) => deck.get(normalizeName(n))?.oracleId));
  const held = new Map(facts.cards.filter((c) => !commanders.has(c.oracleId)).map((c) => [c.oracleId, c]));
  if (held.size === 0) return [];
  try {
    const [rows, baseline] = await Promise.all([cardRowsQuery(db, [...held.keys()]), loadStrategyBaseline()]);
    const cards = rows.map((r) => toStrategyCard({ ...r, quantity: held.get(r.oracleId)?.quantity ?? 1 })).filter((c): c is KeyedStrategyCard => c !== null);
    return groupsOf(cards, new Map([...held].map(([id, c]) => [id, c.name])), baseline);
  } catch (error) {
    reportSurvived("how-deck-wins.groups", error);
    console.error("a deck's cards could not be counted by what they do", error);
    return [];
  }
}

/**
 * The main groups a plan leaves out. A group is covered by a part most of whose cards are in it, so one card that also does something
 * else does not stand in for it, or by two of its cards anywhere in the plan's parts, or by a covered group that holds most of its cards.
 */
export function gapsIn(plan: WinPlan, groups: readonly DeckGroup[]): DeckGroup[] {
  const covered = (g: DeckGroup) => {
    const ids = new Set(g.cards.map((c) => c.oracleId));
    const hits = plan.parts.map((p) => p.cards.filter((c) => ids.has(c.oracleId)).length);
    return plan.parts.some((p, i) => hits[i] * 2 > p.cards.length) || hits.reduce((a, b) => a + b, 0) >= 2;
  };
  const main = groups.filter((g) => g.main);
  const held = main.filter(covered);
  return main.filter((g) => !held.includes(g) && !held.some((h) => {
    const ids = new Set(h.cards.map((c) => c.oracleId));
    return g.cards.filter((c) => ids.has(c.oracleId)).length * 2 > g.cards.length;
  }));
}

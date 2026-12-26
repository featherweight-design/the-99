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

/** `copies` counts a card as often as the deck holds it. `support` helps any plan along, so it is never a strategy of its own; a group that is neither may still be one. */
export type DeckGroup = { name: string; cards: { oracleId: string; name: string }[]; copies: number; main: boolean; support?: true };

/** Labels given, and how many groups a plan has to cover. A plan has at most four parts. */
const SHOWN = 8;
const MAIN = 3;
/** A few cards are a strategy when no other strategy in the deck is as telling, whatever support ranks above them; further down, it takes more of them. */
const isStrategy = (rank: number, count: number) => (rank < 3 ? count >= 5 : count >= 8);
/** Creatures of one type fill many decks by chance (Humans most of all): it is the plan when it is about the most telling thing there is. */
const isTypal = (rank: number, count: number) => rank < 2 && count >= 10;
/** Cards that turn into something else, which no label counts. A spell that can be played as a land is there for its land. */
const TURNS = { layouts: ["transform", "modal_dfc"], min: 12, name: "Double-faced cards, which turn into or can be cast as something else" };
/**
 * A commander that uses the top card of the library (Yuriko reveals it) is played with cards that choose what is there, which no label
 * counts. Without such a commander they are only card draw. Told apart by their text: a card that sends the rest to the bottom sets nothing up.
 * A commander that only looks there, puts a card there, or takes from an opponent's library is not one.
 */
const TOP = {
  uses: /(?<!\b(?:on|look at)(?: the)? )\btop (?:(?:\w+ )?cards? )?of (?:your|each player's) library\b|\beach player\b[^.]*\btop (?:(?:\w+ )?cards? )?of their library\b/i,
  chooses: /\bscry\b|\bsurveil\b|on top of your library|on top in any order|put them back in any order|\bput (?:that card|the card|it|them|those cards) (?:back )?on top\b(?! of (?:its|their|that))/i,
  min: 4, name: "Choosing what is on top of your library, which the commander uses",
};
/** What nearly every deck holds to help its plan along, which is not one. Shown, never asked for. */
const SUPPORT: ReadonlySet<StrategyKey> = new Set<StrategyKey>(["haste", "evasion", "protection", "draw", "etbDraw", "finisher", "treasure", "graveyardHate", "artifacts", "enchantments"]);

export function groupsOf(cards: readonly (KeyedStrategyCard & { layout?: string })[], names: ReadonlyMap<string, string>, baseline: StrategyBaseline, commanderText = ""): DeckGroup[] {
  if (cards.reduce((n, c) => n + c.quantity, 0) < MIN_NONLAND) return [];
  const named = (on: readonly KeyedStrategyCard[]) => on.flatMap((c) => { const name = names.get(c.oracleId); return name ? [{ oracleId: c.oracleId, name }] : []; });
  const copiesOf = (on: readonly KeyedStrategyCard[]) => on.reduce((n, c) => n + c.quantity, 0);
  const turns = cards.filter((c) => TURNS.layouts.includes(c.layout ?? "") && !(c.layout === "modal_dfc" && /\/\/.*\bLand\b/.test(c.typeLine)));
  const first: DeckGroup[] = copiesOf(turns) >= TURNS.min ? [{ name: TURNS.name, cards: named(turns), copies: copiesOf(turns), main: true }] : [];
  // Without its reminder text, which explains scry as looking at the top card.
  const chooses = TOP.uses.test(commanderText.replace(/\([^)]*\)/g, "")) ? cards.filter((c) => TOP.chooses.test(c.oracleText ?? "")) : [];
  if (copiesOf(chooses) >= TOP.min) first.push({ name: TOP.name, cards: named(chooses), copies: copiesOf(chooses), main: true });
  // The set-up cards serve the commander beside the strategies, so they take the place of none.
  let main = first.filter((g) => g.name !== TOP.name).length;
  let typal = false;
  let strategies = 0;
  return [...first, ...scoredAxes(cards, baseline).slice(0, SHOWN).map(({ key }, rank): DeckGroup => {
    const on = cards.filter((c) => onStrategy(c, key));
    const copies = copiesOf(on);
    const isType = key.startsWith("typal:");
    const support = SUPPORT.has(key);
    const isMain = main < MAIN && !support && (isType ? !typal && isTypal(rank, copies) : isStrategy(strategies, copies));
    if (!support) strategies += 1;
    if (isMain) main += 1;
    if (isMain && isType) typal = true;
    return { name: PLAIN[key] ?? strategyName(key), cards: named(on), copies, main: isMain, ...(support ? { support: true } : {}) };
  })];
}

/** Empty when the labels cannot be read: the plan is then written without the counts, as it was. */
export async function readGroups(facts: Pick<SynopsisFacts, "cards" | "commanders">): Promise<DeckGroup[]> {
  const deck = deckNameIndex(facts.cards);
  const commanders = new Set(facts.commanders.map((n) => deck.get(normalizeName(n))?.oracleId));
  const commanderText = facts.cards.filter((c) => commanders.has(c.oracleId)).map((c) => c.oracleText ?? "").join("\n");
  const held = new Map(facts.cards.filter((c) => !commanders.has(c.oracleId)).map((c) => [c.oracleId, c]));
  if (held.size === 0) return [];
  try {
    const [rows, baseline] = await Promise.all([cardRowsQuery(db, [...held.keys()]), loadStrategyBaseline()]);
    const cards = rows.flatMap((r) => {
      const card = toStrategyCard({ ...r, quantity: held.get(r.oracleId)?.quantity ?? 1 });
      return card ? [{ ...card, layout: r.layout }] : [];
    });
    return groupsOf(cards, new Map([...held].map(([id, c]) => [id, c.name])), baseline, commanderText);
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

/** The second try's plan when it left out less than the draft, and the draft otherwise: a second try that answers with the draft, or fails its check, changes nothing. */
export const betterPlan = (draft: WinPlan, second: WinPlan | null, groups: readonly DeckGroup[]): WinPlan =>
  second && gapsIn(second, groups).length < gapsIn(draft, groups).length ? second : draft;

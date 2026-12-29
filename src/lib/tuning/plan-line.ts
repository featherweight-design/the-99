import type { ComboPieceState } from "../synopsis/facts-extra";
import type { WinPlan } from "../how-deck-wins/plan";
import { noteMoved } from "../how-deck-wins/words";
import { asksFewerCombos } from "./combo-guard";

/**
 * How a deck wins, as Suggested changes v2, Proposed cuts and the second look read it, so the three judge a card against one
 * plan. The evidence in order: the player's note, then the plan written with the Overview, then, only with neither, the
 * deck's tagline. Pure.
 */

/** Said when the player's own words are in the prompt. Without it, reruns of a sample deck read the plan off the commander alone
 *  and called cards that carry the player's plan "against the plan". */
export const PLAN_LINE =
  "When the player's description says how the deck plays or wins, that is its plan, every part of it, even a part the commander's text or an overview does not mention or seems to work against. Ask how the commander rewards each part before calling a card off plan. A payoff that punishes others for NOT doing something is fed by every card that stops them from doing it, not only by cards that make them choose; a payoff on what opponents have is fed by giving them more of it. When the player's words can be read two ways, the cards decide: take the reading that several cards in the deck already serve, and never call that group of cards off plan. Whatever else ranks higher, a card that does what the player describes is never off plan. A description that says nothing about how the deck plays (a joke, a boast, a story) is not a plan: take the plan from the commander and the cards instead.";

export const WINS_HEADING = "How this deck wins";

/** Said when the deck's written plan is in the prompt. */
export const WINS_LINE =
  `"${WINS_HEADING}" is the deck's plan, in parts, with the cards that carry each part. Judge every card against all of it: a card that serves any one part is on plan, even when it seems to work against another part or against the commander. The plan was drafted from the list and can miss a second way the deck wins: when several cards in the deck share one job the plan does not name, treat that job as another part of it, and never call those cards against the plan. Where the player's own words differ from it, their words win.`;

/** Both cut steps (2026-12-27): 20 and 13 damage to every creature were named as board wipes that work against the plan, in a deck whose plan sends that damage on to players. */
export const SWEEP_LINE =
  "Before you call a card that hits every creature, permanent or player a sweeper, or say it works against the plan, check it against the deck's own cards: beside cards that pass on the damage a creature takes, or that pay off creatures dying, it is one of the ways the deck wins, even though it clears the table. Cut it then only for a better card of the same kind, and say so.";

/** Both tools (2026-12-27): equipment that keeps the commander alive was cut as off plan, since no part of a written plan names it. */
export const GUARD_LINE =
  "When the plan needs the commander on the table or attacking, a card that protects it (hexproof, ward, indestructible, a counterspell, a way to bring it back) or gives it haste serves the plan, though no part of the plan names it. Weigh it against the deck's other protection, never as off plan or as doing nothing, and never cut it only because the deck has one other: a commander the deck leans on wants two or three. Shroud counts as protection like the rest. It stops only the one creature that has it from being targeted, by you as well as by others: the commander wearing it can still target every other creature, so never say it stops the commander's ability or works against the plan.";

/** Both tools (2026-12-27): a burn spell that counts nonbasic lands was cut because its own player runs mostly basics, which is why it is good there. */
export const RIVALS_LINE =
  "A card that punishes or limits players for something they have or do is judged by what the opponents are likely to have or do, not by this deck's own count of it. Most Commander decks run many nonbasic lands, so a card that punishes nonbasics hits opponents hard, and a deck of mostly basic lands is the best home for it: it deals them that damage and spares its own player, so those basics are never a reason to cut it.";

/** Both tools (2026-12-27): a commander that deals damage equal to a revealed card's mana value lost its 14 and 15 mana cards for costing too much. */
export const UNCAST_LINE =
  "A card can serve the plan without ever being cast. When the commander or the plan pays off a card that is revealed, milled, discarded, exiled or put into play another way, judge each card by what it does then. Where the payoff counts mana value, such as damage equal to the mana value of a revealed card, the most expensive cards are the deck's strongest hits: a high mana value is their job there, never a reason to cut them, and never call one uncastable or off plan. A card that also has a cheaper way to be cast is better still.";

/** Abilities and acts whose names are close (Hugh, 2026-12-28: a discerning player tells them apart). Find a deck's sentences, the cuts and the second look read it. */
export const ABILITY_LINE =
  "Name an ability as the card that has it prints it, and only for cards that have it: commander ninjutsu belongs to the commander that prints it and is not the ninjutsu of the other Ninjas, partner with is not partner, and casting a card is not putting it onto the battlefield.";

/** Cuts and the second look (2026-12-29): a one-mana spell that returns a creature was cut three times from a deck of cheap attackers whose abilities pay off again
 *  on each return, for "serving no part of the plan" and for a life cost that is small there. Cards were judged only by the plan's first step. */
export const AGAIN_LINE =
  "Judge a card by what it does with the commander and the deck's own best cards at every point of a game, not only by whether it helps the plan's first step: with one still in hand, one already in play, and one that has died. A card that returns, repeats, copies, untaps, protects or gets through one of the creatures the plan runs on serves the plan, though no part of the plan names it. So does one whose own payoff is fed by what the commander or the rest of the deck does. Judge a cost by what this deck would pay: life equal to a mana value is little where most creatures are cheap, and a cost in life alone is never a reason to cut a card that costs less mana than the others doing its job.";

/** A commander that uses its player's top card and hurts opponents for that card's mana value (Yuriko): a payoff on a spell that was cast, or that hurts its own player, is not one. */
const TOP_CARD = /\btop (?:\w+ )?cards? of your library\b/i;
const HITS_FOR_MANA_VALUE = /\b(?:opponents? loses? life|deals? damage) equal to (?:its|that card's|the (?:exiled|revealed|milled) card's) mana value/i;
/** The mana value from which a card in such a deck is there to be revealed. */
export const REVEAL_HIT_MV = 7;

/** The nonland cards such a deck holds for their mana value, by oracle id. No written plan names them, and the model cut them for what they cost, so no cut may take one. */
export function revealHits(commanderText: string, cards: readonly { oracleId: string; typeLine: string; mv: number }[]): string[] {
  const text = commanderText.replace(/\([^)]*\)/g, "");
  if (!TOP_CARD.test(text) || !HITS_FOR_MANA_VALUE.test(text)) return [];
  return cards.filter((c) => c.mv >= REVEAL_HIT_MV && !/\bland\b/i.test(c.typeLine.split(" // ")[0])).map((c) => c.oracleId);
}

/** At most this mana for a spell that brings a creature back, and at least this many creatures to bring: under them it is a card like any other. */
const RETURN_MV = 2;
const RETURN_CREATURES = 15;
/** This many of them and they are a job many cards share, which the crowded jobs judge. */
const RETURNS_CROWDED = 4;
const RETURNS_CREATURE = /^(?:put|return) target creature card from (?:a|your) graveyard (?:onto|to) the battlefield|^enchant creature card in a graveyard/i;

/**
 * The few cheap spells that bring back any creature of a creature deck, by oracle id (2026-12-28). Told to weigh them, the model still cut
 * Reanimate from a deck of Ninjas in one run of two, for serving no part of its plan, so no cut may take one.
 */
export function cheapReturns(cards: readonly { oracleId: string; typeLine: string; mv: number; text?: string | null }[]): string[] {
  if (cards.filter((c) => /\bcreature\b/i.test(c.typeLine.split(" // ")[0])).length < RETURN_CREATURES) return [];
  const found = cards.filter((c) => c.mv <= RETURN_MV && /\b(?:instant|sorcery|aura)\b/i.test(c.typeLine.split(" // ")[0]) && RETURNS_CREATURE.test(c.text ?? ""));
  return found.length < RETURNS_CROWDED ? found.map((c) => c.oracleId) : [];
}

/** Proposed cuts (2026-12-27): nine cards did one job, the weakest of them went unnamed, and cards with no rival in the deck were cut instead. */
export const RIVAL_CARDS_LINE =
  "Then \"crowded\": up to 5 jobs that three or more of the cards you may cut share, the most crowded first, taking a job as what the cards do at the table (proliferate, ramp, counter a spell, draw, mill, double counters, protect the commander), whatever their roles say. For each: \"job\" in a few words, \"cards\" up to 10 of the cards that do it, cheapest first, each with its mana value, such as \"Ponder 1\", then \"weakest\" the one card doing it worst for its mana (compare what each costs first, unless the deck pays off a high mana value, then what else each does; storm, X and copy lines count for what they do on a normal turn, a single copy), and \"why\" in at most 15 words against the others: it costs more, works once where they repeat, does only this where they do more, or needs more to go right. A card in \"weakest\" is a stronger cut than a card on plan that has no rival, even though its job is part of the plan, so weigh these first, right after the cards that serve no part of the plan.";

/** Proposed cuts' first step (2026-12-27): asked for its cuts at once, it named the cards that keep creatures home in a deck that punishes staying home,
 *  every run, and the second look took them off again. The look finds them because it writes this first. */
export const WANTS_LINE =
  "Before any cut, write \"wants\", at most 40 words: what the commander's text rewards, needs or punishes, and what the plan and the player's words add, each said as what has to happen at the table for it to pay off. When a payoff counts what players do NOT do, or what they are left with, say so in that form. Then \"feeds\": up to 12 cards from the list that give those what they need though they deal no damage and draw nothing themselves, worked out from what each causes at the table. A card that limits, stops or taps what others do feeds a payoff that punishes them for not doing it, and a card that gives opponents creatures or other permanents feeds a payoff that counts what they have. A card in \"feeds\" is on plan: do not cut it as off plan or as having no payoff.";

/** The plan as an Overview holds it, with the note it was written from. */
export type WrittenPlan = WinPlan & { note: string | null };
/** The plan as a run reads it. `moved`: the player's note changed since, so it is read and no longer binds what may be cut. */
export type HeldPlan = WinPlan & { moved?: boolean };

/** The plan with the cards the deck still holds, since the Overview may be of an older list. Null when it holds none, and
 *  when the note it was written from is gone: that plan was the note's. */
export function heldPlan(plan: WrittenPlan | null | undefined, inDeck: ReadonlySet<string>, note: string | null): HeldPlan | null {
  if (!plan || (plan.note?.trim() && !note?.trim())) return null;
  const parts = plan.parts.map((p) => ({ ...p, cards: p.cards.filter((c) => inDeck.has(c.oracleId)) })).filter((p) => p.cards.length > 0);
  return parts.length > 0 ? { text: plan.text, parts, ...(noteMoved(plan.note, note) ? { moved: true } : {}) } : null;
}

export function planBlock(plan: WinPlan): string[] {
  return [`${WINS_HEADING}: ${plan.text}`, ...plan.parts.map((p) => `- ${p.label}: ${p.cards.map((c) => c.name).join(", ")}`)];
}

/** The player's words a run reads: their note, or the tagline while the deck has no plan. A tagline that asks for fewer combos
 *  is a rule, not a line for fun, so it is read with a plan too. */
export function wordsWithPlan(words: string | null, isNote: boolean, plan: WinPlan | null): string | null {
  return plan && !isNote && !asksFewerCombos(words) ? null : words;
}

/**
 * The plan's cards, which no cut may take unless the player asks: one they name to swap out, a piece of a combo when they ask
 * for fewer combos, or any of them once their note has moved on from the plan. Like a Key card, one is held however few cards
 * are left to cut (Hugh, 2026-12-25).
 */
export function protectedPlan(input: {
  plan: HeldPlan | null | undefined;
  pieces: ReadonlyMap<string, ComboPieceState> | null;
  fewerCombos: boolean;
  exempt?: ReadonlySet<string>;
}): string[] {
  const { plan, pieces, fewerCombos, exempt } = input;
  if (!plan || plan.moved) return [];
  return plan.parts.flatMap((p) => p.cards).map((c) => c.oracleId)
    .filter((id) => !exempt?.has(id) && !(fewerCombos && pieces?.get(id) === "assembled"));
}

/** The names of the plan's cards a cut may not take, for the rule each prompt states: only what the validator holds it to. */
export const keptPlanNames = (plan: WinPlan, kept: readonly string[]) => plan.parts.flatMap((p) => p.cards).filter((c) => kept.includes(c.oracleId)).map((c) => c.name);

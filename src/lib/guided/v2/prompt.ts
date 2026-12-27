import { z } from "zod";

import { GAME_CHANGER_LIMIT } from "../../bracket/rules";
import { PLAYER_TEXT_SYSTEM_RULE, playerText } from "../../model/player-text";
import { READ_WORDS_MAX_CHARS } from "../../intake/limits";
import type { WordsChip } from "../../words/rules";
import type { PoolMode } from "../constants";
import { readBlock, type CommanderRead } from "./commander-read";
import type { DraftPoolCard } from "./pool";
import type { StrategyCard } from "../../commander-strategies/types";

/**
 * Guided build v2's draft prompt (plan phase 2b): the model drafts the deck's nonland cards from a numbered pool, most important
 * first, and names the cards that win. Code owns everything countable: the mana base (`mana.ts`), the land count (from the
 * drafted curve), the budget, the bracket ceiling and the Keep cards. Pure: catalog facts and the player's picks in, `{ system,
 * user }` out. The player's typed words, and the theme and style chips the read drew from them, reach the prompt only through
 * `playerText`; the deck's name never does (the commanders' names stand in), and nothing names the player.
 */

export type DraftInput = {
  commanders: readonly { oracleId?: string; name: string; manaCost: string | null; typeLine: string; oracleText: string | null }[];
  /** `cards`: a commander strategy's own cards and their jobs. Code keeps the ones inside the player's limits (`DraftPoolCard.keep`). */
  strategy: { label: string; blurb: string; cards?: readonly StrategyCard[] };
  /** A commander strategy added beside the chosen one: a handful of cards, never the lead. */
  beside?: { label: string; blurb: string; cards: readonly StrategyCard[] } | null;
  /** What the commander's own text asks for (`commander-read.ts`); null when the read failed. */
  read: CommanderRead | null;
  /** The commander's other strategies: co-themes the deck may carry where they serve the chosen one. */
  otherThemes: readonly string[];
  bracket: 1 | 2 | 3 | 4 | 5;
  /** The strategy's own cards go past `bracket`, and nothing else may. */
  beyond?: boolean;
  mode: PoolMode;
  budgetCents: number | null;
  /** The read's chips the player left on (`liveChips`). Hard chips are already in the pool; soft ones are asks. */
  chips: readonly WordsChip[];
  /** The player's words with tags resolved to names, within `READ_WORDS_MAX_CHARS`; null when none. */
  words: string | null;
  pool: readonly DraftPoolCard[];
  /** How many nonland cards the deck will hold at the most likely land count: the model is asked for a few more, ranked. */
  nonlandTarget: number;
  /** The most words a card's reason may take; `DRAFT_REASON_WORDS` when absent (the cost-trim arm asks for fewer). */
  reasonWords?: number;
  /** Two-card combos the pool can build (oracle ids; a commander's id stands for the commander), shown at High-Power only. */
  combos?: readonly (readonly string[])[];
  /** Key sentences (Hugh, 2026-12-21): a sentence of `KEY_REASON_WORDS` on a card of `KEY_REASON_ROLES`, no reason on the rest. */
  keySentences?: boolean;
};

/** The roles whose cards the draft writes a sentence for, with every card it lists in `winCons` (Hugh 2026-12-21: Ready's Key
 *  cards and Win conditions show these; its role sheets draw the other roles' cards as images). Every other card gets none, except
 *  a critic swap-in, which keeps the critic's sentence. */
export const KEY_REASON_ROLES = ["wincon", "payoff", "engine", "theme", "reveal"] as const;
/** A key-role card's sentence: at most 25 words, short is fine when complete (Hugh 2026-12-21: no floor, to avoid padding). */
export const KEY_REASON_WORDS = { max: 25 } as const;

/** Ranked cards asked for past the target: the land count is set from the curve after the draft, so the trim needs room. */
export const DRAFT_SPARE = 8;
export const DRAFT_REASON_MAX = 240;

export const draftReplySchema = z.object({
  cards: z.array(z.object({ n: z.number().int(), role: z.string(), reason: z.string() })),
  /** Pool numbers of the cards the deck wins with: code never trims them. */
  winCons: z.array(z.number().int()),
  plan: z.array(z.string()).nullish(),
});
export type DraftReply = z.infer<typeof draftReplySchema>;

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export const DRAFT_ROLES = ["ramp", "draw", "removal", "wipe", "protection", "engine", "payoff", "wincon", "theme", "reveal", "utility"] as const;

const BRACKET_RULE: Record<DraftInput["bracket"], string> = {
  1: "BRACKET 1 (Exhibition): no game changers, no mass land denial, no two-card combos, at most one extra-turn card. The deck is about its theme first.",
  2: "BRACKET 2 (Battlecruiser): no game changers, no mass land denial, no two-card combos, at most one extra-turn card.",
  3: `BRACKET 3 (Clash): a target and a ceiling. Draft 1 to ${GAME_CHANGER_LIMIT[3]} cards marked GC, the ones that serve this deck's plan best; none marked FAST. No mass land denial, no two-card combos, at most one extra-turn card.`,
  4: `BRACKET 4 (High-Power): a target and a ceiling. The deck must hold at least one thing Clash does not allow: 4 to ${GAME_CHANGER_LIMIT[4]} cards marked GC, two or more marked XTURN, a two-card combo from COMBOS below, or, only when none of those fits the plan, a card marked FAST (at most three). Take the route the commander and the plan already lean on (a commander that rewards extra turns takes XTURN cards, one built around a combo takes it); a combo may also be a backup way to win, listed in "winCons". No mass land denial.`,
  5: "BRACKET 5 (Unlimited): no limits beyond the format's. Play the strongest cards the plan can use.",
};

const MODE_RULE = (i: DraftInput): string => {
  if (i.mode === "owned") return "Every card in the pool is one the player owns a free copy of. Cost does not matter.";
  const free = "Cards marked OWN cost the player nothing and win ties.";
  if (i.mode === "budget") return `${free} BUDGET: the deck's buys (cards with a price shown) may cost ${money(i.budgetCents ?? 0)} in all. Code drops the lowest-ranked buys past it, so rank what matters most first. Never draft a card marked ROUTE-ONLY: it costs more than one card should, and code adds one only if nothing cheaper reaches the bracket. The budget never shortens the list: draft the full count, and once the buys you rank highest use it up, fill the rest with OWN cards, which cost nothing.`;
  return `${free} Every other card is a buy at the price shown, each at most ${money(1200)}.`;
};

export const DRAFT_REASON_WORDS = 20;

const reasonRule = (reasonWords: number, keySentences: boolean) => keySentences
  ? `Give each card a role (one of: ${DRAFT_ROLES.join(", ")}). For a card whose role is ${KEY_REASON_ROLES.join(", ")}, or that you list in "winCons", give "reason": one complete sentence, at most ${KEY_REASON_WORDS.max} words, saying what it does for THIS deck: how it uses the commander, the theme or the plan, never what the card does in general. For a card in "winCons", the sentence says how it ends the game. For every other card, give "reason": "" (nobody reads it).`
  : `Give each card a role (one of: ${DRAFT_ROLES.join(", ")}) and one short reason, at most ${reasonWords} words.`;

const draftSystem = (reasonWords: number, keySentences = false) => `You build Magic: The Gathering Commander decks. You are given the commander, the strategy the player chose, the bracket, and a numbered pool of the only cards you may use. Code adds the lands afterwards, so you draft the nonland cards only (a land in the pool may be drafted only for what it does beyond mana).

How to build:
- Commit to the chosen strategy, and read the commander's own text: carry every theme it rewards, not one label (a commander that pays off equipment AND auras wants both).
- Build in redundancy: several cards that do what the commander does, so the deck still works when the commander is removed.
- Shape the curve to the plan. A fast deck stays low and lean; a big-mana deck ramps early. The land count follows the curve you draft.
- A card the commander only reveals or puts into play without casting it (its mana value is a payoff, as when the commander deals damage equal to a revealed card's mana value) takes the role "reveal": code leaves it out of the land count, so draft such cards only where the commander's text pays them off.
- Hold the roles a deck needs, scaled to the plan: about 10 ramp, 10 card draw, 8 targeted removal, 2 to 3 sweepers, and protection for the key pieces. A low-curve deck needs less ramp.
- Know how the deck wins. List the cards that close games in "winCons"; code never trims them. Keep alternate win conditions the strategy supports, even when a theme falls short of its count: a theme never crowds out the win.
- Use the pool numbers. Never use a card outside the pool, and never use a card twice.
- Rank the cards: the most important first. Code keeps a prefix of your list sized to the land count, so the last cards are the ones it drops.
- ${reasonRule(reasonWords, keySentences)}
- Give "plan": exactly three sentences, at most 30 words each: the early game, the mid game, and how it closes out a game. Name the cards that carry each stage in double square brackets, like [[Card Name]].
- The plan says what is particular to THIS deck. Never name a staple any Commander deck plays (Sol Ring, Arcane Signet, Command Tower, Signets, Talismans, Commander's Sphere, Lightning Greaves and the like) as what carries a stage: the early game names the first pieces of this deck's own plan it sets up.
- Reply with one JSON object and nothing else, no code fence.

${PLAYER_TEXT_SYSTEM_RULE}
- The player may describe, in their own words, the deck they want, and the asks read from those words are listed. The words decide between cards: follow them over the chosen strategy wherever they conflict. The bracket, the budget and the pool outrank the words: never break them for it.`;

export const DRAFT_SYSTEM = draftSystem(DRAFT_REASON_WORDS);

const SHAPE = `{"cards": [{"n": 12, "role": "ramp", "reason": "<short reason>"}], "winCons": [40, 7], "plan": ["<early game>", "<mid game>", "<how it closes>"]}`;
/** With key sentences, the example shows a key card's sentence and a ramp card's empty reason, so the model copies neither wrongly. */
const KEY_SHAPE = `{"cards": [{"n": 40, "role": "payoff", "reason": "<one sentence>"}, {"n": 12, "role": "ramp", "reason": ""}], "winCons": [40, 7], "plan": ["<early game>", "<mid game>", "<how it closes>"]}`;

const oracle = (t: string | null) => (t ?? "").replace(/\s+/g, " ").trim();

function poolLine(c: DraftPoolCard, n: number): string {
  const marks = [c.gameChanger ? "GC" : "", c.fastMana ? "FAST" : "", c.extraTurn ? "XTURN" : "", c.theme ? "THEME" : "", c.keep ? "KEEP" : "", c.overCap ? "ROUTE-ONLY" : "", c.cents === 0 ? "OWN" : money(c.cents)].filter(Boolean).join(" ");
  return [`${n}. ${c.name}`, c.manaCost ?? "", c.typeLine, c.roles.length ? c.roles.join(",") : "", marks, oracle(c.oracleText)].filter((s) => s !== "").join(" | ");
}

function asksBlock(chips: readonly WordsChip[]): string {
  const lines: string[] = [];
  for (const c of chips) {
    switch (c.rule.kind) {
      case "keep": lines.push(`- Must include ${c.rule.name} (marked KEEP).`); break;
      case "want": lines.push(`- Would like ${c.rule.name} if it fits.`); break;
      case "lands": lines.push(`- ${c.rule.lean === "fewer" ? "Fewer" : "More"} lands than usual: shape the curve for it.`); break;
      case "sets": lines.push(`- Only cards from ${c.rule.name} (the pool already holds only those, lands aside).`); break;
      case "avoid": break; // Already out of the pool.
      case "pull": break; // Only preselects the deck on the sheet; the decks the player kept selected price the pool. No deck name goes into a prompt.
      case "theme": lines.push(`- ${playerText("A theme the player asked for", c.rule.text, 120)}${c.rule.type ? ` (creature type: ${c.rule.type})` : ""}`); break;
      case "style": lines.push(`- ${playerText("A style the player asked for", c.rule.text, 120)}`); break;
    }
  }
  return lines.join("\n");
}

/** Combos the pool can build, by pool number (or the commander's name), at most `COMBOS_SHOWN_MAX`. */
export const COMBOS_SHOWN_MAX = 12;

function combosBlock(i: DraftInput): string {
  if (i.bracket !== 4 || !i.combos?.length) return "";
  const numberOf = new Map(i.pool.map((c, n) => [c.oracleId, n + 1]));
  const lines = i.combos.slice(0, COMBOS_SHOWN_MAX).flatMap((combo) => {
    // A piece outside the pool is a commander, named (partners need telling apart).
    const commanderOf = (id: string) => i.commanders.find((c) => c.oracleId === id)?.name ?? "the commander";
    if (combo.every((id) => !numberOf.has(id))) return [];
    return [`- ${combo.map((id) => (numberOf.has(id) ? String(numberOf.get(id)) : commanderOf(id))).join(" + ")}`];
  });
  return lines.length ? `\n\nCOMBOS the pool can build (pool numbers; each is a two-card combo that wins or loops)\n${lines.join("\n")}` : "";
}

/** A strategy's cards the build keeps, by name, with what each does there. One it doesn't is never said to be in: it may still be in the pool, to draft or not. */
function strategyCardsLine(pool: readonly DraftPoolCard[], cards: readonly StrategyCard[] | undefined): string {
  const names = new Map(pool.filter((c) => c.keep).map((c) => [c.oracleId, c.name]));
  const lines = (cards ?? []).flatMap((c) => (names.has(c.oracleId) ? [`- ${names.get(c.oracleId)}: ${c.job}`] : []));
  return lines.length ? `\nIts cards, all in the deck already (marked KEEP); build around them:\n${lines.join("\n")}` : "";
}

export function buildDraftPrompt(i: DraftInput): { system: string; user: string } {
  const commanders = i.commanders.map((c) => `${c.name} | ${c.manaCost ?? ""} | ${c.typeLine} | ${oracle(c.oracleText)}`).join("\n");
  const others = i.otherThemes.length ? `\nThe commander also supports: ${i.otherThemes.join(", ")}. Carry those only where they serve the chosen strategy.` : "";
  const beside = i.beside ? `\n\nADDED BESIDE IT: ${i.beside.label}. ${i.beside.blurb} It takes a few slots and never leads: support its cards where the chosen strategy allows.${strategyCardsLine(i.pool, i.beside.cards)}` : "";
  const asks = asksBlock(i.chips);
  const words = i.words?.trim() ? `\n\n${playerText("WHAT THE PLAYER WANTS, in their own words", i.words.trim(), READ_WORDS_MAX_CHARS)}` : "";
  const want = i.nonlandTarget + DRAFT_SPARE;
  const user = `COMMANDER
${commanders}

CHOSEN STRATEGY: ${i.strategy.label}. ${i.strategy.blurb}${strategyCardsLine(i.pool, i.strategy.cards)}${others}${beside}${readBlock(i.read) ? `\n\n${readBlock(i.read)}` : ""}

CHOSEN BRACKET: ${BRACKET_RULE[i.bracket]}${i.beyond ? " The strategy's cards marked KEEP go past this bracket on purpose, mass land denial included: build around them, and hold every other card to it." : ""}${combosBlock(i)}

COST: ${MODE_RULE(i)}${asks ? `\n\nTHE PLAYER'S ASKS\n${asks}` : ""}${words}

POOL (number. name | cost | type | roles | marks and price | rules text)
${i.pool.map((c, n) => poolLine(c, n + 1)).join("\n")}

Draft ${want} nonland cards, ranked, most important first (the deck will hold about ${i.nonlandTarget}). Reply with this JSON shape:
${i.keySentences ? KEY_SHAPE : SHAPE}`;
  const reasonWords = i.reasonWords ?? DRAFT_REASON_WORDS;
  return { system: i.keySentences || reasonWords !== DRAFT_REASON_WORDS ? draftSystem(reasonWords, i.keySentences === true) : DRAFT_SYSTEM, user };
}

import { z } from "zod";

import { PLAYER_TEXT_SYSTEM_RULE, playerText } from "../../model/player-text";
import { READ_WORDS_MAX_CHARS } from "../../intake/limits";

import { CARD_CAP_CENTS, CARD_PREFER_CENTS, GC_BLOCK_MAX, MAX_SWAPS, MIN_SWAPS, POOL_MAX, THEME_BLOCK_MAX } from "./constants";
import type { BracketTarget } from "./hold";
import type { UpgradeDrop, UpgradePair } from "./validate";

/**
 * The upgrade's prompt (research 2026-11-10, measured: one call, about 16.4k tokens in). Builds text from catalog facts and
 * the player's PICK (a strategy the app offered). The one player-typed field is the guided build's optional `direction`, and it
 * goes through `playerText`; a precon Upgrade carries none, so its prompt holds no player-typed text. It names no player.
 * Plain data in, `{ system, user }` out.
 */

export type PromptCard = { name: string; manaCost: string | null; typeLine: string; roles: string; cents: number | null; oracle: string; isCommander: boolean; basic: boolean; qty: number };
export type PoolCard = { oracleId: string; name: string; manaCost: string | null; typeLine: string; roles: string; cents: number | null; inclusion: number | null; oracle: string; /** A Game Changer: the lever that moves a deck to bracket 3 or 4. */ gameChanger?: boolean; /** Permanent Fast Mana: none at bracket 3, up to three at bracket 4. */ fastMana?: boolean; /** A card of a theme the player's note names. */ theme?: boolean };

export type UpgradeInput = {
  /** The catalog precon's name, never a player-chosen deck name: the only player-typed text this prompt may carry is `direction`. */
  deckName: string;
  deck: readonly PromptCard[];
  pool: readonly PoolCard[];
  /** The strategy the player picked: its label, its plain sentence and the deck's own cards that back it. */
  strategy: { label: string; blurb: string; backingNames: readonly string[] };
  /** The other offered strategies' labels: the themes whose cards are the cuts. */
  otherThemes: readonly string[];
  /** The bracket the list reads as today, from the app's own read; null when none. */
  bracketBefore: number | null;
  /** The bracket the player chose. The run holds the deck there in code (`hold.ts`); the prompt says what that means. */
  bracketTarget: BracketTarget;
  /** Set when the player leads with the box's alternate commander: the box's own commander is then one of the 99. */
  commanderSwap?: { lead: string; former: string };
  /** Guided build: catalog names of the cards the player kept (never cut) and the total the adds may cost, in cents. Both absent for an Upgrade run. */
  keptNames?: readonly string[];
  budgetCents?: number | null;
  /** Guided build only: the first call also asks for the deck's game plan (guided polish B5). Absent for an Upgrade run, whose prompt is unchanged. */
  plan?: boolean;
  /**
   * Guided build only: what the player typed about the deck they want, with card tags already resolved to catalog names
   * (`resolveTaggedText`) and already within `READ_WORDS_MAX_CHARS`. Absent or blank for an Upgrade run and for a guided run
   * with no words; then the prompt is exactly the one without this field.
   */
  direction?: string | null;
  /** Guided build only: creature types the note names (catalog names, from `note-themes.ts`), and the deck cards of them, which the run never cuts. Empty or absent: the note only breaks ties. */
  themeTypes?: readonly string[];
};

/** The reply: pairs with a reason each. The bracket and every total are computed in code, never asked for. */
export const upgradeReplySchema = z.object({
  swaps: z.array(z.object({
    out: z.string().min(1).max(200),
    in: z.string().min(1).max(200),
    reason: z.string().min(1).max(240),
    /**
     * Why the cut card goes. Optional, nullable and unbounded here so a reply that leaves it out, sends null, or runs long
     * still parses: the swap is the paid result and a cut reason is only its gloss. `validate.ts` trims it to
     * `CUT_REASON_MAX` code points; null or blank is null.
     */
    cutReason: z.string().nullish(),
  })).max(MAX_SWAPS + 12),
});
export type UpgradeReply = z.infer<typeof upgradeReplySchema>;

/**
 * Guided build's reply (guided polish B5): Upgrade's, plus the game plan the Ready screen draws. A separate schema so a precon
 * Upgrade's request is unchanged. `plan` is an array of strings (the structured-output format needs a typed field), optional
 * and nullable with no count or length bound here, so a reply that leaves it out or runs long still parses: the swaps are
 * the paid result, the plan only their gloss. `planOf` holds it to three capped stages.
 */
export const guidedReplySchema = upgradeReplySchema.extend({ plan: z.array(z.string()).nullish() });

/** The most a stage may run, in code points: three stages of about 30 words. Longer is cut, never refused. */
export const PLAN_STAGE_MAX = 300;

/** The reply's plan as the run stores it: exactly three non-blank stages (early, mid, close), each trimmed and capped; else null. */
export function planOf(reply: unknown): string[] | null {
  const plan = (reply as { plan?: unknown } | null)?.plan;
  if (!Array.isArray(plan) || plan.length !== 3 || !plan.every((s) => typeof s === "string" && s.trim() !== "")) return null;
  return plan.map((s: string) => [...s.trim()].slice(0, PLAN_STAGE_MAX).join(""));
}

/**
 * The pool that is sent: not already in the deck, priced at or under the cap, most-included first, at most `POOL_MAX`. An unpriced
 * card cannot be checked against the cap, so it is left out. The affordable game changers (at most `GC_BLOCK_MAX`) are kept whatever
 * their inclusion, so a pick of 3 or 4 always has them to land on; they count toward `POOL_MAX`.
 */
export function poolForPrompt(pool: readonly PoolCard[], deckIds: ReadonlySet<string>): PoolCard[] {
  const fits = pool.filter((p) => !deckIds.has(p.oracleId) && p.cents !== null && p.cents <= CARD_CAP_CENTS);
  const byInclusion = (a: PoolCard, b: PoolCard) => (b.inclusion ?? -1) - (a.inclusion ?? -1) || a.name.localeCompare(b.name);
  const themed = fits.filter((p) => p.theme).sort(byInclusion).slice(0, THEME_BLOCK_MAX);
  const gcs = fits.filter((p) => p.gameChanger && !p.theme).sort(byInclusion).slice(0, GC_BLOCK_MAX);
  const keep = new Set([...themed, ...gcs].map((g) => g.oracleId));
  const rest = fits.filter((p) => !keep.has(p.oracleId) && !p.gameChanger && !p.theme).sort(byInclusion).slice(0, POOL_MAX - keep.size);
  return [...themed, ...gcs, ...rest].sort(byInclusion);
}

const money = (c: number | null) => (c === null ? "n/a" : `$${(c / 100).toFixed(2)}`);

export const UPGRADE_SYSTEM = `You upgrade Magic: The Gathering Commander precon decks. You are given a 100-card precon list with what each card does, the strategy the player chose, and a pool of candidate replacement cards.

Rules:
- Each swap is one card OUT of the deck and one card IN from the candidate pool. Make between ${MIN_SWAPS} and ${MAX_SWAPS} swaps.
- "out" must be a card in the current deck list, never the commander and never a basic land. "in" must be a card from the candidate pool and not already in the deck. Use exact names. Never cut or add the same card twice.
- Commit to the chosen strategy. Cut cards that serve the other themes, plus weak, off-plan or redundant cards, and replace them with cards that serve the chosen strategy. Keep a card that serves both.
- No added card may cost more than ${money(CARD_CAP_CENTS)}; prefer cards at ${money(CARD_PREFER_CENTS)} or less. Use the price shown in the pool.
- Hold the bracket the player chose (stated with the deck). Within it, better ramp, interaction, card advantage and a faster plan are what each swap should buy.
- Give each swap one short reason (at most 25 words) naming what the new card does for the chosen strategy, and one cut reason (at most 25 words) naming why the card that goes out is the one to lose.
- Reply with one JSON object and nothing else, no code fence.`;

/** Added to the system prompt only when the player typed words, so a precon Upgrade's system prompt is unchanged. */
const DIRECTION_SYSTEM = `

${PLAYER_TEXT_SYSTEM_RULE}
- The player may also describe, in their own words, the deck they want. Use it to choose between swaps that serve the chosen strategy equally. The chosen strategy and bracket outrank the words wherever they disagree.`;

/** Replaces the last line when the words name a theme: the theme then outranks the strategy, but never the bracket, the price cap or the pool. */
const THEME_SYSTEM = `
- The player may also describe, in their own words, the deck they want. The NAMED THEME line below says which creature type those words name. That theme outranks the chosen strategy: never cut a card of it, and add cards marked THEME from the pool wherever they fit, even at the strategy's expense. The chosen bracket, the price cap and the candidate pool outrank the theme: never break them for it. Otherwise use the words to choose between swaps that serve the chosen strategy equally.`;

const directionOf = (i: UpgradeInput): string => i.direction?.trim() ?? "";

const themesOf = (i: UpgradeInput): readonly string[] => (directionOf(i) ? i.themeTypes ?? [] : []);

const systemFor = (i: UpgradeInput): string => {
  if (!directionOf(i)) return UPGRADE_SYSTEM;
  if (themesOf(i).length === 0) return UPGRADE_SYSTEM + DIRECTION_SYSTEM;
  return `${UPGRADE_SYSTEM}\n\n${PLAYER_TEXT_SYSTEM_RULE}${THEME_SYSTEM}`;
};

const SHAPE = `{"swaps": [{"out": "<exact deck card name>", "in": "<exact pool card name>", "reason": "<short reason>", "cutReason": "<short cut reason>"}]}`;

/** Guided build's first call also asks how the deck will play (B5); the repair never does. */
const PLAN_SHAPE = `{"swaps": [{"out": "<exact deck card name>", "in": "<exact pool card name>", "reason": "<short reason>", "cutReason": "<short cut reason>"}], "plan": ["<early game>", "<mid game>", "<how it closes>"]}`;
const PLAN_SYSTEM = `
- Also give "plan": exactly three short sentences, at most 30 words each, on how the deck plays once your swaps are made: the early game, the mid game, and how it closes out a game. Name the cards that carry each stage in double square brackets, like [[Card Name]], using exact names of cards in the deck after your swaps.`;

function deckBlock(deck: readonly PromptCard[]): string {
  const lines: string[] = [`Commander: ${deck.filter((d) => d.isCommander).map((c) => c.name).join(" + ")}`];
  for (const d of deck.filter((c) => !c.isCommander && !c.basic)) {
    lines.push([`${d.qty > 1 ? `${d.qty}x ` : ""}${d.name}`, d.manaCost ?? "", d.typeLine, d.roles ? `roles: ${d.roles}` : "", money(d.cents), d.oracle].filter((s) => s !== "").join(" | "));
  }
  const basics = deck.filter((c) => c.basic && !c.isCommander);
  if (basics.length) lines.push(`Basic lands: ${basics.map((b) => `${b.qty}x ${b.name}`).join(", ")}`);
  return lines.join("\n");
}

function poolBlock(pool: readonly PoolCard[]): string {
  return pool.map((p) => [p.name, p.manaCost ?? "", p.typeLine, p.gameChanger ? "GAME CHANGER" : "", p.fastMana ? "FAST MANA" : "", p.theme ? "THEME" : "", p.roles ? `roles: ${p.roles}` : "", money(p.cents), `EDHREC inclusion ${p.inclusion ?? "n/a"}%`, p.oracle].filter((s) => s !== "").join(" | ")).join("\n");
}

const BRACKET_RULE: Record<BracketTarget, string> = {
  2: "BRACKET 2 (Battlecruiser): no game changers, no mass land denial, no two-card combos, at most one extra-turn card. Keep the deck friendly; swaps add consistency and the strategy, not raw power.",
  3: "BRACKET 3 (Clash): the deck must REACH it. Add one to three cards marked GAME CHANGER from the pool (at most three in the whole deck, counting any already in it), and none also marked FAST MANA. No mass land denial, no two-card combos, at most one extra-turn card. Push power up to that line.",
  4: "BRACKET 4 (High-Power): the deck must REACH it. Add game changers from the pool so the deck holds at least four in all (count any already in it), and at most six. At most three cards marked FAST MANA in the whole deck. No mass land denial. Two-card combos are allowed; push power and speed as far as the strategy and the price cap allow.",
};

function head(i: UpgradeInput): string {
  const bracket = i.bracketBefore === null ? "" : ` The box as shipped reads as bracket ${i.bracketBefore} today.`;
  const swap = i.commanderSwap ? ` The player leads with ${i.commanderSwap.lead} instead of the box's commander ${i.commanderSwap.former}, which is now one of the 99: keep it or cut it as the strategy asks.` : "";
  const others = i.otherThemes.length ? ` Cut the cards that serve: ${i.otherThemes.join(", ")}.` : "";
  const keep = i.keptNames?.length ? `\nKEPT CARDS (never cut these): ${i.keptNames.join("; ")}.` : "";
  const budget = i.budgetCents != null ? `\nBUDGET: the added cards may cost ${money(i.budgetCents)} in all, by the prices shown in the pool.` : "";
  const dir = directionOf(i);
  const themes = themesOf(i);
  const named = themes.length ? `\nNAMED THEME: ${themes.join(", ")} creatures. Cards marked THEME in the pool are of it; the deck cards of it that are listed as kept are never cut, and any other card of it is a poor cut.` : "";
  const direction = dir ? `\n\n${playerText("WHAT THE PLAYER WANTS, in their own words", dir, READ_WORDS_MAX_CHARS)}${named}` : "";
  return `Deck: ${i.deckName}. Cards in list: ${i.deck.reduce((n, d) => n + d.qty, 0)}.${bracket}${swap}${keep}${budget}

CHOSEN BRACKET: ${BRACKET_RULE[i.bracketTarget]}

CHOSEN STRATEGY: ${i.strategy.label}. ${i.strategy.blurb}
Deck cards that already serve it: ${i.strategy.backingNames.join("; ")}.${others}${direction}

CURRENT DECK
${deckBlock(i.deck)}

CANDIDATE POOL (not in the deck; name | cost | type | roles | price | EDHREC inclusion | rules text)
${poolBlock(i.pool)}`;
}

export function buildUpgradePrompt(i: UpgradeInput): { system: string; user: string } {
  if (i.plan) return { system: systemFor(i) + PLAN_SYSTEM, user: `${head(i)}\n\nChoose the swaps. Reply with this JSON shape:\n${PLAN_SHAPE}` };
  return { system: systemFor(i), user: `${head(i)}\n\nChoose the swaps. Reply with this JSON shape:\n${SHAPE}` };
}

const REASON: Record<UpgradeDrop["rule"], string> = {
  cutNotInDeck: "is not in the deck",
  cutCommander: "is the commander",
  cutBasic: "is a basic land",
  duplicateCut: "was cut twice",
  addNotInPool: "is not in the candidate pool",
  addInDeck: "is already in the deck",
  duplicateAdd: "was added twice",
  overCard: `costs more than ${money(CARD_CAP_CENTS)}`,
  unpriced: "has no price",
  kept: "is a card the player kept and cannot be cut",
  budget: "would take the added cards past the player's budget",
  bracket: "would take the deck past the chosen bracket",
};

/**
 * The one repair call (Hugh, 2026-11-10: "repairs or retries"): the same deck and pool, the pairs already accepted, each
 * rejected line with its reason, and a request for ONLY the missing swaps. `want` is how many more to reach `MIN_SWAPS`;
 * the room left under `MAX_SWAPS` is stated so a repair cannot overshoot.
 */
export function buildRepairPrompt(i: UpgradeInput, kept: readonly UpgradePair[], drops: readonly UpgradeDrop[], bracketNote?: string): { system: string; user: string } {
  const room = MAX_SWAPS - kept.length;
  const want = Math.max(1, Math.min(room, MIN_SWAPS - kept.length));
  const accepted = kept.map((p) => `- OUT ${p.cut} / IN ${p.add}`).join("\n");
  const rejected = drops.map((d) => `- "${d.name}" ${REASON[d.rule]}`).join("\n");
  return {
    system: systemFor(i),
    user: `${head(i)}

SWAPS ALREADY ACCEPTED (do not repeat any card in them)
${accepted || "(none)"}

REJECTED LINES (do not repeat these)
${rejected || "(none)"}

${bracketNote ? `BRACKET: ${bracketNote}\n\n` : ""}Give ${want} to ${room} more swaps, each a different card out and a different card in from the pool. Reply with this JSON shape:
${SHAPE}`,
  };
}

import { refOf } from "./claims";
import { colorLabels } from "../copy/labels";
import { ACTIVATED_HATE_EXAMPLE } from "./hate-example";
import { engineCandidates } from "./engine-candidates";
import { winPlanRules, winWordLines, type WinAsk } from "../how-deck-wins/plan";
import { alternateBudget, CHAR_BUDGETS, EVIDENCE_MAX, SECTION_COUNTS, STAGES_LENGTH_FACTOR, stagesLengthCeiling, TIP_MIN_CARDS } from "./limits";
import { colorLabel } from "../decks/format";
import { isInfiniteOrGameEnding, isMandatoryLoop, DRAW_THE_GAME } from "../spellbook/combo-features";
import { identityNameOf, ownWinConditions, type SynopsisFacts } from "./facts";
import { normalizeV8, weaknessLines } from "./validate-v8";
import type { SynopsisReply } from "./response-schema";
import { ASSESSMENT_TOPICS, type CheckedSynopsis, type SectionId } from "./types";

/**
 * The two messages a synopsis run sends. Pure string work.
 *
 * The SYSTEM message states the accept contract as instructions, figure for figure from
 * `limits.ts`, so the prompt and `validate.ts` read one set of numbers. Asking is not checking:
 * every rule stated here is also enforced there.
 *
 * The USER message is the deck: its commanders, colours, the mulligan's computed figures, and
 * every card with its type line, what the app classifies it as, and its rules text. Two
 * deliberate absences: NO BRACKET and NO FIGURE ABOUT STRENGTH (brief §2.2), because a model
 * cannot restate a fact it was never shown; and NO THEME LIST (brief §6: the profile's theme slot
 * is null on purpose, and the strategy is named from the cards).
 *
 * A RETRY (`retry`) sends the passing sections back as context and asks for all four again; the
 * generator keeps the stored passing sections byte for byte and takes only the refused ones from
 * the reply, so a retry can never change what the player already read. It also names the reason
 * each refused section failed, read off the verdicts it was given.
 *
 * The LENGTH and PLUS rules are the eval harness's `budgets-plus` prompt (sub-project 10), shipped
 * as measured. On 15 held-out decks at `effort: "low"`, with the repair below, all four sections
 * rendered on 96% of answers against 18% without them.
 */

export { ACTIVATED_HATE_EXAMPLE };

const SYSTEM_HEAD = [
  "You write a synopsis of a Magic: The Gathering Commander deck: how it plays, for the player who built it first and for their playgroup second. Nothing may make sense only to the builder.",
  "Say how the deck plays, never how strong it is. Never mention a bracket, power level, tier, score, rating or cEDH, never call the deck or a card strong, powerful, efficient or similar, and never rate anything out of ten. Facts of the game are fine (\"deals 16 damage\").",
  "Write every card name exactly as the decklist spells it, wrapped in double square brackets: [[Sol Ring]]. EVERY mention, every time, including the commander's own name and a name repeated in the same sentence: a card name written without brackets fails its whole section. Name only cards in the decklist, except in weaknesses, which may name a card the deck lacks.",
  "Write in US English.",
  "Name the deck's colors by the identity name given (\"Gruul\", \"Sultai\", \"Colorless\"), never by mana letters such as RG or BUG.",
  "Every item is one or more whole sentences ending in a period, question mark or exclamation mark.",
  "Sections:",
];

const SYSTEM_OVERVIEW = [
  `- overview: one paragraph, at most ${CHAR_BUDGETS.overview} characters: what the deck is and how it wins.`,
];

/** Contract 7's section rules: the lines the shipped prompt has always carried. */
const SECTIONS_V7 = [
  `- primer.strategy: ${range(SECTION_COUNTS.strategy)} steps of the deck's plan, in order, each at most ${CHAR_BUDGETS.strategy} characters.`,
  `- primer.mulligan.keep and primer.mulligan.sendBack: ${range(SECTION_COUNTS.keep)} lines each, each at most ${CHAR_BUDGETS.mulligan} characters, about what opening hand to keep and what to send back. The app already shows the land range above these lines, so NEVER state a land count, "no lands" or "all spells": each line names a card, a point on the curve, or a line of play instead. Do not begin a line with "Keep", "Send back" or "Mulligan"; the heading says it. The commander starts in the command zone, never in the opening hand: never write a hand "with" or "holding" it. Use only the figures given under "Mulligan figures"; state no other number.`,
  `- primer.tips: ${range(SECTION_COUNTS.tips)} tips, each an interaction between at least ${TIP_MIN_CARDS} cards in this deck, never general rules advice. List the tip's cards in "cards", and name exactly those cards in its text. Each text at most ${CHAR_BUDGETS.tip} characters.`,
  `- keyCards: ${range(SECTION_COUNTS.keyCards)} different cards from the decklist, never one marked "universal staple" (a card nearly every deck plays says nothing about this one), each with one line, at most ${CHAR_BUDGETS.job} characters, on the job it does in this deck. "claims" lists only categories the decklist shows in that card's brackets; leave it empty for a card with none. In a job, never use the words ramp, draw, removal, remove, destroy, wipe, sweeper, tutor, combo or infinite unless that card's brackets list the matching category.`,
  `- weaknesses: ${range(SECTION_COUNTS.weaknesses)} weaknesses of how the deck plays, untiered and unranked, each at most ${CHAR_BUDGETS.weakness} characters.`,
];

const SYSTEM = [...SYSTEM_HEAD, ...SYSTEM_OVERVIEW, ...SECTIONS_V7].join("\n");

/**
 * Contract 8's section rules (plan 2026-10-10-overview-accuracy.md, sections 3 and 11). Same
 * counts and budgets as contract 7, plus: every line cites the decklist refs of the cards it is
 * about, Key cards name the deck's win conditions and engine pieces, the Mulligan is tied to those
 * pieces and to the colors the spells need, and the Weaknesses are a CHECKLIST of seven topics the
 * model assesses once each. The app, not the model, picks the three that render and writes the
 * tier word, so the model is never asked to rank or to count.
 */
const REFS_RULE = `Each decklist line starts with its ref, such as "c12:". "evidence" lists the refs of the cards an item is about (at most ${EVIDENCE_MAX}), copied exactly from the decklist; a ref is never a card name and never a ref the decklist lacks.`;

const SECTIONS_V8 = [
  `- plans: fill this FIRST, before writing anything else. The primary is how the deck WINS, judged from what most of its cards do to get there rather than from any one card: counterspells, cantrips and removal that protect and dig for the win are that plan's support, never a plan called control. A card listed under "Cards with their own win condition" leads the plans only when the deck also holds a way to reach that condition (a draw or mill engine, a tutor chain, or a listed combo that feeds it); otherwise it is a backup. "primary" is one sentence naming the plan the deck is built around. "backups" lists, one sentence each, any alternate win or second plan, and may be empty. A combo listed under the facts is the primary only when the deck is built to assemble it; otherwise it is a backup. When the decklist shows no clear way to win, "primary" is "No clear win condition." and that is a weakness in the checklist, never an invented plan. Everything below follows these plans.`,
  `- primer.strategy: ${range(SECTION_COUNTS.strategy)} steps of the deck's plan, in order, each at most ${CHAR_BUDGETS.strategy} characters, as { text, evidence }. A step about particular cards cites their refs. The steps lead with the primary plan. A backup gets its own step after them, named as a backup or an alternate win. A card marked "universal staple" is never a step's subject or its evidence: it is in nearly every deck and says nothing about this one.`,
  `- primer.mulligan.keep and primer.mulligan.sendBack: ${range(SECTION_COUNTS.keep)} lines each, as { text, evidence }, each at most ${CHAR_BUDGETS.mulligan} characters. The app already shows the land range above these lines, so NEVER state a land count, "no lands" or "all spells". Tie the advice to THIS deck: at least one keep line names an engine piece, as [[Name]] (a card of a listed combo, or one of the Engine candidates), and the send-back lines name what the hand lacks for the colors the deck's lands make (\"Colors the lands make\" when the facts give it, else the identity) or for its plan. Never write advice true of every deck, such as "keep Sol Ring" or "send back a hand with no lands", and never name a card marked "universal staple" in a mulligan line. Do not begin a line with "Keep", "Send back" or "Mulligan". The commander starts in the command zone, never in the opening hand. Use only the figures given under "Mulligan figures"; state no other number.`,
  `- primer.tips: ${range(SECTION_COUNTS.tips)} tips, each an interaction between at least ${TIP_MIN_CARDS} cards in this deck, never general rules advice, as { text, evidence }. "evidence" lists the refs of exactly the cards the tip names (at least ${TIP_MIN_CARDS}), and its text names exactly those cards. Each text at most ${CHAR_BUDGETS.tip} characters. State only what the cards' rules text says: a keyword a card lacks (cascade, flying, haste) is never claimed for it, and a forced sacrifice or a "target player sacrifices" effect is never an enter-the-battlefield or a "dies" trigger for you. Spread the tips across the deck's plans and cards; do not give two tips about the same pair of cards.`,
  `- keyCards: ${range(SECTION_COUNTS.keyCards)} different cards from the decklist, never one marked "universal staple", each { card, claims, job, evidence } with "evidence" holding at least the card's own ref. Choose the cards that WIN or RUN the deck, in the order of its plans: the primary plan's cards first (the Engine candidates and other cards that work with the commander's ability, and the commander's enablers), then a backup's pieces, including the cards of a listed combo, before any card that is merely good. A Key card whose job names neither the commander's trigger nor its payoff is the exception. Each job at most ${CHAR_BUDGETS.job} characters, on the job it does in this deck. "claims" lists only categories the decklist shows in that card's brackets; leave it empty for a card with none. In a job, never use the words ramp, draw, removal, remove, destroy, wipe, sweeper, tutor, combo or infinite unless that card's brackets list the matching category.`,
  `- assessment: the weakness checklist, replacing any list of weaknesses. Give EXACTLY ONE entry for each of these ${ASSESSMENT_TOPICS.length} topics, no more and none missing: ${ASSESSMENT_TOPICS.join(", ")}.`,
];

/** The checklist's meaning, topic by topic, with the hate cards to name. Contract 8 only. */
const CHECKLIST_V8 = [
  'Each entry is { topic, verdict, tier, line, evidence }. "verdict" is "weakness" (the decklist shows the deck exposed here), "not_a_weakness" (the deck covers it, or the topic does not apply to it) or "unknown" (the decklist cannot tell you). Prefer "unknown" to a guess: an entry that is not a weakness is never shown. But the answer must contain at least one "weakness": when nothing stands out, give the single least bad applicable one as "minor".',
  `A "weakness" carries a "tier" ("critical": it can lose the game outright; "moderate": it costs many games; "minor") and a "line": one sentence of a weakness of THIS deck, at most ${CHAR_BUDGETS.weakness - 12} characters, naming the card that exploits it as [[Name]] (it may be a card the deck lacks). Do not write the tier into the line and do not begin it with a tier word; the app does. Any other verdict carries neither "tier" nor "line". Never write that something is fine, covered or flexible as a weakness. "evidence" may cite the refs of deck cards the weakness is about.`,
  "The topics, and the hate card each should name when it applies:",
  "- graveyard_or_zone_hate: a deck that wins through its graveyard (recursion, reanimation, flashback, self-mill): graveyard hate such as [[Rest in Peace]], [[Bojuka Bog]], [[Dauthi Voidwalker]]. A deck that relies on indestructible or regenerating creatures: exile wipes such as [[Farewell]], [[Sunfall]].",
  `- artifact_enchantment_removal: a deck built on artifacts: artifact hate and wipes such as [[Null Rod]], [[Collector Ouphe]], [[Vandalblast]]. A deck whose engine is the activated abilities of its creatures on the battlefield: [[${ACTIVATED_HATE_EXAMPLE}]] and cards like it (it does not stop an ability activated from hand, such as ninjutsu). Also the deck's own lack of an answer to an opposing artifact or enchantment, when the decklist shows none.`,
  "- interaction_speed: use the interaction figures in the facts exactly as given, never your own count. When few of the deck's interaction pieces are cheap or at instant speed, that is the weakness against a fast combo; name what it cannot stop in time.",
  "- commander_dependence: how much of the plan stops if the commander is removed or taxed repeatedly, and what the deck loses without it.",
  "- win_path: a deck that wins mostly through combat or one route: fogs and pillowfort such as [[Propaganda]], [[Ghostly Prison]], and what stops that route.",
  "- combo_vulnerability: only when the facts list a combo or the plan depends on one piece. A combo that is only a backup is never \"critical\", since the primary plan still wins without it: the removal or disruption that breaks it at its key window (the commander's combat or enter-the-battlefield trigger, the engine piece), naming the piece. A combo listed as a \"mandatory loop\" is always a \"weakness\" here, tier \"critical\" (it ends the game in a draw), whatever else the deck holds: its line names its pieces and says that if they meet the game is drawn unless the deck answers in response. Never claim the deck has or lacks an answer, and never leave it out. If no combo is listed, answer \"not_a_weakness\" or \"unknown\".",
  "- mana_and_colors: the deck's own color needs, the basic-land count against its colors, tapped lands, or tapping out for its expensive spells. Judge the colors against the colors the lands make when the facts give them, otherwise against the identity named above; a single-color deck has no color-flexibility weakness.",
].join("\n");

const MARKS_RULE_V8 = "The double square brackets go around a card name in EVERY text you write, evidence refs excepted: the overview, each strategy step, each mulligan line, each tip, each Key card's job and each weakness line. Text such as \"Gishath leads a deck\" fails; \"[[Gishath, Sun's Avatar]] leads a deck\" passes. Refs (c12) are never written inside brackets.";

const V8_ARGUMENT_RULES = [
  MARKS_RULE_V8,
  REFS_RULE,
  CHECKLIST_V8,
].join("\n");


/**
 * Lengths, restated with targets under each limit and one worked example. Asking for shorter text
 * rather than loosening a budget: the job line ran 65 characters at the median against its 60.
 */
const LENGTH_RULES = [
  "Lengths are counted in characters as the text renders ([[Name]] counts as the name alone). One item over its limit refuses its whole section, so stay well under:",
  `- a Key card's job: at most ${CHAR_BUDGETS.job} characters; write one short clause of about ${CHAR_BUDGETS.job - 20}. For example: "Ramps two lands a turn off the top." (35).`,
  `- a mulligan line: at most ${CHAR_BUDGETS.mulligan}; aim for about ${CHAR_BUDGETS.mulligan - 25}.`,
  `- a tip: at most ${CHAR_BUDGETS.tip}; aim for about ${CHAR_BUDGETS.tip - 50}.`,
  "Before you answer, count each job, mulligan line and tip, and shorten any that is near or over its limit.",
].join("\n");

/**
 * Contract 8's length rules, added to `LENGTH_RULES` and not in place of them (contract 7's prompt
 * stays byte for byte). Measured on the 16 stored v8 first writes of the render gate (2026-10-10):
 * a mulligan line ran over its limit 25% of the time (16 of 64 lines against 4 of 52 on contract 7),
 * because the engine-piece rule makes it name a card and a commander's name alone is 25 to 35
 * characters; a strategy step, a WHOLE section the first overrun refuses, had no length rule at
 * all and ran to 148 against 144. `primer:over_budget` was 5 of those 16 first writes and survived
 * the repair in 4.
 */
const V8_LENGTH_RULES = [
  `- a strategy step: at most ${CHAR_BUDGETS.strategy}; aim for about ${Math.floor(CHAR_BUDGETS.strategy * 0.8)}. One overlong step refuses the whole Primer.`,
  "A card's name counts toward a limit in full. A mulligan line that names a long card, a commander's name above all, has room for few other words: name a shorter engine piece, or leave the commander out. Open the line with the card or the situation itself, never with filler such as A hand with or Having.",
  "Shorter never means a fragment: every job, line, step and tip is a whole sentence and ends with a period.",
  'A mulligan line that names an engine piece, sized to the budget: "[[Talisman of Unity]] into a cheap engine piece starts it." (54).',
].join("\n");

/**
 * The Mulligan's budget, restated (eval harness, `primer-budget-c` on contract 6). Its lines overran
 * their limit more than any other part of the answer, because a specific line names cards and runs
 * long: on 15 held-out decks the first write's Mulligan ran a median 75 characters against 80. With
 * these rules and the app's repair, all four sections rendered on 100% of answers (45 of 45),
 * against 89% without.
 *
 * NO NUMBER WORD IN A WORKED LINE. The first version's examples ("a two-drop", "no three-drop")
 * taught compounds `figuresIn` reads as figures, and 21 held-out lines naming a figure the deck
 * lacked were dropped silently under contract A. These examples carry no figure, and the target is
 * read from `limits.ts` like every other.
 */
const MULLIGAN_BUDGET_RULES = [
  `Mulligan lines are the tightest budget in the answer: at most ${CHAR_BUDGETS.mulligan} characters as rendered, and aim for about ${CHAR_BUDGETS.mulligan - 25}. Write 8 to 12 words.`,
  "Every mulligan line names one card from the decklist, as [[Name]], a point on the curve, or a line of play, never a list of cards. Any number in it still has to be one of the mulligan figures.",
  "The land range the app shows above the Mulligan is not one of your lines and does not count toward any line's length.",
  'Two lines sized to the budget: "[[Sol Ring]] with nothing to cast after it stalls out." (50), and "Early ramp backed by a way to draw more cards." (46).',
].join("\n");

/**
 * Contract 8's copy of the Mulligan budget, whose worked send-back line names no universal staple:
 * the v8 prompt forbids naming one in a mulligan line, and an example built on [[Sol Ring]] taught
 * the opposite (Hugh, Avatar Aang, 2026-10-11). Contract 7 keeps its own, byte for byte.
 */
const MULLIGAN_BUDGET_RULES_V8 = MULLIGAN_BUDGET_RULES.replace(
  '"[[Sol Ring]] with nothing to cast after it stalls out." (50)',
  '"A fixer with nothing to cast after it stalls out." (49)',
);

/** A word target for the job line, this deck's own mulligan figures, the refused words, and marking every mention. */
function plusRules(facts: SynopsisFacts): string {
  return [
    "A Key card's job is 4 to 8 words.",
    `In the mulligan lines, every number, written as digits or as a word like "two", must be one of: ${facts.figures.join(", ")}. Do not name a turn number; say "early" or "late" instead.`,
    "Never use these words anywhere: strong, powerful, efficient, competitive, casual, optimized, tier, score, rating, bracket, power level, brutal, busted, oppressive, respectable.",
    "Mark EVERY mention of a card in the decklist, the commander included and every repeat: [[Name]] each time.",
  ].join("\n");
}

/**
 * The v2 rules (plan section 11.1), appended on every v2 write (always, since its switch retired). They govern what the
 * model may SAY about the facts the user message adds, and never ask it to count or derive: every
 * figure and every combo is the app's own. Corpus evidence: a deterministic combo went unnamed on
 * four of nine decks, a mandatory loop was read as value, and a commander turn was guessed.
 */
const V2_COMBO_RULE_V7 = "The facts may list combos this deck assembles. When one is listed, the overview and the strategy name the primary win condition by those cards and by what the combo produces (for example: [[Card A]] and [[Card B]] together make infinite mana). Never describe a listed combo as value, a bonus or a side effect.";

/**
 * Contract 8's combo rule: a listed combo is the primary only when the deck is built to assemble it
 * (plan-first, Hugh 2026-10-11), and the deck is described by the colors its lands make. Contract 7's
 * v2 prompt keeps `V2_COMBO_RULE_V7` byte for byte, so the v7-against-v8 comparison is not taught
 * the fix it measures.
 */
const V2_COMBO_RULES_V8 = [
  "The facts may list combos this deck assembles. Name each listed combo by its cards and by what it produces (for example: [[Card A]] and [[Card B]] together make infinite mana), and never describe it as value, a bonus or a side effect. A listed combo is the primary win condition only when the deck is built to assemble it; otherwise the overview and the strategy name it as a backup or an alternate win, after the primary plan.",
  "When the facts give \"Colors the lands make\", that name REPLACES the identity name wherever you name the deck's colors (the rule to name them by the identity given applies to it instead): a deck whose lands make fewer colors than its identity plays as the colors they make.",
  "Never work out or state how many colors the deck has or plays (\"five colors\", \"three-color\", \"four of its colors\"), in any section. Name the colors only by the name the facts give (the identity name, or \"Colors the lands make\" when it is given), word for word, even when that name itself holds a number such as 5-color. A count worked out from the commander's identity is wrong whenever the lands make fewer colors.",
  "Whenever the overview or a strategy step names a listed combo, that sentence names every card of the combo.",
  "A combo listed as a \"mandatory loop\" cannot be stopped by choice: once it starts, the game is drawn unless something answers its triggers in response. Never call a mandatory loop a win condition, a plan, a backup or an alternate win. Name it only as a risk, and only in the weakness checklist.",
  "A combo listed as one card short is not a plan, but the card the deck holds may still win by its own rules text: a card under \"Cards with their own win condition\" is judged by that condition, never dismissed for the combo it lacks.",
].join("\n");

const V2_SHARED_RULES = [
  "Name only the combos listed. If none is listed, do not claim the deck has a combo.",
  "Combos listed as one card short are NOT in the deck. Never call one a win condition or a plan; at most, say the deck wants that piece.",
  "When you give the commander's cast turn, use the turn the facts give, as \"around turn N\". Do not work out another.",
  "Use the interaction counts exactly as given, and do not call the deck short of or full of interaction beyond them.",
].join("\n");

export const V2_FACT_RULES = `${V2_COMBO_RULE_V7}\n${V2_SHARED_RULES}`;
export const V2_FACT_RULES_V8 = `${V2_COMBO_RULES_V8}\n${V2_SHARED_RULES}`;

/**
 * The stages variant's copy of contract 8's combo rules: the shipped ones place a backup combo in
 * "the overview and the strategy", and name every piece wherever it is named, which under the stages'
 * one-section rule names its cards twice. Here a combo is named in ONE place. The shipped text is
 * untouched (pinned by hash in `stages.test.ts`); the two replaced sentences are asserted present.
 */
const STAGES_COMBO_PLACE = "A listed combo is the primary win condition only when the deck is built to assemble it; otherwise the overview and the strategy name it as a backup or an alternate win, after the primary plan.";
const STAGES_COMBO_EVERY = "Whenever the overview or a strategy step names a listed combo, that sentence names every card of the combo.";
const FIVE_COLOR_DIGITS = "such as 5-color";

function stagesFactRules(shape: 2 | 3 = 2): string {
  if (!V2_FACT_RULES_V8.includes(STAGES_COMBO_PLACE) || !V2_FACT_RULES_V8.includes(STAGES_COMBO_EVERY) || !V2_FACT_RULES_V8.includes(FIVE_COLOR_DIGITS)) {
    throw new Error("buildSynopsisPrompt: contract 8's combo rules moved; the stages variant replaces two of their sentences");
  }
  const rules = V2_FACT_RULES_V8
    .replace(STAGES_COMBO_PLACE, shape === 3
      ? "A listed combo is the primary win condition only when the deck is built to assemble it; otherwise it is a backup or an alternate win. Either way its cards other than the commander are named in ONE place only: the Close line when it is the primary win, the Backup line (the first entry of \"backups\") when it is a backup, never also in another stage, a tip, a Key card or a Key card's job (the overview, which teases the deck, may name them)."
      : "A listed combo is the primary win condition only when the deck is built to assemble it; otherwise it is a backup or an alternate win. Either way its cards other than the commander are named in ONE place only: the Close line (or \"Wins by\", when the combo is the win there), never also in the overview, another stage, a tip or a Key card's job.")
    .replace(STAGES_COMBO_EVERY, "The one line that names a listed combo names every card of the combo.");
  if (shape !== 3) return rules;
  // Shape 3 hands the model "five-color", not "5-color": the shipped sentence names the digit form.
  return `${rules.replace(FIVE_COLOR_DIGITS, "such as five-color")}\n${STAGES_COLOR_RULE}`;
}

/**
 * THE STAGES VARIANT (lane a6, `scripts/eval/overview-stages.mts`; production since contract 13, lane
 * e7: `generate.ts` passes shape 3 for a player's deck, `stages-run.ts`). Contract 8's
 * sections with the Core strategy replaced by three stage lines (Early, Mid, Close, labeled by the
 * app from their position), `plans.primary` rendered as the "Wins by" line, an optional alternate
 * commander line, exactly 2 tips, and one rule against repetition. The reply schema is contract 8's
 * plus `alternate` (`stagesResponseSchemaWire`, `stages.ts`). Only a contract-13 write
 * and the eval harness pass `stages`, so every contract-12 and older prompt is byte for byte what it was.
 */
export type StagesOption = {
  /** The alternate commanders the facts carry (a precon box's foil alternates); empty for a player's deck. */
  alternates: readonly string[];
  /** The rendered length of today's Overview for this deck (`renderedTotal`), when known: the new shape's whole budget. */
  maxChars?: number;
  /**
   * Iteration 3 (`stages.ts`): no Wins by line, a land line stating `landKeep`, Key cards that skip
   * what a stage explained. Absent (or 2) is iteration 2's prompt, byte for byte.
   */
  shape?: 2 | 3;
  /** Iteration 3: the app's land number for this deck and the curve facts behind it (`landKeepNumber`). Required with shape 3. */
  landKeep?: StagesLandKeep;
  /**
   * Iteration 3: the tip ranking that asks every tip for two cards. The first one called a trick "a one-card play", which the
   * check for two cards then refused. A player's deck only: a precon's Overview is current while its request's hash matches
   * (`synopsisRequestHash`), so new words there rewrite every precon. They take it with the next change that does.
   */
  tipPairs?: boolean;
  /** Also ask for "How this deck wins" (`how-deck-wins/plan.ts`), with what the player said about the deck; or, with `keep`, hold the reply to the plan already written. A player's deck only, as `tipPairs`. */
  wins?: WinAsk;
};

/** The land number the iteration-3 land line states, as `stages.ts` computes it (a structural copy, so the app's prompt module never imports the test tooling). */
export type StagesLandKeep = {
  lands: number;
  why: string;
  figures: readonly number[];
  curve: { lands: number; ramp: number; averageManaValue: number | null; fivePlus: number; twoOrLess: number; commanderManaValue: number | null };
};

/** Iteration 3's land line budget (`STAGES_LIMITS.landKeep`). */
const LAND_KEEP_BUDGET = 120;

/** Iteration 3's sections: iteration 2's without Wins by, with the land line, deck-card mulligan lines, and Key cards that skip the stages' cards. */
function stagesSectionsV3(facts: SynopsisFacts, stages: StagesOption): string[] {
  const [plans, , , tips, keyCards, assessment] = SECTIONS_V8;
  if (!plans.startsWith("- plans:") || !tips.startsWith("- primer.tips:") || !keyCards.startsWith("- keyCards:")) {
    throw new Error("buildSynopsisPrompt: the contract-8 sections moved; the stages variant reads them by position");
  }
  const land = stages.landKeep;
  if (!land) throw new Error("buildSynopsisPrompt: the iteration-3 stages shape needs landKeep");
  const castTurn = facts.stats?.commanderCastTurn ?? null;
  const earlyMax = (castTurn ?? 3) + 1;
  const tipsFrom = `${range(SECTION_COUNTS.tips)} tips`;
  if (!tips.includes(tipsFrom)) throw new Error("buildSynopsisPrompt: the contract-8 tips line no longer states its count");
  const turn = castTurn === null
    ? "State no turn number in this line."
    : `If you give a turn, it is only "around turn ${castTurn}", the expected commander cast turn from the facts.`;
  const alternates = stages.alternates;
  return [
    `${plans} "primary" is never shown to the reader: it steers the lines below. The FIRST entry of "backups" IS shown, under Close, as the Backup line: when the deck has a real second way to win (a second plan, or a combo it is not built around), write ONE backup of at most ${CHAR_BUDGETS.strategy} characters as rendered saying what wins instead if the Close line's plan is answered, naming its key cards as [[Name]]. With no real second way to win, leave "backups" empty. A backup states no turn number and never begins with the word "Backup".`,
    `- primer.strategy: EXACTLY 3 lines, in this order, as { text, evidence }, each at most ${CHAR_BUDGETS.strategy} characters. The app labels them Early, Mid and Close, so never begin a line with its label or a word like "First". Every line names at least one card of this decklist as [[Name]] and cites the refs of the cards it names in "evidence". A card marked "universal staple" is never a line's subject or evidence. Each line is a concrete step of THIS deck's plan: it names a card, says what that card does and why it matters to the plan, as helpful as a numbered step of a Core strategy. Never advice true of any deck (such as "ramp early, draw cards, then win"). A stage line carries no turn number, except the Early line's "around turn N" for the commander.`,
    `  1. Early: the setup and the commander: the cheap cards that start the plan, each costing at most ${earlyMax} mana, and what the commander does once it lands. ${turn}`,
    "  2. Mid: the engine running: the cards that, with the commander, turn the setup into advantage. No turn number.",
    "  3. Close: how the game is won and what to protect while it happens: the cards that win, and the pieces an opponent must answer. No turn number.",
    `- landKeep: ONE { text, evidence }, at most ${LAND_KEEP_BUDGET} characters as rendered, shown first under the Mulligan heading. It says a keepable opening seven holds ${land.lands} lands (write the number as the digit ${land.lands}, never a range) and gives this deck's reason, from the figures under "Keep-line land number": for example that many of its spells cost five or more, or that its curve is low. Every number in it is one of those figures. It may name the commander as [[Name]]; it states no turn.`,
    `- primer.mulligan.keep and primer.mulligan.sendBack: EXACTLY ${MULLIGAN_LINES_V3} lines each, as { text, evidence }, each at most ${CHAR_BUDGETS.mulligan} characters. EVERY line names a card of this decklist as [[Name]] and cites its ref: a keep line names the engine piece or early play this hand wants (a card of a listed combo, or one of the Engine candidates), a send-back line names the card or plan piece the hand lacks. A mulligan line may name a card a stage line, a tip or a Key card also names. A line that names no card of this deck is advice true of any deck ("send back a hand with no plays", "keep a hand with ramp"): never write one. The land line states the land count, so these lines NEVER state a land count, "no lands" or "all spells". Never name a card marked "universal staple" in a mulligan line. Do not begin a line with "Keep", "Send back" or "Mulligan". The commander starts in the command zone, never in the opening hand. Use only the figures given under "Mulligan figures"; state no other number.`,
    `${tips.replace(tipsFrom, "EXACTLY 2 tips")} A tip names NO card that a stage line, a Key card (the card or its job) or the alternate line names: take its cards from the rest of the deck. Every card a tip names is one no other section names. ${stages.tipPairs ? TIPS_RANK_PAIRS : TIPS_RANK_V3}`,
    `${keyCards} A Key card is NEVER a card that a stage line or the alternate line names (the commander included): choose the cards those lines leave out. A job never names another card.`,
    `${assessment} ${WEAKNESS_STYLE_V3}`,
    alternates.length > 0
      ? `- alternate: REQUIRED for this deck. The facts list alternate commanders (${alternates.join("; ")}), so the reply MUST include "alternate": ONE { text, evidence } of at most ${alternateBudget(alternates.length)} characters on leading this deck with ${alternates.length === 1 ? "that alternate" : "one of them"} instead. ${alternateNaming(alternates)} Say in a few words how the plan changes under ${alternates.length === 1 ? "it" : "each"}. Write it even when the stages and tips feel complete: a reply without "alternate" fails.`
      : "- alternate: leave it out. This deck has no alternate commander.",
  ];
}

/** Iteration 3's mulligan lines per side (`stages.ts` `checkShape` reads the same count). */
const MULLIGAN_LINES_V3 = 2;

/** The tip ranking, iteration 3 only. */
const TIPS_RANK_V3 = "Rank the tips by plan impact: prefer a tip that changes how the deck plays (a plan-level line where two cards together do something) over a minor trick. If nothing better is left among the cards the other sections skip, a trick is fine. THE FIRST TIP MUST BE A PLAN-LEVEL TIP whenever any tip you write is one. Also reply \"tipKinds\": one word per tip, in the tips' order, \"plan\" for a tip where cards together change how the deck plays, \"trick\" for a one-card play; a reply whose first tip is a trick while a later one is plan-level is sent back.";
/** The same with the trick's definition fitting the two-card rule (`StagesOption.tipPairs`). */
const TIPS_RANK_PAIRS = `${TIPS_RANK_V3.replace("\"trick\" for a one-card play", "\"trick\" for a smaller play between its two cards")} EVERY tip, a trick included, marks at least ${TIP_MIN_CARDS} different cards as [[Name]] and says what they do together: a tip about one card alone is sent back, so when a card has no partner left, choose another pair.`;

/** The weakness line's shape, iteration 3 only (the app writes the tier word and the colon). */
const WEAKNESS_STYLE_V3 = 'Write each weakness line as: what hurts, so the kind of answer or tax that helps. The app shows the tier first, so a line you write as "Much damage comes through combat, so Propaganda style taxes or fogs slow the deck." is shown as "Moderate: Much damage comes through combat, so Propaganda style taxes or fogs slow the deck." Name a kind of answer or tax in plain words; mark a card as [[Name]] only when you name a card.';

/** How the alternate line names the alternates (iteration 3): every one, marked and cited. */
function alternateNaming(alternates: readonly string[]): string {
  return alternates.length === 1
    ? "Name it as [[Name]] and cite its ref."
    : `Name EVERY alternate commander (${alternates.map((a) => `[[${a}]]`).join(", ")}) as [[Name]] and cite the ref of each; a line that leaves one out fails.`;
}

/** Iteration 3's overview: the teaser people read before they open the full Overview. */
const STAGES_OVERVIEW_V3 = `- overview: one paragraph, at most ${CHAR_BUDGETS.overview} characters, the teaser the player reads before opening the full Overview: what the deck is, the engine it builds and how the game is won.`;

/** Iteration 3's teaser rule, in the rules block. */
function teaserRule(): string {
  const aim = Math.floor(CHAR_BUDGETS.overview * 0.75);
  return `THE OVERVIEW IS THE TEASER. People read it before they open the rest, so make it full and exciting, not a summary: name the commander and two to three cards at the core of the deck's mechanics, each as [[Name]]; tease the engine they build and how the deck wins, in plain words. Aim for about ${aim} characters, well above a short blurb and under its ${CHAR_BUDGETS.overview} limit. The cards it names may be named again in the stage lines, tips and Key cards. Do not over-weight one or two cards in what you say the deck does: before you write that the deck "grows flying creatures" or "makes lots of tokens", count how many cards of the decklist actually do that, and describe the deck by what most of its cards do.`;
}

/** Iteration 3's language rules (Hugh, 2026-10-30): possibilities, never orders; roles that match the card's text; no advice true of any deck. */
const STAGES_LANGUAGE_V3 = [
  "HOW TO SPEAK. Speak in possibilities, not orders or promises: \"look for\", \"this can help you ramp faster\", \"a card like [[Card Name]] can ...\", \"one of your important creatures, like [[Card Name]], can ...\". An example is an example, never the only line the deck has: do not write that a card is THE way to do something.",
  "Never state advice that is true of any deck, such as \"keep the equipped attackers alive\" or \"hold counterspell up\". Every sentence is about what THESE cards do.",
  "A card's role must match its rules text. A card that grants haste belongs with the commander, an engine piece or a creature with a tap ability worth using at once, never with a 1/1 token; a card that adds power suits a creature whose damage grows with power. Read the card's text before you say what it is for.",
  "Facts must match the game: respect every mana cost and the one land drop a turn, and never describe a play the mana cannot pay for. A ramp card can only help you reach a turn if it costs less than that turn's number, because it must be cast on an earlier turn: a 3-mana rock cannot pay for a 4-drop on turn 3. Give a turn with a ramp card only when its cost allows it; otherwise give no turn.",
  "An example of a tuning insight, to show the tone (it is not output, and its card names carry no brackets only because it is an example; in your reply every card name is marked): \"Spikeshot Goblin can deal damage equal to its power, so use Crown of Flames to add +1 for {R} each time to increase damage.\"",
].join("\n");

/** Iteration 3's rules against repetition and stray turn numbers. */
function stagesRulesV3(facts: SynopsisFacts, stages: StagesOption): string {
  const castTurn = facts.stats?.commanderCastTurn ?? null;
  const ceiling = stages.maxChars === undefined ? "" : ` ${stagesLengthCeiling(stages.maxChars)} characters as rendered (today's Overview of this deck is ${stages.maxChars}; the new one may run up to ${Math.round(STAGES_LENGTH_FACTOR * 100)}% of it)`;
  return [
    "EACH CARD IS EXPLAINED ONCE. The three stage lines, the alternate line, the tips and the Key cards (each card AND its job) each have their own job, and a card other than the commander is named in only ONE of them: say what a card does where it matters most and nowhere else. Choose in this order: the stage lines first, then the Key cards from the cards the stages leave out, then the tips from the cards the stages and Key cards leave out. A card a stage line names is never a Key card and never a tip's card; a Key card is never a tip's card. Before you answer, list the cards each of those sections names and change any section whose card is already in an earlier one. The commander is the one card more than one of them may name, and what it does is explained once, in the Early line; it is never a Key card. The overview (the teaser), the Backup line and the mulligan lines are outside this rule: they may name a card another section also names.",
    teaserRule(),
    STAGES_LANGUAGE_V3,
    `LENGTH: everything the reader is shown (the overview, the stage lines, the alternate line, the land line, the mulligan lines, the tips, the Key cards with their jobs and the weaknesses) together must be NO LONGER than${ceiling || " 125% of today's Overview of this deck"}. Give the overview paragraph the room the teaser needs, and keep every other line short.`,
    ...(stages.alternates.length > 0 ? ['This deck carries alternate commanders: the reply MUST include the "alternate" line, naming every alternate commander.'] : []),
    castTurn === null
      ? "State no turn number anywhere: say \"early\" or \"late\" instead."
      : `The only turn number you may state anywhere is the commander's expected cast turn, as "around turn ${castTurn}", and only in the Early line or the overview. The Mid and Close lines, the tips, the Key cards and every other line state no turn at all. Never write any other turn ("turn 1", "turns two to four", "the third turn"); say "early" or "late" instead.`,
  ].join("\n");
}

function stagesSections(facts: SynopsisFacts, stages: StagesOption): string[] {
  const [plans, strategy, mulligan, tips, keyCards, assessment] = SECTIONS_V8;
  if (!plans.startsWith("- plans:") || !strategy.startsWith("- primer.strategy:") || !tips.startsWith("- primer.tips:") || !keyCards.startsWith("- keyCards:")) {
    throw new Error("buildSynopsisPrompt: the contract-8 sections moved; the stages variant reads them by position");
  }
  const castTurn = facts.stats?.commanderCastTurn ?? null;
  const earlyMax = (castTurn ?? 3) + 1;
  const tipsFrom = `${range(SECTION_COUNTS.tips)} tips`;
  if (!tips.includes(tipsFrom)) throw new Error("buildSynopsisPrompt: the contract-8 tips line no longer states its count");
  const turn = castTurn === null
    ? "State no turn number in this line."
    : `If you give a turn, it is only "around turn ${castTurn}", the expected commander cast turn from the facts.`;
  return [
    `${plans} "primary" is also shown to the reader as the deck's "Wins by" line, so it is AT MOST ${CHAR_BUDGETS.strategy} CHARACTERS as rendered (count it before you answer; aim for about ${Math.floor(CHAR_BUDGETS.strategy * 0.75)}). It states how the deck wins in plain terms and names NO card that any stage line names: the Close line carries the cards. Any card it does name is written as [[Name]]. No turn number.`,
    `- primer.strategy: EXACTLY 3 lines, in this order, as { text, evidence }, each at most ${CHAR_BUDGETS.strategy} characters. The app labels them Early, Mid and Close, so never begin a line with its label or a word like "First". Every line names at least one card of this decklist as [[Name]] and cites the refs of the cards it names in "evidence". A card marked "universal staple" is never a line's subject or evidence. Each line is about THIS deck's cards, never advice true of any deck (such as "ramp early, draw cards, then win").`,
    `  1. Early: the setup and the commander: the cheap cards that start the plan, each costing at most ${earlyMax} mana, and what the commander does once it lands. ${turn}`,
    "  2. Mid: the engine running: the cards that, with the commander, turn the setup into advantage.",
    `  3. Close: how the game is closed out and what to protect while it happens: the pieces an opponent must answer. Do not repeat the "Wins by" line; name the cards that carry it out or need protecting.`,
    mulligan,
    `${tips.replace(tipsFrom, "EXACTLY 2 tips")} A tip names NO card that a stage line, the "Wins by" line or the alternate line names: take its cards from the rest of the deck.`,
    `${keyCards} A job never names another card.`,
    assessment,
    stages.alternates.length > 0
      ? `- alternate: REQUIRED for this deck. The facts list alternate commanders (${stages.alternates.join("; ")}), so the reply MUST include "alternate": ONE { text, evidence } of at most ${CHAR_BUDGETS.strategy} characters on leading this deck with one of them instead: name it as [[Name]], cite its ref, and say in a few words how the plan changes under it. A reply without "alternate" fails.`
      : '- alternate: leave it out. This deck has no alternate commander.',
  ];
}

/**
 * The stages variant (contract 13) hands the model a color name it can drop into a sentence. The
 * app's labels are display labels ("Red", "Colorless", "Non-green", "5-color"): the model copied
 * them capitalized into mid-sentence prose ("a Red artifact deck") and, told never to state a color
 * count yet to use "5-color" word for word, mangled the five-color name into "Colors of Ur-Dragon
 * identity". A guild, shard or wedge name is a proper name and keeps its capital; every other label
 * is lowercased and the digit spelled out. Contract 12 and older, and iteration 2 of the stages test shape, keep the display label byte for byte.
 */
export function stagesColorName(label: string): string {
  if (label === colorLabels.five) return "five-color";
  if (label === colorLabels.multi) return "multicolor";
  const proper = new Set(["Azorius", "Dimir", "Rakdos", "Gruul", "Selesnya", "Orzhov", "Izzet", "Golgari", "Boros", "Simic", "Bant", "Esper", "Grixis", "Jund", "Naya", "Abzan", "Jeskai", "Sultai", "Mardu", "Temur"]);
  return proper.has(label) ? label : label.toLowerCase();
}

const STAGES_COLOR_RULE = "Write the deck's color name exactly as the facts give it, capitals included (a guild or shard name such as Gruul keeps its capital; red, colorless, non-green and five-color are lowercase), inside a plain phrase such as \"a red deck\" or \"a five-color deck\". Never put the commander's name in the color phrase.";

/** The stages variant's rules against repetition and stray turn numbers. */
function stagesRules(facts: SynopsisFacts, stages: StagesOption): string {
  const castTurn = facts.stats?.commanderCastTurn ?? null;
  const budget = stages.maxChars === undefined ? "" : ` (${stages.maxChars} characters as rendered)`;
  return [
    "EACH CARD IS EXPLAINED ONCE. The overview, the three stage lines, the \"Wins by\" line (plans.primary), the alternate line, the tips and the Key cards' jobs each have their own job, and a card is named in only ONE of them: say what a card does where it matters most and nowhere else. The tips name no card a stage line, the \"Wins by\" line or the alternate line names, and \"Wins by\" names no card a stage line names. The commander is the one card more than one of them may name, and what it does is explained once, in the Early line.",
    "The overview says what the deck is and how it wins in plain words: it names the commander, and leaves the other cards to the stages, tips and Key cards.",
    `LENGTH: everything the reader is shown (the overview, the stage lines, "Wins by", the alternate line, the mulligan lines, the tips, the Key cards with their jobs and the weaknesses) together must be NO LONGER than today's Overview of this deck${budget}. Trim the overview paragraph first: aim for about ${Math.floor(CHAR_BUDGETS.overview * 0.55)} characters, well under its ${CHAR_BUDGETS.overview} limit. Then keep every other line short.`,
    ...(stages.alternates.length > 0 ? ['This deck carries alternate commanders: the reply MUST include the "alternate" line.'] : []),
    castTurn === null
      ? "State no turn number anywhere: say \"early\" or \"late\" instead."
      : `The only turn number you may state anywhere is the expected commander cast turn, as "around turn ${castTurn}". Never write any other turn ("turn 1", "turns two to four", "the third turn"); say "early" or "late" instead.`,
  ].join("\n");
}

const REPAIR_LEAD = "Those sections failed checking for these reasons; fix exactly these:";

/** Whether a user message asks for refused sections again: the repair, or the player's Try again. */
export function isRepair(user: string): boolean {
  return user.includes(REPAIR_LEAD);
}

const renderedLength = (text: string) => text.replace(/\[\[([^\[\]]+)\]\]/g, "$1").trim().length;
const textOf = (x: string | { text: string }) => (typeof x === "string" ? x : x.text);

/**
 * The lines of a first answer, in the sections being rewritten, that run over their character
 * limit: "keep line 1 is 98 characters, limit 80: <text>". Both contracts' reply shapes. Only the
 * sections named in `sections` are read, so a kept section is never second-guessed.
 * Weaknesses are read as the validator sees them: contract 7's strings, contract 8's ranked lines with the tier word.
 */
export function overLengthLines(reply: SynopsisReply, sections: readonly SectionId[]): string[] {
  const out: string[] = [];
  const check = (label: string, items: readonly (string | { text: string })[], limit: number) =>
    items.forEach((item, i) => {
      const text = textOf(item);
      const n = renderedLength(text);
      if (n > limit) out.push(`${label}${items.length > 1 ? ` ${i + 1}` : ""} is ${n} characters, limit ${limit}, write it at about ${Math.floor(limit * 0.8)}: "${text}"`);
    });
  if (sections.includes("overview")) check("the overview", [reply.overview], CHAR_BUDGETS.overview);
  if (sections.includes("primer")) {
    check("strategy step", reply.primer.strategy, CHAR_BUDGETS.strategy);
    check("keep line", reply.primer.mulligan.keep, CHAR_BUDGETS.mulligan);
    check("send-back line", reply.primer.mulligan.sendBack, CHAR_BUDGETS.mulligan);
    check("tip", reply.primer.tips, CHAR_BUDGETS.tip);
  }
  if (sections.includes("weaknesses")) {
    const lines = "assessment" in reply ? weaknessLines(normalizeV8(reply as never)) : (reply.weaknesses ?? []);
    check("weakness", lines, CHAR_BUDGETS.weakness);
  }
  if (sections.includes("keyCards")) check("key card job", reply.keyCards.map((k) => k.job), CHAR_BUDGETS.job);
  return out;
}

function range(r: { min: number; max: number }): string {
  return `${r.min} to ${r.max}`;
}

/** One card on the decklist; `withText` false leaves its rules text out (`fix.ts`). */
export function deckLine(c: SynopsisFacts["cards"][number], i: number, refs: boolean, withText = true): string {
  const ref = refs ? `${refOf(i)}: ` : "";
  const qty = c.quantity > 1 ? `${c.quantity}x ` : "";
  const cats = c.categories.length > 0 ? ` [${c.categories.join(", ")}]` : "";
  const staple = c.universalStaple ? " (universal staple)" : "";
  return `- ${ref}${qty}${c.name} (${c.typeLine})${cats}${staple}${withText && c.oracleText ? `: ${oneLine(c.oracleText)}` : ""}`;
}

export function buildSynopsisPrompt(
  facts: SynopsisFacts,
  retry?: { keep: CheckedSynopsis; refused: SectionId[]; first?: SynopsisReply },
  /**
   * `v2`: state the combo and deck-stats facts and their rules. `contract8` (with `v2`): the
   * contract-8 sections, the checklist and the refs on the decklist. Off, the messages are byte for
   * byte what they were.
   */
  opts: { v2?: boolean; contract8?: boolean; stages?: StagesOption } = {},
): { system: string; user: string } {
  if (opts.stages && !(opts.v2 && opts.contract8)) throw new Error("buildSynopsisPrompt: the stages variant needs v2 and contract8");
  const lines: string[] = [];
  lines.push(`Commander: ${facts.commanders.join(" and ")}`);
  const colorName = (label: string) => (opts.stages?.shape === 3 ? stagesColorName(label) : label);
  lines.push(`Color identity: ${colorName(identityNameOf(facts))}`);
  if (facts.unproducible.length > 0) {
    // By name, as the identity is: a letter run here would hand the model the very form it is
    // told never to write.
    lines.push(`Colors the spells need that no land produces: ${facts.unproducible.map((c) => colorLabel([c]).toLowerCase()).join(" and ")}`);
  }
  // Contract 8: the colors the deck PLAYS, when its lands make fewer than its identity. An Avatar
  // Aang deck is five-color by identity and makes no black mana, and the Overview called it
  // five-color and judged its mana against black (Hugh, 2026-10-11).
  // Absent (facts built before the field) says nothing; an EMPTY list is a finding: lands that make
  // no color, named "Colorless" rather than left out and judged against the identity.
  const landColors = facts.landColors;
  if (opts.contract8 && landColors !== undefined && landColors.length < facts.identity.length) {
    lines.push(`Colors the lands make: ${colorName(colorLabel(landColors))}`);
  }

  lines.push("", "Mulligan figures (the only numbers the mulligan lines may state):");
  lines.push(`- Lands, counting land-backed double-faced cards: ${facts.lands}`);
  lines.push(`- Ramp pieces: ${facts.ramp}`);
  // The land range itself is drawn by the app as a fixed line (contract 6). It is stated here so the
  // lines can agree with it, and flagged so they do not repeat it.
  if (opts.stages?.shape !== 3) {
    lines.push(`- Shown by the app, not to be restated: a keepable seven-card hand holds ${facts.keep.low} to ${facts.keep.high} lands; send back ${facts.sendBack.none} to ${facts.sendBack.under} lands, or ${facts.sendBack.over} or more.`);
  }
  if (facts.commanderManaValues.length > 0) {
    lines.push(`- Commander mana value (a turn to cast it on is this number): ${facts.commanderManaValues.join(" and ")}`);
  }
  if (opts.stages?.shape === 3) {
    // Iteration 3: the fixed range is not shown; the land line states the deck's own number instead.
    const k = opts.stages.landKeep;
    if (!k) throw new Error("buildSynopsisPrompt: the iteration-3 stages shape needs landKeep");
    const c = k.curve;
    lines.push("", "Keep-line land number (the app's, from this deck's curve and land count; only the land line states it, and every number it states is one of these):");
    lines.push(`- Lands in a keepable seven: ${k.lands}`);
    lines.push(`- Lands in the deck: ${c.lands}; ramp pieces: ${c.ramp}`);
    lines.push(`- Nonland cards costing five or more: ${c.fivePlus}; costing two or less: ${c.twoOrLess}`);
    if (c.commanderManaValue !== null) lines.push(`- Commander mana value: ${c.commanderManaValue}`);
    if (c.averageManaValue !== null) lines.push(`- Average nonland mana value (a reason only; never write this number): ${c.averageManaValue}`);
    lines.push(`- Why ${k.lands}: ${k.why}`);
  }

  if (opts.v2) lines.push(...v2FactLines(facts, !!opts.contract8));
  if (opts.contract8) {
    const wins = ownWinConditions(facts.cards);
    if (wins.length > 0) {
      lines.push("", "Cards with their own win condition (the condition is the card's rules text; it is met only as written):");
      for (const w of wins) lines.push(`- ${w.name}: ${oneLine(w.condition)}`);
    }
    const engine = engineCandidates(facts.cards, facts.commanders);
    if (engine.length > 0) {
      lines.push("", "Engine candidates (deck cards that share words with the commander's ability; a starting list, not a verdict):");
      for (const e of engine) lines.push(`- ${e.name}: ${e.shared.join(", ")}`);
    }
  }
  if (opts.stages && opts.stages.alternates.length > 0) {
    lines.push("", "Alternate commanders (in this decklist; the box offers each as another commander to lead it):");
    for (const a of opts.stages.alternates) lines.push(`- ${a}`);
  }

  const total = facts.cards.reduce((n, c) => n + c.quantity, 0);
  lines.push("", `Decklist (${total} cards). Each card: name, type line, [categories], then its rules text.`);
  for (const [i, c] of facts.cards.entries()) {
    lines.push(deckLine(c, i, !!opts.contract8));
  }

  if (opts.stages?.wins) lines.push(...winWordLines(opts.stages.wins));

  if (retry) {
    lines.push("", `Rewrite these sections, which did not pass checking last time: ${retry.refused.join(", ")}.`);
    lines.push("The other sections passed and are kept as they are. They are given here so the rewrite agrees with them; return them unchanged.");
    if (opts.contract8) {
      lines.push('Your reply keeps its usual shape. For a kept section give its items with an empty "evidence" list: the app keeps the stored section and ignores yours. If Weaknesses is kept, answer every topic of the checklist as "unknown".');
    }
    lines.push(JSON.stringify({
      overview: retry.keep.overview,
      primer: retry.keep.primer,
      keyCards: retry.keep.keyCards,
      weaknesses: retry.keep.weaknesses,
    }));
    const reasons = retry.keep.verdicts.flatMap((v) =>
      v.status === "refused" && retry.refused.includes(v.section)
        ? [`${v.section}: ${v.reason}${v.failed ? ` (${v.failed} of ${v.total} cards failed checking)` : ""}`]
        : []);
    lines.push(`${REPAIR_LEAD} ${reasons.join("; ")}.`);
    // A reason alone does not say WHICH line is over; the repair then rewrote the section at the
    // same lengths (4 of 5 over-budget Primers stayed refused). Name the lines and their counts.
    const long = retry.first && opts.contract8 ? overLengthLines(retry.first, retry.refused) : [];
    if (long.length > 0) lines.push(`Shorten these, which ran over their limit (counted as rendered; every other item in those sections must also fit its limit): ${long.join("; ")}.`);
  }

  if (opts.contract8 && opts.stages?.shape === 3) {
    const system = [...SYSTEM_HEAD, STAGES_OVERVIEW_V3, ...stagesSectionsV3(facts, opts.stages)].join("\n");
    return {
      system: `${system}\n${V8_ARGUMENT_RULES}\n${LENGTH_RULES}\n${V8_LENGTH_RULES}\n${plusRules(facts)}\n${MULLIGAN_BUDGET_RULES_V8}\n${stagesFactRules(3)}\n${stagesRulesV3(facts, opts.stages)}${opts.stages.wins ? `\n${winPlanRules(opts.stages.wins)}` : ""}`,
      user: lines.join("\n"),
    };
  }
  if (opts.contract8 && opts.stages) {
    const system = [...SYSTEM_HEAD, ...SYSTEM_OVERVIEW, ...stagesSections(facts, opts.stages)].join("\n");
    return {
      system: `${system}\n${V8_ARGUMENT_RULES}\n${LENGTH_RULES}\n${V8_LENGTH_RULES}\n${plusRules(facts)}\n${MULLIGAN_BUDGET_RULES_V8}\n${stagesFactRules()}\n${stagesRules(facts, opts.stages)}`,
      user: lines.join("\n"),
    };
  }
  if (opts.contract8) {
    const system = [...SYSTEM_HEAD, ...SYSTEM_OVERVIEW, ...SECTIONS_V8].join("\n");
    return {
      // The Mulligan's budget rules are the measured ones (100% of sections rendered with them, 89%
      // without), and contract 8's engine pieces make its lines longer, so they stay.
      system: `${system}\n${V8_ARGUMENT_RULES}\n${LENGTH_RULES}\n${V8_LENGTH_RULES}\n${plusRules(facts)}\n${MULLIGAN_BUDGET_RULES_V8}\n${V2_FACT_RULES_V8}`,
      user: lines.join("\n"),
    };
  }
  const base = `${SYSTEM}\n${LENGTH_RULES}\n${plusRules(facts)}\n${MULLIGAN_BUDGET_RULES}`;
  return { system: opts.v2 ? `${base}\n${V2_FACT_RULES}` : base, user: lines.join("\n") };
}

/** A combo's feature list can run to a dozen names; the first few say what it is. */
const V2_PRODUCES_SHOWN = 4;

/** The first few features, counted ones (infinite or game-ending) first, so the cut never hides the one that admitted the combo. */
export function producesShown(produces: readonly string[]): string[] {
  const counted = produces.filter((f) => isInfiniteOrGameEnding([f]));
  const rest = produces.filter((f) => !isInfiniteOrGameEnding([f]));
  return [...counted, ...rest].slice(0, V2_PRODUCES_SHOWN);
}

/** The combo and deck-stats section of the user message. Empty parts are left out, never stated as none. */
export function v2FactLines(facts: SynopsisFacts, contract8 = false): string[] {
  const out: string[] = [];
  const mana = (n: number | null) => (n === null ? "" : n === 0 ? " (costs no mana to run)" : ` (needs ${n} mana to run)`);
  if (facts.combos && facts.combos.length > 0) {
    out.push("", "Combos this deck assembles (Commander Spellbook; every card named is in the deck):");
    for (const c of facts.combos) {
      // A mandatory loop is not a win: nothing in it can be declined, so the game is drawn unless
      // the deck answers in response. The model is never asked to name or claim an answer (it could
      // not be checked), so the fact states the condition and the weakness rule words it the same way.
      // Contract 8 only: contract 7 stays the baseline the v7-against-v8 comparison is run against.
      const shown = producesShown(c.produces.filter((f) => f !== DRAW_THE_GAME)).join(", ");
      out.push(contract8 && isMandatoryLoop(c.produces)
        ? `- mandatory loop: ${c.pieces.join(" + ")}${shown ? `: ${shown}` : ""}${mana(c.manaNeeded)}; the game is drawn unless the deck answers in response`
        : `- ${c.pieces.join(" + ")}: ${producesShown(c.produces).join(", ")}${mana(c.manaNeeded)}`);
    }
  }
  if (facts.nearCombos && facts.nearCombos.length > 0) {
    out.push("", "Combos one card short (the missing card is NOT in the deck):");
    for (const c of facts.nearCombos) out.push(`- has ${c.have}, lacks ${c.missing}: ${producesShown(c.produces).join(", ")}`);
  }
  const s = facts.stats;
  if (s) {
    out.push("", "Deck figures (the app's own):");
    out.push(`- Ramp pieces: ${s.ramp}`);
    if (s.commanderCastTurn !== null) out.push(`- Expected commander cast turn: around turn ${s.commanderCastTurn}`);
    const i = s.interaction;
    out.push(`- Interaction (removal, counterspells and mass removal): ${i.total} cards, ${i.instantSpeed} at instant speed, ${i.cheap} costing two or less, ${i.cheapInstant} both; of these, mass removal: ${i.wipes}`);
  }
  return out;
}

/** Rules text on one line: a line break inside it would read as a new list item. */
function oneLine(text: string): string {
  return text.replace(/\r\n|[\r\n\u2028\u2029]+/g, " / ");
}

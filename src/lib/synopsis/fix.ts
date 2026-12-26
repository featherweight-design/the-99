import { z } from "zod";

import { winWordLines, type WinAsk } from "../how-deck-wins/plan";
import { deckNameIndex, normalizeName, type SynopsisFacts } from "./facts";
import { SECTION_COUNTS } from "./limits";
import { buildSynopsisPrompt, deckLine, overLengthLines } from "./prompt";
import type { SynopsisReply } from "./response-schema";
import { stagesResponseSchemaWireV3, STAGES_LIMITS, type StagesReply } from "./stages";
import { stagesPromptOption } from "./stages-run";
import type { CheckedSynopsis, RefusalReason, SectionId } from "./types";
import { marksIn } from "./validate";

/**
 * THE BRIEF CORRECTION of a player deck's first answer: only the part that did not pass goes out to be rewritten, and only that part
 * comes back. The whole correction (`repairPrompt`) sends every rule and the whole deck again and has the whole reply written
 * out again, which cost about 6.6c against 7.9c for the answer it corrects; most are sent back for one tip.
 *
 * The rules are the first request's own lines, kept or left out by section (`RULE_LINES`), so the wording that was measured is the
 * wording sent. The reply is laid over the first answer (`withFix`) and checked as a whole one.
 */

/** What a brief correction can rewrite: three of the sections, and the Primer's tips alone. */
export const FIX_PARTS = ["overview", "primer", "tips", "keyCards"] as const;
export type FixPart = (typeof FIX_PARTS)[number];

/**
 * The parts to ask for, or null when the whole correction is needed: Weaknesses (its checklist is a third of the rules), or a plan
 * that did not hold up and is asked for again with it. The tips go alone only when nothing else in the Primer is at fault: the stage
 * count, and Key cards a stage line would take below their minimum, are read here because their own checks pass over a Primer that is
 * refused already (`applyStagesShape`, `docShownNew`).
 */
export function fixPartsOf(content: CheckedSynopsis, first: Pick<StagesReply, "primer">, failing: readonly SectionId[], extra: { sections: readonly SectionId[] }): FixPart[] | null {
  if (!content.wins || failing.length === 0 || failing.includes("weaknesses")) return null;
  const primer = content.verdicts.find((v) => v.section === "primer");
  const staged = new Set(first.primer.strategy.flatMap((l) => marksIn(l.text)).map(normalizeName));
  const keyCardsLeft = content.keyCards?.filter((k) => !staged.has(normalizeName(k.card))).length;
  const tipsAlone = primer?.status === "refused" && primer.tipsAlone && !extra.sections.includes("primer")
    && first.primer.strategy.length === STAGES_LIMITS.stages && (keyCardsLeft === undefined || keyCardsLeft >= SECTION_COUNTS.keyCards.min);
  return failing.map((s) => (s === "primer" && tipsAlone ? "tips" : s) as FixPart);
}

const whole = stagesResponseSchemaWireV3.shape;
const FIX_FIELDS = {
  overview: { overview: whole.overview },
  primer: { primer: whole.primer, tipKinds: whole.tipKinds },
  tips: { tips: whole.primer.shape.tips, tipKinds: whole.tipKinds },
  keyCards: { keyCards: whole.keyCards },
} as const satisfies Record<FixPart, z.ZodRawShape>;

export type FixReply = Partial<Pick<StagesReply, "overview" | "primer" | "keyCards" | "tipKinds">> & { tips?: StagesReply["primer"]["tips"] };

/** The reply's shape: the parts asked for, each one required. */
export function fixSchema(parts: readonly FixPart[]): z.ZodType<FixReply> {
  return z.object(Object.assign({}, ...parts.map((p) => FIX_FIELDS[p]))) as unknown as z.ZodType<FixReply>;
}

/** The first answer with the rewritten parts in place, so it can be checked as the whole reply it is. */
export function withFix(first: StagesReply, fix: FixReply): StagesReply {
  const primer = fix.primer ?? first.primer;
  return {
    ...first,
    overview: fix.overview ?? first.overview,
    primer: fix.tips ? { ...primer, tips: fix.tips } : primer,
    keyCards: fix.keyCards ?? first.keyCards,
    ...(fix.tipKinds ? { tipKinds: fix.tipKinds } : {}),
  };
}

const PRIMER: readonly FixPart[] = ["primer"];
const TIPS: readonly FixPart[] = ["primer", "tips"];
const PROSE: readonly FixPart[] = ["overview", "primer"];
const NEVER: readonly FixPart[] = [];

/** The first request's rules that only some parts need, by how the line opens. A line not listed goes with every part. `fix.test.ts` holds each opening to exactly one line. */
export const RULE_LINES: readonly (readonly [opening: string, parts: readonly FixPart[]])[] = [
  ["- overview: ", ["overview"]],
  ["THE OVERVIEW IS THE TEASER.", ["overview"]],
  ["- plans: ", NEVER],
  ["- primer.strategy: ", PRIMER],
  ["  1. Early: ", PRIMER],
  ["  2. Mid: ", PRIMER],
  ["  3. Close: ", PRIMER],
  ["- landKeep: ", NEVER],
  ["- primer.mulligan.keep ", PRIMER],
  ["- primer.tips: ", TIPS],
  ["- keyCards: ", ["keyCards"]],
  ["- assessment: ", NEVER],
  ["- alternate: ", NEVER],
  ["Each entry is { topic", NEVER],
  ["A \"weakness\" carries a \"tier\"", NEVER],
  ["The topics, and the hate card", NEVER],
  ["- graveyard_or_zone_hate: ", NEVER],
  ["- artifact_enchantment_removal: ", NEVER],
  ["- interaction_speed: ", NEVER],
  ["- commander_dependence: ", NEVER],
  ["- win_path: ", NEVER],
  ["- combo_vulnerability: ", NEVER],
  ["- mana_and_colors: ", NEVER],
  ["- a Key card's job: ", ["keyCards"]],
  ["- a mulligan line: ", PRIMER],
  ["- a tip: ", TIPS],
  ["- a strategy step: ", PRIMER],
  ["A card's name counts toward", PRIMER],
  ["A mulligan line that names an engine piece", PRIMER],
  ["A Key card's job is 4 to 8 words.", ["keyCards"]],
  ["In the mulligan lines, every number", PRIMER],
  ["Mulligan lines are the tightest", PRIMER],
  ["Every mulligan line names one card", PRIMER],
  ["The land range the app shows", PRIMER],
  ["Two lines sized to the budget", PRIMER],
  ["When the facts give \"Colors the lands make\"", PROSE],
  ["Never work out or state how many colors", PROSE],
  ["Write the deck's color name exactly", PROSE],
  ["A combo listed as one card short is not a plan", PROSE],
  ["Combos listed as one card short are NOT", PROSE],
  ["When you give the commander's cast turn", PROSE],
  ["Use the interaction counts", PROSE],
  ["LENGTH: everything the reader is shown", NEVER],
];

/** Left out as well for a deck the facts list no combo for. The rule against claiming one stays. */
export const COMBO_RULES = ["The facts may list combos this deck assembles.", "The one line that names a listed combo", "A combo listed as a \"mandatory loop\""] as const;

/** The same for the facts' blocks, by how each one's heading opens. */
export const FACT_BLOCKS: readonly (readonly [opening: string, parts: readonly FixPart[]])[] = [
  ["Mulligan figures", PRIMER],
  ["Keep-line land number", NEVER],
  ["Combos one card short", PROSE],
  ["Deck figures", PROSE],
];
const DECKLIST = "Decklist (";

/** What each refusal a brief correction meets most often asks for. Any other goes by its name, as in the whole correction. */
const REASON_WORDS: Partial<Record<RefusalReason, string>> = {
  tip_too_few_cards: "a tip marked fewer than two different cards as [[Name]]",
  tip_not_in_deck: "a tip's evidence and the cards its text marks were not the same cards, or one is not in the deck",
  over_budget: "an item ran over its length limit",
  unmarked_card: "a card was named without its [[ ]] marks",
  unknown_card: "a marked name is not a card in this decklist, exactly as spelled",
  wrong_count: "too many or too few items, or one card named twice",
  partial_sentence: "an item does not end its sentence",
};

const PART_NAMES: Record<FixPart, string> = { overview: "overview", primer: "primer (strategy, mulligan and tips) with tipKinds", tips: "tips with tipKinds", keyCards: "keyCards" };

/** The brief correction's messages. `ask.keep` holds the plan, which stands. */
export function fixPrompt(facts: SynopsisFacts, content: CheckedSynopsis, first: StagesReply, parts: readonly FixPart[], extra: { reasons: readonly string[] }, ask: WinAsk): { system: string; user: string } {
  const combos = (facts.combos?.length ?? 0) > 0;
  const goes = (table: typeof RULE_LINES, line: string) => {
    const row = table.find(([opening]) => line.startsWith(opening));
    return !row || row[1].some((p) => parts.includes(p));
  };
  const { system } = buildSynopsisPrompt(facts, undefined, { v2: true, contract8: true, stages: stagesPromptOption(facts, undefined, ask) });
  // Built without the player's words, which could hold a blank line of their own: the blocks below are the app's facts alone.
  const { user } = buildSynopsisPrompt(facts, undefined, { v2: true, contract8: true, stages: stagesPromptOption(facts) });
  const blocks = user.split("\n\n").filter((b) => !b.startsWith(DECKLIST) && goes(FACT_BLOCKS, b));

  const rewrites = (p: FixPart) => parts.includes(p);
  const { strategy, mulligan, tips } = first.primer;
  const lines = (items: readonly (string | { text: string })[]) => items.map((i) => (typeof i === "string" ? i : i.text));
  // As checked, so a line the reader never sees is not shown as standing. A Primer sent back for its tips has none, and its first lines passed.
  const primer = content.primer ?? first.primer;
  const keyCards = content.keyCards ?? first.keyCards;
  const primerStands = !rewrites("primer");
  const stands = {
    ...(rewrites("overview") ? {} : { overview: first.overview }),
    ...(primerStands ? { strategy: lines(primer.strategy), mulligan: { keep: lines(primer.mulligan.keep), sendBack: lines(primer.mulligan.sendBack) } } : {}),
    ...(primerStands && !rewrites("tips") ? { tips: lines(primer.tips) } : {}),
    ...(rewrites("keyCards") ? {} : { keyCards: keyCards.map((k) => `${k.card}: ${k.job}`) }),
  };
  const sent = {
    ...(rewrites("overview") ? { overview: first.overview } : {}),
    ...(rewrites("primer") ? { primer: { strategy, mulligan, tips } } : {}),
    ...(rewrites("tips") ? { tips } : {}),
    ...(rewrites("keyCards") ? { keyCards: first.keyCards } : {}),
  };

  // A CARD IS EXPLAINED ONCE, so one a standing line explains is no card for the rewrite and goes without its rules text. The overview
  // is outside that rule and may name any of them. A land nothing here names is left off the list.
  const deck = deckNameIndex(facts.cards);
  const idsOf = (names: readonly string[]) => names.flatMap((n) => deck.get(normalizeName(n))?.oracleId ?? []);
  const explained = new Set(rewrites("overview") ? [] : idsOf([
    ...(primerStands ? lines(primer.strategy).flatMap(marksIn) : []),
    ...(primerStands && !rewrites("tips") ? lines(primer.tips).flatMap(marksIn) : []),
    ...(rewrites("keyCards") ? [] : keyCards.map((k) => k.card)),
  ]));
  const drafted = new Set(idsOf(marksIn(JSON.stringify(sent)).concat(rewrites("keyCards") ? first.keyCards.map((k) => k.card) : [])));
  type FactCard = SynopsisFacts["cards"][number];
  const commander = (c: FactCard) => c.categories.includes("commander");
  // Named in what was sent back though a standing line explains it: that is the fault, so it is said and not kept. A mulligan line may name any card.
  const explains = new Set(idsOf([
    ...(rewrites("primer") ? lines([...strategy, ...tips]) : rewrites("tips") ? lines(tips) : []).flatMap(marksIn),
    ...(rewrites("keyCards") ? first.keyCards.map((k) => k.card) : []),
  ]));
  const taken = facts.cards.filter((c) => !commander(c) && explains.has(c.oracleId) && explained.has(c.oracleId));
  const own = (c: FactCard) => commander(c) || (drafted.has(c.oracleId) && !taken.includes(c));
  const facing = [...blocks, ...(ask.keep?.parts.flatMap((p) => p.cards.map((c) => c.name)) ?? [])].join("\n");
  // By its front: a spell with a land on its back is a spell.
  const land = (c: FactCard) => /\bLand\b/.test(c.typeLine.split(" // ")[0]) && !/\bCreature\b/.test(c.typeLine);
  const listed = (c: FactCard) => own(c) || !land(c) || facing.includes(c.name);

  const refused = content.verdicts.flatMap((v) => (v.status === "refused" ? [`${v.section}: ${REASON_WORDS[v.reason] ?? v.reason}`] : []));
  // Read off the first answer, so an overlong tip beside the one that was refused is named too.
  const long = overLengthLines(first as SynopsisReply, [...new Set(parts.map((p): SectionId => (p === "tips" ? "primer" : p)))])
    .filter((l) => !rewrites("tips") || !/^(strategy step|keep line|send-back line)/.test(l));
  return {
    system: [
      ...system.split("\n").filter((line) => goes(RULE_LINES, line) && (combos || !COMBO_RULES.some((o) => line.startsWith(o)))),
      `ONE CORRECTION. This Overview is written and most of it passed. Reply with only these, each in the shape given above: ${parts.map((p) => PART_NAMES[p]).join("; ")}.`,
    ].join("\n"),
    user: [
      blocks.join("\n\n"),
      "",
      "Decklist. Each card: its ref, name, type line, [categories], then its rules text. Most lands are left out. A card shown without rules text is already explained elsewhere in this Overview, so the correction does not use it.",
      ...facts.cards.flatMap((c, i) => (listed(c) ? [deckLine(c, i, true, own(c) || !explained.has(c.oracleId))] : [])),
      ...winWordLines(ask),
      "",
      "What stands, as the reader sees it. The correction agrees with it and repeats none of it:",
      JSON.stringify(stands),
      "",
      "What was sent back, as first written. Keep every item that is not at fault word for word, and change only what the reasons name:",
      JSON.stringify(sent),
      `Why it was sent back: ${[...refused, ...extra.reasons].join("; ")}.`,
      ...(taken.length > 0 ? [`Already explained by what stands, so write about other cards instead of: ${taken.map((c) => c.name).join(", ")}.`] : []),
      ...(long.length > 0 ? [`Over their limit (counted as rendered): ${long.join("; ")}.`] : []),
    ].join("\n"),
  };
}

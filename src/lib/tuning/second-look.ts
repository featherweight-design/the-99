/**
 * The second look (Hugh, 2026-12-24): one small call that reads a finished set of suggestions against the real card text
 * before the player sees it, for Suggested changes and Proposed cuts alike. A rule can check a keyword or a combo; it cannot
 * see that a reason calls a three-mana card four mana, or that a cut takes out what an addition's reason leans on. Pure.
 *
 * It answers for every card going out before it flags anything (Hugh, 2026-12-25: a deck whose commander hurts players for creatures that stay
 * home was told to cut the card that keeps them home, since it "does nothing" for damage, with the rule against that already in the prompt). What
 * the card gives the commander or the player's plan is written out first, then whether the reason admits it: `missed` is a drop.
 *
 * Past that the reply holds only the lines that are wrong. A `reword` brings the corrected reason;
 * a `drop` says the card itself is the mistake. The app acts on `misleads` alone (`lookVerdicts`): in the measured runs those were
 * right each time, while `minor` flags were mostly taste. A look that fails or runs out of time changes nothing.
 */
import { z } from "zod";

import { deckDescriptionCopy } from "../copy/deck-description";
import { WIN_NOTE_MAX } from "../how-deck-wins/words";
import type { WinPlan } from "../how-deck-wins/plan";
import { clashCap, mayClash } from "./clash";
import { TUNING_MODEL } from "./limits";
import { ABILITY_LINE, AGAIN_LINE, GUARD_LINE, PLAN_LINE, planBlock, RIVALS_LINE, REVEAL_HIT_MV, revealHits, UNCAST_LINE, WINS_LINE } from "./plan-line";
import { playerText, PLAYER_TEXT_SYSTEM_RULE } from "../model/player-text";

/** One card as the look reads it: its real facts, on one line. */
export type LookCard = { name: string; manaCost: string | null; typeLine: string; text: string | null; /** Mana value. */ mv?: number };
/** One suggested line: the card and the reason the player would read. `reason` null: the app withheld the model's own, so the look judges the card and writes one. */
export type LookLine = { card: LookCard; reason: string | null };

/** Haiku 5.5 was tried on 2026-12-25 (`scripts/eval/ai-cost-look.mts`, 50 past lists): a tenth of the price and as good at a planted wrong cost or
 *  effect, but it found 19 of the 35 lines this model flags twice, missing most cuts that take out what the commander rewards. */
export const LOOK_MODEL = TUNING_MODEL;
export const LOOK_REPLY_TOKENS = 8_000;
/** Its input ceiling: at N = 20 up to 60 lines (each list keeps up to `askFor(20)` = 30) at about 250 tokens each for a card's
 *  facts and its reason, up to 12 plan cards and those the reasons name, and about 3,500 of rules. A longer prompt is not sent (`prepareLook`). */
export const LOOK_INPUT_TOKENS = 23_000;
/** Its own deadline. It writes a line a cut: 3 to 9 seconds over 5 to 13 cuts, 22 seconds and 3,478 tokens over 30, the most a run names
 *  (`eval:tuning-compare`, 2026-12-25). The player waits on it, so a slow one is given up and the lists stand. */
export const LOOK_TIMEOUT_MS = 40_000;
/** Raised from low on 2026-12-25: at low, with a request that leaned on the deck's focus, it let a cut of a card that feeds the commander through (`look-kratos-note`). */
export const LOOK_EFFORT = "medium" as const;

const flag = z.object({
  list: z.enum(["in", "out"]),
  card: z.string(),
  problem: z.string(),
  // Asked after the problem is written out: a model that has argued a line is fine says so here, and the app lets it stand.
  weight: z.enum(["misleads", "minor"]),
  fix: z.enum(["reword", "drop"]),
  reason: z.string().optional(),
  // An addition's, written after its corrected reason and read against it: one that turned out to argue against the card is a drop.
  argues: z.enum(["for", "against"]).optional(),
});
/** One card going out, weighed before the flags: `gives` is written first, so `reason` is judged against it. */
const weighed = z.object({
  card: z.string(),
  gives: z.string(),
  /** The words of both cards' texts a comparison in the reason turns on, written out so it is checked. Absent when the reason makes none. */
  against: z.string().optional(),
  reason: z.enum(["nothing_to_miss", "admits_it", "missed"]),
});
/** One addition that works off a kind of card, against the cuts read as a set: `cuts` is counted first, then `put_back` brings it down to `CLASH_CUTS_KEPT`. */
const clash = z.object({ card: z.string(), needs: z.string(), cuts: z.array(z.string()), put_back: z.array(z.string()) });
export const lookSchema = z.object({
  /** What the commander's text and the player's words want to happen, before any card is judged. Absent with nothing going out. */
  wants: z.string().optional(),
  out: z.array(weighed).optional(),
  /** Absent unless asked for (`CLASH_LINE`). */
  clashes: z.array(clash).optional(),
  flags: z.array(flag),
});
export type LookFlag = z.infer<typeof flag>;
export type LookReply = z.infer<typeof lookSchema>;

/** Stands where a reason was withheld: the look is the last to read the card, so it writes the reason the player gets (Hugh, 2026-12-27). */
const NO_REASON_LINE = 'No reason given. When the card is a sound cut, flag it with the fix "reword", the weight "misleads" and a true reason to cut it, from its own text; else judge the change as any other';

/** Asked only when cards are going out. */
const WEIGH_LINES = [
  `Before the flags, weigh every card going out. First "wants", at most 40 words: what the commander's text rewards, needs or punishes, and what the player's own words and the plan add, each said as what has to happen at the table for it to pay off. When a payoff counts what players do NOT do, or what they are left with, say so in that form.`,
  `Then "out", one entry for each card going out, in order: "gives", at most 15 words, is what that card's text does toward any of those, read as if no reason had been given and worked out from what it causes at the table, not from whether it deals damage, draws or matches a theme itself; write "nothing" when it does nothing toward them. When the reason measures the card against others in the deck, "against" sets the claim beside both texts, at most 30 words: the words of this card and of the other that make it true or false, and what each costs after its own discounts; leave "against" out when it makes no comparison. A card that limits, stops, taps or restricts what others do gives a payoff that punishes others for not doing it exactly what it needs, and a partial limit counts: one that closes off only some of their choices, such as attacks on you alone, still leaves more of them undone. Read each card against the cards listed as staying in the deck too: one that sets several of them off at once, or one of them many times over, gives them exactly what they need. Damage to every creature does that beside a card that passes on the damage a creature takes: it is the deck's finisher there, never only a board wipe, even though the creatures die, so a reason that calls it a wipe that works against the plan has "missed" it. A small effect on a single target that sets one off once is still only removal. Then "reason": "nothing_to_miss" when gives is nothing, or is only what any card of its kind gives any deck (removal, mana, a body, card draw), or only that it is one more artifact, creature, legendary card or member of the deck's type, which most of the deck already is; "admits_it" when the reason given owns up to that and argues it is still the weaker card; "missed" when the reason leaves it out or denies it, so a player who acts on it would lose part of the plan without being told. A line with no reason given is "missed" only when that is a main part of the plan, and a card the player asked to take out, by name or by kind, is never "missed". Never also flag a card marked "missed".`,
  `Four kinds of card count in "gives". ${GUARD_LINE} ${RIVALS_LINE} ${UNCAST_LINE} ${AGAIN_LINE} A reason that says otherwise has "missed" it; one that says the deck has better protection, or a better card for the job, "admits_it". ${ABILITY_LINE}`,
];

/** Asked only when too many cuts are of a kind an addition works off (`mayClash`): each cut can be sound alone while together they take out what an addition works off (run 91a84985, 2026-12-26). */
const clashLine = (cap: number) => `Then "clashes": read the cards going out as a set against each card coming in. When a card coming in pays off, or its reason counts on, the deck having many of one kind of card, such as instants and sorceries, artifacts, tokens or creatures of one type, and more than ${cap} of the cards going out are that kind, add one entry: "card" is the card coming in, "needs" the kind in a few words, "cuts" every card going out of that kind, and "put_back" the ones of those to keep in the deck, the best for this deck first, until only ${cap} are left to cut. Go by each card's type line and text. A kind that most of the deck already is, such as creatures in a creature deck, is no clash, and neither is a card coming in that works without the kind. Leave "clashes" empty when there is none, and never also flag a card for this.`;

const systemOf = (rules: readonly string[], weighs: boolean, clashCuts: number | null) => [
  "You check a finished set of suggested deck changes for a Magic: The Gathering Commander player before they see it. The cards are already chosen. You are given each card's real rules text, and you look only for mistakes.",
  PLAYER_TEXT_SYSTEM_RULE,
  "Flag a line only when a player who acts on it would be misled, and you can point to the words that prove it:",
  "- Its reason says something about a card that the card's listed text, cost or type contradicts: what it does, who it affects, when it works, what it costs.",
  "- It misses that a card coming in works against this commander or the player's request. Pressing opponents to do something, as goad presses creatures to attack, is not against a commander that punishes them for not doing it: either way costs them, so never flag it for that.",
  "- A card coming in, used as its reason says, makes the commander's own text hurt or cost the player who runs it, and the reason does not say so. \"Each player\" and \"all creatures\" include them: a commander that punishes creatures that did not attack punishes its own player for a creature tapped for an ability instead. This one is \"misleads\" though the reason is only silent: reword it, keeping the case for the card and naming the cost in a few words.",
  "- It takes out a card that does what this commander rewards, or what the player asked for or asked to keep. Read the commander's text first and ask what each card going out gives it to work with.",
  "- It goes against another line: a cut takes out a card that an addition's reason depends on, or a card going out does the job asked for better than one coming in.",
  "- Its reason measures the card against another in the deck, by name or as the deck's better ones, and their texts do not bear it out: the other card has the same fault the reason finds in this one, or lacks what is claimed for it, or is no cheaper once a cost that drops is counted as it usually comes down. Reword it when another true reason to cut the card stands on its own text, else drop it.",
  "- It says a card that punishes players for something they have, such as nonbasic lands, does little because this deck has little of it. The opponents have it, so the card hits them and spares its player: flag it \"misleads\", and \"drop\" it unless another true reason to cut it is left.",
  ...rules,
  ...(weighs ? WEIGH_LINES : []),
  ...(clashCuts === null ? [] : [clashLine(clashCuts)]),
  "A line with no reason given is flagged as it says. Otherwise do not flag a reason that is true but leaves something out, loose wording a player would read rightly, matters of taste, a claim about the rest of the deck that you were not given the cards to check, a combo it names (those come from a combo database), or a line you merely would not have chosen. Most sets have no mistake, and an empty list is the usual answer.",
  'fix: "reword" when the card is still a sound suggestion and only its reason is wrong, with the corrected reason in "reason": one or two short sentences, plain words, American English, no em-dashes, no percentages, no signed figures, no counts of games, never a promise of winning, never a bracket. Keep a quotation of the words the player typed when it is still true. The corrected reason stands alone and argues for the change: why to add a card coming in, why to cut a card going out. "drop" when the true reason would argue against the change, or no good reason is left.',
  'argues: for a card coming in, with a corrected reason only. Read it back as the player will: "for" when it gives them grounds to add it, "against" when it tells them the card works against the deck or the plan, or gives them no reason to want it. Stating its mana cost, or a smaller drawback beside a real reason, is still "for".',
  "problem: at most 20 words, quoting the card's text.",
  'weight: "misleads" when the player would make a worse choice for believing the line, else "minor".',
  "card: the name exactly as it is listed.",
].join("\n");

const cardFacts = (c: LookCard) => `${c.name}${c.manaCost ? ` ${c.manaCost}` : ""} (${c.typeLine}): ${c.text ?? "no rules text"}`;

/**
 * The look's prompt. `named`: the plan's cards and the deck cards the reasons lean on, by their text, so a claim about how two cards work together
 * can be checked. By name alone the plan's cards say nothing: a run cut 20 damage to every creature as a spare board wipe, from a deck whose plan
 * names the card that turns that damage on each creature's controller (Hugh's run, 2026-12-25).
 */
export function buildLookPrompt(input: {
  commanders: readonly LookCard[]; request: string | null; intent: string | null;
  /** How the deck wins, when it has a written plan. */
  wins?: WinPlan | null;
  adds: readonly LookLine[]; cuts: readonly LookLine[]; named: readonly LookCard[];
  /** The longest reason the tool shows. */
  reasonMax: number;
  /** The additions had their own look already: they are listed for the cuts to be read against. */
  addsChecked?: boolean;
  /** Additions that look took off, by name: a cut written while they were coming in may still lean on one. */
  gone?: readonly string[];
}): { system: string; user: string } {
  // The model read a 14-mana card as uncastable though the rule was in its prompt, so each such card says it on its own line.
  const hits = new Set(revealHits(input.commanders.map((c) => c.text ?? "").join("\n"), input.cuts.map((l) => ({ oracleId: l.card.name, typeLine: l.card.typeLine, mv: l.card.mv ?? 0 }))));
  const hit = (l: LookLine) => (hits.has(l.card.name) ? `\n  What it gives: revealed by the commander, it costs opponents ${l.card.mv} life, one of the deck's biggest hits (${REVEAL_HIT_MV} or more). A reason that leaves this out has "missed" it.` : "");
  const list = (heading: string, lines: readonly LookLine[]) =>
    lines.length === 0 ? [] : ["", heading, ...lines.map((l) => `- ${cardFacts(l.card)}${hit(l)}\n  ${l.reason === null ? NO_REASON_LINE : `Reason given: ${l.reason}`}`)];
  const words = (heading: string, text: string | null, max: number) => (text && text.trim() !== "" ? ["", playerText(heading, text, max)] : []);
  return {
    system: systemOf([...(input.wins ? [WINS_LINE] : []), ...(input.intent?.trim() ? [PLAN_LINE] : [])], input.cuts.length > 0, mayClash(input.adds.map((l) => ({ card: l.card.name, words: l.card.text ?? "" })), input.cuts.map((l) => l.card.typeLine)) ? clashCap(input.cuts.length) : null),
    user: [
      "Commander:", ...input.commanders.map((c) => `- ${cardFacts(c)}`),
      ...(input.wins ? ["", ...planBlock(input.wins)] : []),
      ...words("What the deck is for, in the player's own words", input.intent, WIN_NOTE_MAX),
      ...words("What the player asked for this run, in their own words", input.request, deckDescriptionCopy.notes.maxLength),
      ...list(input.addsChecked ? 'Coming in (list "in"), already checked, so flag none of these:' : 'Coming in (list "in"):', input.adds),
      ...(input.gone && input.gone.length > 0 ? ["", `No longer coming in, so flag a reason that leans on one: ${input.gone.join("; ")}.`] : []),
      ...list('Going out (list "out"):', input.cuts),
      ...(input.named.length === 0 ? [] : ["", "Cards staying in the deck that the plan or the reasons name:", ...input.named.map((c) => `- ${cardFacts(c)}`)]),
      "", `A corrected reason is at most ${input.reasonMax} characters.`,
    ].join("\n"),
  };
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The deck cards the reasons name: whole, by a front face, or a legend by the name before its comma. */
export function namedInReasons<T extends { name: string }>(cards: readonly T[], reasons: readonly string[]): T[] {
  const text = reasons.join("\n");
  const has = (name: string) => new RegExp(`(?<!\\w)${escapeRegExp(name)}(?!\\w)`).test(text);
  return cards.filter((c) => [c.name, c.name.split(" // ")[0], c.name.split(", ")[0]].some(has));
}

/** Reads the catalog facts of these cards, by oracle id (`second-look-read.ts`). Null when the read fails. */
export type LookRead = (oracleIds: readonly string[]) => Promise<ReadonlyMap<string, LookCard> | null>;
type Ref = { oracleId: string; reason: string | null };

/** The look's prompt for one set, its card facts read. Null when there is nothing to check, the read failed, or it is over the ceiling. */
export async function prepareLook(input: {
  read: LookRead; commanderIds: readonly string[]; deck: readonly { oracleId: string; name: string }[];
  request: string | null; intent: string | null; wins?: WinPlan | null; adds: readonly Ref[]; cuts: readonly Ref[]; reasonMax: number; addsChecked?: boolean; gone?: readonly string[];
  /** Cards on their way out that this call does not list, by oracle id: never shown as staying. */
  leaving?: ReadonlySet<string>;
}): Promise<{ system: string; user: string; facts: ReadonlyMap<string, LookCard> } | null> {
  const lines = [...input.adds, ...input.cuts];
  if (input.cuts.length + (input.addsChecked ? 0 : input.adds.length) === 0) return null;
  const listed = new Set([...lines.map((l) => l.oracleId), ...input.commanderIds]);
  const named = namedInReasons(input.deck.filter((c) => !listed.has(c.oracleId)), lines.flatMap((l) => l.reason ?? []));
  const staying = [...new Set([...(input.wins?.parts ?? []).flatMap((p) => p.cards.map((c) => c.oracleId)), ...named.map((c) => c.oracleId)])].filter((id) => !listed.has(id) && !input.leaving?.has(id));
  const facts = await input.read([...listed, ...staying]);
  if (facts === null) return null;
  const cardsOf = (ids: readonly string[]) => ids.flatMap((id) => facts.get(id) ?? []);
  const linesOf = (refs: readonly Ref[]) => refs.flatMap((l) => cardsOf([l.oracleId]).map((card) => ({ card, reason: l.reason })));
  const prompt = buildLookPrompt({
    commanders: cardsOf(input.commanderIds), request: input.request, intent: input.intent, wins: input.wins,
    adds: linesOf(input.adds), cuts: linesOf(input.cuts), named: cardsOf(staying), reasonMax: input.reasonMax, addsChecked: input.addsChecked, gone: input.gone,
  });
  return Math.ceil((prompt.system.length + prompt.user.length) / 3) > LOOK_INPUT_TOKENS ? null : { ...prompt, facts };
}

/** What the app does with a flagged line: takes it off the list, or shows the corrected reason. */
/** `missed`: the drop is for what the reason left out, or for an addition that needs the card, which a card the player asked to take out is not held to. */
export type LookVerdict = { fix: "drop"; missed?: true } | { fix: "reword"; reason: string };

const nameKey = (name: string) => name.trim().toLowerCase();

/**
 * The verdict on each line of one list, keyed for `lookVerdictOf`. Of the flags only `misleads` counts; a card going out whose reason `missed` what
 * it gives the deck is a drop, and so is one put back because an addition works off its kind. A `reword` with no corrected
 * reason has an empty one, which `fitReason` refuses, and an addition whose corrected reason argues against it is a drop (a cut is weighed instead: what its card costs the deck is the case FOR it); of two flags on a card, a drop wins.
 */
export function lookVerdicts(reply: LookReply, list: LookFlag["list"]): Map<string, LookVerdict> {
  const out = new Map<string, LookVerdict>();
  if (list === "out") for (const w of reply.out ?? []) if (w.reason === "missed") out.set(nameKey(w.card), { fix: "drop", missed: true });
  if (list === "out") {
    for (const c of reply.clashes ?? []) {
      // Held to the count, not to the reply's own sums: that many of the kind still go, less any already taken off.
      const cuts = new Set(c.cuts.map(nameKey).filter((key) => !out.has(key)));
      for (const name of c.put_back.filter((n) => cuts.has(nameKey(n))).slice(0, Math.max(0, cuts.size - clashCap(reply.out?.length ?? 0)))) out.set(nameKey(name), { fix: "drop", missed: true });
    }
  }
  for (const f of reply.flags) {
    if (f.list !== list || f.weight !== "misleads") continue;
    const key = nameKey(f.card);
    if (f.fix === "drop" || (list === "in" && f.argues === "against")) out.set(key, { fix: "drop" });
    else if (!out.has(key)) out.set(key, { fix: "reword", reason: f.reason?.trim() ?? "" });
  }
  return out;
}

/** A corrected reason inside the tool's cap: whole, else its first whole sentences that fit. Null when none does. Pure. */
export function fitReason(reason: string, max: number): string | null {
  if (reason === "") return null;
  if (reason.length <= max) return reason;
  const ends = [...reason.slice(0, max + 1).matchAll(/[.!?](?=\s)/g)];
  const last = ends.at(-1);
  return last ? reason.slice(0, last.index + 1) : null;
}

/** A card's verdict, by its whole name or its front face. */
export const lookVerdictOf = (verdicts: ReadonlyMap<string, LookVerdict>, name: string): LookVerdict | undefined =>
  verdicts.get(nameKey(name)) ?? verdicts.get(nameKey(name.split(" // ")[0]));

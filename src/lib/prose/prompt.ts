import { createHash } from "node:crypto";
import { shortName } from "../cards/short-name";
import type { EdhrecTag } from "../edhrec/parse";
import { CLAIM_BY, HARD_MAX, OK_MAX, OK_MIN, type ProseRejection, type SentenceBasis } from "./accept";

/**
 * Bumped whenever the wording below changes. It is stored beside every sentence, so a
 * row generated under an older prompt is identifiable without re-reading this file's
 * history, and it is hashed into the input hash so a prompt change marks every row stale.
 */
export const PROSE_PROMPT_VERSION = 4;

/** The card's own words, which the sentence is written from and checked against (version 3). */
export type ProseCard = { typeLine: string; oracleText: string | null };

/**
 * A theme is named only when at least this many decks carry it (Hugh, 2026-12-22). Below it "tends to" described one or two
 * decks: Zhao Zilong's sentence named Cats and Defenders from one deck each.
 */
export const THEME_MIN_DECKS = 5;

const supported = (tags: EdhrecTag[]): EdhrecTag[] => tags.filter((t) => t.count >= THEME_MIN_DECKS);

/**
 * What there is to write from: the decks' themes, else the card's own text, else nothing. A commander with no rules text and
 * no supported theme gets no sentence.
 */
export function proseBasis(tags: EdhrecTag[], oracleText: string | null): SentenceBasis | "none" {
  if (supported(tags).length > 0) return "themes";
  return oracleText?.trim() ? "card" : "none";
}

/** How many tags the prompt is given, and how many the hash covers. */
const TAG_LIMIT = 8;

/**
 * Flatten a string onto one line before it is interpolated into a prompt.
 *
 * Everything the prompt names comes from outside this repo — the commander's name from the
 * catalog, the theme labels from EDHREC, the rejected sentence from the model — and a line
 * break in any of them turns a quoted value into what reads as a fresh instruction.
 */
const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim();

/**
 * The labels the prompt names, most common first — flattened here rather than at the point
 * of use, so the hash covers the same strings the prompt is built from and a label whose
 * upstream whitespace changes shape without changing its words does not mark rows stale.
 */
const topEntries = (tags: EdhrecTag[]): EdhrecTag[] =>
  [...tags]
    .sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug))
    .slice(0, TAG_LIMIT);

const topTags = (tags: EdhrecTag[]): string[] => topEntries(tags).map((t) => oneLine(t.label));

/** How many of the leading themes the hash keeps in order. */
const LEAD_THEMES = 3;

/**
 * The identity of the inputs a sentence claims to be about: the commander, the themes the
 * index says its decks are built around, and the prompt that turned those into a sentence.
 *
 * A row whose stored hash differs from the hash its current inputs produce is stale. The
 * generator regenerates it; readers still serve it, because a slightly stale sentence is
 * better than no sentence.
 *
 * The themes enter twice (d9 for Hugh, 2026-09-28): the top eight as a SET, sorted by slug, and
 * the top three IN ORDER. A theme entering or leaving the eight changes what a sentence may
 * name, and a move among the leading three changes what it leads with; a reorder below the top
 * three changes neither. Measured on production's 3,260 fresh sentences, a theme's own label
 * appears in the sentence at rank 1 53% of the time, then 42%, 33%, 25%, 19%, 14%, 10% and 8%,
 * so the lower ranks are named often enough that membership has to count. Against the 09-25
 * staging index, 854 of 1,777 stale sentences had moved by ORDER alone under the old hash,
 * which took all eight in order; this one keeps 525 of them.
 *
 * The name is in the payload as well as the oracle id, which is redundant only while the
 * two move together. A sentence has to open with the subject the name produces, so a card
 * renamed under its existing oracle id leaves a stored sentence naming a card that no
 * longer exists — the one case where the oracle id alone says fresh and the string is not.
 *
 * The rules text is in it since version 3, because the sentence is written from it: an erratum makes the row stale.
 * The type line is not in it: it is there to read the rules text by, and a creature-type update changes no plan.
 */
export function proseInputHash(
  oracleId: string,
  commanderName: string,
  tags: EdhrecTag[],
  oracleText: string | null,
): string {
  const top = topEntries(supported(tags));
  const payload = JSON.stringify([
    oracleId,
    oneLine(commanderName),
    [...top].sort((a, b) => a.slug.localeCompare(b.slug)).map((t) => oneLine(t.label)),
    top.slice(0, LEAD_THEMES).map((t) => oneLine(t.label)),
    oneLine(oracleText ?? ""),
    PROSE_PROMPT_VERSION,
  ]);
  return createHash("sha256").update(payload).digest("hex");
}

/**
 * The hash every sentence was stamped with before 2026-09-28: all eight themes, in order. Kept
 * ONLY so a row current under it can be re-stamped with `proseInputHash` without a model call
 * (`generateCommanderProse`, `copyCommanderProse`, `db:restamp:prose`). Nothing decides
 * freshness by it. It carries the current prompt version, so no row stamped before version 3 matches it: those are all rewritten.
 */
export function legacyProseInputHash(
  oracleId: string,
  commanderName: string,
  tags: EdhrecTag[],
): string {
  const payload = JSON.stringify([
    oracleId,
    oneLine(commanderName),
    topTags(tags),
    PROSE_PROMPT_VERSION,
  ]);
  return createHash("sha256").update(payload).digest("hex");
}

/** What the front-loading rule leaves for the opening claim once the subject is spent. */
function claimBudget(opening: string): number {
  return CLAIM_BY - `${opening} `.length;
}

/** What the sentence opens with: "Kess decks" for a claim about decks, "Kess" for one about the card. */
const openingFor = (subject: string, basis: SentenceBasis): string => (basis === "themes" ? `${subject} decks` : subject);

/** The card as a prompt names it, one line per fact. Shared with the second read (`check.ts`). */
export function cardLines(commanderName: string, card: ProseCard): string[] {
  return [
    `Card: ${oneLine(commanderName)}`,
    `Type: ${oneLine(card.typeLine)}`,
    `Rules text: ${card.oracleText?.trim() ? oneLine(card.oracleText) : "(none)"}`,
  ];
}

/** The supported themes with their deck counts, most common first, or null when there are none. */
export function themeLine(tags: EdhrecTag[]): string | null {
  const top = topEntries(supported(tags));
  return top.length > 0 ? top.map((t) => `${oneLine(t.label)} (${t.count})`).join(", ") : null;
}

/**
 * The rules the mechanical predicates cannot check live here: say something specific to
 * this commander, open with the subject, name no cards, make no rules claims.
 *
 * The length band and the hedge are stated too even though `acceptProse` enforces them,
 * because a model told the target hits it far more often than one corrected after the fact,
 * and every rejection costs a whole generation.
 *
 * The front-loading rule is stated as a remaining character count rather than as the
 * threshold itself. Version 1 asked for a `"<name> decks tend to ..."` opening AND a claim
 * landing by character 55, which are jointly unsatisfiable for most commanders: the opening
 * alone spends 15 characters plus the name, so "Shang-Chi and the Ten Rings" was left 13
 * characters to make a claim in and failed all three attempts. Doing that arithmetic here
 * and handing over the answer is the difference between a rule the model can follow and a
 * rule it cannot.
 *
 * It asks for a comma where `checkProse` accepts a comma, a semicolon or an em dash. That
 * narrowing is deliberate — one punctuation mark to aim at is easier to hit than three, and
 * anything the narrower instruction produces the wider check accepts. The advice below,
 * which explains a rejection rather than asking for a sentence, names all three.
 */
export function buildProsePrompt(commanderName: string, tags: EdhrecTag[], card: ProseCard): string {
  const themes = themeLine(tags);
  const basis: SentenceBasis = themes === null ? "card" : "themes";
  const subject = shortName(commanderName);
  const opening = openingFor(subject, basis);
  const budget = claimBudget(opening);
  return [
    basis === "themes"
      ? `Write one sentence about how ${oneLine(commanderName)} decks tend to play.`
      : `Write one sentence about what ${oneLine(commanderName)} asks of a deck, from its rules text alone.`,
    "",
    ...cardLines(commanderName, card),
    themes !== null
      ? `Themes players build around, with how many decks carry each, most common first: ${themes}.`
      : "Too few decks are recorded to say how it is played.",
    "",
    "Rules:",
    "- Read the rules text first. Nothing you write may contradict it, or credit the card with something it does not do.",
    "- Get right who is helped and who is hurt, what sets the card off, and whether its decks attack or defend.",
    ...(basis === "themes"
      ? [
          "- Build the sentence on the leading themes, and say how they fit what the card does. A theme with a small share of",
          "  the leading one's count is a side plan: leave it out, or call it one.",
        ]
      : ["- Make no claim about what its decks do, usually do or tend to do. Say what the card rewards or wants."]),
    `- Exactly one sentence, between ${OK_MIN} and ${OK_MAX} characters, and never over ${HARD_MAX}.`,
    `- Open with the subject, "${opening}", then the claim, then a comma, then the`,
    "  elaboration. The elaboration carries most of the length.",
    `- The comma must fall by character ${CLAIM_BY}. "${opening} " spends ${CLAIM_BY - budget}`,
    `  of those, leaving about ${budget} characters for the claim. Count them — this is the`,
    "  rule most sentences fail.",
    ...(basis === "themes"
      ? [
          '- Hedge with "tend to", "usually" or "mostly" — never "will" or "can", because the data',
          "  is a distribution. The hedge may sit after the comma, which leaves the short opening",
          "  claim for the claim itself.",
        ]
      : []),
    "- Name no other cards. Not one.",
    "- Say it in plain words. Do not quote or restate the rules text.",
    '- Never "he", "she", "his" or "her". The commander is a card.',
    '- Do not address the reader. No "you", no "your". Where a player must be named, write "its controller".',
    "- Read it back once: correct English, no word repeated, and no two sentences joined by only a comma.",
    "- American spelling: color, favor, armor.",
    "- Say something true of this commander in particular. A sentence that would fit any",
    "  deck in these colors is a failure, not a safe answer.",
    "",
    "Reply with the sentence and nothing else.",
  ].join("\n");
}

/** What each check means to a writer, as the instruction that would have avoided it. */
const REJECTION_ADVICE: Record<ProseRejection, (opening: string, detail: string) => string> = {
  length: () => `It was outside ${OK_MIN}-${HARD_MAX} characters. Count the characters.`,
  sentences: () =>
    'It was not exactly one sentence. Use one ".", "!" or "?", at the end and nowhere else.',
  // The check measures the first of a comma, a semicolon or an em dash, and a sentence
  // carrying none of the three fails it too, on its last character. Naming only the comma
  // here told a sentence broken by an em dash that its comma was late when it had no comma.
  "front-loading": (opening) =>
    `Its first comma, semicolon or em dash fell after character ${CLAIM_BY} — or it had none ` +
    `at all, which fails the same way. Break about ${claimBudget(opening)} characters after ` +
    `"${opening} ", then elaborate.`,
  hedge: () => 'It carried no hedge. Use "tend to", "usually" or "mostly".',
  spelling: () => "It used a British spelling. Use the American one.",
  unsupported: (_opening, detail) =>
    `A fact check against the rules text and the theme counts refused it: ${detail} Write it again without that fault.`,
};

/**
 * The prompt for a second or later attempt, carrying the last rejection back to the model.
 *
 * Retrying the identical prompt retries the identical reasoning: three attempts at
 * "General Ferrous Rokiric" returned three byte-identical sentences, so the run paid for
 * three generations and learned nothing. Naming the rule that was broken is what makes the
 * second attempt different from the first.
 */
export function buildProseRetryPrompt(
  commanderName: string,
  tags: EdhrecTag[],
  card: ProseCard,
  previous: string,
  reason: ProseRejection,
  detail = "",
): string {
  const opening = openingFor(shortName(commanderName), themeLine(tags) === null ? "card" : "themes");
  const quoted = oneLine(previous);
  return [
    buildProsePrompt(commanderName, tags, card),
    "",
    // On its own line rather than in quotes: the rejected string is model output and may
    // carry quotation marks of its own, which would close the quoting early and turn the
    // remainder into what reads as instruction. `oneLine` guarantees the line holds.
    "A previous attempt was rejected. It was:",
    quoted,
    "",
    REJECTION_ADVICE[reason](opening, oneLine(detail)),
    "Write a different sentence that does not repeat that mistake.",
  ].join("\n");
}

export { shortName };

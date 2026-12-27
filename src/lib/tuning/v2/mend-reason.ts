import { sentencesOf } from "./short-reason";

/** What is left must still say something: "It is cheap." alone is no reason. */
export const MENDED_MIN = 40;

/** A sentence that leans on the one before it, so it goes with it. */
const LEANS = /^(?:so|that|those|these|then|and|but|which|otherwise|instead|also|both|he|she|they|second|third|if (?:not|so)|because|since|the (?:first|second|third|other)|however|still|plus|with(?:out)? (?:it|one|them)|this (?:means|makes|lets|gives|turns))\b/i;

/** After a sentence about another card went, "it" would read as this one. */
const LEANS_ON_IT = /^(?:it|its|this)\b/i;
const ABOUT_THIS = /\b(?:it|its|this)\b/i;
/** Another card as the subject: a name of two capitalized words, or one that opens the sentence ("Cultivate would win more"). */
const NAMES_ANOTHER = /\b[A-Z][\w'’-]+(?:,? (?:of|the|and|to))* [A-Z][\w'’-]+|^(?!(?:You|Your|The|There|These|Those|That)\b)[A-Z][\w'’-]+ (?:would|will|should|could|does|is|has|costs|wins)\b/;

/** A sentence that promises a list, false once one of it is gone. */
const COUNTS_OUT = /\b(?:two|three|four|\d)\s+(?:problems?|reasons?|things?|ways?|issues?)\b/i;

/** A sentence that warns the player. Without it the reason would read as praise alone, so the reason is not mended. */
const WARNS = /\b(?:catch|but|costs? you|at the cost|drawback|downside|risk\w*|leaves? you|unless|however|though)\b/i;

/** `removed`: each sentence taken out for breaking a rule itself. */
export type Mended = { reason: string; removed: string[] };

/**
 * A reason without the sentences that break a wording rule, or null when too little is left, the rest still breaks one, or what is left would mislead: a warning gone, or
 * a list one short. Pure.
 *
 * One bad sentence cost the whole card: from Nov 22 to Dec 27, 2026, 22 good suggestions were dropped for a count, a keyword or a claim
 * in their reason, and one run lost all four of its first cuts (Hugh's Kratos deck). The card was sound each time, so only the sentence goes.
 */
export function mendReason(reason: string, breaks: (text: string) => boolean): Mended | null {
  if (!breaks(reason)) return { reason, removed: [] };
  const kept: string[] = [];
  const removed: string[] = [];
  let gone = false;
  let elsewhere = false;
  for (const sentence of sentencesOf(reason)) {
    const broken = breaks(sentence);
    if (broken) elsewhere = !ABOUT_THIS.test(sentence) && NAMES_ANOTHER.test(sentence);
    gone = broken || (gone && (LEANS.test(sentence) || (elsewhere && LEANS_ON_IT.test(sentence))));
    if (gone && WARNS.test(sentence)) return null;
    if (broken) removed.push(sentence);
    if (!gone) kept.push(sentence);
  }
  const rest = kept.join(" ");
  return rest.length < MENDED_MIN || COUNTS_OUT.test(rest) || breaks(rest) ? null : { reason: rest, removed };
}

const PLAYERS_WORDS = /["\u201c\u201d]|\b(?:you\s+(?:\w+\s+)?(?:said|say|wrote|asked?|want(?:ed)?|noted?|described?)|your\s+(?:\w+\s+)?(?:notes?|request|description|words))\b/i;

/**
 * A sentence the checks refused, as a run's report may keep it, so a check that refuses good ones can be found from the stored runs. Null for one that
 * quotes anything, speaks of what the player wrote, or repeats it (three words running, or all of a shorter text): a run's own words are never
 * saved. Pure.
 */
export function reportable(sentence: string, written: readonly (string | null | undefined)[]): string | null {
  if (PLAYERS_WORDS.test(sentence)) return null;
  const wordsOf = (text: string) => text.toLowerCase().replace(/[\u2018\u2019]/g, "'").match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
  const said = ` ${wordsOf(sentence).join(" ")} `;
  for (const text of written) {
    const theirs = wordsOf(text ?? "");
    for (let i = 0; i < theirs.length && (i === 0 || i + 3 <= theirs.length); i += 1) if (said.includes(` ${theirs.slice(i, i + 3).join(" ")} `)) return null;
  }
  return sentence.slice(0, 200);
}

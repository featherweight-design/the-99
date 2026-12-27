import { sentencesOf } from "./short-reason";

/** What is left must still say something: "It is cheap." alone is no reason. */
export const MENDED_MIN = 40;

/** A sentence that leans on the one before it, so it goes with it. */
const LEANS = /^(?:so|that|those|these|then|and|but|which|otherwise|instead|also|both|he|she|they|second|third|however|still|plus|with(?:out)? (?:it|one|them)|this (?:means|makes|lets|gives|turns))\b/i;

/** A sentence that warns the player. Without it the reason would read as praise alone, so the reason is not mended. */
const WARNS = /\b(?:catch|but|costs? you|at the cost|drawback|downside|risk\w*|leaves? you|unless|however|though)\b/i;

/** `removed`: each sentence taken out for breaking a rule itself. */
export type Mended = { reason: string; removed: string[] };

/**
 * A reason without the sentences that break a wording rule, or null when too little is left, the rest still breaks one, or a warning would go. Pure.
 *
 * One bad sentence cost the whole card: from Nov 22 to Dec 27, 2026, 22 good suggestions were dropped for a count, a keyword or a claim
 * in their reason, and one run lost all four of its first cuts (Hugh's Kratos deck). The card was sound each time, so only the sentence goes.
 */
export function mendReason(reason: string, breaks: (text: string) => boolean): Mended | null {
  if (!breaks(reason)) return { reason, removed: [] };
  const kept: string[] = [];
  const removed: string[] = [];
  let gone = false;
  for (const sentence of sentencesOf(reason)) {
    const broken = breaks(sentence);
    gone = broken || (gone && LEANS.test(sentence));
    if (gone && WARNS.test(sentence)) return null;
    if (broken) removed.push(sentence);
    if (!gone) kept.push(sentence);
  }
  const rest = kept.join(" ");
  return rest.length < MENDED_MIN || breaks(rest) ? null : { reason: rest, removed };
}

/**
 * A sentence the checks refused, as a run's report may keep it, so a check that refuses good ones can be found from the stored runs. Null for one that
 * quotes anything or repeats four words running of what the player wrote: a run's own words are never saved. Pure.
 */
export function reportable(sentence: string, written: readonly (string | null | undefined)[]): string | null {
  if (/["\u201c\u201d]/.test(sentence)) return null;
  const wordsOf = (text: string) => text.toLowerCase().replace(/[\u2018\u2019]/g, "'").match(/[\w']+/g) ?? [];
  const said = wordsOf(sentence);
  const theirs = written.map((w) => ` ${wordsOf(w ?? "").join(" ")} `);
  for (let i = 0; i + 4 <= said.length; i += 1) if (theirs.some((t) => t.includes(` ${said.slice(i, i + 4).join(" ")} `))) return null;
  return sentence.slice(0, 200);
}

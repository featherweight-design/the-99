import { sentencesOf } from "./short-reason";

/** What is left must still say something: "It is cheap." alone is no reason. */
export const MENDED_MIN = 40;

/** A sentence that leans on the one before it, so it goes with it. */
const LEANS = /^(?:so|that|those|these|then|and|but|which|otherwise|instead|also|both|this (?:means|makes|lets|gives|turns))\b/i;

/**
 * A reason without the sentences that break a wording rule, or null when too little is left or the rest still breaks one. Pure.
 *
 * One bad sentence cost the whole card: from Nov 22 to Dec 27, 2026, 22 good suggestions were dropped for a count, a keyword or a claim
 * in their reason, and one run lost all four of its first cuts (Hugh's Kratos deck). The card was sound each time, so only the sentence goes.
 */
export function mendReason(reason: string, breaks: (text: string) => boolean): string | null {
  if (!breaks(reason)) return reason;
  const kept: string[] = [];
  let removed = false;
  for (const sentence of sentencesOf(reason)) {
    removed = breaks(sentence) || (removed && LEANS.test(sentence));
    if (!removed) kept.push(sentence);
  }
  const rest = kept.join(" ");
  return rest.length < MENDED_MIN || breaks(rest) ? null : rest;
}

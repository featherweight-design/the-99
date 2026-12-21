import { isCommanderCandidate } from "../recs/score";
import { backgroundPairs, canAddSecond } from "./partner";

type Half = { name: string; typeLine: string; oracleText: string | null; manaCost: string | null; layout: string | null };

/** Whether a card may sit second beside `lead`: a commander candidate, or a Background beside a commander that chooses one. */
export function secondLegal(lead: Half, second: Half): boolean {
  return backgroundPairs(lead, second) || isCommanderCandidate(second);
}

/**
 * The legality of the cards that lead a deck, the one rule every door checks (New deck, a commander's page, Help me choose, an
 * import, Change commander, a logged game): the first half a commander candidate, and a second half one that `canAddSecond` pairs.
 * A Background is only ever the second half beside a commander that chooses one: it never leads, so `isCommanderCandidate` still
 * gates the first half, and the second unless it is such a Background.
 */
export function pairLegal(a: Half, b: Half | undefined): boolean {
  if (!isCommanderCandidate(a)) return false;
  if (b === undefined) return true;
  return secondLegal(a, b) && canAddSecond(a, b);
}

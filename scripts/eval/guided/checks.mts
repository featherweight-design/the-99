/**
 * Per-deck checks for the guided-build eval (plan "Guided build v2", section "After the baseline review", 2026-12-20).
 * Hugh described what makes each of his reference decks work; each check turns one of those into a fact code can test on
 * the finished deck, so "kept Approach of the Second Sun" or "kept the aura package" is scored, not just read. Pure: the
 * facts come from `app.mts`. The results are written as pass/fail with a number, never with the collection's card names
 * (the repository is public); a check that names a card names a public catalog card the deck should hold, not one Hugh owns.
 */
import type { CardFact } from "./score.mjs";

export type DeckCheck =
  /** Land copies within a range (Yuriko's 27 is deliberate). */
  | { id: string; kind: "lands"; min?: number; max?: number }
  /** At least `min` nonland cards whose type line matches (a subtype package: Equipment, Aura, Eldrazi, Wolf). */
  | { id: string; kind: "type"; pattern: string; min: number }
  /** At least `min` nonland cards whose rules text matches (counterspells, a self-mill win, a team-wide finisher). */
  | { id: string; kind: "text"; pattern: string; min: number }
  /** Every one of these catalog cards is in the deck (an alternate win the run must not cut). */
  | { id: string; kind: "names"; names: readonly string[] }
  /** At least `min` (0 to 1) of the nonbasic cards have a printing in these sets (a set-bound deck such as Aang). */
  | { id: string; kind: "sets"; sets: readonly string[]; min: number };

export type CheckFact = CardFact & { typeLine: string; text: string; setCodes: readonly string[] };

export type CheckResult = { id: string; pass: boolean; value: number };

const body = (cards: readonly CheckFact[]) => cards.filter((c) => !c.isCommander);
const nonland = (cards: readonly CheckFact[]) => body(cards).filter((c) => !c.isLand);
const copies = (cards: readonly CheckFact[]) => cards.reduce((n, c) => n + c.quantity, 0);

export function runChecks(cards: readonly CheckFact[], checks: readonly DeckCheck[]): CheckResult[] {
  return checks.map((k): CheckResult => {
    switch (k.kind) {
      case "lands": {
        const n = copies(body(cards).filter((c) => c.isLand));
        return { id: k.id, value: n, pass: (k.min === undefined || n >= k.min) && (k.max === undefined || n <= k.max) };
      }
      case "type": {
        const re = new RegExp(k.pattern, "i");
        const n = copies(nonland(cards).filter((c) => re.test(c.typeLine)));
        return { id: k.id, value: n, pass: n >= k.min };
      }
      case "text": {
        const re = new RegExp(k.pattern, "i");
        const n = copies(nonland(cards).filter((c) => re.test(c.text)));
        return { id: k.id, value: n, pass: n >= k.min };
      }
      case "names": {
        const have = new Set(cards.map((c) => c.name));
        const n = k.names.filter((name) => have.has(name)).length;
        return { id: k.id, value: n, pass: n === k.names.length };
      }
      case "sets": {
        const xs = body(cards).filter((c) => !/\bBasic\b/.test(c.typeLine));
        const inSet = xs.filter((c) => c.setCodes.some((s) => k.sets.includes(s))).length;
        const share = xs.length === 0 ? 0 : inSet / xs.length;
        return { id: k.id, value: Math.round(share * 100) / 100, pass: share >= k.min };
      }
    }
  });
}

/** The set codes the checks ask about, so the app reads printings for those sets only. */
export const checkSets = (checks: readonly DeckCheck[]): string[] =>
  [...new Set(checks.flatMap((k) => (k.kind === "sets" ? k.sets : [])))];

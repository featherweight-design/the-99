import { permitsFor, violationsFor } from "../../bracket/rules";
import type { DraftPoolCard } from "./pool";

/**
 * Whether a built deck reaches the bracket the player picked (Hugh, 2026-12-22: "if I pick Bracket 4, I expect bracket 4"). The
 * bracket is a target as well as a ceiling, read by the analysis's own arithmetic (`violationsFor`), so the build and a later
 * analysis cannot disagree: Clash is reached by a deck Battlecruiser does not permit (a game changer), High-Power by one Clash does
 * not permit (more than three game changers, a fast mana card, two extra-turn cards, or a two-card combo). Exhibition and
 * Battlecruiser are reached by any deck within them; Unlimited is the player's statement, never a list's, so it is not chased.
 */

export type ReachCounts = { gameChangers: number; fastMana: number; extraTurns: number; combos: number };

/** What a deck holds that the bracket rules count. `cards` are the deck's (commanders included where they count). */
export function reachCounts(cards: readonly Pick<DraftPoolCard, "gameChanger" | "fastMana" | "extraTurn">[], combos: number): ReachCounts {
  return {
    gameChangers: cards.filter((c) => c.gameChanger).length,
    fastMana: cards.filter((c) => c.fastMana).length,
    extraTurns: cards.filter((c) => c.extraTurn === true).length,
    combos,
  };
}

export function reaches(target: 1 | 2 | 3 | 4 | 5, counts: ReachCounts): boolean {
  if (target <= 2 || target >= 5) return true;
  const v = violationsFor({ ...counts, massLandDenial: 0, loops: 0 });
  return target === 3 ? v.violatesB2 : v.violatesB3;
}

/** Reached and still inside the bracket: a route that reaches Clash by completing a combo has overshot it. */
export function lands(target: 3 | 4, counts: ReachCounts): boolean {
  const v = violationsFor({ ...counts, massLandDenial: 0, loops: 0 });
  return reaches(target, counts) && !(target === 3 ? v.violatesB3 : v.violatesB4);
}

/** Past High-Power on what the counts hold; mass land denial, which they leave out, is past it too. */
export const violatesHighPower = (counts: ReachCounts): boolean => violationsFor({ ...counts, massLandDenial: 0, loops: 0 }).violatesB4;

/** Why a deck that missed its bracket missed it: something the player set (only their cards, Buy some's per-card cap, the budget,
 *  their words), or nothing (code's miss, which the run logs). */
export type ReachHeldBy = "owned" | "cap" | "budget" | "words" | null;

export type ReachKind = "gameChangers" | "fastMana" | "extraTurns" | "combo";

export type ReachFacts = {
  target: 1 | 2 | 3 | 4 | 5; reached: boolean; heldBy: ReachHeldBy;
  /** For Ready (`ReadyReach`): the bracket the finished deck reads as, and what it holds that the rules count, by card name. */
  plays?: 2 | 3 | 4 | 5; /** On a build a strategy takes past High-Power. */ landDenial?: string[]; gameChangers?: string[]; extraTurns?: string[]; fastMana?: string[]; comboCards?: string[][];
};

/** The bracket a deck reads as by the analysis's arithmetic, held to the three a guided build can be shown as. */
export function playsAs(counts: ReachCounts): 2 | 3 | 4 {
  const lowest = permitsFor(violationsFor({ ...counts, massLandDenial: 0, loops: 0 }))[0];
  return lowest <= 2 ? 2 : lowest >= 4 ? 4 : 3;
}

/** A way into the bracket: the pool cards to add, best first. Combos come as their missing pieces. */
export type ReachRoute = { kind: ReachKind; add: string[] };

/**
 * The routes code can still take when the draft and the critic left the deck short, fewest cards first, then the best-ranked.
 * Only cards the deck does not hold and the pool offers; the run leaves out a route the budget cannot pay for. Fast mana is the last
 * resort: one card reaches High-Power, but it changes how every deck plays, so it is taken only when nothing on the plan reaches.
 * A route with a card past Budget's per-card cap (`overCap`) comes after every route without one: it is taken only when no
 * cheaper route reaches (Hugh, 2026-12-22).
 */
export function reachRoutes(input: {
  target: 3 | 4;
  counts: ReachCounts;
  /** Pool cards the deck does not hold, in pool rank. */
  spare: readonly DraftPoolCard[];
  /** Two-card combos the pool can build (oracle ids), whatever the deck holds now. */
  poolCombos: readonly (readonly string[])[];
  held: ReadonlySet<string>;
}): ReachRoute[] {
  const { target, counts } = input;
  // Cards within the cap first, so a route fills from them before reaching past it.
  const spare = [...input.spare.filter((c) => !c.overCap), ...input.spare.filter((c) => c.overCap)];
  const routes: ReachRoute[] = [];
  const gcNeed = (target === 3 ? 1 : 4) - counts.gameChangers;
  const gcs = spare.filter((c) => c.gameChanger && !c.fastMana).slice(0, gcNeed).map((c) => c.oracleId);
  if (gcNeed > 0 && gcs.length === gcNeed) routes.push({ kind: "gameChangers", add: gcs });
  if (target === 4) {
    const xtNeed = 2 - counts.extraTurns;
    const xts = spare.filter((c) => c.extraTurn === true).slice(0, xtNeed).map((c) => c.oracleId);
    if (xtNeed > 0 && xts.length === xtNeed) routes.push({ kind: "extraTurns", add: xts });
    const spareIds = new Set(spare.map((c) => c.oracleId));
    for (const combo of input.poolCombos) {
      const missing = combo.filter((id) => !input.held.has(id));
      if (missing.length > 0 && missing.every((id) => spareIds.has(id))) routes.push({ kind: "combo", add: missing });
    }
  }
  const rank = new Map(spare.map((c, i) => [c.oracleId, i]));
  const worst = (r: ReachRoute) => Math.max(...r.add.map((id) => rank.get(id) ?? Infinity));
  const over = new Set(spare.filter((c) => c.overCap).map((c) => c.oracleId));
  const pastCap = (r: ReachRoute) => Number(r.add.some((id) => over.has(id)));
  const ordered = routes.sort((a, b) => pastCap(a) - pastCap(b) || a.add.length - b.add.length || worst(a) - worst(b));
  if (target === 4) {
    const fast = spare.find((c) => c.fastMana);
    // Fast mana within the cap still comes before any route past it; past the cap, last of all.
    if (fast) {
      const route: ReachRoute = { kind: "fastMana", add: [fast.oracleId] };
      const at = fast.overCap ? ordered.length : ordered.findIndex((r) => pastCap(r) === 1);
      ordered.splice(at < 0 ? ordered.length : at, 0, route);
    }
  }
  return ordered;
}

import type { Drop } from "../validate";
import { MIN_COUNT } from "./count";

/**
 * What a Suggested changes v2 run costs, by the swaps the player can apply (Hugh's questions of 2026-12-25). Pure. Credits
 * are whole, and a run reserves `RUN_UNITS` at any count.
 *
 * A swap is one addition and one cut, so the shorter list counts:
 * - `MIN_COUNT` or more: all `RUN_UNITS`, however many were asked for. The player keeps every one.
 * - 1 to `MIN_COUNT` - 1: `FEW_UNITS`, and the rest comes back.
 * - None (no additions, or no cuts to go with them): refunded whole, as a failed cut call is. A player past the day's
 *   free misses (`misses.ts`) keeps only part of it back: `FEW_UNITS` is charged. A failed cut call is ours, never that.
 *
 * Why the run came back short never moves the price, but the run says it: `short` marks a gap the player's own limits do
 * not explain, so its head never blames a limit for one (`shortFacts`).
 */

/** The player's own limits (§6.1), plus the bracket choice beside the request (the handoff's Keep / Down). */
export const RESTRICTION_RULES: ReadonlySet<Drop["rule"]> = new Set<Drop["rule"]>(["overCap", "offSet", "notOwned", "bracketAim"]);

export type ListOutcome = {
  /** Valid lines kept on this list. */
  kept: number;
  /** What this list had to reach: N for additions, min(N, kept additions) for cuts (§5.1a). */
  target: number;
  /** Every drop on this list, across its first ask and its refill. */
  drops: readonly Pick<Drop, "rule">[];
  /** Any call on this list returned fewer lines than it asked for. Aggregate counts cannot tell this apart from
   *  restriction drops (7 kept with 8 over the cap, then a refill of 3 that returned 2), so the engine says it. */
  underProduced?: boolean;
  /** Owned-only, and every card of a complete owned pool (every owned list, `completeOwnedPool`) was kept or dropped
   *  (`V2List.poolExhausted`): the list is short by the player's limit, however few lines the model wrote. A model-caused
   *  drop on it is still the run's. */
  poolExhausted?: boolean;
};

/** The credits a v2 run costs, whatever its count. Reserved whole as `model_calls.units`; a refund returns all of it. */
export const RUN_UNITS = 2;
/** What it costs when it leaves fewer than `MIN_COUNT` swaps to apply. */
export const FEW_UNITS = 1;

export type Charge =
  /** `units` only when it settled for less than the run reserved. */
  | { outcome: "spent"; units?: typeof FEW_UNITS; short?: "run"; why?: undefined }
  /** Nothing to apply, past the day's free misses (`misses.ts`). */
  | { outcome: "spent"; units: typeof FEW_UNITS; short?: "run"; why: "ungrounded" | "noCuts" }
  | { outcome: "refunded"; why: "ungrounded" | "cutsFailed" | "noCuts"; short?: "run" };

/** Whether a short list's gap is the player's own limits alone: no other drop on it, and the limits' drops cover it. */
function limitsExplain(list: ListOutcome): boolean {
  const restriction = list.drops.filter((d) => RESTRICTION_RULES.has(d.rule)).length;
  if (list.drops.length > restriction) return false;
  return list.poolExhausted === true || (!list.underProduced && list.target - list.kept <= restriction);
}

export function chargeFor(run: { additions: ListOutcome; cuts: ListOutcome; cutsFailed?: boolean; budgetReached?: boolean; missCosts?: boolean }): Charge {
  const miss = run.missCosts ? { outcome: "spent" as const, units: FEW_UNITS as typeof FEW_UNITS } : { outcome: "refunded" as const };
  if (run.additions.kept === 0) return { ...miss, why: "ungrounded" };
  if (run.cutsFailed) return { outcome: "refunded", why: "cutsFailed" };
  const gaps = [run.additions, run.cuts].filter((list) => list.kept < list.target);
  // A run its own budget cut short (plan P2) did not get to finish: the gap is never put down to a limit.
  const short = gaps.length > 0 && (run.budgetReached || !gaps.every(limitsExplain)) ? { short: "run" as const } : {};
  const swaps = Math.min(run.additions.kept, run.cuts.kept);
  if (swaps === 0) return { ...miss, why: "noCuts", ...short };
  return { outcome: "spent", ...(swaps < MIN_COUNT ? { units: FEW_UNITS } : {}), ...short };
}

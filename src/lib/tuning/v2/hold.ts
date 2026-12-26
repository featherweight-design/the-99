import { freeCount, heldCredits, needsMoreCredits, runFunding, type Allowance } from "../../model/allowance-rule";
import { RUN_UNITS } from "./charge";

/**
 * Why no credits can start a Suggested changes run now, or null when one could (Hugh, 2026-12-25: the form is never drawn
 * for a player who cannot send it). The owner's share and the pause refuse whatever the credits, so neither is a hold.
 *
 *   more   only more credits can fund one
 *   split  2 or more are held, but no one source holds 2 (one source funds a whole run)
 *   wait   the daily allowance or the daily limit holds it back, so it starts again on its own
 */
export type RunHold = "more" | "split" | "wait";

export function runHold(a: Allowance): RunHold | null {
  if (a.ownerShare === true || a.paused === true) return null;
  const { source } = runFunding(a, RUN_UNITS);
  if (source !== "short" && source !== "spent") return null;
  if (!needsMoreCredits(a, RUN_UNITS)) return "wait";
  return freeCount(a) + heldCredits(a) >= RUN_UNITS ? "split" : "more";
}

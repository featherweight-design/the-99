import { freeCount, heldCredits, lotHolds, needsMoreCredits, runFunding, type Allowance } from "../../model/allowance-rule";
import { FEW_UNITS } from "./charge";

/**
 * Why no credits can start a Suggested changes run now, or null when one could (Hugh, 2026-12-25: the form is never drawn
 * for a player who cannot send it). The owner's share and the pause refuse whatever the credits, so neither is a hold.
 *
 *   more   only more credits can fund one
 *   split  enough are held, but no one source holds them all (one source funds a whole run)
 *   wait   the free allowance or the daily limit holds it back, so it starts again on its own
 */
export type RunHold = "more" | "split" | "wait";

/** `units`: what the run would reserve. The smallest run by default, which is what the tool itself needs. */
export function runHold(a: Allowance, units: number = FEW_UNITS): RunHold | null {
  if (a.ownerShare === true || a.paused === true) return null;
  const { source } = runFunding(a, units);
  if (source !== "short" && source !== "spent") return null;
  if (!lotHolds(a, units) && freeCount(a) + heldCredits(a) >= units) return "split";
  return needsMoreCredits(a, units) ? "more" : "wait";
}

/**
 * The hold a run's own start screen says before the press (the Guided row, the precon upgrade): one only more credits can
 * end, or, with weekly free credits, a wait of days. A daily wait and the daily limit stay the press's to refuse.
 */
export function startHold(a: Allowance, units: number): RunHold | null {
  return needsMoreCredits(a, units) || (a.weekly === true && !lotHolds(a, units)) ? runHold(a, units) : null;
}

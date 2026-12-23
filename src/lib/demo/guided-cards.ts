import type { GuidedState } from "../guided/store";

/** Every card the Guided build step can open: the ones its plan names, then each role's, once each. */
export function guidedCardIds(run: Pick<GuidedState, "plan" | "roles">): string[] {
  return [...new Set([...Object.values(run.plan?.cards ?? {}), ...(run.roles ?? []).flatMap((r) => r.cards)].map((c) => c.oracleId))];
}

import { readAllowance } from "../model/allowance";
import type { Allowance } from "../model/allowance-rule";
import { withPayments } from "../payments/flag";
import { guidedStrategies, type GuidedStrategy } from "./inputs";
import { guidedV2Enabled } from "./v2/flag";

/**
 * What the Guided sheet shows before any deck exists (SERVER-ONLY): the strategies the commander's themes back with cards the
 * reader can use, and the reader's credit standing for the run (`guided_build`'s own window, `payments` stamped from their switches).
 * The strategies come from `guidedStrategies`, the same function `beginGuided` re-derives them with on the free fill, so a strategy
 * offered here is one the start accepts.
 */
/** `v2`: the reader's Guided build drafts the deck (`GUIDED_V2_ENABLED`): the sheet asks for the commander read. */
export type GuidedOffer = { strategies: GuidedStrategy[]; allowance: Allowance & { payments: boolean }; v2?: boolean };

export async function loadGuidedOffer(userId: string, commanderIds: string[], env: NodeJS.ProcessEnv, now: Date = new Date()): Promise<GuidedOffer> {
  const [strategies, allowance] = await Promise.all([
    guidedStrategies(userId, commanderIds, []),
    readAllowance(userId, now, "guided_build").then((a) => withPayments(a, env)),
  ]);
  return { strategies, allowance, ...(guidedV2Enabled(env) ? { v2: true } : {}) };
}

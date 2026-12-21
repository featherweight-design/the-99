import { preconUpgradeEnabled } from "../../precons/upgrade/flag";

/**
 * `GUIDED_V2_ENABLED`: whether a reader's Guided build drafts the deck (guided build v2: the commander read, the model's draft,
 * the critic, code's mana base) instead of sharpening the free fill with swaps (v1). It needs `PRECON_UPGRADE_ENABLED`, which the
 * Guided build rides: off there, there is no Guided build to switch. Exactly `'true'` turns it on; every caller passes the
 * reader's resolved env (`requestFlags`). Hugh turns it on for his account first, then for everyone once the results hold.
 */
export function guidedV2Enabled(env: NodeJS.ProcessEnv): boolean {
  return preconUpgradeEnabled(env) && env.GUIDED_V2_ENABLED === "true";
}

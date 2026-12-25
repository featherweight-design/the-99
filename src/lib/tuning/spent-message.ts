import { db } from "../../db";
import { deckTuningCopy } from "../copy/deck-tuning";
import { freeRulesFor } from "../model/allowance";
import { WEEKLY_WINDOW_MS } from "../model/allowance-rule";
import { rewardCreditsEnabled } from "../rewards/flag";

/**
 * The refusal when a run's reservation finds no credit. By the player's own free rule, not the switch alone: the owner and
 * a group with its own allowance keep a daily credit while reward credits are on. Read only on that refusal.
 */
export async function spentMessage(userId: string, env: NodeJS.ProcessEnv): Promise<string> {
  const words = deckTuningCopy.allowance;
  if (!rewardCreditsEnabled(env)) return words.spent;
  return (await freeRulesFor(db, [userId])).get(userId)?.windowMs === WEEKLY_WINDOW_MS ? words.spentWeekly : words.spent;
}

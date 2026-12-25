"use server";

import { requireUserId } from "../lib/auth";
import { requestFlags } from "../lib/flags/request";
import { rewardCreditsEnabled } from "../lib/rewards/flag";
import { grantLaunchBonus, grantRewards } from "../lib/rewards/grant";
import { claimLanded, hideRewardsWrite } from "../lib/rewards/read";
import { landedOf, type Landed } from "../lib/rewards/rule";

/**
 * What the reader has earned and not been told (reward credits), for the shell's message (`RewardHost`): checks what is
 * owed first, so a credit whose check has not run yet lands here. Empty while their switch is off. Revalidates nothing:
 * the host refreshes the two pages that draw the list.
 */
export async function landedRewardsAction(): Promise<Landed & { bonus: boolean }> {
  const userId = await requireUserId();
  if (!rewardCreditsEnabled(await requestFlags(userId))) return { keys: [], credits: 0, earned: 0, bonus: false };
  await grantRewards(userId);
  // The launch bonus was announced by the launch note, so no message names it; the host redraws the balance.
  const bonus = await grantLaunchBonus(userId);
  const { keys, earned } = await claimLanded(userId);
  return { keys: landedOf(userId, keys), credits: keys.length, earned, bonus };
}

/** Hides Home's Earn free credits for good, on every device. It stays on /credits. */
export async function hideRewardsAction(): Promise<void> {
  const userId = await requireUserId();
  if (!rewardCreditsEnabled(await requestFlags(userId))) return;
  await hideRewardsWrite(userId);
}

"use server";

import { requireUserId } from "../lib/auth";
import { requestFlags } from "../lib/flags/request";
import { UPGRADE_UNITS } from "../lib/precons/upgrade/constants";
import { preconUpgradeEnabled } from "../lib/precons/upgrade/flag";
import { suggestedChangesV2Enabled } from "../lib/tuning/flag";

/**
 * The two claims `What uses credits?` needs to list the paid tools as this reader sees them (11.12): whether Suggested
 * changes can cost 2 credits, and what Upgrade this precon charges (null while it is off for them). Resolved per reader
 * through `requestFlags`, the same switches the landing reads app-wide.
 */
export async function getCreditUses(): Promise<{ suggestedTwo: boolean; upgradeUnits: number | null }> {
  const flags = await requestFlags(await requireUserId());
  return { suggestedTwo: suggestedChangesV2Enabled(flags), upgradeUnits: preconUpgradeEnabled(flags) ? UPGRADE_UNITS : null };
}

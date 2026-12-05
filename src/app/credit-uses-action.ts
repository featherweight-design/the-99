"use server";

import { requireUserId } from "../lib/auth";
import { getCollectionStats } from "../lib/home/summary";
import { listDecksWithStats } from "../lib/decks/read";
import { requestFlags } from "../lib/flags/request";
import { creditLineKind } from "../lib/model/credit-line";
import { readAllowance } from "../lib/model/allowance";
import { paymentsEnabled } from "../lib/payments/flag";
import { lotFacts } from "../lib/payments/welcome-sheet";
import { readFreeAllowance, readWelcomeState, welcomeSheetFor } from "../lib/payments/welcome-read";
import { UPGRADE_UNITS } from "../lib/precons/upgrade/constants";
import { preconUpgradeEnabled } from "../lib/precons/upgrade/flag";
import { suggestedChangesV2Enabled } from "../lib/tuning/flag";
import type { CreditUses } from "../components/credits/credit-uses-context";

/**
 * What the one credits modal needs to draw itself for this reader (D9, E1), read on the press that opens it: the two
 * switch claims (whether Suggested changes can cost 2 credits, what Upgrade this precon charges, null while it is off for
 * them), the welcome lot, the standing line's figures, whether buying is on, and the Try it rows.
 *
 * Resolved per reader through `requestFlags`. "Out of credits" is the credit line's own rule (`creditLineKind`, which
 * asks `allowance-rule.ts`), never a comparison here. The deck list is read only for a reader with cards (the rows' Try it
 * is `locked` without them) and only now, on a press, so no page pays for it.
 */
export async function getCreditUses(): Promise<CreditUses> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  const now = new Date();
  const [state, free, allowance, stats] = await Promise.all([
    readWelcomeState(userId, env, now),
    readFreeAllowance(userId),
    readAllowance(userId, now),
    getCollectionStats(userId),
  ]);
  const decks = stats.uniqueCards > 0 ? await listDecksWithStats(userId, "name") : [];
  const spent = creditLineKind(allowance) === "spent";
  return {
    suggestedTwo: suggestedChangesV2Enabled(env),
    upgradeUnits: preconUpgradeEnabled(env) ? UPGRADE_UNITS : null,
    lot: lotFacts(state, now, free),
    standing: spent ? { total: allowance.limit, nextAtMs: (allowance.reopensAt ?? allowance.nextAt)?.getTime() ?? null } : null,
    payments: paymentsEnabled(env),
    sheet: welcomeSheetFor(env, { cards: stats.uniqueCards, decks }),
  };
}

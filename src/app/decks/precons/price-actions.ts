"use server";

// Sets, moves, and removes a price alert on a sealed precon (`design_handoff_the99_precon_prices`). The reader comes from
// the session. The prices and the alerts are read per request beside the cached precon pages, so nothing is retired here;
// the caller refreshes its own route on success.
import { requireUserId } from "../../../lib/auth";
import { requestFlags } from "../../../lib/flags/request";
import { parseAlertInput, removePreconAlert, savePreconAlert } from "../../../lib/precons/price-alerts";
import { preconPricesEnabled } from "../../../lib/precons/price-flag";
import type { SaveAlertResult } from "../../../lib/precons/price-view";
import { readerStore } from "../../../lib/stores/preference";

/** `cents` null removes the alert, which works with the switch off too. */
export async function savePreconAlertAction(raw: unknown): Promise<SaveAlertResult> {
  const userId = await requireUserId();
  const input = parseAlertInput(raw);
  if (!input) return { ok: false, reason: "invalid" };
  if (input.cents === null) {
    await removePreconAlert(userId, input.key, input.edition);
    return { ok: true };
  }
  if (!preconPricesEnabled(await requestFlags(userId))) return { ok: false, reason: "off" };
  return savePreconAlert(userId, await readerStore(userId), { ...input, cents: input.cents });
}

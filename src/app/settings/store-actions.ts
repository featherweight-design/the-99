"use server";

import { revalidatePath } from "next/cache";
import { requireUserId } from "../../lib/auth";
import { parseStore, setPreferredStore } from "../../lib/stores/preference";

export type SavePreferredStoreResult = { ok: true; changed: boolean } | { ok: false; reason: "invalid" };

/**
 * Settings' Store choice, the first-run row and Change store (store preference, design #3200): saves the store the
 * reader's prices come from. Refused for anything but a store the app quotes. (Its switch, `STORE_PREFERENCE_ENABLED`,
 * was retired 2026-12-21: always on.)
 *
 * It writes `user_prefs.preferred_store` alone. The wishlist's price-drop baselines follow on the next price run
 * (PR 3b), which re-baselines each line whose `price_store` is not the reader's store, so a switch never fires a drop
 * (READINESS, plan conflicts (b)). Revalidates `/settings` only on a change, as the feed choice does.
 */
export async function savePreferredStore(store: unknown): Promise<SavePreferredStoreResult> {
  const userId = await requireUserId();
  const chosen = parseStore(store);
  if (!chosen) return { ok: false, reason: "invalid" };
  const changed = await setPreferredStore(userId, chosen);
  if (changed) revalidatePath("/settings");
  return { ok: true, changed };
}

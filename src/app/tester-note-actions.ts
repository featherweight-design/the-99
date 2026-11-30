"use server";

import { requireUserId } from "../lib/auth";
import { spendTesterNote } from "../lib/discovery/tester-note";

/**
 * Spends the card-shop tester note as it opens (the tour's shape): `{ claimed: false }` means another tab or an earlier
 * visit already took it, so it stays closed and a reload never shows it twice. Revalidates nothing: the write's stamp
 * move already retires Home's and `/decks`' cached payloads.
 */
export async function spendTesterNoteAction(): Promise<{ claimed: boolean }> {
  const userId = await requireUserId();
  return { claimed: await spendTesterNote(userId) };
}

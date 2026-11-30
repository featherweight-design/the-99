"use server";

import { requireUserId } from "../lib/auth";
import { spendTesterNote, testerNoteDue } from "../lib/discovery/tester-note";

/**
 * Spends the card-shop tester note as it opens (the tour's shape): `{ claimed: false }` means another tab or an earlier
 * visit already took it, so it stays closed and a reload never shows it twice. Revalidates nothing: the write's stamp
 * move already retires Home's and `/decks`' cached payloads. Only a reader the note is due for can spend it: a call
 * from anyone else claims nothing and writes nothing, so a stray call cannot suppress a later note.
 */
export async function spendTesterNoteAction(): Promise<{ claimed: boolean }> {
  const userId = await requireUserId();
  if (!(await testerNoteDue(userId))) return { claimed: false };
  return { claimed: await spendTesterNote(userId) };
}

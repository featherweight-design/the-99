"use server";

import { requireUserId } from "../lib/auth";
import { readLaunchNote, spendLaunchNote } from "../lib/rewards/launch-note";

/** Spends the launch note as it opens (`spendTesterNoteAction`'s shape): `{ claimed: false }` when another tab took it, or it is not due. */
export async function spendLaunchNoteAction(): Promise<{ claimed: boolean }> {
  const userId = await requireUserId();
  if (!(await readLaunchNote(userId))) return { claimed: false };
  return { claimed: await spendLaunchNote(userId) };
}

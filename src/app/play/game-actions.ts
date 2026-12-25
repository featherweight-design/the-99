"use server";

// A finished tracker game with no friends table (game start, 4.6 PR 1): saved to the player's own record so Game to log
// can list it. The reader comes from the session; the library checks the input.

import { requireUserId } from "../../lib/auth";
import { checkRewardsLater } from "../../lib/rewards/later";
import { hideTrackerGame, saveTrackerGame, undoTrackerGame, unhideTrackerGame, type TrackerGameInput } from "../../lib/tracker/games-store";

export async function saveTrackerGameAction(input: TrackerGameInput): Promise<{ ok: boolean }> {
  const userId = await requireUserId();
  const ok = (await saveTrackerGame(userId, input)) === "saved";
  if (ok) checkRewardsLater(userId);
  return { ok };
}

/** Takes the record back when Undo reopens the game; a game a log already drew stays. */
export async function undoTrackerGameAction(startedMs: unknown): Promise<{ result: "undone" | "logged" }> {
  const userId = await requireUserId();
  return { result: await undoTrackerGame(userId, startedMs) };
}

/** The Home card's ✕ for a tracker game, and its Undo. Nothing is revalidated: Home reads the card per request. */
export async function hideTrackerGameAction(startedMs: unknown): Promise<boolean> {
  return hideTrackerGame(await requireUserId(), startedMs);
}

export async function unhideTrackerGameAction(startedMs: unknown): Promise<boolean> {
  return unhideTrackerGame(await requireUserId(), startedMs);
}

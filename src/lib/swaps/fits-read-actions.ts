"use server";

import { requireUserId } from "../auth";
import { readerStoreForAction } from "../stores/action-store";
import { requestFlags } from "../flags/request";
import { isUuid } from "../uuid";
import { pollFitsCut, pressFitsCut, type FitsCutAnswer } from "./fits-cut-run";
import { pressFitsRead, readFitsRead, type FitsReadPanel, type FitsReadPress } from "./fits-read-run";

/**
 * Find a deck read's server actions. Each is a PUBLIC ENDPOINT, so every gate is re-applied here:
 * the session and the shape of the card id. Its switch's parent, swap tools, is retired (always on), so only the
 * model-call kill switch stops it (`reserveModelCall`). Nothing is revalidated: the read changes no page but the picker's own view,
 * which draws the panel these return.
 */

export async function readFitsReadAction(oracleId: string): Promise<FitsReadPanel | null> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!isUuid(oracleId)) return null;
  return readFitsRead(userId, oracleId, undefined, env, readerStoreForAction(userId));
}

export async function pressFitsReadAction(oracleId: string): Promise<FitsReadPress> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!isUuid(oracleId)) return { ok: false, reason: "notFound" };
  return pressFitsRead(userId, oracleId, undefined, env, readerStoreForAction(userId));
}

/** The read's one included cut, for the deck the player picked. Costs no credit: the read's paid for it. */
export async function findFitsCutAction(readId: string, deckId: string): Promise<FitsCutAnswer | "refused"> {
  const userId = await requireUserId();
  const env = await requestFlags(userId);
  if (!isUuid(readId) || !isUuid(deckId)) return "refused";
  return pressFitsCut(userId, readId, deckId, env, readerStoreForAction(userId));
}

/** Where that cut stands, asked while the view waits on it. */
export async function readFitsCutAction(readId: string): Promise<FitsCutAnswer | null> {
  const userId = await requireUserId();
  if (!isUuid(readId)) return null;
  return pollFitsCut(userId, readId, readerStoreForAction(userId));
}

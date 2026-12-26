"use server";

import { requireUserId } from "../../lib/auth";
import { readDeckStrategies, type DeckStrategies } from "../../lib/commander-strategies/deck";
import { strategyIdeasEnabled } from "../../lib/commander-strategies/flag";
import { requestFlags } from "../../lib/flags/request";
import { readAllowance } from "../../lib/model/allowance";
import { withPayments } from "../../lib/payments/flag";
import { captureServerError } from "../../lib/sentry/capture";
import { HUB_TOOLS } from "../../lib/tuning/flag";
import { readHubTiles } from "../../lib/tuning/hub-read";
import type { HubTiles } from "../../lib/tuning/hub-tiles";
import { parseHistoryId, type HistoryPage, type HistoryTool, type PastRun } from "../../lib/tuning/history";
import { readHistory, readPastRun } from "../../lib/tuning/history-read";
import { reapReaderRuns } from "../../lib/tuning/reap-runs";
import { isUuid } from "../../lib/uuid";

/**
 * The Tuning hub landing's one read (the tile status lines). A PUBLIC ENDPOINT: null when the id is
 * not a uuid, and the read itself names the reader, so another player's deck id returns no runs
 * rather than theirs.
 */
export async function readTuningHub(deckId: string): Promise<HubTiles | null> {
  const userId = await requireUserId();
  if (!isUuid(deckId)) return null;
  // Abandoned runs are failed and refunded first, so a tile never says a credit came back early.
  // One instant for both, so a run cannot cross the cutoff between the reap and the read.
  const now = new Date();
  await reapReaderRuns(deckId, userId, now);
  const [tiles, allowance] = await Promise.all([
    readHubTiles(deckId, userId, HUB_TOOLS, now),
    // The credits only hold a tile, so a failed read costs the reader nothing: the tool opens and reads its own.
    Promise.all([readAllowance(userId, now, "tuning"), requestFlags(userId)]).then(([a, env]) => withPayments(a, env)).catch((error) => {
      captureServerError("tuning.hub.allowance", error);
      return undefined;
    }),
  ]);
  return tiles && allowance ? { ...tiles, allowance } : tiles;
}

/** Refine strategy's one read. A PUBLIC ENDPOINT: null when the id is not a uuid or the reader's deck, and with the switch off. */
export async function readRefineStrategy(deckId: string): Promise<DeckStrategies | null> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || !strategyIdeasEnabled(await requestFlags(userId))) return null;
  return readDeckStrategies(userId, deckId);
}

const HISTORY_TOOLS: ReadonlySet<string> = new Set<HistoryTool>(["suggested", "mana", "cuts"]);

/**
 * One page of the deck's History, newest first. A PUBLIC ENDPOINT like the landing's read: null
 * when an argument is not one this panel sends, and filtered by the reader, so another player's
 * deck reads empty. A cursor the reader forged reads from the top.
 */
export async function readTuningHistory(deckId: string, tool?: HistoryTool | null, cursor?: string | null): Promise<HistoryPage | null> {
  const userId = await requireUserId();
  if (!isUuid(deckId)) return null;
  if (tool != null && !HISTORY_TOOLS.has(tool)) return null;
  // As the landing's read: a row saying `credit back` describes a credit already returned.
  const now = new Date();
  await reapReaderRuns(deckId, userId, now);
  return readHistory(deckId, userId, { tool: tool ?? undefined, cursor: typeof cursor === "string" ? cursor : null, drawn: HUB_TOOLS }, now);
}

/** One past run, read-only. Null on refusal, or when the id names nothing this reader holds here. */
export async function readTuningPastRun(deckId: string, id: string): Promise<PastRun | null> {
  const userId = await requireUserId();
  if (!isUuid(deckId) || typeof id !== "string") return null;
  const ref = parseHistoryId(id);
  if (!ref || !isUuid(ref.uuid)) return null;
  const now = new Date();
  await reapReaderRuns(deckId, userId, now);
  // Every tool History lists is drawn (the Tuning tab and its tools are always on), so any run it holds is reachable.
  return readPastRun(deckId, userId, ref, now);
}

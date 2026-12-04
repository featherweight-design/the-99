"use server";

import { requireUserId } from "../../lib/auth";
import { loadTradeHistory } from "../../lib/social/trade-reads";
import type { TradeListRow } from "../../lib/social/trade-reads";
import { loadRequestHistory, validCursor, type HistoryCursor, type HistoryDirection, type HistoryPage } from "../../lib/social/request-history";

/**
 * "Show older requests" (#2984): the next page of the reader's own history after `cursor`. A read, so nothing revalidates.
 * The direction and the cursor are checked here (client values): a malformed cursor is refused with an empty page, never read as the first page.
 */
export async function loadMoreHistoryAction(direction: unknown, cursor: unknown): Promise<HistoryPage> {
  const userId = await requireUserId();
  const dir: HistoryDirection = direction === "received" ? "received" : "asked";
  const c = cursor && typeof cursor === "object" ? (cursor as Partial<HistoryCursor>) : null;
  const clean = c && typeof c.createdAt === "string" && typeof c.id === "string" ? { createdAt: c.createdAt, id: c.id } : null;
  if (clean === null || !validCursor(clean)) return { entries: [], next: null };
  return loadRequestHistory(userId, dir, clean);
}

/** "Show older trades": the next page of the reader's Trades history after `cursor`. A read; a cursor of the wrong shape is refused with an empty page (an impossible date throws, and the tab says it could not load). */
export async function loadMoreTradesAction(cursor: unknown): Promise<{ rows: TradeListRow[]; next: HistoryCursor | null }> {
  const userId = await requireUserId();
  const c = cursor && typeof cursor === "object" ? (cursor as Partial<HistoryCursor>) : null;
  const clean = c && typeof c.createdAt === "string" && typeof c.id === "string" ? { createdAt: c.createdAt, id: c.id } : null;
  if (clean === null || !validCursor(clean)) return { rows: [], next: null };
  return loadTradeHistory(userId, clean);
}

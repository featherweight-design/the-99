"use server";

import { requireUserId } from "../lib/auth";
import { type CatchUpStop, type PageTourKey, isPageTourKey, spendPageTour } from "../lib/discovery/page-tours";

/**
 * Spends a page tour, or a catch-up stop playing alone (walkthroughs plan, decision 18). A first run calls it before
 * the tour opens, and `{ claimed: false }` (another tab, or an earlier visit, already took it) keeps the tour closed.
 * A retake (`?tour=1`) opens whatever this returns, as Home's does, and calls it only so the catch-up stops it showed
 * are stamped, in the same statement as the tour. A call that fails outright still opens the tour. Revalidates
 * nothing: the write's stamp move already retires Home's and `/decks`' cached payloads.
 */
export async function spendPageTourAction(
  tour: PageTourKey,
  stopsShown: readonly CatchUpStop[] = [],
): Promise<{ claimed: boolean }> {
  const userId = await requireUserId();
  if (!isPageTourKey(tour) || !Array.isArray(stopsShown)) throw new Error("spendPageTourAction: bad input");
  return { claimed: await spendPageTour(userId, tour, stopsShown) };
}

"use server";

import { requireUserId } from "../lib/auth";
import { type CatchUpStop, type PageTourKey, isPageTourKey, spendPageTour } from "../lib/discovery/page-tours";

/**
 * Claims a page tour, or a catch-up stop playing alone (walkthroughs plan, decision 18): the run calls it before it
 * opens, and `{ claimed: false }` (another tab, or an earlier visit, already took it) keeps it closed. A tour's spend
 * also stamps the catch-up stops it showed, in the same statement, so a retake that plays one stamps it too. A call that fails outright still
 * opens the tour on the client, as Home's does. Revalidates nothing: the write's stamp move already retires Home's and
 * `/decks`' cached payloads.
 */
export async function spendPageTourAction(
  tour: PageTourKey,
  stopsShown: readonly CatchUpStop[] = [],
): Promise<{ claimed: boolean }> {
  const userId = await requireUserId();
  if (!isPageTourKey(tour) || !Array.isArray(stopsShown)) throw new Error("spendPageTourAction: bad input");
  return { claimed: await spendPageTour(userId, tour, stopsShown) };
}

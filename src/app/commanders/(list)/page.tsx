import { requireUserId } from "../../../lib/auth";
import { getCollectionStats, listRecentDecks } from "../../../lib/home/summary";
import { cacheForUser } from "../../../lib/cache/user-lists";
import { commanderRankingsKey, loadCommanderRankings } from "../../../lib/commanders/rankings";
import { loadHiddenIds } from "../../../lib/commanders/hidden";
import { readCommandersAvail } from "../../../lib/commanders/avail-pref";
import { requestFlags } from "../../../lib/flags/request";
import { redirect } from "next/navigation";
import { NoCardsEmpty } from "../../../components/commanders/no-cards-empty";
import { commandersCopy } from "../../../lib/copy/commanders";
import { CommandersView } from "../../../components/commanders/commanders-view";
import { PageHeader } from "../../../components/commanders/page-header";
import { scopeRedirectTarget } from "../scope-redirect";
import { searchParamsToQuery } from "../../../lib/commanders/search-params";
import { retryRecs } from "../actions";
import { lanePrintedInFor, loadCommanderPrintings } from "../../../lib/sets/lane-printed-in";
import { laneThemesFor } from "../../../lib/themes/lane-themes";
import { laneOracleIds } from "../../../lib/commanders/printed-in-lane";
import { loadLaneDates } from "../../../lib/commanders/added-lane";
import { perfRead, perfRoute } from "../../../lib/perf/timing";
import { RetryGhost } from "../../../components/commanders/retry-submit";
import { GhostButton, PrimaryButton } from "../../../components/ui/button";

export default async function CommandersPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const perf = perfRoute("/commanders");
  const userId = await requireUserId();
  const sp = await searchParams;
  // Before any read: the `?scope=` toggle became two routes, and a bookmark that
  // still names the other lane must land there rather than be answered here with
  // the wrong list.
  // It cannot loop: a target is only returned while `scope` is present, and the
  // target never carries it — one redirect and the parameter is gone for good. Temporary, never a 308.
  const target = scopeRedirectTarget(searchParamsToQuery(sp), true);
  if (target) redirect(target);
  const stats = await perf.timed("stats", () => getCollectionStats(userId));

  if (stats.uniqueCards === 0) {
    // No cards: nothing can be ranked without a collection to rank it against.
    return <NoCardsEmpty copy={commandersCopy.noCards} />;
  }

  // Fetch recommendations, recent decks and the saved mode in parallel.
  // decks is used only for the firstRun flag (no confirmed deck yet). The saved mode is read
  // fresh, never from the cached rankings: it moves on a flip, and the rankings do not.
  // Started now so it runs beside the rankings; a failure is handled where it is read.
  const printings = loadCommanderPrintings();
  printings.catch(() => {});
  // The reader's resolved switches, handed to the rankings' load. The key's role basis is always
  // labels (LABEL_ROLE_COUNTS retired, Hugh 2026-10-31).
  const env = await requestFlags(userId);
  const [rankings, decks, savedAvail] = await Promise.all([
    // A ranking counted by the classifier only because the label read failed is served and never
    // filed under the labels key (admin PR 6d-2).
    //
    // The hidden ids are read BEFORE the cached call and key it, and the loader drops exactly those:
    // a build that read the set before a hide or an unhide is filed under the old set's key, which no
    // later request asks for (`hiddenSetKey`, hide follow-up D1).
    perf.timed("rankings", async () => {
      const hiddenIds = await perfRead("commanders.hidden", () => loadHiddenIds(userId));
      return cacheForUser(userId, commanderRankingsKey(hiddenIds), () => loadCommanderRankings(userId, env, hiddenIds), {
        store: (r) => !r.labelFallback,
      });
    }),
    perfRead("commanders.recentDeck", () => listRecentDecks(userId, 1)),
    perfRead("commanders.availPref", () => readCommandersAvail(userId)),
  ]);

  const { items, degraded, uniqueCardsRead, candidateCount, hiddenCount, freeRanking, availOk } = rankings;
  // `Printed in ▾`'s index, aligned to these rows. The free ranking re-orders the same
  // commanders, so one index covers both lists.
  // `Themes ▾`'s index, over the same rows and in the same order, so it is aligned by construction.
  const [printedIn, themes, dates] = await Promise.all([
    perf.timed("printedIn", () => lanePrintedInFor(items, printings)),
    perf.timed("themes", () => laneThemesFor(laneOracleIds(items))),
    // `Date added` orders and draws from the holdings' dates, read here per request: the rankings are cached
    // across every order.
    perf.timed("dates", () => loadLaneDates(userId, laneOracleIds(items)).catch(() => undefined)),
  ]);

  // No commander candidates in the collection. A list the player emptied by hiding is not this: it
  // has candidates, all of them hidden, and the view draws "Everything here is hidden" under its rack.
  if (candidateCount === 0 && hiddenCount === 0) {
    return (
      <section>
        {/* Page header (mobile + desktop) */}
        <PageHeader lane="owned" />

        {/* Empty-no-candidates state (§Empty State — No Candidates) */}
        {/* Container: padding 24px 30px mobile / 60px 40px desktop; min-height 520px desktop */}
        <div
          className="flex flex-col items-center justify-center text-center p-[24px_30px] sm:p-[60px_40px] sm:min-h-[520px]"
        >
          {/* XCIX seal badge: 96px mobile / 110px desktop, circle br-radius=999px, accent */}
          <div
            className="sm:hidden flex items-center justify-center"
            style={{
              width: 96,
              height: 96,
              borderRadius: 999,
              border: "2px solid var(--accent)",
              color: "var(--accent-text)",
              fontFamily: "var(--font-display), 'Cinzel', serif",
              fontWeight: 700,
              fontSize: 26,
              letterSpacing: "0.04em",
              boxShadow: "0 0 0 8px color-mix(in oklab, var(--accent) 5%, transparent)",
            }}
          >
            {commandersCopy.numeral}
          </div>
          <div
            className="hidden sm:flex items-center justify-center"
            style={{
              width: 110,
              height: 110,
              borderRadius: 999,
              border: "2px solid var(--accent)",
              color: "var(--accent-text)",
              fontFamily: "var(--font-display), 'Cinzel', serif",
              fontWeight: 700,
              fontSize: 30,
              letterSpacing: "0.04em",
              boxShadow: "0 0 0 10px color-mix(in oklab, var(--accent) 5%, transparent)",
            }}
          >
            {commandersCopy.numeral}
          </div>

          {/* Heading: Cinzel 700, 22px mobile / 30px desktop, --fg */}
          <h1
            className="font-display font-bold text-[22px] sm:text-[30px] leading-[1.2]"
            style={{
              color: "var(--fg)",
              margin: "26px 0 0",
            }}
          >
            {commandersCopy.emptyRanks.title}
          </h1>

          {/* Body paragraph: 13.5px mobile / 15px desktop */}
          <p
            className="text-[13.5px] sm:text-[15px] leading-[1.6] sm:leading-[1.65]"
            style={{
              color: "var(--fg-body)",
              margin: "10px 0 0",
              maxWidth: 480,
            }}
          >
            <span className="sm:hidden">
              {commandersCopy.emptyRanks.bodyMobile(uniqueCardsRead.toLocaleString())}
            </span>
            <span className="hidden sm:inline">
              {commandersCopy.emptyRanks.bodyDesktop(uniqueCardsRead.toLocaleString())}
            </span>
          </p>

          {/* Button row: column on mobile (gap 10px, mt 24px, full-width), row on desktop (gap 12px, mt 26px) */}
          <div
            className="flex flex-col sm:flex-row mt-[24px] sm:mt-[26px] w-full sm:w-auto gap-[10px] sm:gap-[12px]"
          >
            {/* "Add more cards" button — primary: accent on base canvas */}
            {/* Mobile: full-width, padding 12px 0; Desktop: padding 12px 22px per table */}
            {/* The upload flow, not the collection table: this button and the ghost
                one beside it both pointed at /collection, so the pair offered one
                destination under two labels. */}
            <PrimaryButton
              href="/collection/replace"
              className="text-[14px] text-center block p-[12px_0] sm:p-[12px_22px]"
            >
              {commandersCopy.emptyRanks.addCards}
            </PrimaryButton>

            {/* "View collection" button — secondary */}
            <GhostButton
              href="/collection"
              className="text-[14px] text-center block p-[12px_0] sm:p-[12px_22px]"
            >
              {commandersCopy.emptyRanks.viewCollection}
            </GhostButton>

            {/* Retry — visible when EDHREC was degraded */}
            {degraded && (
              <form action={retryRecs} className="w-full sm:w-auto">
                <RetryGhost className="text-[14px] w-full p-[12px_0] sm:p-[12px_22px]">
                  {commandersCopy.emptyRanks.retry}
                </RetryGhost>
              </form>
            )}
          </div>
        </div>
      </section>
    );
  }

  // Has candidates: render the full recommendations view.
  // firstRun = user has no confirmed decks yet (mirrors home dashboard's
  // guided-flow condition: decks.length === 0 after collection upload).
  const firstRun = decks.length === 0;


  // The mode is NOT stated here. `?avail=free` is a request, not a promise, and
  // the view is the one place that can answer it: it reads the same `?a=`
  // through `lane-params` (short key, legacy `avail` and lane rule alike) and
  // refuses it when `availOk` or the ranking says there is nothing to switch to
  // — the same two inputs this page would have used. Sending the mode as well
  // gave the disagreement somewhere to live: the flip mirrors itself into the
  // URL without a re-render, so a cached tree's prop and the live URL drift
  // apart, and whichever won was wrong half the time.
  //
  // What IS sent is the reader's saved mode, the one the page opens in when the URL names none
  // (Hugh, 2026-09-27). It is the default the URL is read and written against, never a statement
  // of the mode on screen: `a=` wins over it in either direction. `All my cards` is still the
  // default for an account that has never chosen, so `Free cards only` only badges the `Filters`
  // trigger for a reader who picked it.

  return (
    <section className="flex flex-col min-h-screen">
      {/* The header renders inside the view: its subtitle names the mode, and the
          mode is now the client's to change. */}
      <CommandersView
        results={items}
        degraded={degraded}
        uniqueCardsRead={uniqueCardsRead}
        candidateCount={candidateCount}
        hiddenCount={hiddenCount}
        firstRun={firstRun}
        freeRanking={freeRanking}
        availOk={availOk}
        printedIn={printedIn}
        themes={themes}
        dates={dates}
        savedAvail={savedAvail}
      />
    </section>
  );
}

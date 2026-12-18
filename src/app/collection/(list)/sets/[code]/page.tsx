// /collection/sets/[code] — the grid.
//
// EVERY set gets this page — the same grid, filters, sort, cost to complete and completion
// bar, whatever its type (Hugh, 2026-10-05: Sets is where a set is viewed, never a redirect
// to Collection). A set with no base run completes against every printing of it
// (`sectionsOf`). The one failure page is an unknown code, a wrong link: not a 404 route —
// the breadcrumb survives, so the reader is visibly still inside Collection — and no search
// field, because the index is one tap away and already has one.

import Link from "next/link";
import { requireUserId } from "../../../../../lib/auth";
import { requestFlags } from "../../../../../lib/flags/request";
import { readerStoreForPage } from "../../../../../lib/stores/preference";
import { storePreferenceEnabled } from "../../../../../lib/stores/flag";
import { StoreProvider } from "../../../../../components/stores/store-provider";
import { cacheForUser } from "../../../../../lib/cache/user-lists";
import { loadSetGrid } from "../../../../../lib/sets/read";
import { loadSetDeckFits } from "../../../../../lib/sets/deck-fits";
import { db } from "../../../../../db";
import { loadReleaseColourFits } from "../../../../../lib/releases/fits";
import { colourFitsRelease, withColourFits } from "../../../../../lib/releases/set-page";
import { fingerprintOf, placeCells } from "../../../../../lib/sets/completion";
import { parseAsOf, provenanceForm } from "../../../../../lib/decks/price";
import { setPageCopy } from "../../../../../lib/copy/set-collections";
import { SetGridClient } from "../../../../../components/sets/set-grid-client";
import { EmptyState, EmptyStateBody, EmptyStateTitle } from "../../../../../components/ui/empty-state";
import { ACTION_SIZE, PrimaryButton } from "../../../../../components/ui/button";
import { PendingReporter } from "../../../../../components/shell/pending-reporter";
import { captureServerError } from "../../../../../lib/sentry/capture";

function Shell({ code, children }: { code: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-[1180px] px-[16px] pb-[40px] md:px-[34px]">
      <p className="pt-[16px] font-mono text-[11px]" style={{ color: "var(--fg-faint)" }}>
        <Link href="/collection/sets">{setPageCopy.breadcrumb(code)}<PendingReporter href="/collection/sets" /></Link>
      </p>
      {children}
    </main>
  );
}

export default async function SetGridPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const userId = await requireUserId();
  // `-3`: the payload gained each printing's BACK face, so a cell can open the modal at its
  // own printing on both sides. `-2` gained the full-size front, for the front half of the
  // same job. Same convention as `browse-2` — an entry written before a shape change is not
  // stale, it is a different shape, and it would otherwise be served for up to the hour-long
  // ceiling with the field simply absent: here that means a warm grid keeps handing the
  // modal a front with no back, which is exactly the printing mismatch this shape closes.
  //
  // The reader's store (store preference) prices the grid and keys the entry, so a store change can never serve
  // another store's figures from a warm cache. Mana Pool while the switch is off for them or the read fails.
  const env = await requestFlags(userId);
  const store = await readerStoreForPage(userId, env);
  const colourRelease = colourFitsRelease(code, env, new Date());
  const [grid, deckFits] = await Promise.all([
    cacheForUser(userId, ["set-grid-3", code.toLowerCase(), store], () => loadSetGrid(userId, code, store)),
    // Deck ▾ (new cards for your decks): cached apart from the grid, under the same reader tag, which a deck edit clears.
    // A failed read draws the page without the control rather than failing it. Ten minutes, not the hour: fits also
    // read `edhrec_cache`, whose writes (a commander's page fetched for the first time, or refreshed) clear no tag.
    cacheForUser(userId, ["set-deck-fits-1", code.toLowerCase(), colourRelease ? "colour" : "edhrec"], async () => {
      const fits = await loadSetDeckFits(userId, code);
      if (!colourRelease) return fits;
      // A release's main set before EDHREC has it (Set release C12): the release page's colour fits, in this set.
      const [colour, setGrid] = await Promise.all([loadReleaseColourFits(userId, colourRelease.codes, db), loadSetGrid(userId, code, store)]);
      return withColourFits(fits, colour, new Set(setGrid?.printings.map((p) => p.oracleId) ?? []));
    }, {
      ceilingSeconds: 600,
    }).catch((error) => {
      captureServerError("set-deck-fits", error);
      return [];
    }),
  ]);

  if (!grid) {
    return (
      <Shell code={code}>
        <EmptyState>
          <EmptyStateTitle>{setPageCopy.unknownCode.heading(code)}</EmptyStateTitle>
          <EmptyStateBody>{setPageCopy.unknownCode.body}</EmptyStateBody>
          <div className="mt-[16px]">
            <PrimaryButton href="/collection/sets" className={ACTION_SIZE}>
              {setPageCopy.unknownCode.action}
            </PrimaryButton>
          </div>
        </EmptyState>
      </Shell>
    );
  }

  const cells = placeCells(grid.printings, grid.holdings, grid.picks);
  // The baseline the focus check compares against. From the collection rather than from
  // the cells, so a catalog refresh is not mistaken for an upload.
  const ownedFingerprint = fingerprintOf(grid.holdings, grid.picks);

  // Staleness is a property of the FEED, measured against the clock — not a comparison of
  // each row's as_of to the newest, which would light the line on a healthy feed, because
  // a sold-out printing keeps its last row with an older as_of by design.
  //
  // `provenanceForm` is the shipped decision, and its contract is to be called ONCE on the
  // server and passed down: `now` is a parameter precisely so the browser cannot compare
  // against a different clock and flip the answer between render and hydration.
  const newest = grid.newestAsOf ? parseAsOf(grid.newestAsOf) : null;
  const provenance = newest ? provenanceForm(newest, new Date()) : null;
  const staleAsOf = provenance?.behind ? provenance.when : null;

  return (
    <Shell code={code}>
      {/* The pick is written from inside this provider, and the grid's data depends on
          which printing is owned. `SetGridClient` turns that signal into the recheck the
          delta strip needs, including when the reader closes the modal before the write
          returns. */}
      <StoreProvider store={store} canChange={storePreferenceEnabled(env)}>
      <SetGridClient
        code={grid.set.code}
        name={grid.set.name}
        iconSvgUri={grid.set.iconSvgUri}
        releasedAt={grid.set.releasedAt}
        cells={cells}
        prices={grid.prices}
        newestAsOf={grid.newestAsOf}
        baseSetSize={grid.set.baseSetSize}
        ownedFingerprint={ownedFingerprint}
        staleAsOf={staleAsOf}
        deckFits={deckFits}
      />
      </StoreProvider>
    </Shell>
  );
}

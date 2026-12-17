// The shared ancestor of the routes that take the place strip: the five tabs and a set's own
// page, `/collection/sets/[code]`, where Sets stays lit. `/collection/replace` is a plain
// sibling outside this group, so this layout never reaches it (`collection-place-head.tsx`'s
// own header explains the route-group shape and why a bare `collection/layout.tsx` could not
// do this without also wrapping it).
//
// A layout does not remount across a client-side navigation between its own children — only
// the page below it swaps — which is the whole fix: the strip used to be mounted fresh inside
// each of the three pages, with no shared ancestor below the app root to keep it alive, so
// every tab press tore it down and rebuilt it. Reported by Hugh as "pressing Sets reloads the
// whole page."
//
// `getCollectionStats` is wrapped in React's `cache()`, so this fetch and each page's own
// (still needed for ITS OWN logic — the empty-state branch, `cardCount`, `hasCollection`)
// dedupe to one query per request; nothing is fetched twice.

import { requireUserId } from "../../../lib/auth";
import { getCollectionLastUpdated, getCollectionStats } from "../../../lib/home/summary";
import { getHeldTokenCopies } from "../../../lib/collection/held-token-copies";
import { formatLastUpdated } from "../../../lib/collection/browse";
import { ZoneProvider } from "../../../components/zone-context";
import { resolveZone } from "../../../lib/zone/server";
import { collectionHasHistory } from "../../../lib/collection/history";
import { perfRead } from "../../../lib/perf/timing";
import { CollectionPlaceHead } from "../../../components/collection/collection-place-head";
import { CollectionContentScope } from "../../../components/collection/collection-content-scope";
import { CollectionTour } from "../../../components/collection/collection-tour";
import { catchUpOwed, readPageTours } from "../../../lib/discovery/page-tours";
import { captureServerError } from "../../../lib/sentry/capture";
import { requestFlags } from "../../../lib/flags/request";
import { readerStoreForPage } from "../../../lib/stores/preference";
import { liveCollectionValue } from "../../../lib/collection/value-live";

export default async function CollectionListLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await requireUserId();
  // The reader's zone (`the99_tz`), read in the body: the head label and the Date added figures count their calendar days.
  const timeZone = await resolveZone();
  const env = await requestFlags(userId);
  const [cardStats, tokens, lastUpdated, historyHasEntries, toursSeen, worthCents] = await Promise.all([
    getCollectionStats(userId),
    // Token copies, for the head's Export (a collection of tokens alone still has a file to export).
    perfRead("collection.tokens", () => getHeldTokenCopies(userId)),
    perfRead("collection.lastUpdated", () => getCollectionLastUpdated(userId)),
    // The History tab's gate on an empty collection.
    perfRead("collection.hasHistory", () => collectionHasHistory(userId)),
    // Collection's tour stamp (walkthroughs plan, PR C): the tour is due once, with cards in. An optional tour never
    // fails the page: a stamp that cannot be read keeps the tour shut.
    perfRead("collection.pageTours", () => readPageTours(userId)).catch((e: unknown) => {
      captureServerError("collection.page-tours", e);
      return null;
    }),
    // The desktop head's "worth $X" (collection value V2), the Value box's figure. Optional: a failed read drops the link.
    perfRead("collection.worth", () => readerStoreForPage(userId, env).then((store) => liveCollectionValue(userId, store)))
      .catch((e: unknown) => {
        captureServerError("collection.worth", e);
        return null;
      }),
  ]);
  const stats = { ...cardStats, tokens, worthCents };
  const hasCards = stats.uniqueCards > 0;
  // Formatted here rather than handed down as a raw `Date`: the head is a Client Component
  // and would otherwise recompute the label against the browser's clock and timezone on
  // hydration, which can disagree with what this server render produced.
  const lastUpdatedLabel = lastUpdated ? formatLastUpdated(lastUpdated, new Date(), timeZone) : null;
  return (
    <>
      <CollectionPlaceHead stats={stats} lastUpdatedLabel={lastUpdatedLabel} editEnabled historyHasEntries={historyHasEntries} preconPick scan wishlistEnabled />
      <ZoneProvider zone={timeZone}>
        <CollectionContentScope>{children}</CollectionContentScope>
      </ZoneProvider>
      <CollectionTour
        due={hasCards && toursSeen !== null && toursSeen.collection === null}
        cards={hasCards}
        updateOwed={hasCards && toursSeen !== null && catchUpOwed(toursSeen, "collectionUpdate")}
      />
    </>
  );
}

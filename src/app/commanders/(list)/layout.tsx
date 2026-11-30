// The shared ancestor of the four routes that take the Commanders place strip (`/commanders`,
// `/commanders/discover`, `/commanders/choose`, `/commanders/hidden`) and nothing else: `/commanders/[slug]`
// is a sibling OUTSIDE the group (menu and Home plan, erratum 3), as `/collection/replace` is for Collection
// (`collection/(list)/layout.tsx` explains why a layout persists across a tab press).
import { requireUserId } from "../../../lib/auth";
import { loadPlaceCounts } from "../../../lib/commanders/counts";
import { CommandersPlaceHead } from "../../../components/commanders/commanders-place-head";
import { CollectionContentScope } from "../../../components/collection/collection-content-scope";
import { CommandersTour } from "../../../components/commanders/commanders-tour";
import { getCollectionStats } from "../../../lib/home/summary";
import { readPageTours } from "../../../lib/discovery/page-tours";
import { perfRead } from "../../../lib/perf/timing";
import { captureServerError } from "../../../lib/sentry/capture";

export default async function CommandersListLayout({ children }: { children: React.ReactNode }) {
  const userId = await requireUserId();
  // No cards, no list figures, though the Hidden tab still counts what it holds (`loadPlaceCounts`).
  // `getCollectionStats` is React-cached, so this and each tab page's own no-cards check are one query per request.
  const [counts, stats, toursSeen] = await Promise.all([
    loadPlaceCounts(userId),
    getCollectionStats(userId),
    // Commanders' tour stamp (discovery r4): due once, with cards in. An optional tour never fails the page: a stamp
    // that cannot be read keeps the tour shut.
    perfRead("commanders.pageTours", () => readPageTours(userId)).catch((e: unknown) => {
      captureServerError("commanders.page-tours", e);
      return null;
    }),
  ]);
  // With no collection every tab is Nothing to rank yet, and the tour stays unspent (r4 README › When).
  const hasCards = stats.uniqueCards > 0;
  return (
    <>
      <CommandersPlaceHead counts={counts} />
      <CollectionContentScope place="commanders">{children}</CollectionContentScope>
      <CommandersTour due={hasCards && toursSeen !== null && toursSeen.commanders === null} cards={hasCards} />
    </>
  );
}

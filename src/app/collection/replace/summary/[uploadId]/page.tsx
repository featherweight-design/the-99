// /collection/replace/summary/[uploadId] — what the import did to your decks.
//
// Reached by confirming a collection replace, in place of the bounce back to `/collection` the
// flow used to make. A collection replace is the most destructive action in the app and was the
// only one with no receipt.
//
// The upload id is in the URL rather than the page being "the last import", so the receipt is
// linkable, survives a reload, and an older one still renders its own figures. `loadSummaryView`
// scopes every read to the signed-in reader, so another player's id is a not-found.

import { notFound } from "next/navigation";
import { requireUserId } from "../../../../../lib/auth";
import { loadSummaryView } from "../../../../../lib/collection/summary-read";
import { ArrivalsSummary } from "../../../../../components/collection/arrivals-summary";
import { isUuid } from "../../../../../lib/uuid";
import { resolveZone } from "../../../../../lib/zone/server";
import { formatDeckDate } from "../../../../../lib/decks/format";
import { Suspense } from "react";
import { CommandersLine, CommandersLineView } from "../../../../../components/collection/commanders-line";

export default async function ImportSummaryPage({
  params,
}: {
  params: Promise<{ uploadId: string }>;
}) {
  const { uploadId } = await params;
  // A malformed segment reaching a uuid column is a 500 where the route means not-found, so it
  // is answered here — the same guard every deck route makes.
  if (!isUuid(uploadId)) notFound();
  const userId = await requireUserId();

  // The read loads each line's chooser and the receipt draws the line.
  const view = await loadSummaryView(uploadId, userId, { addedCopy: true });
  if (!view) notFound();
  // An unconfirmed upload has no receipt to show and is not a page: the player is still in the
  // flow, or abandoned it.
  if (!view.confirmedAt) notFound();

  // A collection's FIRST import says how many commanders it can build (landing PR 7b): an import (a Replace or an Add) into
  // an empty collection, as the board's success screen is, never a Sync. It streams behind a Suspense so the receipt shows at
  // once; the ranked list it reads recomputes after an upload.
  const firstImport = !view.sync && view.summary !== null && view.summary.totalBefore === 0 && view.summary.totalAfter > 0;

  return (
    <section>
      <ArrivalsSummary
        first={firstImport}
        commandersLine={firstImport ? <Suspense fallback={<CommandersLineView count="counting" />}><CommandersLine userId={userId} /></Suspense> : null}
        summary={view.summary}
        contested={view.contested}
        addedCopy
        chooser={view.chooser}
        sync={view.sync}
        mode={view.mode}
        filename={view.filename}
        // Through the app's own formatter, which owns the two rules this stamp needs: en-US month
        // names, because en-GB writes `Sept` where every other date in the app writes `Sep`, and
        // the reader's own zone (their cookie), the one every other date in the app reads in. Which column follows the stamp's
        // word: a Replace or an Add says "uploaded", so `created_at`, the day the file arrived; a
        // Sync says "synced", so `confirmed_at`, the day the merge was written and the day its
        // History entry is dated. A review left open overnight confirms on a different day.
        stampDate={formatDeckDate(view.sync ? view.confirmedAt : view.createdAt, await resolveZone())}
      />
    </section>
  );
}

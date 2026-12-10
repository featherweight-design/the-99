"use client";

// Collection's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR C; handoff `collection/addendum-tour/`, boards
// C1–C12). Seven stops over the place strip: Cards, Sets, Proxies, History, Wishlist, Add cards (`Add +` on the phone),
// then Update collection (the File chip on the phone, the head's Update button from md up; handoff
// `design_handoff_the99_collection_export/addendum-update-home/`, T1). The run, its claim and its retake are the page
// tours' shared `PageTour`.
//
// The catch-up (T2): once the tour is spent without the Update stop, the first visit with cards plays it alone on the
// lone card (`New · Update collection`), at every width, and is spent when it opens. A full run that shows the stop stamps it
// in the same claim, and a retake asked from About stamps it too, so the catch-up stays down on a page that was asked
// for the tour. Mirrors `FriendsTour`'s Pods.
//
// Mounted by the Collection layout, with `due` and `updateOwed` from the server.

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useLiveQuery } from "../../lib/commanders/live-query";
import { collectionTourCopy, type CollectionTourStop } from "../../lib/copy/collection-tour";
import { TOUR_PARAM } from "../../lib/copy/discovery";
import { PageTour, type PageTourStop } from "../tour/page-tour";

/** Every stop, in strip order. All are slots lit under the control. */
export const COLLECTION_TOUR_STOPS: readonly PageTourStop<CollectionTourStop>[] = [
  { key: "cards", target: "tour:collection-cards", kind: "slot", place: "under" },
  { key: "sets", target: "tour:collection-sets", kind: "slot", place: "under" },
  { key: "proxies", target: "tour:collection-proxies", kind: "slot", place: "under" },
  { key: "history", target: "tour:collection-history", kind: "slot", place: "under" },
  { key: "wishlist", target: "tour:collection-wishlist", kind: "slot", place: "under" },
  { key: "add", target: "tour:collection-add", kind: "slot", place: "under" },
  { key: "update", target: "tour:collection-update", kind: "slot", place: "under", stamps: "collectionUpdate" },
];

/** The catch-up's one stop: Update, lit as the tour lights it, with nothing more to stamp (its own claim is the mark). */
const CATCH_UP_STOPS: readonly PageTourStop<CollectionTourStop>[] = COLLECTION_TOUR_STOPS.filter((s) => s.key === "update").map((s) => ({
  ...s,
  stamps: undefined,
}));

/**
 * `due`: the server's answer (cards in, tour unspent). `cards`: the collection has any, without which a retake opens
 * nothing. `updateOwed`: the tour is spent and the Update stop never played (cards in).
 */
export function CollectionTour({ due, cards, updateOwed }: { due: boolean; cards: boolean; updateOwed: boolean }) {
  // Read as `PageTour` reads it. Once asked on this page, the catch-up stays unmounted: the tour carries Update.
  const asked = new URLSearchParams(useLiveQuery(useSearchParams()?.toString() ?? "")).get(TOUR_PARAM) === "1";
  const [retaken, setRetaken] = useState(asked);
  if (asked && !retaken) setRetaken(true);
  return (
    <>
      <PageTour tour="collection" due={due} ready={cards} stops={COLLECTION_TOUR_STOPS} copy={collectionTourCopy} />
      {updateOwed && !retaken && (
        <PageTour tour="collectionUpdate" due ready={cards} catchUp stops={CATCH_UP_STOPS} copy={collectionTourCopy} />
      )}
    </>
  );
}

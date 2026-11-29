"use client";

// Collection's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR C; handoff `collection/addendum-tour/`, boards
// C1–C12). Six stops over the place strip: Cards, Sets, Proxies, History, Wishlist, then Add cards (`Add +` on the
// phone). The run, its claim and its retake are the page tours' shared `PageTour`.
//
// Mounted by the Collection layout, with `due` from the server: cards in, and the tour unspent.

import { collectionTourCopy, collectionTourFoot, type CollectionTourStop } from "../../lib/copy/collection-tour";
import { PageTour, type PageTourStop } from "../tour/page-tour";

/** Every stop, in strip order. All are slots lit under the control. */
export const COLLECTION_TOUR_STOPS: readonly PageTourStop<CollectionTourStop>[] = [
  { key: "cards", target: "tour:collection-cards", kind: "slot", place: "under" },
  { key: "sets", target: "tour:collection-sets", kind: "slot", place: "under" },
  { key: "proxies", target: "tour:collection-proxies", kind: "slot", place: "under" },
  { key: "history", target: "tour:collection-history", kind: "slot", place: "under" },
  { key: "wishlist", target: "tour:collection-wishlist", kind: "slot", place: "under" },
  { key: "add", target: "tour:collection-add", kind: "slot", place: "under" },
];

/** `due`: the server's answer (cards in, tour unspent). `cards`: the collection has any, without which a retake opens nothing. */
export function CollectionTour({ due, cards }: { due: boolean; cards: boolean }) {
  return (
    <PageTour
      tour="collection"
      due={due}
      ready={cards}
      stops={COLLECTION_TOUR_STOPS}
      copy={collectionTourCopy}
      foot={collectionTourFoot}
    />
  );
}

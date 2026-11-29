"use client";

// The deck page's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR D; handoff
// `deck_details_refresh/addendum-tour/`, boards D1–D12). Six stops: the next-step box, Recommended mix, then the tabs
// Your deck, Analysis, Tuning and Games. The next-step box is absent on a finished deck and the mix box can be absent,
// so each drops from the run when it is not drawn (decision 3). The tabs are lit, never entered (decision 2). The run,
// its claim and its retake are the page tours' shared `PageTour`; it waits out the post-build welcome states through
// the shared `overPageCount` wait (decision 15).
//
// Mounted by the deck page on the reader's own deck only, with `due` from the server: the tour unspent.

import { deckTourCopy, deckTourFoot, type DeckTourStop } from "../../lib/copy/deck-tour";
import { PageTour, type PageTourStop } from "../tour/page-tour";

/** Every stop, in page order. All are lit as slots, with the card under the control. */
export const DECK_TOUR_STOPS: readonly PageTourStop<DeckTourStop>[] = [
  { key: "next", target: "tour:deck-next", kind: "slot", place: "under" },
  { key: "mix", target: "tour:deck-mix", kind: "slot", place: "under" },
  { key: "deck", target: "tour:deck-deck", kind: "slot", place: "under" },
  { key: "analysis", target: "tour:deck-analysis", kind: "slot", place: "under" },
  { key: "tuning", target: "tour:deck-tuning", kind: "slot", place: "under" },
  { key: "games", target: "tour:deck-games", kind: "slot", place: "under" },
];

export function DeckTour({ due }: { due: boolean }) {
  return (
    <PageTour
      tour="deck"
      due={due}
      ready
      stops={DECK_TOUR_STOPS}
      copy={deckTourCopy}
      foot={deckTourFoot}
      // The tab row is always drawn; the boxes above it may not be.
      waitFor="tour:deck-deck"
    />
  );
}

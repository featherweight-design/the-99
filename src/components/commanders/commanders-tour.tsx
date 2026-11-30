"use client";

// Commanders' tour (discovery r4, `design_handoff_the99_discovery_onboarding/r4/`, board Commanders). Two stops over the
// place strip: Discover, then Help me choose, each lit under its tab and never entered. The run, its claim and its
// retake are the page tours' shared `PageTour`.
//
// Mounted by the Commanders layout, so it plays on whichever of the four tabs opens first (the board's "first open of
// any Commanders tab"), with `due` from the server: cards in, and the tour unspent.

import { commandersTourCopy, type CommandersTourStop } from "../../lib/copy/commanders-tour";
import { PageTour, type PageTourStop } from "../tour/page-tour";
import { TAB_TARGETS } from "./commanders-place-head";

/** Every stop, in strip order. Both are slots lit under the tab, on the targets the strip draws (`TAB_TARGETS`). */
export const COMMANDERS_TOUR_STOPS: readonly PageTourStop<CommandersTourStop>[] = [
  { key: "discover", target: TAB_TARGETS.discover, kind: "slot", place: "under" },
  { key: "choose", target: TAB_TARGETS.choose, kind: "slot", place: "under" },
];

/** `due`: the server's answer (cards in, tour unspent). `cards`: the collection has any, without which a retake opens nothing. */
export function CommandersTour({ due, cards }: { due: boolean; cards: boolean }) {
  return <PageTour tour="commanders" due={due} ready={cards} stops={COMMANDERS_TOUR_STOPS} copy={commandersTourCopy} />;
}

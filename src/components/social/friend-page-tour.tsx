"use client";

// A friend's page tour and its Decks and Spares catch-ups (walkthroughs plan `2026-11-29-walkthroughs.md`, PR F;
// handoff `design_handoff_the99_social_r3/addendum-tour/`, boards P1–P6 and Q1–Q6, and `CATCH-UP.md`). Three stops on
// the friend strip: Decks, Wishlist, Spares, each lit under its tab and never entered (decision 2). The strip draws
// Decks and Spares at 0, so a stop whose figure is 0 (no decks shared; no spares shown to the reader) is left out by the
// page, not by a missing target (decision 19), and the count follows. Wishlist always draws (decision 20): a friend
// sharing only a wishlist gets a tour of one stop, the lone card (decision 22). An empty wishlist is lit anyway and
// carries its picture (decision 25). A run that shows Decks or Spares stamps that stop's catch-up in the same claim
// (decision 18).
//
// The catch-ups: once the tour is spent without one of them, the first friend's page that opens with that tab's figure
// above 0 plays it alone, on the lone card (`New · Decks`), spent when it opens. One per page open, in strip order
// (decision 24): the server picks Decks before Spares, and Spares waits for a later open. A retake asked from About plays
// both in the tour, so no catch-up mounts on a page that was asked for the tour.
//
// Every title and body names the friend, a `ThirdPartyName`, as `personText` parts the shared run draws with
// `PersonText` (decision 9): the name is never a string here.

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useLiveQuery } from "../../lib/commanders/live-query";
import { TOUR_PARAM } from "../../lib/copy/discovery";
import { friendPageTourCopy, friendPageTourFoot, type FriendPageTourStop } from "../../lib/copy/friend-page-tour";
import type { CatchUpStop } from "../../lib/discovery/page-tours";
import type { Picture } from "../../lib/discovery/tour-steps";
import type { ThirdPartyName } from "../../lib/person-name";
import { PageTour, type PageTourCopy, type PageTourStop } from "../tour/page-tour";
import { FRIEND_TAB_TARGETS } from "./friend-strip";

/** The friend's Decks and Spares catch-ups, in strip order. */
export type FriendPageCatchUp = Extract<CatchUpStop, "friendDecks" | "friendSpares">;

/** What the friend's page has: the Decks and Spares figures above 0, and an empty wishlist. */
export type FriendPageHas = { decks: boolean; spares: boolean; wishlistEmpty: boolean };

/**
 * The empty wishlist's picture (G2). TODO(rebase on G2, `walkthroughs-wishlist-picture`): `"tour-wishlist"` once
 * `PICTURES` holds it. Until then the empty wishlist is lit with no picture.
 */
const WISHLIST_PICTURE: Picture | undefined = undefined;

/** The stops this page plays, in strip order: Decks and Spares only with a figure above 0. All are slots lit under the tab (boards P1–P3, Q1–Q3). */
export function friendPageTourStops(has: FriendPageHas): PageTourStop<FriendPageTourStop>[] {
  const stops: PageTourStop<FriendPageTourStop>[] = [];
  if (has.decks) stops.push({ key: "decks", target: FRIEND_TAB_TARGETS.decks, kind: "slot", place: "under", stamps: "friendDecks" });
  stops.push({
    key: "wishlist",
    target: FRIEND_TAB_TARGETS.wishlist,
    kind: "slot",
    place: "under",
    picture: has.wishlistEmpty ? WISHLIST_PICTURE : undefined,
  });
  if (has.spares) stops.push({ key: "spares", target: FRIEND_TAB_TARGETS.spares, kind: "slot", place: "under", stamps: "friendSpares" });
  return stops;
}

/** The tour's copy for this friend: each title and body as `personText` parts naming them. */
export function friendPageTourCopyFor(name: ThirdPartyName): PageTourCopy<FriendPageTourStop> {
  const { decks, wishlist, spares } = friendPageTourCopy.steps;
  return {
    steps: {
      decks: { place: decks.place, title: decks.title(name), body: decks.body(name) },
      wishlist: {
        place: wishlist.place,
        title: wishlist.title(name),
        body: wishlist.body(name),
        picture: wishlist.picture,
        pictureAlt: wishlist.pictureAlt,
      },
      spares: { place: spares.place, title: spares.title(name), body: spares.body(name) },
    },
    lit: friendPageTourCopy.lit,
    again: friendPageTourCopy.again,
  };
}

const STOP_OF: Record<FriendPageCatchUp, FriendPageTourStop> = { friendDecks: "decks", friendSpares: "spares" };

export function FriendPageTour({
  due,
  name,
  has,
  catchUp,
}: {
  /** The server's answer: the tour unspent. */
  due: boolean;
  /** The friend whose page it is. */
  name: ThirdPartyName;
  has: FriendPageHas;
  /** The one catch-up owed on this open (decision 24), or null. */
  catchUp: FriendPageCatchUp | null;
}) {
  // Read as `PageTour` reads it. Once asked on this page, the catch-up stays unmounted: the tour carries its stop.
  const asked = new URLSearchParams(useLiveQuery(useSearchParams()?.toString() ?? "")).get(TOUR_PARAM) === "1";
  const [retaken, setRetaken] = useState(asked);
  if (asked && !retaken) setRetaken(true);
  // Kept while the page's figures hold: the run's wait restarts whenever its stops change.
  const { decks, spares, wishlistEmpty } = has;
  const stops = useMemo(() => friendPageTourStops({ decks, spares, wishlistEmpty }), [decks, spares, wishlistEmpty]);
  const copy = useMemo(() => friendPageTourCopyFor(name), [name]);
  // The catch-up's one stop, lit as the tour lights it, with nothing more to stamp (its own claim is the mark).
  const catchUpStops = useMemo(
    () => (catchUp === null ? [] : stops.filter((s) => s.key === STOP_OF[catchUp]).map((s) => ({ ...s, stamps: undefined }))),
    [stops, catchUp],
  );
  return (
    <>
      <PageTour
        tour="friendPage"
        due={due}
        ready
        stops={stops}
        copy={copy}
        foot={friendPageTourFoot}
        // The Wishlist tab is always drawn (decision 20); Decks may be left out.
        waitFor={FRIEND_TAB_TARGETS.wishlist}
      />
      {catchUp !== null && !retaken && (
        <PageTour
          tour={catchUp}
          due
          ready
          catchUp
          stops={catchUpStops}
          copy={copy}
          foot={friendPageTourFoot}
        />
      )}
    </>
  );
}

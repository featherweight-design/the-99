"use client";

// The Friends tour and its Pods catch-up (walkthroughs plan `2026-11-29-walkthroughs.md`, PR E; handoff
// `design_handoff_the99_social_r3/addendum-tour/`, boards F1–F10 and N1–N10, and `CATCH-UP.md`). Five stops: how
// friends see you, Add a friend, the requests box, the friends list and Pods. `PodsPane` draws nothing for a reader with
// no friends and no pods, so Pods drops from that run and the tour is four stops (decisions 3 and 19). A run that shows
// Pods stamps its catch-up in the same claim (decision 18). An empty requests box, friends list or pod list is lit
// anyway and its card carries a picture of it filled (decision 25).
//
// The catch-up: once the tour is spent without Pods, the first visit that draws the pane plays Pods alone, on the lone
// card (`New · Friends`), and is spent when it opens. The server says it is owed. A retake asked from About plays Pods in
// the tour and stamps it, so the catch-up stays down on a page that was asked for the tour.

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useLiveQuery } from "../../lib/commanders/live-query";
import { TOUR_PARAM } from "../../lib/copy/discovery";
import { friendsTourCopy, friendsTourFoot, type FriendsTourStop } from "../../lib/copy/friends-tour";
import { PageTour, type PageTourStop } from "../tour/page-tour";

/** What the page draws empty, each lit anyway with its picture. */
export type FriendsTourEmpty = { requests: boolean; friends: boolean; pods: boolean };

/** Every stop, in page order, with the pictures its empty sections carry. All are lit as slots; the card goes under the head, Add a friend and Pods, and beside the tall requests box and friends list (boards F3/F4). */
export function friendsTourStops(empty: FriendsTourEmpty): PageTourStop<FriendsTourStop>[] {
  return [
    { key: "head", target: "tour:friends-head", kind: "slot", place: "under" },
    { key: "add", target: "tour:friends-add", kind: "slot", place: "under" },
    { key: "requests", target: "tour:friends-requests", kind: "slot", place: "beside-start", picture: empty.requests ? "tour-requests" : undefined },
    { key: "friends", target: "tour:friends-list", kind: "slot", place: "beside-start", picture: empty.friends ? "tour-friends" : undefined },
    { key: "pods", target: "tour:friends-pods", kind: "slot", place: "under", picture: empty.pods ? "tour-pods" : undefined, stamps: "pods" },
  ];
}

export function FriendsTour({ due, podsOwed, empty }: { due: boolean; podsOwed: boolean; empty: FriendsTourEmpty }) {
  // Read as `PageTour` reads it. Once asked on this page, the catch-up stays unmounted: the tour carries Pods.
  const asked = new URLSearchParams(useLiveQuery(useSearchParams()?.toString() ?? "")).get(TOUR_PARAM) === "1";
  const [retaken, setRetaken] = useState(asked);
  if (asked && !retaken) setRetaken(true);
  // Kept while the page's figures hold: the run's wait restarts whenever its stops change.
  const { requests, friends, pods } = empty;
  const stops = useMemo(() => friendsTourStops({ requests, friends, pods }), [requests, friends, pods]);
  // The catch-up's one stop: Pods, lit as the tour lights it, with nothing more to stamp (its own claim is the mark).
  const catchUpStops = useMemo(() => stops.filter((s) => s.key === "pods").map((s) => ({ ...s, stamps: undefined })), [stops]);
  return (
    <>
      <PageTour
        tour="friends"
        due={due}
        ready
        stops={stops}
        copy={friendsTourCopy}
        foot={friendsTourFoot}
        // The head is always drawn; the panes below it may not be.
        waitFor="tour:friends-head"
      />
      {podsOwed && !retaken && (
        <PageTour
          tour="pods"
          due
          ready
          catchUp
          stops={catchUpStops}
          copy={friendsTourCopy}
          foot={friendsTourFoot}
        />
      )}
    </>
  );
}

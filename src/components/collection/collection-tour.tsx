"use client";

// Collection's tour (walkthroughs plan `2026-11-29-walkthroughs.md`, PR C; handoff `collection/addendum-tour/`, boards
// C1–C12). Six stops over the place strip: Cards, Sets, Proxies, History, Wishlist, then Add cards (`Add +` on the
// phone). Stops never navigate: each tab is lit, never entered (decision 2). The stop list is fixed when the run opens,
// from the targets that are drawn then (decision 3), so a tab the strip leaves out is never a stop, and stop 1's foot
// counts what is left (decision 4).
//
// It opens as Home's does: once the page has settled, plus `ARRIVE_MS`, with nothing open over it, and opening takes the
// visit. A first open claims the tour on the server (`spendPageTourAction`), and only the tab whose claim stamps it opens
// it; a claim that fails outright opens it anyway (decision 18). Asked for again (`?tour=1`, About › Collection's head
// press), it opens whatever the stamp says, and the parameter is stripped through `mirrorUrl`. A per-tab spent mark keeps a
// restored page from running it twice (decision 14). Nothing is claimed until a stop is drawn, so a page with no strip
// keeps its tour. A reader who leaves while the claim is in flight has spent it, as on Home: the claim is the spend.
//
// Mounted by the Collection layout, with `due` from the server: cards in, and the tour unspent.

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { spendPageTourAction } from "../../app/page-tour-actions";
import { useLiveQuery } from "../../lib/commanders/live-query";
import { collectionTourCopy, collectionTourFoot, type CollectionTourStop } from "../../lib/copy/collection-tour";
import { TOUR_PARAM, tourCopy } from "../../lib/copy/discovery";
import { phoneDock } from "../../lib/discovery/tour-steps";
import { overPageCount, subscribeOverPage } from "../../lib/moments/hold";
import { takeVisit, withVisitLock } from "../../lib/moments/visit";
import { captureClientError } from "../../lib/sentry/capture-client";
import { reveal } from "../../lib/ui/reveal";
import { mirrorUrl } from "../../lib/url/mirror";
import { useNavLocked, useTargets } from "../discovery/targets-provider";
import { ARRIVE_MS } from "../moments/moments-provider";
import { TourCard, useTourRun, type TourStop } from "../tour/tour-card";
import { useIsDesktop } from "../ui/use-is-desktop";

type Stop = TourStop & { key: CollectionTourStop };

/** Every stop, in strip order. All are slots lit under the control. */
export const COLLECTION_TOUR_STOPS: readonly Stop[] = [
  { key: "cards", target: "tour:collection-cards", kind: "slot", place: "under" },
  { key: "sets", target: "tour:collection-sets", kind: "slot", place: "under" },
  { key: "proxies", target: "tour:collection-proxies", kind: "slot", place: "under" },
  { key: "history", target: "tour:collection-history", kind: "slot", place: "under" },
  { key: "wishlist", target: "tour:collection-wishlist", kind: "slot", place: "under" },
  { key: "add", target: "tour:collection-add", kind: "slot", place: "under" },
];

const spentKey = (account: string) => `the99.collection-tour.spent:${account}`;
// The tab's own memory of a spend, beside sessionStorage: a layout the router restores with its cached `due` never claims
// again in this tab, even where storage is blocked.
const spentInTab = new Set<string>();
function spentHere(account: string | null | undefined): boolean {
  if (!account) return false;
  if (spentInTab.has(account)) return true;
  try {
    return sessionStorage.getItem(spentKey(account)) === "1";
  } catch {
    // silent-catch: expected: refusal, blocked storage reads as not spent
    return false;
  }
}
function markSpentHere(account: string | null | undefined) {
  if (!account) return;
  spentInTab.add(account);
  try {
    sessionStorage.setItem(spentKey(account), "1");
  } catch {
    // silent-catch: expected: refusal, not a fallback: without storage a restored page can show the tour once more.
  }
}

/**
 * `due`: the server's answer (cards in, tour unspent). `cards`: the collection has any, without which a retake opens nothing. Each `?tour=1` is its own run, counted during render as Home's
 * `HomeTour` does, so a second ask after the first was stripped starts the tour again.
 */
export function CollectionTour({ due, cards }: { due: boolean; cards: boolean }) {
  // The live query: a second ask from About is a same-route navigation that restores the kept layout, which
  // `useSearchParams` can miss (`live-query.ts`).
  const asked = new URLSearchParams(useLiveQuery(useSearchParams()?.toString() ?? "")).get(TOUR_PARAM) === "1";
  const [seen, setSeen] = useState(asked);
  const [runs, setRuns] = useState(asked ? 1 : 0);
  if (asked !== seen) {
    setSeen(asked);
    if (asked) setRuns(runs + 1);
  }
  useEffect(() => {
    if (!asked) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(TOUR_PARAM);
    mirrorUrl(url, window.history.state);
  }, [asked, runs]);
  // Nothing to tour without cards (decision 7): an ask on an empty collection is stripped and ignored.
  if (!cards || (!due && runs === 0)) return null;
  return <CollectionTourOpen key={runs} again={runs > 0} />;
}

function CollectionTourOpen({ again }: { again: boolean }) {
  const { userId: account } = useAuth();
  const targets = useTargets();
  const [phase, setPhase] = useState<"waiting" | "claiming" | "running" | "done">(() => (!again && spentHere(account) ? "done" : "waiting"));
  const claimed = useRef(false);
  const [armed, setArmed] = useState(0);

  useEffect(() => {
    if (phase !== "waiting") return;
    let timer: number | undefined;
    const drawn = new AbortController();
    const clear = () =>
      document.readyState === "complete" && !document.hidden && overPageCount().locks === 0 && overPageCount().holds === 0;
    const open = () => {
      void withVisitLock(() => takeVisit());
      setPhase("running");
    };
    const arm = () => {
      window.clearTimeout(timer);
      if (!clear()) return;
      timer = window.setTimeout(() => {
        if (!clear()) return;
        if (claimed.current) return open();
        // Nothing drawn to light yet: wait, unclaimed, for the strip's Cards tab, then arm again.
        if (!COLLECTION_TOUR_STOPS.some((s) => targets?.targetRect(s.target))) {
          void targets?.whenTarget(COLLECTION_TOUR_STOPS[0].target, Infinity, drawn.signal).then((el) => el && arm());
          return;
        }
        // A retake opens whatever the stamp says; the spend still runs, and writes only while the stamp is null.
        if (again) {
          claimed.current = true;
          markSpentHere(account);
          void spendPageTourAction("collection").catch((e) => captureClientError("collection.tour-spend", e));
          return open();
        }
        if (spentHere(account)) {
          setPhase("done");
          return;
        }
        setPhase("claiming");
        void spendPageTourAction("collection")
          .then((answer) => answer.claimed, () => true)
          .then((took) => {
            markSpentHere(account);
            if (!took) {
              setPhase("done");
              return;
            }
            claimed.current = true;
            setPhase("waiting");
            setArmed((n) => n + 1);
          });
      }, claimed.current ? 0 : ARRIVE_MS);
    };
    const settled = () => arm();
    arm();
    if (document.readyState !== "complete") window.addEventListener("load", settled, { once: true });
    const off = subscribeOverPage(arm);
    document.addEventListener("visibilitychange", arm);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("load", settled);
      document.removeEventListener("visibilitychange", arm);
      off();
      drawn.abort();
    };
  }, [phase, account, armed, again, targets]);

  if (phase === "running") return <CollectionTourRun onEnd={() => setPhase("done")} />;
  return null;
}

function CollectionTourRun({ onEnd }: { onEnd: () => void }) {
  const targets = useTargets();
  const dock = phoneDock(useNavLocked());
  const desktop = useIsDesktop();
  // Fixed once, from what is drawn as the run opens (decision 3).
  const [stops] = useState(() => {
    const drawn = COLLECTION_TOUR_STOPS.filter((s) => targets?.targetRect(s.target));
    return drawn.length > 0 ? drawn : null;
  });
  // Nothing drawn to light (the strip went between the claim and the open): the run ends without a card.
  useLayoutEffect(() => {
    if (stops === null) onEnd();
  }, [stops, onEnd]);
  if (stops === null) return null;
  return <CollectionTourCard stops={stops} desktop={desktop} dock={dock} onEnd={onEnd} />;
}

function CollectionTourCard({ stops, desktop, dock, onEnd }: { stops: readonly Stop[]; desktop: boolean; dock: number; onEnd: () => void }) {
  const targets = useTargets();
  const tour = useTourRun({ stops, desktop, dock, onEscape: onEnd });
  const { stop, index } = tour;

  // Each stop brings its control into view (decision 13), sideways too when the phone's strip has scrolled it out.
  useEffect(() => {
    const ask = new AbortController();
    void targets?.whenTarget(stop.target, 0, ask.signal).then((el) => {
      if (el) reveal(el, "nearest", "nearest", undefined, { beat: false });
    });
    return () => ask.abort();
  }, [targets, stop.target]);

  const copy = collectionTourCopy.steps[stop.key];
  const count = stops.length;
  const foot = count === 1 || index === count - 1 ? collectionTourCopy.again : index === 0 ? collectionTourFoot(count) : null;
  return (
    <TourCard
      run={tour}
      place={copy.place}
      title={copy.title}
      body={copy.body}
      lit={tour.rect ? tourCopy.litAria(collectionTourCopy.lit[stop.key]) : null}
      onEnd={onEnd}
    >
      {foot && <p className="m-0 mt-[10px] font-mono text-[10.5px] text-[color:var(--fg-faint)]">{foot}</p>}
    </TourCard>
  );
}

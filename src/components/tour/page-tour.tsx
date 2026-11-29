"use client";

// The page tours' shared run (walkthroughs plan `2026-11-29-walkthroughs.md`): Collection's (PR C) and the deck page's
// (PR D) are this with their own stops and copy. Stops never navigate: each control is lit, never entered (decision 2).
// The stop list is fixed when the run opens, from the targets that are drawn then (decision 3), so a control the page
// leaves out is never a stop, and stop 1's foot counts what is left (decision 4).
//
// It opens as Home's does: once the page has settled, plus `ARRIVE_MS`, with nothing open over it, and opening takes the
// visit. A first open claims the tour on the server (`spendPageTourAction`), and only the tab whose claim stamps it opens
// it; a claim that fails outright opens it anyway (decision 18). Asked for again (`?tour=1`, the About page's head press),
// it opens whatever the stamp says, and the parameter is stripped through `mirrorUrl`. A per-tab spent mark keeps a
// restored page from running it twice (decision 14). Nothing is claimed until a stop is drawn, so a page that draws none
// keeps its tour. A reader who leaves while the claim is in flight has spent it, as on Home: the claim is the spend.
//
// A stop that can play later on its own (`stamps`, decision 17) is stamped by the claim when it is drawn then, so its
// catch-up is never owed after a run that showed it (decision 18). A catch-up (PR E's Pods) is this same run over its
// one stop, with `catchUp`: the lone card's `New · Place` kicker, and an ask (`?tour=1`) is never its to take. A lit
// section that is empty carries its picture, chosen by the page (`picture`), as Home's cards do (decision 25).
//
// A stop's title and body may name a friend (PR F, a friend's page): they are `personText` parts, drawn by `PersonText`,
// so the name reaches the card and its announce as an element and never as a string (decision 9). A run with no stops
// neither opens nor is spent (decision 21).

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { spendPageTourAction } from "../../app/page-tour-actions";
import { useLiveQuery } from "../../lib/commanders/live-query";
import { TOUR_PARAM, tourCopy } from "../../lib/copy/discovery";
import type { CatchUpStop, PageTourKey } from "../../lib/discovery/page-tours";
import type { TargetId } from "../../lib/discovery/targets";
import { PICTURE_FOCUS, phoneDock, tourPictureSrc, type Picture } from "../../lib/discovery/tour-steps";
import { DEFAULT_THEME } from "../../lib/theme/themes";
import { PersonText, type PersonParts } from "../../lib/person-name";
import { overPageCount, subscribeOverPage } from "../../lib/moments/hold";
import { takeVisit, withVisitLock } from "../../lib/moments/visit";
import { captureClientError } from "../../lib/sentry/capture-client";
import { reveal } from "../../lib/ui/reveal";
import { mirrorUrl } from "../../lib/url/mirror";
import { themeInForce } from "../shell/theme-picker";
import { useNavLocked, useTargets } from "../discovery/targets-provider";
import { ARRIVE_MS } from "../moments/moments-provider";
import { TourCard, useTourRun, type TourStop } from "./tour-card";
import { useIsDesktop } from "../ui/use-is-desktop";

export type PageTourStop<K extends string> = TourStop & {
  key: K;
  /** The lit section is empty: the card carries this picture of it filled, with the step's caption (decision 25). */
  picture?: Picture;
  /** The catch-up this stop answers: a claim made while it is drawn stamps it too (decision 18). */
  stamps?: CatchUpStop;
};

export type PageTourCopy<K extends string> = {
  /** `picture` and `pictureAlt`: the caption and alt text of a stop that can carry a picture. */
  steps: Record<K, { place: string; title: string | PersonParts; body: string | PersonParts; picture?: string; pictureAlt?: string }>;
  /** What each stop lights, for the dialog's description (`tourCopy.litAria`). */
  lit: Record<K, string>;
  /** The last stop's foot. A tour with no foot lines (a friend's page, PR F) leaves it out. */
  again?: string;
};

export type PageTourProps<K extends string> = {
  tour: PageTourKey;
  /** The server's answer: the tour unspent, and the page has what it tours. */
  due: boolean;
  /** The page has anything to tour, without which a retake opens nothing (decision 7). */
  ready: boolean;
  /** Every stop, in page order. */
  stops: readonly PageTourStop<K>[];
  copy: PageTourCopy<K>;
  /** Stop 1's foot for a run of `count` stops. A tour with no foot lines leaves it out. */
  foot?: (count: number) => string;
  /** The control to wait for before claiming: one the page always draws. The first stop's by default. */
  waitFor?: TargetId;
  /** A catch-up stop playing alone (`CATCH-UP.md`): the lone card's `New` kicker, and `?tour=1` is left to the tour. */
  catchUp?: boolean;
};

/** The room a revealed control keeps above the docked phone card, and the card keeps from the frame at desktop width
 *  (the tours' 14px frame). */
const FRAME_GAP = 14;
/** A desktop `under` card's gap below the lit control (the handoffs' 18px). */
const UNDER_GAP = 18;

const spentKey = (tour: PageTourKey, account: string) => `the99.${tour}-tour.spent:${account}`;
// The tab's own memory of a spend, beside sessionStorage: a page the router restores with its cached `due` never claims
// again in this tab, even where storage is blocked.
const spentInTab = new Set<string>();
function spentHere(tour: PageTourKey, account: string | null | undefined): boolean {
  if (!account) return false;
  if (spentInTab.has(spentKey(tour, account))) return true;
  try {
    return sessionStorage.getItem(spentKey(tour, account)) === "1";
  } catch {
    // silent-catch: expected: refusal, blocked storage reads as not spent
    return false;
  }
}
function markSpentHere(tour: PageTourKey, account: string | null | undefined) {
  if (!account) return;
  spentInTab.add(spentKey(tour, account));
  try {
    sessionStorage.setItem(spentKey(tour, account), "1");
  } catch {
    // silent-catch: expected: refusal, not a fallback: without storage a restored page can show the tour once more.
  }
}

/** Each `?tour=1` is its own run, counted during render as Home's `HomeTour` does, so a second ask after the first was stripped starts the tour again. */
export function PageTour<K extends string>(props: PageTourProps<K>) {
  const { due, ready, catchUp } = props;
  // The live query: a second ask from About is a same-route navigation that restores the kept page, which
  // `useSearchParams` can miss (`live-query.ts`). A catch-up never takes an ask: its tour does, and stamps it.
  const query = useLiveQuery(useSearchParams()?.toString() ?? "");
  const asked = !catchUp && new URLSearchParams(query).get(TOUR_PARAM) === "1";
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
  // Nothing to tour (decision 7): an ask is stripped and ignored.
  // No stop to show (decision 21): nothing opens and nothing is claimed.
  if (!ready || props.stops.length === 0 || (!due && runs === 0)) return null;
  return <PageTourOpen key={runs} again={runs > 0} {...props} />;
}

function PageTourOpen<K extends string>({ again, tour, stops, waitFor, ...rest }: PageTourProps<K> & { again: boolean }) {
  const { userId: account } = useAuth();
  const targets = useTargets();
  const [phase, setPhase] = useState<"waiting" | "claiming" | "running" | "done">(() => (!again && spentHere(tour, account) ? "done" : "waiting"));
  const claimed = useRef(false);
  const [armed, setArmed] = useState(0);
  const first = waitFor ?? stops[0].target;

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
    // The catch-ups this run shows: its stamped stops that are drawn now, as the run is about to fix its stops.
    const spend = () =>
      spendPageTourAction(
        tour,
        stops.flatMap((s) => (s.stamps && targets?.targetRect(s.target) ? [s.stamps] : [])),
      );
    const arm = () => {
      window.clearTimeout(timer);
      if (!clear()) return;
      timer = window.setTimeout(() => {
        if (!clear()) return;
        if (claimed.current) return open();
        // Nothing drawn to light yet: wait, unclaimed, for the control the page always draws, then arm again.
        if (!stops.some((s) => targets?.targetRect(s.target))) {
          void targets?.whenTarget(first, Infinity, drawn.signal).then((el) => el && arm());
          return;
        }
        // A retake opens whatever the stamp says; the spend still runs, and writes only while the stamp is null.
        if (again) {
          claimed.current = true;
          markSpentHere(tour, account);
          void spend().catch((e) => captureClientError(`${tour}.tour-spend`, e));
          return open();
        }
        if (spentHere(tour, account)) {
          setPhase("done");
          return;
        }
        setPhase("claiming");
        void spend()
          .then((answer) => answer.claimed, () => true)
          .then((took) => {
            markSpentHere(tour, account);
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
  }, [phase, account, armed, again, targets, tour, stops, first]);

  if (phase === "running") return <PageTourRun stops={stops} {...rest} onEnd={() => setPhase("done")} />;
  return null;
}

type RunProps<K extends string> = Pick<PageTourProps<K>, "stops" | "copy" | "foot" | "catchUp"> & { onEnd: () => void };

function PageTourRun<K extends string>({ stops: all, onEnd, ...rest }: RunProps<K>) {
  const targets = useTargets();
  const dock = phoneDock(useNavLocked());
  const desktop = useIsDesktop();
  // Fixed once, from what is drawn as the run opens (decision 3).
  const [stops] = useState(() => {
    const drawn = all.filter((s) => targets?.targetRect(s.target));
    return drawn.length > 0 ? drawn : null;
  });
  // Nothing drawn to light (the controls went between the claim and the open): the run ends without a card.
  useLayoutEffect(() => {
    if (stops === null) onEnd();
  }, [stops, onEnd]);
  if (stops === null) return null;
  return <PageTourCard stops={stops} desktop={desktop} dock={dock} onEnd={onEnd} {...rest} />;
}

function PageTourCard<K extends string>({
  stops,
  desktop,
  dock,
  onEnd,
  copy,
  foot: footFor,
  catchUp = false,
}: RunProps<K> & { desktop: boolean; dock: number }) {
  const targets = useTargets();
  const tour = useTourRun({ stops, desktop, dock, onEscape: onEnd });
  const stop = tour.stop as PageTourStop<K>;
  const { index } = tour;

  // Each stop brings its control into view (decision 13), sideways too when a phone's row has scrolled it out, and
  // leaves the card its room: the band the control must land in ends where the card begins. On the phone the card docks
  // over the foot of the screen, so the band ends 14px above it and a control below the fold (the deck's tabs) comes up
  // into the upper part of the screen. At desktop width an `under` card needs 18px plus its height plus the 14px frame
  // below the control, so a low control (the deck's mix box and tabs) scrolls up until the card fits under it.
  useEffect(() => {
    const ask = new AbortController();
    const under = stop.place === "under";
    const view =
      desktop && !under
        ? undefined
        : () => {
            const card = document.querySelector("[data-tour-card]")?.getBoundingClientRect();
            if (!card) return { top: 0, bottom: window.innerHeight };
            return { top: 0, bottom: desktop ? window.innerHeight - FRAME_GAP - card.height - UNDER_GAP : card.top - FRAME_GAP };
          };
    void targets?.whenTarget(stop.target, 0, ask.signal).then((el) => {
      if (el) reveal(el, "nearest", "nearest", view, { beat: false });
    });
    return () => ask.abort();
  }, [targets, stop.target, stop.place, desktop]);

  const step = copy.steps[stop.key];
  const count = stops.length;
  const foot = count === 1 || index === count - 1 ? copy.again : index === 0 ? footFor?.(count) : null;
  const picture = stop.picture && step.picture ? stop.picture : null;
  return (
    <TourCard
      run={tour}
      place={step.place}
      title={<PersonText text={step.title} />}
      body={<PersonText text={step.body} />}
      lit={tour.rect ? tourCopy.litAria(copy.lit[stop.key]) : null}
      catchUp={catchUp}
      onEnd={onEnd}
    >
      {picture && (
        // Home's picture box (`first-run-tour.tsx`): the capture in the theme in force, its caption under it.
        <>
          <div className="mt-[12px] h-[128px] shrink-0 overflow-hidden rounded-[9px] border border-solid border-[color:var(--border-strong)] md:h-[118px]">
            {/* eslint-disable-next-line @next/next/no-img-element -- a checked-in capture, sized by its box */}
            <img
              src={tourPictureSrc(themeInForce(DEFAULT_THEME), picture)}
              alt={step.pictureAlt ?? ""}
              className="block h-full w-full object-cover"
              style={{ objectPosition: PICTURE_FOCUS[picture] }}
            />
          </div>
          <span className="mt-[6px] font-mono text-[10px] text-[color:var(--fg-faint)]">{step.picture}</span>
        </>
      )}
      {foot && <p className="m-0 mt-[10px] font-mono text-[10.5px] text-[color:var(--fg-faint)]">{foot}</p>}
    </TourCard>
  );
}

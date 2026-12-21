"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type RefObject,
} from "react";

import { pendingRouteFor, type LoadingKey, type PendingRoute } from "../../lib/shell/pending-routes";
import { noteNavTarget } from "../../lib/skew/nav-target";
import { PendingTarget, Report, targetOf, useReportPending, type PendingScope, type Reporter } from "./pending-report";
import { PendingOverlay } from "./pending-overlay";
import { COVERED_WITH_MAIN } from "./covered-layer";
import { useOrphanGuard } from "./orphan-guard";
import { ShellLoading } from "./shell-loading";
import { setRoutePath } from "../../lib/url/mirror";
import { noteDeckRoute } from "../../lib/decks/visit";
import { newNavigation, pressSettled, pressStarted, StallContext, watchFetches, watchStall, type StallConfig } from "./nav-stall";

/**
 * Navigation pending, and its escalation to the full screen (the navigation-pending handoff and its
 * escalation addendum). A press paints its own mark at 120ms (`PendingPip`, `PendingTrack`); if the
 * navigation is STILL pending at 400ms, the route's loading screen fades in over the page it is
 * leaving. At commit the screen fades out over the new page, which is already mounted.
 *
 * The provider holds one pending run. Every reporter inside a `<Link>` tells it whether its link is
 * pending and where it goes; the clock starts at the first report of a run and the words follow the
 * last press. A run ends when no reporter is pending any more, which `useLinkStatus` says happens
 * when history updates: the new page has committed. A link to the page already open never starts a
 * run. A link into a kept route does run, but draws no screen when the reader is already inside
 * its place: its own `loading.tsx` commits at press. Help me choose is the exception (`pendingRouteFor`'s
 * `from`): from outside the Commanders place it takes the overlay at 400ms, and from inside it takes the
 * form screen at press, because its boundary commits only once the router can paint it. A deck takes its own skeleton at
 * `OVERLAY_SOON_MS`, for the same reason.
 */
export const OVERLAY_AFTER_MS = 400;
/** A `soon` route's screen: the 120ms every navigation mark waits, so a page already prefetched lands with no flash. */
export const OVERLAY_SOON_MS = 120;


const MainRef = createContext<React.RefObject<HTMLElement | null> | null>(null);

export function NavigationPendingProvider({ children, stall = null }: { children: ReactNode; stall?: StallConfig }) {
  const pathname = usePathname();
  const mainRef = useRef<HTMLElement | null>(null);
  // A boundary a route tree installed via `usePendingContentScope` (collection tabs overlay
  // fix, #1222 follow-up): a run that never leaves it confines its screen to this element
  // instead of covering the whole `<main>`, so a shared head above it stays visible and
  // interactive. At most one is ever registered today; a second mount replaces the ref rather
  // than stacking, which is enough for the one nested boundary that exists.
  const contentScope = useRef<PendingScope | null>(null);
  const registerContentScope = useCallback((scope: PendingScope | null) => {
    contentScope.current = scope;
  }, []);
  // Which box the CURRENTLY SHOWN screen covers — decided once, when the run escalates, from
  // the scope registered at that moment, and held as the resolved ref itself rather than
  // re-derived at render: reading a ref's `current` during render is exactly the stale-read
  // hazard `react-hooks/refs` exists to catch, so the decision is made in the effect below and
  // only the already-decided state is read here.
  const [overlayBox, setOverlayBox] = useState<RefObject<HTMLElement | null> | null>(null);
  const boxFor = useCallback(
    (from: string, to: string) => {
      const scope = contentScope.current;
      return scope && scope.contains(from) && scope.contains(to) ? scope.ref : mainRef;
    },
    [],
  );
  // The router's committed path, for the URL mirrors (`lib/url/mirror`). A layout effect: Next
  // writes the address in an insertion effect at the same commit, before this runs, and every
  // page's mirror runs in a passive effect after it.
  useLayoutEffect(() => {
    setRoutePath(pathname);
    // The deck visit (`lib/decks/visit`): a Tuning tool's result stays for the visit to one deck.
    // Noted here and never cleared in the cleanup, which runs between EVERY two paths: clearing
    // there would end the visit on a move from `/decks/A` to `/decks/A/changes`.
    noteDeckRoute(pathname);
    return () => setRoutePath(null);
  }, [pathname]);
  // Which reporters are pending, and where each goes. A Map so a press that moves from one link to
  // another (only the last link stays pending) ends the first without ending the run.
  const pending = useRef(new Map<string, string>());
  // The same presses by their whole href, query kept: `pending` holds paths (the nav and the stall watch read paths), but a route
  // that draws by its query (`/decks?view=stats`) has to be told apart before its path is stripped.
  const hrefs = useRef(new Map<string, string>());
  const hrefOfPress = useCallback((to: string) => {
    const id = [...pending.current].reverse().find(([, path]) => path === to)?.[0];
    return (id && hrefs.current.get(id)) || to;
  }, []);
  const routeOfPress = useCallback((to: string, from: string) => pendingRouteFor(hrefOfPress(to), from), [hrefOfPress]);
  const running = useRef(false);
  // The run has been pending 400ms: from here any overlay route it points at shows at once.
  const due = useRef(false);
  // The run has been pending 120ms: from here a `soon` route it points at shows at once.
  const soonDue = useRef(false);
  const soonTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [shown, setShown] = useState<LoadingKey | null>(null);
  // The shown route's own shape (Stats loading R1, L1), kept with `shown` so a leaving screen fades as the shape it was.
  const [shownShape, setShownShape] = useState<"stats" | "deck" | undefined>(undefined);
  // The whole href the screen is for: a deck's skeleton reads its deck and its tab from it, since the address is still the old page's.
  const [shownHref, setShownHref] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const end = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (soonTimer.current) clearTimeout(soonTimer.current);
    soonTimer.current = null;
    running.current = false;
    due.current = false;
    soonDue.current = false;
    setTarget(null);
    // Shown: fade out over the committed page. Never shown: nothing to undo, and `leaving` with no screen
    // draws nothing. Not decided from a ref of `shown`: a mirror that lags the state is how a screen is left up.
    setLeaving(true);
  }, []);

  // Reports only record; the provider decides once per commit, in its own effect. A press that
  // moves from one link to another clears the first and sets the second in the same commit, and
  // deciding on each report would end the run on whichever reported first.
  const [reports, setReports] = useState(0);
  const report = useCallback<Reporter>(
    (id, href, isPending) => {
      const to = targetOf(href, pathname);
      if (isPending && to !== pathname) {
        pending.current.set(id, to);
        hrefs.current.set(id, href);
      } else {
        pending.current.delete(id);
        hrefs.current.delete(id);
      }
      noteNavTarget(id, isPending && to !== pathname ? href : null);
      setReports((n) => n + 1);
    },
    [pathname],
  );

  useEffect(() => {
    if (pending.current.size === 0) {
      if (running.current) end();
      return;
    }
    const last = [...pending.current.values()].at(-1)!;
    setTarget(last);
    const show = (to: string, route: Extract<PendingRoute, { kind: "overlay" }>) => {
      setShown(route.key);
      setShownShape(route.shape);
      setShownHref(hrefOfPress(to));
      setOverlayBox(boxFor(pathname, to));
    };
    if (running.current) {
      // A run that began on a kept route and moved to an overlay route after 400ms shows now.
      const route = routeOfPress(last, pathname);
      if (route.kind === "overlay" && (due.current || route.atPress || (route.soon && soonDue.current))) {
        show(last, route);
      } else if (!due.current) {
        // A press-time screen belongs to its own target: a run that moves on to one owing nothing yet drops it.
        setShown(null);
        setOverlayBox(null);
      }
      return;
    }
    running.current = true;
    // A new run owes nothing to the last one's screen, even one still fading out: it waits its
    // own 400ms, and a run into a kept route shows none (bar Help me choose from outside its place).
    setShown(null);
    setOverlayBox(null);
    setLeaving(false);
    // A route that owes its screen at press (Help me choose's form from inside its place) paints it now, not at 400ms.
    const atPress = routeOfPress(last, pathname);
    if (atPress.kind === "overlay" && atPress.atPress) show(last, atPress);
    soonTimer.current = setTimeout(() => {
      soonTimer.current = null;
      soonDue.current = true;
      if (pending.current.size === 0) return;
      const to = [...pending.current.values()].at(-1)!;
      const route = routeOfPress(to, pathname);
      if (route.kind === "overlay" && route.soon) show(to, route);
    }, OVERLAY_SOON_MS);
    timer.current = setTimeout(() => {
      timer.current = null;
      due.current = true;
      if (pending.current.size === 0) return;
      const to = [...pending.current.values()].at(-1)!;
      const route = routeOfPress(to, pathname);
      if (route.kind === "overlay") show(to, route);
    }, OVERLAY_AFTER_MS);
  }, [reports, pathname, end, boxFor, hrefOfPress, routeOfPress]);

  // Code-started navigations (`usePendingPush`) run in `CodePushes`, which this provider mounts,
  // rather than in the component that starts them: that component can unmount before the new page
  // commits (on Home's first run the import's own revalidation swaps the checklist holding the
  // replace flow for the dashboard), and a report it owned would end with it.
  const runPush = useRef<((href: string) => void) | null>(null);
  // A push asked for before `CodePushes` has registered (a click replayed as hydration finishes)
  // is held and run at registration rather than dropped: the page that asked has already closed
  // whatever started it, and a lost push would leave the reader nowhere.
  const queued = useRef<string | null>(null);
  const push = useCallback((href: string) => {
    if (runPush.current) runPush.current(href);
    else queued.current = href;
  }, []);
  const registerPush = useCallback((run: ((href: string) => void) | null) => {
    runPush.current = run;
    if (run && queued.current !== null) {
      const href = queued.current;
      queued.current = null;
      run(href);
    }
  }, []);
  const context = useMemo(
    () => ({ report, pathname, push, registerContentScope }),
    [report, pathname, push, registerContentScope],
  );

  const onLeft = useCallback(() => {
    setShown(null);
    setOverlayBox(null);
    setLeaving(false);
  }, []);

  // The words follow the last press while the screen is up, and hold once the run has ended.
  // The stuck-loader diagnostic: a navigation still pending `STALL_AFTER_MS` after it started sends
  // one report, and every new one lets the next hang report again.
  const leftFrom = useRef(pathname);
  // The effects below key on whether the switch is on, never on the config object: a layout
  // re-render (a refresh, a revalidating action) hands a new one, and that is not a navigation.
  const stallOn = stall !== null;
  const stallRef = useRef(stall);
  useEffect(() => {
    stallRef.current = stall;
  }, [stall]);
  useEffect(() => {
    if (!stallOn) return;
    watchFetches();
    // A browser Back or Forward is a navigation no press reports, so it starts one here: a page it
    // lands in a loading screen is then timed, matched and reported as its own.
    window.addEventListener("popstate", newNavigation);
    return () => window.removeEventListener("popstate", newNavigation);
  }, [stallOn]);
  useEffect(() => {
    if (target === null) return;
    pressStarted(target);
    const config = stallRef.current;
    const stop = config ? watchStall({ kind: "pending", from: leftFrom.current, to: target, config }) : null;
    return () => {
      stop?.();
      pressSettled();
    };
  }, [target, stallOn]);
  useEffect(() => {
    leftFrom.current = pathname;
  }, [pathname]);

  // A screen up with no navigation pending and not already leaving is an orphan: it leaves now and says so once
  // (`useOrphanGuard`).
  const takeDown = useCallback(() => setLeaving(true), []);
  useOrphanGuard(shown !== null && target === null && !leaving, pathname, stall, takeDown);

  const lastRoute = target ? pendingRouteFor(target, pathname) : null;
  const screen = shown && lastRoute?.kind === "overlay" ? lastRoute.key : shown;
  // Stats loading R1 (L1): the route's own shape, where it has one.
  const shape = shown ? shownShape : undefined;

  // `aria-busy` and `inert` on whichever element the screen actually covers — the shell's own
  // <main> normally (by ref: two set routes render a nested <main> of their own, and a selector
  // would find the wrong one, audit correction 2), or a registered content scope's own element
  // when the run is confined to it, so a shared head above that element stays interactive.
  // `inert` because the screen blocks only the pointer: without it a keyboard could still Tab
  // into the page it covers and press a link there. The rail and tab bar stay live either way,
  // as a press there moves the run to its own target.
  const busy = shown !== null && !leaving;
  // The element busy/inert currently lands on, kept so a RETARGET — a run still escalated when
  // its box moves from a registered scope to `mainRef` or back, which happens when the pressed
  // link moves from inside a scope to outside it (or the reverse) before the run ends — clears
  // the PREVIOUS element rather than abandoning it mid-busy. Without this the old element kept
  // `aria-busy`/`inert` forever once `overlayBox` changed out from under it: the effect only
  // ever cleared whatever it currently pointed to, never what it had just stopped pointing to.
  const busyElRef = useRef<HTMLElement | null>(null);
  // The page's layers outside <main> (`COVERED_WITH_MAIN`, the deck toast stack) made inert with it, kept so the run's
  // end clears exactly the ones it set.
  const coveredRef = useRef<HTMLElement[]>([]);
  useEffect(() => {
    const prev = busyElRef.current;
    // Written to the plain ref immediately, and every mutation below reads it back from
    // there rather than from `overlayBox`/`mainRef` directly: those are hook-tracked values,
    // and `react-hooks/immutability` (rightly) refuses a direct property write on anything
    // read straight off one, even though what is actually being mutated is the DOM element a
    // ref merely points to.
    busyElRef.current = busy ? (overlayBox ?? mainRef).current : null;
    const next = busyElRef.current;
    if (prev && prev !== next) {
      prev.removeAttribute("aria-busy");
      prev.inert = false;
    }
    if (next) {
      next.setAttribute("aria-busy", "true");
      next.inert = true;
    }
    // Only when the screen covers <main> itself: a run confined to a registered scope leaves the rest of the page live.
    // Written as the attribute (what `.inert` reflects to in a browser), which a toast clock's `closest("[inert]")` reads.
    for (const el of coveredRef.current) el.removeAttribute("inert");
    coveredRef.current =
      next && next === mainRef.current
        ? Array.from(document.querySelectorAll<HTMLElement>(`[${COVERED_WITH_MAIN}]`))
        : [];
    for (const el of coveredRef.current) el.setAttribute("inert", "");
    // Only while the screen covers <main> itself, as above.
    if (!next || next !== mainRef.current) return;
    // A layer that mounts (or remounts as a new element) WHILE covered, such as a toast whose action resolves under
    // the screen, is caught as it arrives and tracked with the rest, so the run's end frees it too.
    const cover = (el: Element) => {
      if (!(el instanceof HTMLElement) || !el.hasAttribute(COVERED_WITH_MAIN) || coveredRef.current.includes(el)) return;
      el.setAttribute("inert", "");
      coveredRef.current.push(el);
    };
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "attributes") cover(r.target as Element);
        for (const node of r.addedNodes) {
          if (!(node instanceof Element)) continue;
          cover(node);
          for (const el of node.querySelectorAll(`[${COVERED_WITH_MAIN}]`)) cover(el);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: [COVERED_WITH_MAIN] });
    return () => observer.disconnect();
  }, [busy, overlayBox]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    if (soonTimer.current) clearTimeout(soonTimer.current);
  }, []);

  return (
    <Report.Provider value={context}>
      <PendingTarget.Provider value={target}>
      <StallContext.Provider value={stall}>
      <CodePushes register={registerPush} />
      <MainRef.Provider value={mainRef}>
        {children}
        {screen ? (
          <PendingOverlay
            screen={screen}
            shape={shape}
            href={shownHref}
            leaving={leaving}
            box={overlayBox ?? mainRef}
            onLeft={onLeft}
          />
        ) : null}
      </MainRef.Provider>
      </StallContext.Provider>
      </PendingTarget.Provider>
    </Report.Provider>
  );
}

/**
 * Runs the provider's code-started pushes. Each push is a transition, and this reports it the way a
 * link's reporter does; it is mounted by the provider, so it outlives whatever page started it.
 */
function CodePushes({ register }: { register: (run: ((href: string) => void) | null) => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  useReportPending(target ?? "", pending && target !== null);
  // A layout effect, so the runner is in place before any replayed or effect-started push.
  useLayoutEffect(() => {
    register((href: string) => {
      setTarget(href);
      startTransition(() => router.push(href));
    });
    return () => register(null);
  }, [register, router]);
  return null;
}

/**
 * The shell's <main>. It holds the ref the overlay sets `aria-busy` on, and wraps the page in the
 * page-load fallback (audit correction 1): on a direct load or a refresh the page streams in behind
 * the route's loading screen; on a client navigation this boundary has already resolved, so the old
 * page stays up and the pip, the track and the overlay carry the wait. The boundary is NOT keyed on
 * the pathname, since re-keying it would remount it and show the fallback on every navigation.
 */
export function ShellMain({ className, children }: { className: string; children: ReactNode }) {
  const ref = useContext(MainRef);
  return (
    <main ref={ref} className={className}>
      <Suspense fallback={<ShellLoading />}>{children}</Suspense>
    </main>
  );
}

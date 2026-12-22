"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { overPageCount } from "../../lib/moments/hold";
import { deploymentsDiffer, skewCovered } from "../../lib/skew/skew";

/** Two returns closer together than this are one: a return fires both `visibilitychange` and `focus`. */
export const RETURN_REFRESH_GAP_MS = 10_000;
/** How long the server has to answer before the page is left as it is. */
const REACH_TIMEOUT_MS = 5_000;

/** Whether something is open over the page: a redraw could take it away (a note already marked read, a tour's stop). */
function covered(): boolean {
  const { locks, holds } = overPageCount();
  return locks > 0 || holds > 0 || document.querySelector('[aria-modal="true"], [role="dialog"], [role="menu"]') !== null;
}

/**
 * Whether a refresh would redraw the page rather than load it again. Next loads the whole page when it cannot fetch the
 * refresh (offline, that is the offline screen) and when another build answers it, which it can once Skew Protection no
 * longer serves this tab its own. Reloading for a new build is `SkewGuard`'s, which waits for typed text.
 */
async function wouldRedraw(deploymentId: string | null): Promise<boolean> {
  if (!navigator.onLine) return false;
  try {
    const res = await fetch("/api/live", { cache: "no-store", signal: AbortSignal.timeout(REACH_TIMEOUT_MS) });
    if (!res.ok) return false;
    const live = (await res.json()) as { deploymentId?: string | null };
    return skewCovered(performance.timeOrigin, Date.now()) || !deploymentsDiffer(deploymentId, live.deploymentId);
  } catch {
    // silent-catch: expected: offline. A phone waking on a weak signal: the page stays, and the next return asks again.
    return false;
  }
}

/**
 * Redraws the page when the reader comes back to the app, so what moved while it was away is there without a reload: an
 * installed app on an iPhone has no pull to refresh. Draws nothing. Filters and typed text are the client's own state,
 * which a refresh keeps, and the reader keeps their place.
 */
export function RefreshOnReturn({ deploymentId = null, awayMs = 0, plainOnly = false }: {
  /** The build that drew the page (`VERCEL_DEPLOYMENT_ID`), or null on a local server. */
  deploymentId?: string | null;
  /** How long the reader must have been away, for a page whose own drawing marks its news seen. */
  awayMs?: number;
  /** Only while the address names no `?view=`: the page flips views without the server. */
  plainOnly?: boolean;
}) {
  const router = useRouter();
  const last = useRef(0);
  const leftAt = useRef<number | null>(null);
  // The search the router last fetched the page under. Read as the page first renders, before an effect can rewrite it.
  const [drawnSearch] = useState(() => (typeof window === "undefined" ? "" : window.location.search));
  const fetched = useRef(drawnSearch);
  useEffect(() => {
    let mounted = true;
    const held = () => covered() || (plainOnly && new URLSearchParams(window.location.search).has("view"));
    const onLeave = () => {
      leftAt.current ??= Date.now();
    };
    const onReturn = async () => {
      if (document.visibilityState !== "visible") return onLeave();
      const now = Date.now();
      const away = leftAt.current === null ? 0 : now - leftAt.current;
      leftAt.current = null;
      if (away < awayMs || held()) return;
      const before = last.current;
      if (now - before < RETURN_REFRESH_GAP_MS) return;
      last.current = now;
      if (!(await wouldRedraw(deploymentId))) {
        last.current = before;
        return;
      }
      // Asked again: a press may have opened something, or left the page, while the server was answering.
      if (!mounted || held()) return;
      // A search written without the router (`mirrorUrl`: a filter, a stripped parameter) reads to Next's refresh as a
      // new page, which it opens at the top. Handing the router the address first keeps the reader's place.
      const { pathname, search, hash } = window.location;
      if (search !== fetched.current) router.replace(`${pathname}${search}${hash}`, { scroll: false });
      fetched.current = search;
      router.refresh();
    };
    // Both: a phone switching apps changes visibility, a desktop window can lose and regain focus while still visible.
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("blur", onLeave);
    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("blur", onLeave);
    };
  }, [router, deploymentId, awayMs, plainOnly]);
  return null;
}

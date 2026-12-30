"use client";

// Reloads an open tab for a hotfix, or after a chunk or Server Action of ours has already failed. A release by itself
// reloads nothing: the tab stays on the version it loaded until the app is opened fresh (`lib/skew/skew.ts` has the
// decisions, `lib/skew/hotfix.ts` how a release says it is a hotfix). It draws nothing.
//
// When a tab becomes visible, and when it moves to another page, it asks `/api/live` (no database read) for the live
// build's hotfix level. A pending reload fires at the first moment that loses nothing: a route change, or a return or a
// blur with no field holding typed text and, for a hotfix, nothing open over the page.
import { captureClientError } from "../../lib/sentry/capture-client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import {
  CAUGHT_ERROR_EVENT,
  SKEW_CHECK_GAP_MS,
  SKEW_RELOAD_KEY,
  hotfixDue,
  isActionGone,
  isSkewError,
  mayReload,
  mayReloadNow,
  type Busy,
  type SkewCause,
} from "../../lib/skew/skew";
import { somethingOver } from "../../lib/moments/hold";
import { skewReloadHeld } from "../../lib/skew/hold";
import { HOTFIX_LEVEL } from "../../lib/skew/hotfix";
import { liveHotfix, stillServed } from "../../lib/skew/live";
import { skewReloadTarget } from "../../lib/skew/nav-target";

/**
 * The skew reload in flight: the address its document was aimed at, and when it started. The document replaces the
 * page within seconds; while this script still runs it has not landed, and the reader can move on meanwhile. A load that
 * never lands (aborted, offline, a cold deployment that never answers) is let go after RELOAD_INFLIGHT_MS, by `window.stop()`.
 */
let inFlight: { aim: string; at: number } | null = null;
const RELOAD_INFLIGHT_MS = 5 * 60_000;

/** The address a load is aimed at: path and search. The fragment is never sent to the server and never decides a load. */
function currentAddress(): string {
  return window.location.pathname + window.location.search;
}

/**
 * Reloads once under the loop guard; false when the guard refuses. A reload that lands mid-navigation (a chunk for the
 * target failed, or a blur from the press) goes to where the reader was headed: reloading in place would draw the page
 * they were leaving and drop the press.
 */
export function reloadForSkew(): boolean {
  if (!mayReload(() => window.sessionStorage.getItem(SKEW_RELOAD_KEY), Date.now())) return false;
  try {
    window.sessionStorage.setItem(SKEW_RELOAD_KEY, String(Date.now()));
  } catch {
    // silent-catch: expected: refusal: session storage refused, so the loop guard cannot be kept.
    return false;
  }
  const to = skewReloadTarget();
  inFlight = { aim: to ?? currentAddress(), at: Date.now() };
  if (to) window.location.assign(to);
  else window.location.reload();
  return true;
}

/**
 * The page keeps working while a reload loads, and the reload was aimed at the address of the moment it started: a
 * reader who moves meanwhile (a route, a search or a hash change, back or forward) would be pulled back to that address
 * when it lands, however long the load takes. Called on every address change: a reload aimed elsewhere is replaced by
 * one aimed at the current address (the loop guard has already counted this reload, so it does not count again), and
 * one aimed here is left alone. A hash-only change loads nothing. A load older than RELOAD_INFLIGHT_MS, counted from its
 * first start, is stopped, never re-aimed or fired: the reader is somewhere else by then, and the next route change
 * decides afresh.
 */
export function retargetReload(): boolean {
  if (!inFlight) return false;
  if (Date.now() - inFlight.at > RELOAD_INFLIGHT_MS) {
    inFlight = null;
    window.stop();
    return false;
  }
  const here = currentAddress();
  if (here === inFlight.aim) return true;
  // The start stays: the safety release counts from the first load, so a reader who keeps changing the address cannot
  // keep one alive. Path and search only: assigning a URL equal to the current one, fragment included, is a fragment
  // navigation that loads nothing.
  inFlight = { aim: here, at: inFlight.at };
  window.location.assign(here);
  return true;
}

/** A focused field holding something typed. An empty focused field (a sign-in page autofocuses one) loses nothing. */
function isMidInput(el: Element | null): boolean {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value !== "";
  if (el instanceof HTMLSelectElement) return true;
  return el instanceof HTMLElement && el.isContentEditable && (el.textContent ?? "") !== "";
}

const NON_TEXT = new Set(["hidden", "submit", "button", "reset", "checkbox", "radio", "range", "color", "file", "image"]);

/**
 * Text sitting in any field on the page, in a form or not. Not a comparison with `defaultValue`: React keeps a
 * controlled field's `value` attribute in step with what was typed, so such a field always reads as unchanged.
 * A search box prefilled from the address holds a pending reload until the next route change, which is the cost
 * of never guessing whether typed text matters.
 */
function anyTypedText(): boolean {
  for (const el of Array.from(document.querySelectorAll("input, textarea"))) {
    if (el instanceof HTMLInputElement && NON_TEXT.has(el.type)) continue;
    if ((el as HTMLInputElement | HTMLTextAreaElement).value !== "") return true;
  }
  return false;
}

function busy(): Busy {
  return { editing: isMidInput(document.activeElement), dirtyForm: anyTypedText(), held: skewReloadHeld(), over: somethingOver() };
}

export function SkewGuard({ deploymentId }: { deploymentId: string | null }) {
  const pathname = usePathname();
  const pending = useRef<SkewCause | null>(null);
  // A freshly loaded document is current, so the first check waits out the gap rather than running on mount.
  const lastCheck = useRef(0);
  const firstPath = useRef(pathname);
  const checkNow = useRef<(() => Promise<void>) | null>(null);

  // A route change leaves the page anyway, so a pending reload may fire. With none pending it is a moment to ask.
  useEffect(() => {
    if (pathname === firstPath.current) return;
    firstPath.current = pathname;
    if (retargetReload()) return;
    if (pending.current && navigator.onLine && mayReloadNow(busy(), "route", pending.current)) reloadForSkew();
    else void checkNow.current?.();
  }, [pathname]);

  useEffect(() => {
    if (!deploymentId) return;
    lastCheck.current = Date.now();
    const settle = (trigger: "detected" | "blur") => {
      const cause = pending.current;
      // Offline, a reload would put the offline screen over a page that still reads.
      if (!cause || !navigator.onLine || !mayReloadNow(busy(), trigger, cause)) return;
      // Refused by the loop guard: drop the verdict, so the next check re-reads the server instead of
      // reloading on every blur for a level a reload did not clear.
      if (!reloadForSkew()) pending.current = null;
    };
    let asking = false;
    const check = async () => {
      if (document.visibilityState !== "visible" || asking) return;
      // Already due, and held back by typed text or an open sheet: the return is another moment to try.
      if (pending.current) return settle("detected");
      const now = Date.now();
      if (now - lastCheck.current < SKEW_CHECK_GAP_MS) return;
      asking = true;
      try {
        const live = await liveHotfix();
        // A gateway page mid-rollover is not JSON and not a failure to report: no verdict, the next check asks again.
        if (!live) return;
        lastCheck.current = now;
        if (hotfixDue(HOTFIX_LEVEL, live.level)) {
          // A failure reported meanwhile stays the cause: it does not wait for an open sheet.
          pending.current ??= "hotfix";
          settle("detected");
        }
      } catch (e) {
        captureClientError("shell.skew-live", e);
        // Offline or a failed read: no verdict and no stamp, so the next return or page move asks again.
      } finally {
        asking = false;
      }
    };
    checkNow.current = check;
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const onFocusOut = () => {
      // After the browser has moved focus, so a jump between two fields is not a blur.
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => settle("blur"), 0);
    };
    // A failed chunk or action is skew only while online (offline it is the network), and it waits for typed text
    // the same way a hotfix does.
    const onSkewError = async (error: unknown) => {
      if (!navigator.onLine) return;
      if (isActionGone(error)) {
        // Only on a tab Vercel no longer serves: on a served one the same error is Next's own, and a reload mends nothing.
        const served = await stillServed(deploymentId).catch(() => {
          // silent-catch: expected: offline. No verdict; the next failed press asks again.
          return true;
        });
        if (served) return;
      } else if (!isSkewError(error)) return;
      pending.current = "error";
      settle("detected");
    };
    const onError = (e: ErrorEvent) => void onSkewError(e.error ?? e.message);
    const onRejection = (e: PromiseRejectionEvent) => void onSkewError(e.reason);
    // The errors components catch themselves (`captureClientError`), which never reach the two above.
    const onCaught = (e: Event) => void onSkewError((e as CustomEvent<unknown>).detail);
    // Any address change, not only a new pathname: opening a card or a filter writes the search or hash, which a load
    // already aimed at the old address would undo. The Navigation API sees every one (history writes, back, forward).
    const nav = (window as unknown as { navigation?: EventTarget }).navigation;
    const onAddress = () => void retargetReload();
    nav?.addEventListener("currententrychange", onAddress);
    document.addEventListener("visibilitychange", check);
    document.addEventListener("focusout", onFocusOut);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener(CAUGHT_ERROR_EVENT, onCaught);
    return () => {
      checkNow.current = null;
      clearTimeout(blurTimer);
      nav?.removeEventListener("currententrychange", onAddress);
      document.removeEventListener("visibilitychange", check);
      document.removeEventListener("focusout", onFocusOut);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener(CAUGHT_ERROR_EVENT, onCaught);
    };
  }, [deploymentId]);

  return null;
}

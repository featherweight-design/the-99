"use client";

// The ✕ on a What's new item (Home's rows and lead story) and a Waiting on you row (Hugh's ruling 2026-10-27, the
// menu-home plan's product call 6). It ENDS the row's action line (small items board `Dismiss-X`, `.x4`), after the
// press: 44px square on a phone, 32px from desktop with a coarse pointer's 44px hit. The press hides the item at once
// and for good (`dismissFeedItemAction`, `feed_dismissals`); a failed write puts it back with the toast. It answers
// nothing.
import { captureClientError } from "../../lib/sentry/capture-client";
import { useRef, useState, type ReactNode } from "react";
import { dismissFeedItemAction } from "../../app/feed-dismiss-actions";
import { clearInSlices } from "./clear-slices";
import { feedCopy } from "../../lib/copy/feed";
import { personAttrs, type PersonParts } from "../../lib/person-name";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { held } from "../ui/pending-mark";

const d = feedCopy.home.dismiss;

/** A coarse pointer's 44px hit, centred on the box (TOUCH_HIT's pseudo-element): only the 32px desktop box needs it. */
const HIT =
  "relative pointer-coarse:after:absolute pointer-coarse:after:left-1/2 pointer-coarse:after:top-1/2 pointer-coarse:after:h-[44px] pointer-coarse:after:w-[44px] pointer-coarse:after:-translate-x-1/2 pointer-coarse:after:-translate-y-1/2 pointer-coarse:after:content-['']";

/**
 * Focuses the ✕ that follows a keyboard dismiss with its ring showing, as the boards draw it (Row-States). A pointer press
 * moves focus without the ring (`useFeedDismiss`). `:focus-visible` does not match a scripted focus, and
 * `focus({ focusVisible })` is not supported everywhere, so the ring rides a `data-ring` marker cleared on blur. A fallback (the section's head) takes focus plainly, never this.
 */
export function ringFocus(el: HTMLElement): void {
  el.dataset.ring = "";
  el.addEventListener("blur", () => delete el.dataset.ring, { once: true });
  el.focus();
}

export function DismissButton({ title, onPress, disabled = false, className = "", label, margin = "ml-auto mr-[-10px] md:mr-[-6px]" }: {
  /** A row that names someone else carries `PersonParts`: the ✕'s name is marked with it. */
  title: string | PersonParts; onPress: (from: HTMLElement) => void; disabled?: boolean;
  /** The lead's phone nudge (`.d4n.ph .ld .la .x4`, margin-top −2px). */
  className?: string;
  /** The accessible name in full, in place of "Hide “title”": the offer's ✕ (announcements call 3) hides no item. */
  label?: string;
  /** The box's margins: by default it ends an action line; the offer line sets its own (`.ofr .x4`, `.ofo .hd .x4`). */
  margin?: string;
}) {
  // The ring is an outline (forced-colors mode repaints it in a system color), a 32px square centred on the ✕ at both
  // widths (focus rule, icon class): 6px inside the phone's 44px box, on the desktop's 32px box.
  return (
    <button
      type="button"
      data-feed-dismiss
      {...personAttrs(
        { "aria-label": label ?? d.aria(title) },
        `z-[1] ${margin} flex h-[44px] w-[44px] flex-none cursor-pointer md:h-[32px] md:w-[32px] items-center justify-center rounded-[8px] border-0 bg-transparent p-0 text-[13px] focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-[color:var(--accent)] focus-visible:-outline-offset-[6px] md:focus-visible:outline-offset-0 data-[ring]:outline-2 data-[ring]:outline-solid data-[ring]:outline-[color:var(--accent)] data-[ring]:-outline-offset-[6px] md:data-[ring]:outline-offset-0 text-[color:var(--fg-muted)] hover:text-[color:var(--fg)] aria-disabled:cursor-default ${HIT} ${className}`,
      )}
      {...held(disabled)}
      onClick={(e) => {
        if (disabled) return;
        onPress(e.currentTarget);
      }}
    >
      <span aria-hidden>✕</span>
    </button>
  );
}

/**
 * Where focus goes when `from` leaves with its row: the next enabled ✕ in its scope (`data-dismiss-scope`, the section
 * that holds every row it could move to, across Today and Earlier), else the one before; null when there is none. A ✕
 * held while an answer is out (`aria-disabled`, or native `disabled`) is passed over.
 */
export function nextDismiss(from: HTMLElement): HTMLElement | null {
  const scope = from.closest("[data-dismiss-scope]");
  if (!scope) return null;
  const all = [...scope.querySelectorAll<HTMLButtonElement>("[data-feed-dismiss]")];
  const at = all.indexOf(from as HTMLButtonElement);
  const enabled = (b: HTMLButtonElement) => b !== from && !b.disabled && b.getAttribute("aria-disabled") !== "true";
  return all.slice(at + 1).find(enabled) ?? all.slice(0, Math.max(at, 0)).reverse().find(enabled) ?? null;
}

/**
 * The keys this visit hid, and the press. Focus lands on the next enabled ✕ in the scope (`nextDismiss`, else `fallback`); `onChange` reports each hide and
 * its undo, for a count kept elsewhere (the lead's, in What's new's head), since
 * the pressed one leaves with its row. The action revalidates Home and /friends, so the page it was pressed on is
 * redrawn with the shell's counts; on a refusal or a throw the row comes back and the toast says so.
 */
export function useFeedDismiss(fallback?: () => HTMLElement | null, onChange?: (key: string, on: boolean) => void): {
  hidden: ReadonlySet<string>;
  /** `move: false` hides the row without moving focus: a press made elsewhere, after the reader moved on (the answer sheet's late Clear). */
  dismiss: (key: string, from: HTMLElement, move?: boolean, keys?: readonly string[], onOk?: () => void) => void;
  /** Hides (or brings back) many rows at once, writing nothing: Clear all owns its write, its Undo and its focus. */
  hideMany: (keys: readonly string[], on: boolean) => void;
  toast: ReactNode;
} {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const [toast, setToast] = useState<SocialToastState | null>(null);
  const seq = useRef(0);
  const put = (key: string, on: boolean) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });
    onChange?.(key, on);
  };
  /**
   * `keys`: every stored item the row stands for, when it stands for more than its own (a rolled trade match, Cart on
   * your wishlist Q1); they go for good (in slices one write takes), and the row (`key`) comes back if it fails.
   * `onOk` runs once the write answered ok, never for a refused one (an analytics send, `release_dismissed`).
   */
  function dismiss(key: string, from: HTMLElement, move = true, keys: readonly string[] = [key], onOk?: () => void) {
    const next = nextDismiss(from);
    // The ring follows focus only for a keyboard press, which leaves the pressed ✕ `:focus-visible`: after a tap or a click it
    // lands on the next row's ✕ unasked (walkthrough 4.5), so focus moves there plainly.
    const ring = from.matches(":focus-visible");
    put(key, true);
    if (move) requestAnimationFrame(() => (next ? (ring ? ringFocus(next) : next.focus()) : fallback?.()?.focus()));
    void (keys.length > 1 ? clearInSlices(keys) : dismissFeedItemAction(key))
      .then((r) => {
        if (!r.ok) throw new Error(r.reason);
        onOk?.();
      })
      .catch((e) => {
        // The feed going off for this reader meanwhile is a refusal, not a fault; an invalid key is a bug worth seeing.
        if (!(e instanceof Error && e.message === "off")) captureClientError("feed.dismiss", e);
        put(key, false);
        setToast({ id: ++seq.current, text: d.failed });
      });
  }
  const hideMany = (keys: readonly string[], on: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (on) next.add(k);
        else next.delete(k);
      }
      return next;
    });
  return { hidden, dismiss, hideMany, toast: <SocialToast toast={toast} onDone={() => setToast(null)} /> };
}

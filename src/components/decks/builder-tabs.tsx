"use client";
// BuilderTabs — the decklist, Analysis, Tuning, Games and Versions as peers, per design
// table §1. Every cell is a tab over a panel in this document: Versions used to
// be a link to a route of its own, which made it the one cell that took the deck
// off screen.
//
// Sits in the main column, not a rail: the whole point of the overhaul is that
// discovery is a room you walk into rather than a drawer beside the deck. The
// counts live in the accessible names as well as the text, because "99" beside
// "Consider" is only a number until you know what it counts.

// Declared outside this module so a server route can read the URL parameter that
// names a tab without importing a client module to do it.
export type { BuilderView } from "../../lib/decks/builder-view";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { BuilderView } from "../../lib/decks/builder-view";
import { DECK_TABS_BAR_ATTR } from "./deck-pinned-well";
import type { TargetId } from "../../lib/discovery/targets";
import { TargetBox } from "../discovery/targets-provider";
import { AWAY_AFTER_PX, BACK_AFTER_PX } from "../../lib/ui/quick-return";
import { RIDES_HEADER, UNDER_HEADER } from "../ui/under-header";

export interface BuilderTabSpec {
  id: BuilderView;
  label: string;
  /** Omitted when there is nothing to count. A bare label renders instead. */
  count?: number;
  accessibleName: string;
}

interface BuilderTabsProps {
  tabs: readonly BuilderTabSpec[];
  view: BuilderView;
  onViewChange: (view: BuilderView) => void;
  /** The desktop toolbar rides the same row, pushed right. Mobile draws it below. */
  children?: React.ReactNode;
  /** A moment's anchor on one tab (discovery R1, on Tuning since tool discovery B2: the Tuning tab carries M2, and M3 and M4 when their shortcut is
   *  not drawn): its ref, and the describedby the bubble sets while it shows. */
  anchor?: { view: BuilderView; ref: (el: HTMLElement | null) => void; describedBy?: string };
  /** A tour's target on a tab (the deck tour's four tab stops), drawn over the tab's own box. */
  targets?: Partial<Record<BuilderView, TargetId>>;
  /** R4 D1: the deck panel's All · Shopping · Stats · Notes switch, always drawn in the tab bar on the deck tab.
   *  Desktop: the right end of the tab row. Phone: its own full-width row. */
  pinned?: React.ReactNode;
}

function Tab({
  id, panelId, label, count, selected, onSelect, accessibleName, anchorRef, describedBy, target,
}: {
  id: string;
  panelId: string;
  label: string;
  count?: number;
  selected: boolean;
  onSelect: () => void;
  accessibleName: string;
  anchorRef?: (el: HTMLElement | null) => void;
  describedBy?: string;
  target?: TargetId;
}) {
  return (
    <button
      ref={anchorRef}
      aria-describedby={describedBy}
      type="button"
      role="tab"
      id={id}
      aria-selected={selected}
      // Only the selected tab names a panel. The other panels are unmounted while
      // this one is up, so a standing aria-controls would point every inactive
      // tab at an element that is not in the document.
      aria-controls={selected ? panelId : undefined}
      aria-label={accessibleName}
      // Roving tabindex: the tablist is one tab stop and the arrows move within
      // it, which is the ARIA tabs contract. Dropping the inactive tab from the
      // tab order without the arrows would leave it unreachable by keyboard.
      tabIndex={selected ? 0 : -1}
      onClick={onSelect}
      // The idle border is transparent rather than absent so selecting a tab
      // does not shift the bar by 2px.
      className={`${target ? "relative " : ""}flex flex-1 items-baseline justify-center gap-[6px] whitespace-nowrap min-h-[44px] md:flex-none md:justify-start pb-[8px] md:pb-[10px] bg-transparent cursor-pointer border-0 border-b-2 border-solid ${
        selected ? "border-b-[color:var(--accent)]" : "border-b-transparent"
      }`}
    >
      <span
        className={`text-[13.5px] md:text-[14px] ${
          selected ? "font-semibold text-[color:var(--fg)]" : "font-medium text-[color:var(--fg-faint)]"
        }`}
      >
        {label}
      </span>
      {target && <TargetBox id={target} />}
      {typeof count === "number" && (
        <span
          aria-hidden
          className={`font-mono text-[11px] md:text-[12px] tabular-nums ${
            // A zero count is never accent, even on the active tab: accent is the
            // colour of something worth walking over to.
            selected && count > 0 ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-faint)]"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** Within this many px of the top the phone bar is always shown, once the cards have reached it (see `beforeCards`). */
const ALWAYS_SHOWN_PX = 120;

/** Tailwind's `max-md`: the widths where the bar steps away at all (`md:translate-y-0` pins it above). */
const PHONE_QUERY = "(width < 48rem)";

/**
 * The end of the deck, on a phone: how far a sticky bar sits above the slot it holds in the page, while any of that
 * slot shows above the line the bar sticks to; null anywhere else. A sticky bar that steps away keeps its box, so here
 * its slot rises into view empty. A bar moved down by exactly this much draws in that slot and rides up with the page
 * like any other row, already in place, with nothing to slide: one bar-height (its stepped-away place, behind the tab
 * bar) where the slot first shows, 0 once its sticky has let go. Hugh, 2026-12-12: at the end of the deck the bar is
 * already in place, it never slides into it (#3886 slid it in once the sticky let go, and the 8px rule before that
 * only at the foot).
 */
function endZoneShift(el: HTMLElement | null): number | null {
  const box = el?.parentElement;
  if (!el || !box || !window.matchMedia?.(PHONE_QUERY).matches) return null;
  const stuckBottom = window.innerHeight - (parseFloat(getComputedStyle(el).bottom) || 0);
  // The bar is the box's last row, so the box's content bottom is the bottom of the bar's slot.
  const slotBottom = box.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(box).paddingBottom) || 0);
  const below = slotBottom - stuckBottom;
  return below < el.offsetHeight ? Math.max(0, below) : null;
}

/**
 * The top of the deck, on a phone: true while the cards have not yet risen past the line the bar's top sticks to, so
 * the bar would stand over the deck's head and, at the top of the page, behind the deck tab bar still in flow at the
 * window's foot. Hugh, 2026-12-18: the search bar doesn't show until cards are in view. `start` is where the cards
 * begin; with none (or a desktop) the bar is never held back.
 */
function beforeCards(el: HTMLElement | null, start: Element | null): boolean {
  if (!el || !start || !window.matchMedia?.(PHONE_QUERY).matches) return false;
  const stuckTop = window.innerHeight - (parseFloat(getComputedStyle(el).bottom) || 0) - el.offsetHeight;
  return start.getBoundingClientRect().top >= stuckTop;
}

/**
 * On a phone the bar steps out of the way while the reader scrolls down the list and comes back on the first scroll up
 * (or near the top). At the end of the deck, where its slot shows, nothing slides: a shown bar stays, and one that had
 * stepped away is drawn in its slot, riding with the page into place and back out behind the tab bar on the way up.
 * Above the cards (`cardsStart`, where they begin) it stays away: it shows only once cards are in view.
 * Used by the Add a card dock; the deck tab bar stays pinned and does not use it.
 *
 * Returns the hidden state, `reveal` (focus: shown whatever the scroll) and `settle` (a bar that mounts again: shown,
 * unless the cards are not in view yet, when it starts away without sliding there).
 */
export function useHiddenOnScrollDown(
  bar: RefObject<HTMLElement | null>,
  cardsStart?: () => Element | null,
): [boolean, () => void, () => void] {
  // A deck page is server-rendered: with the cards to wait for, the bar starts away (a phone only: `md:translate-y-0`),
  // so the first paint at the top of a deck never draws it over the deck's head. `settle` shows it once cards are in view.
  const [hidden, setHidden] = useState(cardsStart !== undefined);
  const startRef = useRef(cardsStart);
  useLayoutEffect(() => {
    startRef.current = cardsStart;
  });
  // `pinned`: the end of the deck has set the bar's `translate` inline, over the classes. `handBack` clears that.
  // `settle`: see below.
  const state = useRef<{ hidden: boolean; pinned: boolean; handBack: () => void; settle: () => void }>({
    hidden: cardsStart !== undefined,
    pinned: false,
    handBack: () => {},
    settle: () => {},
  });
  // On arrival (or a remount) the bar takes its place with no transition: away above the cards, shown once they are in
  // view, never seen sliding to either. The transition comes back two frames on: one frame would run before the style
  // pass that draws the new place, and the browser would still slide it there.
  useLayoutEffect(() => {
    const s = state.current;
    s.settle = () => {
      const el = bar.current;
      const away = beforeCards(el, startRef.current?.() ?? null);
      if (el && away !== s.hidden && !s.pinned) {
        el.style.transition = "none";
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (!s.pinned) el.style.transition = "";
          }),
        );
      }
      s.hidden = away;
      setHidden(away);
    };
    s.settle();
  }, [bar]);
  const settle = useCallback(() => state.current.settle(), []);
  useEffect(() => {
    const s = state.current;
    let last = window.scrollY;
    const setAway = (away: boolean) => {
      s.hidden = away;
      setHidden(away);
    };
    const clear = (el: HTMLElement) => {
      el.style.translate = "";
      el.style.transition = "";
    };
    // A bar shown again while drawn in its slot (focus, or the top of a short page) steps to its stuck place with no
    // transition: the classes take over once they no longer move it, and nothing slides in the end of the deck.
    s.handBack = () => {
      const el = bar.current;
      if (!s.pinned) return;
      s.pinned = false;
      if (!el) return;
      el.style.translate = "";
      requestAnimationFrame(() => {
        if (!s.pinned) el.style.transition = "";
      });
    };
    // Draws a stepped-away bar `shift` px below its stuck place with no transition, or hands it back to its classes.
    const pin = (shift: number | null) => {
      const el = bar.current;
      if (!el) {
        s.pinned = false;
        return;
      }
      if (shift !== null) {
        el.style.transition = "none";
        el.style.translate = `0 ${shift}px`;
        s.pinned = true;
        return;
      }
      // A bar shown again is handed back once its classes have changed (the layout effect below).
      if (!s.pinned || !s.hidden) return;
      s.pinned = false;
      if (!window.matchMedia?.(PHONE_QUERY).matches) return clear(el);
      // Leaving the end of the deck upward: hold the stepped-away place its classes draw for one frame, then hand it
      // back, so the classes take over from the place they draw and no transition runs.
      el.style.translate = "0 100%";
      requestAnimationFrame(() => {
        if (!s.pinned) clear(el);
      });
    };
    const onScroll = () => {
      const y = window.scrollY;
      // Focus inside the bar keeps it: Tabbing down the page scrolls down to each control, and must not hide the one just reached.
      if (bar.current?.contains(document.activeElement)) {
        setAway(false);
        last = y;
        return;
      }
      // Above the cards it stays away. The reference follows, so crossing into the cards on the way down keeps it away
      // (the way down sends it away anyway) and the first scroll up from there brings it back.
      if (beforeCards(bar.current, startRef.current?.() ?? null)) {
        // From the end of the deck in one jump (Home, a short deck): its inline place goes, and the class draws it away.
        if (s.pinned) {
          s.pinned = false;
          const el = bar.current;
          if (el) {
            el.style.translate = "";
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                if (!s.pinned) el.style.transition = "";
              }),
            );
          }
        }
        setAway(true);
        last = y;
        return;
      }
      if (y < ALWAYS_SHOWN_PX) {
        setAway(false);
        last = y;
        return;
      }
      const shift = endZoneShift(bar.current);
      if (shift !== null) {
        // The end of the deck: a shown bar never steps away here, and an upward scroll does not slide a stepped-away one
        // in; it rides into its slot with the page. The travel counts again from wherever the reader leaves this stretch.
        last = y;
        pin(s.hidden ? shift : null);
        return;
      }
      pin(null);
      // The header's own travel (H4): 8px down from the highest point reached while shown sends the dock away, 12px up from
      // the lowest point reached while hidden brings it back, so the dock and the header leave and return on the same stretch of scroll. The
      // reference follows the extreme, never the last frame, so a slow drag still adds up.
      if (s.hidden) {
        if (y > last) last = y;
        else if (last - y >= BACK_AFTER_PX) {
          setAway(false);
          last = y;
        }
      } else if (y < last) last = y;
      else if (y - last >= AWAY_AFTER_PX) {
        setAway(true);
        last = y;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    // A rotation or a resized window moves the line the bar sticks to without a scroll, which can bring its slot into
    // view (or take it out) while the bar is away: the same check runs then too.
    window.addEventListener("resize", onScroll, { passive: true });
    // A tab, a switch or a fold moves where the cards begin without a scroll: the page's height changes, and the same
    // check runs.
    const grew = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => onScroll());
    grew?.observe(document.body);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      grew?.disconnect();
    };
  }, [bar]);
  // Runs once the classes have dropped the stepped-away `max-md:translate-y-full`, before the frame is drawn.
  useLayoutEffect(() => {
    if (!hidden) state.current.handBack();
  }, [hidden]);
  // Keyboard focus entering a bar that has slid away brings it back: a focused control must never sit off screen.
  const reveal = useCallback(() => {
    state.current.hidden = false;
    setHidden(false);
  }, []);
  return [hidden, reveal, settle];
}

export function BuilderTabs({ tabs, view, onViewChange, children, anchor, targets, pinned }: BuilderTabsProps) {
  return (
    <div
      // Pinned at both widths on the page's own ground, and never hidden (Hugh, 2026-12-05: a bar that slid away on a
      // scroll down drew over the header before it stuck, left an empty band once it had, and came back on a thumb's
      // jitter). On a phone it rides under the returned header (`--header-offset`, the quick-return header's room)
      // with the header (RIDES_HEADER, `useQuickReturn`): a `top` that jumped to the header's room while the header
      // was still arriving left a band of cards between the two.
      {...{ [DECK_TABS_BAR_ATTR]: "" }}
      {...RIDES_HEADER}
      className={`sticky ${UNDER_HEADER} z-[25] px-[16px] pt-[10px] md:top-0 md:px-[30px] md:pt-[12px]`}
      style={{ borderBottom: "1px solid var(--border)", background: "var(--bg)", boxShadow: pinned ? "0 6px 14px -10px rgba(0,0,0,.7)" : undefined }}
    >
      {/* The row, of which the tablist is one part: the version link and the
          toolbar are peers of it rather than children, because a tablist owns
          exactly the tabs that control this document's panels. */}
      <div className="flex flex-wrap items-baseline md:justify-between md:gap-x-[22px]">
        {/* ONE LINE, ALWAYS: a label never breaks. Under `md` the tabs share the row's width equally and
            never scroll at a phone's width (Hugh, 2026-11-15): only "Your deck" carries a count, so five labels fit
            390. The scroll box and its 4px pad stay as the safety for a narrower window (320), where five labels
            cannot fit and the row, not the page, scrolls; the pad also keeps the focus ring whole. From `md` they
            keep their own width beside the toolbar. */}
        <div
          className="-m-[4px] flex min-w-0 items-baseline max-md:flex-[1_1_100%] overflow-x-auto p-[4px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:m-0 md:flex-none md:gap-[22px] md:overflow-visible md:p-0"
          role="tablist"
          // Selection follows focus, which is the pattern's default for panels
          // that are all cheap to render.
          onKeyDown={(e) => {
            // Guarded rather than assumed: the handler is on the container, so any
            // focusable thing nested inside a tab would send its own arrow and
            // Home/End keys through here. Only a tab's keys are the tablist's to
            // act on.
            const tab = e.target as HTMLElement;
            if (tab.getAttribute("role") !== "tab") return;
            // The key came from a tab, so that tab is where the move starts —
            // reading the index off `view` instead would leave it at -1 for any
            // caller whose tabs do not contain the selected view.
            const current = tabs.findIndex((t) => `tab-${t.id}` === tab.id);
            if (current < 0) return;
            let next: number;
            if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (current + 1) % tabs.length;
            else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (current - 1 + tabs.length) % tabs.length;
            else if (e.key === "Home") next = 0;
            else if (e.key === "End") next = tabs.length - 1;
            else return;

            e.preventDefault();
            const id = tabs[next].id;
            onViewChange(id);
            document.getElementById(`tab-${id}`)?.focus();
          }}
        >
          {tabs.map((tab) => (
            <Tab
              key={tab.id}
              id={`tab-${tab.id}`}
              panelId={`panel-${tab.id}`}
              label={tab.label}
              count={tab.count}
              selected={view === tab.id}
              onSelect={() => onViewChange(tab.id)}
              accessibleName={tab.accessibleName}
              anchorRef={anchor?.view === tab.id ? anchor.ref : undefined}
              describedBy={anchor?.view === tab.id ? anchor.describedBy : undefined}
              target={targets?.[tab.id]}
            />
          ))}
        </div>
        {/* Desktop only: the toolbar shares the tab row, pushed right. At phone
            width it draws as its own row inside the panel body instead. */}
        {children && <div className="hidden md:flex ml-auto items-center gap-[12px] pb-[8px]">{children}</div>}
        {/* One mounting: its own full-width row on the phone (the tab row wraps it under), the right end of the tab row from `md`. */}
        {pinned && <div className="max-md:flex-[1_1_100%] max-md:pb-[10px] max-md:pt-[2px] md:flex md:items-center md:self-center md:pb-[6px]">{pinned}</div>}
      </div>
    </div>
  );
}

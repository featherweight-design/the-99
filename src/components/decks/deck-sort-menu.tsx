"use client";

// The `Sort · last played` trigger and its menu, at every width.
//
// The phone used to have no sort trigger and reached the order through the
// filter sheet (table §Ambiguities 2). The chassis gives sort its own trailing
// slot past a hairline on both forms (decision 11), so the sheet's sort group
// is retired and this is the one control for the value — which is why the
// trigger has to clear 44px on the compact form rather than staying at the
// desktop's 32.
//
// Not `FilterPanel`, which is the collection bar's control: its trigger is a
// 44px pill with a chevron and its own type scale, and every one of those is a
// property this surface draws differently. The menu below borrows the geometry
// the same surface already draws for the tile's overflow menu, which is the
// only menu the Decks frames specify.

import { useEffect, useId, useRef, useState } from "react";
import { Chevron } from "../ui/chevron";
import { refreshCopy } from "../../lib/copy/refresh";
import {
  DECK_SORT_LABELS,
  DECK_SORT_ORDER,
  deckSortHint,
  deckSortRow,
  reverseDeckSort,
  type DeckSort,
} from "../../lib/decks/sort";

export function DeckSortMenu({
  sort,
  onChange,
  arrange,
}: {
  sort: DeckSort;
  onChange: (next: DeckSort) => void;
  /** The `Arrange decks…` row under a hairline, with the count of decks it would arrange. */
  arrange?: OrderMenuAction;
}) {
  return (
    <OrderMenu
      value={sort}
      order={DECK_SORT_ORDER}
      labels={DECK_SORT_LABELS}
      // Bracket's two directions share one row (deck sort bracket B2): the row reads `Bracket`, the
      // chosen direction rides beside its check, and pressing it again flips the direction.
      rowLabels={{ bracket: refreshCopy.decks.sortBracket }}
      rowOf={deckSortRow}
      hintOf={deckSortHint}
      reverse={reverseDeckSort}
      // 208 rather than 186 so `Bracket  Highest first ✓` sits on one line with room at 390; 196 under 360, where
      // the trigger's right edge is 202px in and a wider menu would run off the left edge. Decks only (READINESS G2).
      menuWidth="w-[196px] min-[360px]:w-[208px]"
      triggerLabel={refreshCopy.decks.sort}
      heading={refreshCopy.filters.sortHeading}
      onChange={onChange}
      action={arrange}
    />
  );
}

/** One extra `menuitem` after the options, past a hairline (C6). Not a choice: it has no check. */
export type OrderMenuAction = { label: string; count: number; onSelect: () => void };

const TRIGGER_CHASSIS =
  "flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent p-0 font-sans text-[12.5px] font-medium text-[color:var(--fg-body)] min-[1000px]:h-[32px] min-[1000px]:w-auto min-[1000px]:px-[14px]";
const TRIGGER_MD =
  "flex h-[44px] w-[44px] flex-none cursor-pointer items-center justify-center rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-transparent p-0 font-sans text-[12.5px] font-medium text-[color:var(--fg-body)] md:h-[32px] md:w-auto md:px-[14px]";

/**
 * The trigger and menu for any closed set of orders: `/decks`' sort, and the precon list's.
 * `triggerLabel` words the trigger from the current option's label.
 */
export function OrderMenu<T extends string>({
  value: sort,
  order,
  labels,
  triggerLabel,
  heading,
  onChange,
  wideFrom = "chassis",
  action,
  pill,
  rowLabels,
  rowOf = (v: T) => v,
  hintOf = () => undefined,
  reverse = () => null,
  menuWidth = "w-[186px]",
}: {
  value: T;
  order: readonly T[];
  labels: Readonly<Record<T, string>>;
  triggerLabel: (label: string) => string;
  heading: string;
  onChange: (next: T) => void;
  /** Where the trigger widens to its labelled form: the chassis's 1000px, or `md` on a route whose
   *  chassis goes wide there (the precon list). */
  wideFrom?: "chassis" | "md";
  /** An optional last row, past a hairline, in the menu's roving focus. */
  action?: OrderMenuAction;
  /** A labelled pill at every width, for a surface with no filter chassis: the caller's trigger classes (its
   *  size and place in its own row) and the menu's anchor classes. The trigger reads `triggerLabel` and a chevron. */
  pill?: { trigger: string; menu: string };
  /** A row's own label where it differs from the trigger's (a row that carries a direction). */
  rowLabels?: Partial<Record<T, string>>;
  /** The row a value is drawn on, for values that share a row (two directions of one order). Identity by default. */
  rowOf?: (value: T) => T;
  /** The words beside the chosen row's check: the direction, for an order that has one. */
  hintOf?: (value: T) => string | undefined;
  /** What pressing the chosen row again picks: the other direction, or null to keep the value. */
  reverse?: (value: T) => T | null;
  /** The menu's width class. */
  menuWidth?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  // Roving focus, matching `SortMenu` and `AccountMenu`: `role="menu"` promises
  // ↑/↓ navigation with exactly one tabbable option, and a menu that only
  // answered Escape would be making a promise the keyboard does not keep.
  const [active, setActive] = useState(0);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    // `pointerdown` rather than `mousedown`, matching `SortMenu` and
    // `AccountMenu`: on touch the latter only arrives after the gesture ends.
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Focus is inside the menu by now; dismissing without handing it back
      // would drop the reader at the top of the document.
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Opening lands on the order already in force rather than the first row, so
  // ↓ moves to the one the reader would choose next. `active` follows from the
  // option's own `onFocus`, which fires on this programmatic focus too.
  const selectedIndex = order.indexOf(rowOf(sort));
  useEffect(() => {
    if (!open) return;
    items.current[selectedIndex]?.focus();
  }, [open, selectedIndex]);

  const rows = order.length + (action ? 1 : 0);
  function move(delta: number) {
    const next = (active + delta + rows) % rows;
    setActive(next);
    items.current[next]?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const to =
      e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : e.key === "Home" ? "first" : e.key === "End" ? "last" : null;
    if (to === null) return;
    e.preventDefault();
    if (to === "first") return move(-active);
    if (to === "last") return move(rows - 1 - active);
    move(to);
  }

  // Visible at every width: the chassis gives sort its own trailing slot past a
  // hairline on both forms (decision 11), so the phone no longer reaches it
  // through the filter sheet.
  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        // 44px on the compact form, 32 on the wide one, switching at the
        // CHASSIS breakpoint rather than Tailwind's `sm`. `sm:` is 640 and the
        // chassis is compact to 999, so an `sm:h-[32px]` would drop the target
        // through the floor across the whole 640-999 band — where this is the
        // only route to the sort.
        // Named for assistive tech at every width; the words are drawn only
        // where they fit. At 320px the compact row is search, Filters and this
        // — three controls that cannot also carry "Sort · last played" without
        // wrapping, which decision 18 forbids outright — so compact draws the
        // glyph alone in a 44px square and wide draws the full label at 32px.
        aria-label={triggerLabel(labels[sort])}
        className={pill ? pill.trigger : wideFrom === "md" ? TRIGGER_MD : TRIGGER_CHASSIS}
      >
        {pill ? (
          <>
            {triggerLabel(labels[sort])}
            <Chevron open={open} />
          </>
        ) : (
          <>
            <span aria-hidden className={wideFrom === "md" ? "md:hidden" : "min-[1000px]:hidden"}>⇅</span>
            <span aria-hidden className={wideFrom === "md" ? "hidden md:inline" : "hidden min-[1000px]:inline"}>
              {triggerLabel(labels[sort])}
            </span>
          </>
        )}
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label={heading}
          className={`absolute top-full z-20 mt-[6px] ${menuWidth} ${pill ? pill.menu : "right-0"} overflow-hidden rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] shadow-[0_22px_50px_rgba(0,0,0,0.6)]`}
        >
          {order.map((option, i) => (
            <button
              key={option}
              ref={(el) => {
                items.current[i] = el;
              }}
              type="button"
              role="menuitemradio"
              aria-checked={rowOf(sort) === option}
              tabIndex={active === i ? 0 : -1}
              onFocus={() => setActive(i)}
              onKeyDown={onKeyDown}
              onClick={() => {
                // The chosen row again flips an order with a direction; anything else picks the row.
                onChange((rowOf(sort) === option ? reverse(sort) : null) ?? option);
                setOpen(false);
                trigger.current?.focus();
              }}
              className={`flex h-[38px] pointer-coarse:h-auto pointer-coarse:min-h-[44px] pointer-coarse:text-[14px] w-full cursor-pointer items-center border-x-0 border-b-0 border-solid px-[13px] text-left font-sans text-[13px] ${
                i === 0 ? "border-t-0" : "border-t border-t-[color:var(--elevated)]"
              } ${
                rowOf(sort) === option
                  ? "bg-[color:var(--elevated)] text-[color:var(--fg)]"
                  : "bg-transparent text-[color:var(--fg)]"
              }`}
            >
              <span className="flex-auto">{rowLabels?.[option] ?? labels[option]}</span>
              {rowOf(sort) === option && hintOf(sort) && (
                // The visually hidden comma makes the row's name read "Bracket, Highest first" (READINESS G5).
                <span className="mr-[8px] flex-none font-mono text-[11px] text-[color:var(--fg-muted)]">
                  <span className="sr-only">, </span>
                  {hintOf(sort)}
                </span>
              )}
              {/* Drawn from CSS content so no caller's option text (or test) reads a stray glyph. */}
              {rowOf(sort) === option && (
                <span aria-hidden className="flex-none text-[13px] text-[color:var(--accent-text)] after:content-['✓']" />
              )}
            </button>
          ))}
          {action && (
            <button
              ref={(el) => {
                items.current[order.length] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={active === order.length ? 0 : -1}
              onFocus={() => setActive(order.length)}
              onKeyDown={onKeyDown}
              onClick={() => {
                setOpen(false);
                action.onSelect();
              }}
              // The hairline is the border-top, one step stronger than the rows' own.
              className="flex h-[38px] pointer-coarse:h-auto pointer-coarse:min-h-[44px] pointer-coarse:text-[14px] w-full cursor-pointer items-center justify-between gap-[8px] border-x-0 border-b-0 border-t border-solid border-t-[color:var(--border-strong)] bg-transparent px-[13px] text-left font-sans text-[13px] text-[color:var(--fg)]"
            >
              {/* Full name on hover and to assistive tech; the drawn name ellipsizes, the count stays. */}
              <span className="min-w-0 truncate" title={action.label}>{action.label}</span>
              <span className="flex-none font-mono text-[11px] text-[color:var(--fg-faint)]">{action.count}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

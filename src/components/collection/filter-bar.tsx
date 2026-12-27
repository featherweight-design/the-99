"use client";
// Filter bar per property table §Filter Bar.
// Sticky top:0 on desktop; horizontal scroll on mobile.
// Every dropdown in the row is a FilterPanel: Type and Set multi-select, Color
// on mobile only (desktop keeps the inline pip row), and Sort single-select.
// Visual chrome matches the §Filter Button spec (radius 999px mobile / 8px desktop).

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type BrowseFilters, type SortDirection, type SortKey } from "../../lib/collection/browse";
import {
  buildSortOptions,
  nextSortState,
  sortOrderLabel,
} from "../../lib/collection/sort-options";
import type { SetOption } from "../../lib/collection/set-filter";
import type { TypeOption } from "../../lib/collection/type-filter";
import {
  toggleAvailability,
  type AvailabilityOption,
} from "../../lib/collection/availability-filter";
import type { AvailabilityState } from "../../lib/decks/availability";
import { collectionChassisCopy, collectionFilterCopy } from "../../lib/copy/collection";
import { sortedByLabels } from "../../lib/copy/labels";
import { filterCopy } from "../../lib/copy/lanes";
import { collectionPlaceCopy } from "../../lib/copy/collection-browse";
import { availabilityCopy } from "../../lib/copy/availability";
import { AvailabilityGlyph } from "../ui/availability-marker";
import { ColourControl } from "../commanders/rack/colour-control";
import { CollectionFilterSheet } from "./filter-sheet";
import type { ColorOption } from "../../lib/collection/color-filter";
import { CHASSIS_WIDE_MIN_PX, FilterChassis, FilterChipPill, type FilterChip } from "../ui/filter-chassis";
import { chassisCopy } from "../../lib/copy/filter-chassis";
import { useMinWidth } from "../ui/use-min-width";
import { ResultLine } from "../ui/result-line";
import { SearchField } from "../ui/text-field";
import { useDebouncedField } from "../../lib/ui/use-debounced-field";
import { FilterPanel } from "../ui/filter-panel";
// Placeholder copy differs by breakpoint (§Copy (placeholders)) and the
// placeholder attribute can't vary via CSS, so track the md breakpoint.
// The hook moved to ui/use-is-desktop.ts when filter-panel.tsx needed it too;
// it is re-exported here because browser.tsx already imports it from this file.
import { useIsDesktop } from "../ui/use-is-desktop";
import { ViewToggle, type ViewToggleOption } from "../ui/view-toggle";
import { viewToggleCopy } from "../../lib/copy/card-surfaces";
import { FiltersBoxTrigger } from "../ui/filters-box-trigger";
import { RIDES_HEADER, UNDER_HEADER } from "../ui/under-header";
import { noteAppScroll } from "../../lib/ui/reveal";

export { useIsDesktop };


export type ViewMode = "rows" | "grid";

/** The key `useStoredView` keeps the browse choice under. Separate from the
 *  deck's: reading a collection as a grid of art and reading a deck as a list
 *  of lines are different habits, and a reader holds both at once. */
export const COLLECTION_VIEW_KEY = "the99:collection-view";

export function isViewMode(value: string): value is ViewMode {
  return value === "rows" || value === "grid";
}

const COLLECTION_VIEWS: readonly [ViewToggleOption<ViewMode>, ViewToggleOption<ViewMode>] = [
  { value: "rows", glyph: "≣", label: viewToggleCopy.collection.rows },
  { value: "grid", glyph: "▦", label: viewToggleCopy.collection.grid },
];

/**
 * How the selection was changed. `Clear` and "toggle the last one off" both
 * end at an empty selection but announce DIFFERENT strings, and the end state
 * cannot tell them apart — the caller says which it was.
 */
export type FilterChangeIntent =
  /**
   * The chassis's Clear, which empties every dimension at once. It is its own
   * intent because the per-dimension announcements are tried in order and the
   * first to claim the change wins — so reusing `clear-sets` here had a colour
   * or type clear announce "Set filter cleared.", which is simply not what
   * happened.
   */
  | "clear-all"
  | "clear-sets"
  | "clear-types"
  | "clear-colors"
  | "clear-availability";

export function FilterBar({
  filters,
  sort,
  sortDirection,
  view,
  setOptions,
  typeOptions,
  availabilityOptions,
  colorOptions,
  shown,
  total,
  availabilityOk,
  chips,
  quickWide = null,
  quickPhone = null,
  quickActive = false,
  onClearAll,
  resultLine,
  announceId,
  revision,
  warnResult,
  announcement,
  onAnnounce,
  onFiltersChange,
  onSortChange,
  onViewChange,
  menu = null,
  busy = null,
}: {
  /**
   * The value whose press the list is still answering, as `dimension:code` (`colors:R`, `types:creature`): its pip,
   * option or chip draws the busy edge until the rows it reached land (pending pattern K1). Null when the list is whole.
   */
  busy?: string | null;
  /** The Cards toolbar's ⋯ (collection export): the compact toolbar's last control, after the count; phones only (the head's buttons from md). */
  menu?: React.ReactNode;
  filters: BrowseFilters;
  sort: SortKey;
  sortDirection: SortDirection;
  /** `null` while the real view is still unresolved (no hint, pre-hydration): the toggle shows
      neither segment pressed, rather than claiming a view the page is not actually showing. */
  view: ViewMode | null;
  /** Owned sets, newest first, with counts under the other active filters. */
  setOptions: SetOption[];
  /** The whole type vocabulary, in the design's fixed order, with counts. */
  typeOptions: TypeOption[];
  /** The four availability states with counts under the other active filters. */
  availabilityOptions: AvailabilityOption[];
  /** The five hues and Colorless with counts under the other active filters — zero means disabled. */
  colorOptions: ColorOption[];
  /** False when the availability aggregate could not be read (Task 7 / Task 9). */
  availabilityOk: boolean;
  /** Distinct cards surviving the filters, and distinct cards in the collection —
   * the sheet states its own count because it is `aria-modal` and the chassis's
   * result line is outside it. */
  shown: number;
  total: number;
  /** Chips the chassis draws, already shaped by `collectionChips`. */
  chips: FilterChip[];
  /** The quick-filter strip for each form, or null when nothing is drawn. The chassis row hosts the wide one, the
   * compact form draws the phone one as its own row above the chip shelf. */
  quickWide?: React.ReactNode;
  quickPhone?: React.ReactNode;
  /** A quick chip is pressed: Clear all stays live on it. */
  quickActive?: boolean;
  onClearAll: () => void;
  /** Row 3's sentence, composed by the browser from its three counts. */
  resultLine: string;
  /** Identity of the current announcement, so a repeat is heard as a new event. */
  announceId?: string | number;
  /** Something that moves when the list does, for queue staleness. */
  revision?: string | number;
  /** Draw the result line as a warning — zero results. */
  warnResult?: boolean;
  /** The bar's single live region content — the panel writes here too. */
  announcement: string;
  onAnnounce: (message: string) => void;
  /**
   * `intent` distinguishes the panel's `Clear` from toggling the last set off:
   * both land on an empty selection but announce different strings.
   */
  onFiltersChange: (f: BrowseFilters, intent?: FilterChangeIntent) => void;
  onSortChange: (s: SortKey, direction: SortDirection) => void;
  onViewChange: (v: ViewMode) => void;
}) {
  // The CHASSIS's breakpoint, not `useIsDesktop`'s 768. The chassis switches
  // at 1000, and the search placeholder now follows this same `wide` rather
  // than its own 768px check — the two forms below are exactly the wide and
  // compact branches, so there is no longer a third breakpoint to reconcile.
  const wide = useMinWidth(`(min-width: ${CHASSIS_WIDE_MIN_PX}px)`);
  // `useMinWidth`'s server snapshot is always false (its own doc), so branching the WHOLE
  // return on `wide` alone made every cold load — wide screens included — paint the compact
  // head first and swap to the wide chassis at hydration: a real layout shift, not the CSS
  // flash `useMinWidth` accepts elsewhere. Until mounted, both forms render, split by a pure
  // `min-[1000px]:` CSS class rather than this JS value, so the first paint is already
  // correct at any width with no JS involved; once mounted (one render after hydration, by
  // which point `wide` itself has settled) only the one `wide` now names is rendered, so no
  // two FilterPanel/live-region instances stay mounted together past that first paint.
  //
  // `useSyncExternalStore`, not `useState` + `useEffect`: nothing external ever changes this
  // once the client has rendered once, so there is no real subscription, but setting it from
  // inside an effect is exactly the cascading-render pattern `react-hooks/set-state-in-effect`
  // rejects — the same reason `useLocalFlag` and `useStoredView` use this hook rather than
  // that pair for their own hydration-safe booleans.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const busyIn = (dim: string) => (busy?.startsWith(dim + ":") ? busy.slice(dim.length + 1) : null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Crossing to wide unmounts the sheet, so leaving `open` true would reopen it
  // on the way back, unasked. The set surface and the deck sheet carry the same
  // reset for the same reason.
  //
  // `handOffFocus` is the other half. `useDialogA11y` returns focus to the
  // trigger it saved, and on this crossing that trigger unmounts in the very
  // same commit — so focus would land on `body` and a keyboard reader would be
  // put outside the controls that just appeared. The wide form's search field
  // takes it instead, which is `/decks`' answer to the identical problem.
  const [handOffFocus, setHandOffFocus] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  // The box is live and the filtering waits for a pause (walkthrough 3.2): a keystroke on a big collection re-filtered
  // every card before the letter drew.
  const searchField = useDebouncedField(filters.search, (search) => onFiltersChange({ ...filters, search }));
  // Imperative, NOT `autoFocus`. This field sits in the same position in both
  // branches, so React reuses the one `<input>` across the crossing rather than
  // mounting a new one — and `autoFocus` is a MOUNT-time prop, so flipping it
  // true on a surviving element does nothing at all. The handoff looked wired
  // and left focus on `body`, which is the same trap a `/decks` round caught
  // once already.
  //
  // The flag is cleared on the way BACK to compact, during render, rather than
  // here — this codebase's lint forbids `setState` inside an effect, and
  // `/decks` resets its own handoff the same way.
  useEffect(() => {
    if (handOffFocus) searchRef.current?.focus();
  }, [handOffFocus]);
  const [sheetWasWide, setSheetWasWide] = useState(wide);
  if (sheetWasWide !== wide) {
    setSheetWasWide(wide);
    if (wide && sheetOpen) {
      setSheetOpen(false);
      setHandOffFocus(true);
    } else if (!wide && handOffFocus) {
      setHandOffFocus(false);
    }
  }

  // What the badge counts: DIMENSIONS with something on, never values, and
  // never search — search is visible beside the trigger, so counting it would
  // have the badge describe a control the reader can already see.
  const activeDimensions =
    (filters.colors.length > 0 ? 1 : 0) +
    (filters.types.length > 0 ? 1 : 0) +
    (filters.setCodes.length > 0 ? 1 : 0) +
    ((filters.availability ?? []).length > 0 ? 1 : 0);

  // LOWERCASE in and out, the rack's own case: the control rebuilds the selection by testing its
  // lowercase hues against what it was handed. This page keeps colours uppercase everywhere else
  // (the URL, `colorIdentity`), hence the lift on the way back.
  const setColours = (c: string[]) => onFiltersChange({ ...filters, colors: c.map((v) => v.toUpperCase()) });

  // Collection surfaces decision 6: a query, filter or sort change made while
  // the reader has scrolled past the head's rest offset returns them to it, so
  // results start under the pinned head rather than under wherever the list
  // happened to shorten to. Read the offset off a static SENTINEL sibling
  // rather than the sticky head's own ref: once the head is actually stuck,
  // Chromium's `offsetTop` on it tracks `window.scrollY` rather than reporting
  // its pre-stick static position, so a guard built on the head's own ref
  // never fires past that point (both read the same value once stuck). A
  // non-sticky sibling has no stuck state to fall into. Below 1000px only: the
  // wide chassis is untouched by this brief (decision 10).
  const headRef = useRef<HTMLDivElement>(null);
  const restOffsetSentinelRef = useRef<HTMLDivElement>(null);
  // The previous render's edit-identifying state, so the effect below can tell an actual
  // query/filter/sort EDIT apart from the same effect firing on mount or on a `wide` crossing
  // (a resize, or restoring a scrolled visit) — neither of those is "a change" decision 6 means.
  const prevEditRef = useRef<{
    filters: typeof filters;
    sort: typeof sort;
    sortDirection: typeof sortDirection;
  } | null>(null);
  useEffect(() => {
    const prev = prevEditRef.current;
    prevEditRef.current = { filters, sort, sortDirection };
    if (wide) return;
    if (!prev) return; // mount: nothing to return the reader to yet.
    const edited = prev.filters !== filters || prev.sort !== sort || prev.sortDirection !== sortDirection;
    if (!edited) return; // only `wide` flipped — a resize or a mount into the compact branch.
    const el = restOffsetSentinelRef.current;
    if (!el) return;
    // Less a returned phone header's room, which the head rides under: the head lands under the header, not under it
    // AND pushed down by it over the first results.
    const headerRoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-offset")) || 0;
    const offset = Math.max(0, el.offsetTop - headerRoom);
    if (window.scrollY <= offset) return;
    // A single later scroll — observed consistently, on a sort change, shortly after a plain
    // `scrollTo` here succeeds — pulls the page back to its pre-reset position. Its source
    // wasn't pinned down (not scroll anchoring: disabling it changes nothing), so rather than
    // chase it, this reasserts the offset for up to half a second, which reliably wins the
    // race whatever still causes it. Any real scroll input during that window — wheel, touch,
    // a key — cancels the loop at once rather than fighting the reader for the rest of it;
    // without that, a filter edit followed by an immediate scroll felt locked for ~500ms.
    let frames = 0;
    let rafId = requestAnimationFrame(reassert);
    const stop = () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchstart", stop);
      window.removeEventListener("keydown", stop);
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchstart", stop, { passive: true });
    window.addEventListener("keydown", stop);
    function reassert() {
      // Instant, not `reveal`: a restore puts back where the reader was, and must not be seen to move.
      // The app's scroll, not the reader's: quick return must not read the jump back up as a reason to return.
      noteAppScroll();
      if (window.scrollY !== offset) window.scrollTo(0, offset);
      frames++;
      if (frames < 30) rafId = requestAnimationFrame(reassert);
      else stop();
    }
    return stop;
    // `filters` and `sort`/`sortDirection` already change identity on every
    // edit, including a keystroke in search — nothing else needs to key this.
  }, [filters, sort, sortDirection, wide]);

  // E9: a tile reached by keyboard must not land under the pinned head.
  // Scoped to this mount (collection's own compact head) and cleaned up on
  // unmount and on crossing to wide, where the rule does not apply.
  useEffect(() => {
    if (wide) {
      document.documentElement.style.scrollPaddingTop = "";
      return;
    }
    const mq = window.matchMedia("(min-width: 900px)");
    const apply = () => {
      // 116/66 (Small items 4 item 1: row B is the 44px Filters box) — see the head's own comment below.
      // Plus a returned phone header's room (card search plan PR B), which the head rides under.
      document.documentElement.style.scrollPaddingTop = `calc(${mq.matches ? "66px" : "116px"} + var(--header-offset, 0px))`;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => {
      mq.removeEventListener("change", apply);
      document.documentElement.style.scrollPaddingTop = "";
    };
  }, [wide]);

  const wideForm = (
      // §Filter Bar Container: sticky top:0 desktop, bg --bg, padding 18px 34px 14px desktop,
      // border-bottom 1px --border, z-index 2. Untouched by the collection surfaces brief
      // (decision 10): this branch is exactly what shipped before the pinned head.
      <div
        className="sticky top-0 z-[2]"
        style={{ background: "var(--bg)" }}
      >
        <FilterChassis
          form="wide"
          chips={chips}
          quick={quickWide}
          quickActive={quickActive}
          onClearAll={onClearAll}
          resultLine={resultLine}
          announce={announcement}
          announceId={announceId}
          revision={revision}
          warnResult={warnResult}
          sort={<FilterPanel
            key="sort-wide"
            portalSheet
            desktopRowMinPx={44}
            compact={false}
            copy={collectionFilterCopy.sort}
            options={buildSortOptions(sort, sortDirection)}
            selected={[sort]}
            selectionMode="single"
            selectionOrnament={false}
            showCounts={false}
            searchable={false}
            widthPx={260}
            footerStatus={false}
            onToggle={(code) => {
              const next = nextSortState({ sort, direction: sortDirection }, code as SortKey);
              onSortChange(next.sort, next.direction);
              onAnnounce(sortedByLabels.one(sortOrderLabel(next.sort, next.direction)));
            }}
            onClear={() => {}}
            onAnnounce={onAnnounce}
          />}
          resultTrailing={
            <ViewToggle options={COLLECTION_VIEWS} value={view} onChange={onViewChange} className="ml-[2px]" />
          }
          controls={
            <>
              <SearchField
                containerClassName="gap-[10px] flex-1 px-[14px] py-[10px]"
                className="text-[16px] [@media(pointer:fine)]:text-[14px]"
                value={searchField.text}
                onChange={(e) => searchField.change(e.target.value)}
                onClear={() => searchField.flush("")}
                placeholder={collectionChassisCopy.searchPlaceholder.wide}
                aria-label={collectionPlaceCopy.searchAria}
                ref={searchRef}
              />
              <ColourControl
                wide
                colors={filters.colors.map((c) => c.toLowerCase())}
                match={filters.match ?? "contains"}
                onColorsChange={setColours}
                onMatchChange={(m) => onFiltersChange({ ...filters, match: m })}
                unavailable={colorOptions.filter((o) => o.disabled).map((o) => o.code)}
                busy={busyIn("colors")}
              />
              <FilterPanel
                key="type-wide"
                desktopRowMinPx={44}
                compact={false}
                copy={collectionFilterCopy.type}
                options={typeOptions}
                selected={filters.types}
                searchable={false}
                widthPx={300}
                footerStatus={false}
                onToggle={(code) =>
                  onFiltersChange({
                    ...filters,
                    types: filters.types.includes(code)
                      ? filters.types.filter((t) => t !== code)
                      : [...filters.types, code],
                  })
                }
                busy={busyIn("types")}
                onClear={() => onFiltersChange({ ...filters, types: [] }, "clear-types")}
                onAnnounce={onAnnounce}
              />
              <FilterPanel
                key="set-wide"
                desktopRowMinPx={44}
                compact={false}
                copy={collectionFilterCopy.set}
                options={setOptions}
                selected={filters.setCodes}
                searchable
                onToggle={(code) =>
                  onFiltersChange({
                    ...filters,
                    setCodes: filters.setCodes.includes(code)
                      ? filters.setCodes.filter((c) => c !== code)
                      : [...filters.setCodes, code],
                  })
                }
                busy={busyIn("setCodes")}
                onClear={() => onFiltersChange({ ...filters, setCodes: [] }, "clear-sets")}
                onAnnounce={onAnnounce}
              />
              <FilterPanel
                key="avail-wide"
                desktopRowMinPx={44}
                compact={false}
                copy={collectionFilterCopy.availability}
                options={availabilityOptions.map((o) => ({
                  ...o,
                  leadingGlyph:
                    o.code === "free" ? null : (
                      <AvailabilityGlyph state={o.code} seam="var(--surface-rail)" />
                    ),
                }))}
                selected={filters.availability ?? []}
                searchable={false}
                widthPx={280}
                footerStatus={false}
                disabled={!availabilityOk}
                disabledAriaLabel={availabilityCopy.degraded.collectionFilterDisabledAria}
                onToggle={(code) =>
                  onFiltersChange({
                    ...filters,
                    availability: toggleAvailability(
                      filters.availability ?? [],
                      code as AvailabilityState,
                    ),
                  })
                }
                busy={busyIn("availability")}
                onClear={() => onFiltersChange({ ...filters, availability: [] }, "clear-availability")}
                onAnnounce={onAnnounce}
              />
            </>
          }
        />
      </div>
  );

  // Below 1000px: collection's own pinned head (collection surfaces, R1 + addendum R2), not
  // the shared chassis. Two heights, both fixed and neither animated (STATES H1/H2):
  //   < 900px  — 116px, two rows: search + the view well, then Filters · Sort · the count.
  //   900-999  — 66px, one row: the same five controls side by side (`min-[900px]:flex-row`).
  // 116 = 8 + 50 + 6 + 44 + 7 + 1 (Small items 4 item 1: row B is the 44px Filters box, was 36).
  // The original brief's arithmetic (8+44+6+36+7+1) stated 102 and 60, 6px under the then heads: it sized
  // row 1 to the 44px search field alone, but `ViewToggle`'s shared compact well is 48px
  // content-box (`view-toggle.tsx`'s own 94×48 note) — 50px rendered with its border — and
  // row 1's height is the TALLER of the two. Shrinking that well just for this row would
  // repeat the drift `ViewToggle` exists to prevent (one control, one size, everywhere it is
  // mounted), so the head takes the well's real height instead of the brief's provisional one
  // — measured, the same way `CHASSIS_WIDE_MIN_PX` corrected the chassis breakpoint.
  // Chips leave the head entirely (decision 2 for this route, call 2): a 38px shelf sits
  // below it, in the ordinary scroll, only while a filter is on.
  const compactForm = (
    <>
      {/* Static, never sticky: `headRef`'s own `offsetTop` tracks `scrollY` once the head is
          actually stuck, measured via a probe diagnostic — a non-sticky sibling's `offsetTop` is
          immune, since it has no stuck state to fall into. */}
      <div ref={restOffsetSentinelRef} aria-hidden className="h-0" />
      <div
        ref={headRef}
        {...RIDES_HEADER}
        className={[
          `sticky ${UNDER_HEADER} z-[2] flex flex-col gap-[6px]`,
          "min-[900px]:flex-row min-[900px]:items-center min-[900px]:gap-[8px]",
          "border-0 border-b border-b-[color:var(--border)] border-solid border-[color:var(--border)]",
          "px-[16px] pt-[8px] pb-[7px]",
        ].join(" ")}
        style={{ background: "var(--bg)" }}
      >
        {/* Row A — search, then the view well. The well hides under
            `:has(input:focus)` (readiness E2) rather than `:focus-within`,
            which would hide itself the moment Shift+Tab from Filters gave it
            focus and drop the reader's focus to nowhere. */}
        <div
          data-collection-search-row
          // Pinned to the view well's own rendered height (50px, the 116/66 arithmetic's
          // basis above) rather than left to the row's tallest VISIBLE child: hiding the
          // well on search focus would otherwise shrink this row — and the head along with
          // it — by the 6px gap between the well and the 44px search field, moving content
          // on every focus in a head this brief requires fixed.
          className="flex min-h-[50px] items-center gap-[8px] min-[900px]:flex-1 min-[900px]:min-w-0"
        >
          <SearchField
            containerClassName="gap-[8px] px-[12px] py-[9px] min-h-[44px] min-w-0 flex-1 rounded-[10px]"
            // 16px, the iOS zoom floor (#101; readiness E3) — the shipped 14px
            // zoomed the page on focus under a head that must not move.
            className="text-[16px]"
            value={searchField.text}
            onChange={(e) => searchField.change(e.target.value)}
            placeholder={collectionChassisCopy.searchPlaceholder.compact}
            aria-label={collectionPlaceCopy.searchAria}
            ref={searchRef}
            // Readiness E4: the field's own clear, the rack's copy key.
            clearLabel={filterCopy.search.clear}
            onClear={() => searchField.flush("")}
          />
          <div data-collection-view-well className="flex-none">
            <ViewToggle options={COLLECTION_VIEWS} value={view} onChange={onViewChange} compact />
          </div>
        </div>

        {/* Row B — Filters (with its dimension badge), the hairline, Sort, the
            result count. One 44px height (Small items 4 item 1): the Filters box
            and Sort's compact trigger are both 44 themselves. */}
        <div className="flex items-center gap-[8px] min-[900px]:flex-none">
          <FiltersTrigger
            active={activeDimensions}
            expanded={sheetOpen}
            onClick={() => setSheetOpen((open) => !open)}
          />
          <div aria-hidden className="h-[20px] w-px flex-none bg-[color:var(--border)]" />
          <FilterPanel
            key="sort-compact"
            portalSheet
            compact
            copy={collectionFilterCopy.sort}
            options={buildSortOptions(sort, sortDirection)}
            selected={[sort]}
            selectionMode="single"
            selectionOrnament={false}
            showCounts={false}
            searchable={false}
            widthPx={260}
            footerStatus={false}
            onToggle={(code) => {
              const next = nextSortState({ sort, direction: sortDirection }, code as SortKey);
              onSortChange(next.sort, next.direction);
              onAnnounce(sortedByLabels.one(sortOrderLabel(next.sort, next.direction)));
            }}
            onClear={() => {}}
            onAnnounce={onAnnounce}
          />
          <div className="min-w-0 flex-1">
            <ResultLine
              line={resultLine}
              hiddenSuffix={filters.quick === "token" ? collectionChassisCopy.tokensCompactNoun(shown) : collectionChassisCopy.resultCompactNoun(shown)}
              announce={announcement}
              announceId={announceId}
              revision={revision}
              warn={warnResult}
              // The filter sheet carries its own `role="status"` for the same count
              // (filter-sheet.tsx) — the same handover `silentResult` gives the shared
              // chassis elsewhere (rack, decks), so the two never announce it twice.
              silent={sheetOpen}
            />
          </div>
          {menu}
        </div>
      </div>

      {quickPhone}
      {/* The shelf (call 2): only while a filter is on, below the head, in
          the ordinary scroll — never inside the sticky box (STATES H1, H3).
          Rendered at 44px — the chip ✕ and Clear-all's own 44px touch overlays,
          not the shelf's 38px look — with the whole -6px correction on the
          BOTTOM margin alone, pulling its CONTRIBUTION to the surrounding
          layout back to 38px. A top margin here would pull the box's own top
          edge UP into the sticky head's own area (`z-[2]`, pointer events),
          stealing taps meant for the shelf; nothing below contends for that
          space the same way. `overflow-x: auto` forces `overflow-y` to `auto`
          too (CSS Overflow §3) once it is anything but `visible`, so a 38px
          box here would have clipped both overlays to 38px of their 44 — the
          same trick `card-tile-caption.tsx` uses for its own margin. */}
      {chips.length > 0 && (
        <div
          className="-mb-[6px] flex h-[44px] items-center gap-[6px] px-[16px]"
          data-collection-chip-shelf
        >
          {/* The chips scroll sideways inside their own box and Clear all stays outside it, pinned at the right: as the
              shelf's last item it scrolled off the screen once enough filters were on (walkthrough 3.2). */}
          <div className="flex h-full min-w-0 flex-1 items-center gap-[6px] overflow-x-auto whitespace-nowrap">
            {chips.map((chip) => (
              <FilterChipPill key={chip.key} chip={chip} />
            ))}
          </div>
          <button
            type="button"
            onClick={onClearAll}
            aria-label={chassisCopy.chips.clearAllAria}
            className={[
              "relative shrink-0 border-0 bg-transparent p-0",
              "font-mono text-[11px] leading-[14px] underline text-[color:var(--fg-muted)]",
              "after:absolute after:left-1/2 after:top-1/2 after:h-[44px] after:min-w-[44px]",
              "after:w-full after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']",
              "cursor-pointer",
            ].join(" ")}
          >
            {chassisCopy.chips.clearAll}
          </button>
        </div>
      )}

      <CollectionFilterSheet
        open={sheetOpen}
        onDismiss={() => setSheetOpen(false)}
        filters={filters}
        onChange={onFiltersChange}
        colorOptions={colorOptions}
        typeOptions={typeOptions}
        setOptions={setOptions}
        availabilityOptions={availabilityOptions}
        availabilityOk={availabilityOk}
        shown={shown}
        total={total}
        busy={busy}
      />
    </>
  );

  // Past the first client render, `wide` has already settled (its own hook corrects it
  // before this component's mount effect fires), so this is the one subtree that mounts —
  // no two FilterPanel/live-region instances, no duplicate ids. Until then the exact same
  // markup renders both ways, picked by the media query below rather than by `wide`.
  if (mounted) return wide ? wideForm : compactForm;
  return (
    <>
      <div className="hidden min-[1000px]:block">{wideForm}</div>
      <div className="min-[1000px]:hidden">{compactForm}</div>
    </>
  );
}

/**
 * The compact form's one filter affordance. Module scope, as everywhere in this
 * codebase: a component declared inside `FilterBar` would be a new type on every
 * render and would remount its own subtree.
 *
 * The badge counts DIMENSIONS, not values — "3" beside a trigger that opens four
 * groups reads as three groups on, which is what it is. Zero draws no badge at
 * all rather than a `0`. Exported for the all-decks cart, whose compact Filters box is this one (cart v2 addendum R2 §4).
 */
export function FiltersTrigger({
  active,
  expanded,
  onClick,
}: {
  active: number;
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <FiltersBoxTrigger
      label={collectionChassisCopy.sheet.trigger}
      ariaLabel={collectionChassisCopy.sheet.triggerAria(active)}
      badge={active}
      expanded={expanded}
      onClick={onClick}
    />
  );
}

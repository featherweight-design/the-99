"use client";
// Top-level collection browse client component.
// Owns filter/sort/view/window/modal state, mirrors to URL query params
// (OWNED_PARAMS below, the authoritative list) via history.replaceState so
// chips + view + open card deep-link (READINESS #6).

import { collectionPriceCopy } from "../../lib/copy/collection-price";
import { memo, useMemo, useState, useCallback, useEffect, useRef, type ComponentProps } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DEFAULT_SORT_DIRECTION,
  filterCards,
  printedNameOf,
  sortCards,
  type BrowseListCard,
  type BrowseFilters,
  type SortDirection,
  type SortKey,
} from "../../lib/collection/browse";
import { buildColorOptions } from "../../lib/collection/color-filter";
import {
  buildSetOptions,
  serializeSetCodes,
  type OwnedSetMeta,
} from "../../lib/collection/set-filter";
import {
  buildTypeOptions,
  serializeTypes,
} from "../../lib/collection/type-filter";
import {
  buildAvailabilityOptions,
  serializeAvailability,
} from "../../lib/collection/availability-filter";
import { collectionFilterCopy, type FilterPanelCopy } from "../../lib/copy/collection";
import { CollectionCardsMenu } from "./collection-cards-menu";
import {
  COLLECTION_VIEW_KEY,
  FilterBar,
  isViewMode,
  type FilterChangeIntent,
  type ViewMode,
} from "./filter-bar";
import { CHASSIS_WIDE_MIN_PX } from "../ui/filter-chassis";
import { useMinWidth, useMinWidthHinted } from "../ui/use-min-width";
import { COLLECTION_SORT_COOKIE, COLLECTION_VIEW_COOKIE, COLLECTION_WIDE_COOKIE, writeViewCookie } from "../ui/view-cookie";
import { collectionChips } from "../../lib/collection/chips";
import { quickCounts } from "../../lib/collection/quick-counts";
import { quickFilterCopy } from "../../lib/copy/quick-filters";
import { QuickFilterStrip, drawnQuickChips, quickChipLabel, type QuickPressed } from "./quick-filter-strip";
import { AvailabilityGlyph } from "../ui/availability-marker";
import { collectionChassisCopy } from "../../lib/copy/collection";
import type { FilterChip } from "../ui/filter-chassis";
import { RowsView } from "./rows-view";
import { GridView } from "./grid-view";
import { NewCardsStrip } from "../new-cards/new-cards-strip";
import { HoverPreviewProvider } from "../decks/hover-preview";
import { useStoredView } from "../ui/use-stored-view";
import { NoResults } from "./no-results";
import { useCardDetailActions, useCardDetailSelect, type Sibling } from "../cards/card-detail-provider";
import { mirrorUrl } from "../../lib/url/mirror";
import { serializeSortCookie, withStoredSort, type StoredSort } from "../../lib/collection/sort-options";
import { PAGE_SIZE, parseBrowseParams } from "../../lib/collection/window";
import { REVEAL_DONE_MS } from "../ui/reveal-from";
import type { CollectionRow } from "../../lib/collection/list-wire";
import { useCollectionFields } from "./use-collection-fields";
import { FieldsFailed } from "../ui/fields-failed";
import { withheldFieldsCopy } from "../../lib/copy/withheld-fields";
import { isFreeAlone } from "../../lib/collection/quick-filters";
import { FIND_A_DECK_FROM_PLACE, type FindADeckButtons } from "./find-a-deck-button";
import type { NewCardsLine } from "../../lib/new-cards/line";
import type { FindADeckState } from "../../lib/collection/find-a-deck";
import { filterControlUsed } from "../../lib/analytics/collection-filter-control";
import { captureEngagement, captureToolEvent } from "../../lib/analytics/posthog";
import { CombosView, useCollectionCombos } from "./combos-view";
import { narrowCombos } from "../../lib/combos/narrow-combos";
import type { ComboSide } from "../../lib/combos/collection-combos";


/**
 * The query keys this component owns. Everything else on the URL — a `ref=`, a
 * campaign tag, anything a future surface adds — belongs to someone else and is
 * carried through untouched, so the browse state is written by clearing exactly
 * these and rewriting them rather than by rebuilding the whole query string.
 */
const OWNED_PARAMS = ["q", "c", "m", "t", "s", "avail", "quick", "combos", "new", "sort", "dir", "view", "card"] as const;

function serializeParams(
  filters: BrowseFilters,
  sort: SortKey,
  direction: SortDirection,
  view: ViewMode | null,
  card: string | null,
  existing: string,
  remembered: StoredSort | null,
  combos: { side: ComboSide; newVariantId: string | null } | null = null,
): string {
  const p = new URLSearchParams(existing);
  for (const key of OWNED_PARAMS) p.delete(key);
  if (filters.search.trim()) p.set("q", filters.search.trim());
  if (filters.colors.length > 0) p.set("c", filters.colors.join(""));
  // The default is an absence, as on the lanes and Sets: only `exactly` is written, and only
  // beside a lit colour, Sets' rule (#1172). The parse reads `m=exact` alone as contains, so a
  // URL carrying it with no colour would say one thing and draw another.
  if (filters.match === "exactly" && filters.colors.length > 0) p.set("m", "exact");
  // Comma-joined; a single bare type still parses, so pre-#100 links survive.
  if (filters.types.length > 0) p.set("t", serializeTypes(filters.types));
  // Comma-joined; a single bare code still parses, so pre-#86 links survive.
  if (filters.setCodes.length > 0) p.set("s", serializeSetCodes(filters.setCodes));
  // Comma-joined, same shape as t= and s=.
  if (filters.availability && filters.availability.length > 0) {
    p.set("avail", serializeAvailability(filters.availability));
  }
  // One word, and never beside `avail=free`, which is In no deck (`parseBrowseParams` keeps the availability).
  if (filters.quick && !isFreeAlone(filters)) p.set("quick", filters.quick);
  // The combos view is its own state, not a filter: `?combos=both|one` alone opens it, `new` tags the pair a feed item announced.
  if (combos) {
    p.set("combos", combos.side);
    if (combos.newVariantId) p.set("new", combos.newVariantId);
  }
  // An absence reads as the remembered sort (`withStoredSort`), so it is only faithful when that IS this order. A list
  // sorted another way than the one remembered says so, Name included: `?sort=name` over a remembered Quantity would
  // otherwise lose its override at the next reload.
  const baseline = remembered ?? { sort: "name" as SortKey, direction: DEFAULT_SORT_DIRECTION.name };
  if (sort !== "name" || sort !== baseline.sort || direction !== baseline.direction) p.set("sort", sort);
  // Only when it is NOT the key's natural direction, so the common case keeps a
  // clean URL and a pre-#119 link still lands on the order it always did.
  if (direction !== DEFAULT_SORT_DIRECTION[sort]) p.set("dir", direction);
  if (view !== null) p.set("view", view);  // null = auto (no explicit choice) → omit
  if (card) p.set("card", card);
  const s = p.toString();
  return s ? `?${s}` : "";
}

const setCopy = collectionFilterCopy.set;
const typeCopy = collectionFilterCopy.type;
const colorCopy = collectionFilterCopy.color;
const availCopy = collectionFilterCopy.availability;

/** Sum of card quantities, i.e. the "2,933 cards" figure the announcements quote. A token row is not a card: it stays out. */
function quantityOf(list: BrowseListCard[]): number {
  return list.reduce((sum, c) => (c.kind === "token" ? sum : sum + c.quantity), 0);
}

/**
 * The clear intent each chip's removal carries, keyed by the chip it belongs to.
 * Lives here rather than in `chips.ts` because the intents are the mount's
 * vocabulary and that module is pure — it has no business naming this layer's
 * announcement paths.
 */
const CHIP_CLEAR_INTENT: Record<string, FilterChangeIntent | undefined> = {
  colors: "clear-colors",
  types: "clear-types",
  sets: "clear-sets",
  avail: "clear-availability",
};

/**
 * The live-region string for a change to one multi-select, or null when that
 * selection did not move. Set and Type share it: the two copy blocks have the
 * same shape, and only the field read and the clear intent differ.
 */
function selectionAnnouncement(
  before: string[],
  after: string[],
  copy: FilterPanelCopy,
  cleared: boolean,
  next: BrowseFilters,
  cards: BrowseListCard[],
  options: { code: string; label: string }[],
  totalQuantity: number,
): string | null {
  if (before.length === after.length && before.every((c, i) => c === after[i])) return null;
  // Always the cleared string for `Clear`, including at exactly one selection —
  // "Bloomburrow removed. No set filter, …" belongs to toggling the last option
  // off, not to pressing the button.
  // What survives `next`, which is what every branch below reports. Clearing
  // ONE dimension does not clear the others, so announcing the whole
  // collection here claimed a list the reader is not looking at.
  const shown = quantityOf(filterCards(cards, next));
  if (cleared) return copy.announceCleared(shown);
  const label = (code: string) => options.find((o) => o.code === code)?.label ?? code;
  const added = after.find((c) => !before.includes(c));
  if (added !== undefined) return copy.announceAdded(label(added), after.length, shown, totalQuantity);
  const removed = before.find((c) => !after.includes(c));
  if (removed !== undefined) {
    return copy.announceRemoved(label(removed), after.length, shown, totalQuantity);
  }
  return null;
}

/** The live-region string for a change to the set selection. */
export function setChangeAnnouncement(
  prev: BrowseFilters,
  next: BrowseFilters,
  cards: BrowseListCard[],
  options: { code: string; label: string }[],
  totalQuantity: number,
  intent?: FilterChangeIntent,
): string | null {
  return selectionAnnouncement(
    prev.setCodes, next.setCodes, setCopy, intent === "clear-sets",
    next, cards, options, totalQuantity,
  );
}

/**
 * The live-region string for a change to the color selection. Fires for the
 * desktop pip row too, not just the mobile Color ▾ panel — the pips are the same
 * selection and used to change it silently.
 */
export function colorChangeAnnouncement(
  prev: BrowseFilters,
  next: BrowseFilters,
  cards: BrowseListCard[],
  options: { code: string; label: string }[],
  totalQuantity: number,
  intent?: FilterChangeIntent,
): string | null {
  return selectionAnnouncement(
    prev.colors, next.colors, colorCopy, intent === "clear-colors",
    next, cards, options, totalQuantity,
  );
}

/** The live-region string for a change to the type selection. */
export function typeChangeAnnouncement(
  prev: BrowseFilters,
  next: BrowseFilters,
  cards: BrowseListCard[],
  options: { code: string; label: string }[],
  totalQuantity: number,
  intent?: FilterChangeIntent,
): string | null {
  return selectionAnnouncement(
    prev.types, next.types, typeCopy, intent === "clear-types",
    next, cards, options, totalQuantity,
  );
}

/**
 * The live-region string for a change to the availability selection. Same
 * shape as its three siblings; the `?? []` pair exists only because
 * `BrowseFilters.availability` is optional and theirs are required.
 */
export function availabilityChangeAnnouncement(
  prev: BrowseFilters,
  next: BrowseFilters,
  cards: BrowseListCard[],
  options: { code: string; label: string }[],
  totalQuantity: number,
  intent?: FilterChangeIntent,
): string | null {
  return selectionAnnouncement(
    prev.availability ?? [], next.availability ?? [], availCopy,
    intent === "clear-availability",
    next, cards, options, totalQuantity,
  );
}

export type ViewHint = { stored: ViewMode | null; wide: boolean | null; sort?: StoredSort | null };
const NO_VIEW_HINT: ViewHint = { stored: null, wide: null };

/**
 * THE URL, READ ONCE. The browser reads the address only to seed its state and for the arrival's `?card=`, both on
 * mount, and every later write is its own (`mirrorUrl`). But `useSearchParams` re-renders its caller on each of those
 * writes, a card's details paging included, so the wrapper alone subscribes and the body takes the first value
 * (`probe:carousel-pace`). A body read of `search` after mount would see that stale first value: the arrival's
 * `?card=` effect runs once (`deepLinked`), and nothing else may read it later.
 */
export function CollectionBrowser(props: Omit<ComponentProps<typeof CollectionBrowserBody>, "search" | "refreshStale">) {
  const live = useSearchParams();
  const [search] = useState(live);
  // `useRouter` reads the layout router's context, which also changes on each of those writes: read here, the body
  // keeps one stable callback.
  const router = useRouter();
  const refreshStale = useCallback(() => router.refresh(), [router]);
  return <CollectionBrowserBody {...props} search={search} refreshStale={refreshStale} />;
}

const CollectionBrowserBody = memo(function CollectionBrowserBody({
  search,
  refreshStale,
  cards: rows,
  served: servedProp,
  ownedSets,
  availabilityOk,
  pricesFailed = false,
  setIcons = null,
  viewHint = NO_VIEW_HINT,
  savedToken = null,
  findADeck = null,
  comboPairCount = 0,
  newCards = null,
}: {
  /**
   * The list, whole cards and WITHHELD ones (list payload plan, PR 4): the page ships the draw
   * fields for its URL's first window only. Nothing here but the views reads a draw field, so
   * filtering, search, sorting, counting and every option run over these rows as they are, and
   * only the window is resolved before it is drawn.
   */
  cards: CollectionRow[];
  /**
   * The list as the page decoded it, before any printing pick: what fetched fields are held
   * against. `cards` itself when omitted, which is the same list while nothing is picked.
   */
  served?: CollectionRow[];
  /** `sets` catalog rows for the sets this user owns — names + release dates. */
  ownedSets: OwnedSetMeta[];
  /**
   * False when the page's availability read failed. `/collection` fails quiet:
   * the markers are simply absent and the filter trigger is disabled with a
   * reason. No banner (Addendum 2, implementation notes).
   */
  availabilityOk: boolean;
  /**
   * The page's price read failed (F1). Price stays selectable and sorts every card as silent,
   * which is A to Z, and one line under the result line says so while that sort is chosen (with `setIcons`, on every sort, since every sort draws prices).
   */
  pricesFailed?: boolean;
  /** Set symbols by set code, for a reader whose tiles and rows show the same facts on every sort (`same-info-flag.ts`); null is the look before it. */
  setIcons?: Readonly<Record<string, string>> | null;
  /**
   * What the page read from the two view cookies (`ui/view-cookie`): the stored view choice and
   * whether the window was wide on a past visit. Hints for the SERVER render only; absent, the
   * first render draws both views. A test that does not care passes nothing.
   */
  viewHint?: ViewHint;
  /** What the browser's saved copy of the fetched draw fields is good for (`lib/collection/saved-token`); null keeps no copy. */
  savedToken?: string | null;
  /** The Find a deck buttons' facts (tool discovery call 1); null when the read failed, and nothing draws. */
  findADeck?: FindADeckState | null;
  /** Own-both pairs the reader holds: the Two-card combos chip's figure. The pairs load when the view opens. */
  comboPairCount?: number;
  /** New cards in no deck, for the line that opens Decks for your new cards; null draws none. */
  newCards?: NewCardsLine | null;
  /** The URL as it stood on mount (`CollectionBrowser`). */
  search: Pick<URLSearchParams, "get">;
  /** `router.refresh`, from `CollectionBrowser`. */
  refreshStale: () => void;
}) {
  // A withheld row lacks only draw fields, which none of the filters, sorts, counts or options
  // below reads, so they take the list as it stands. The views take resolved rows alone.
  const cards = rows as BrowseListCard[];
  const served = servedProp ?? rows;
  // Whether the window is at least 768px, for the default view. The SERVER render and the
  // hydration pass take the page's cookie hint, so a desktop reader is drawn the grid from the
  // first byte instead of rows the grid replaces at hydration (`probe:view-flash`); null with no
  // hint, and then both views are drawn and CSS picks one (below).
  const isDesktop = useMinWidthHinted("(min-width: 768px)", viewHint.wide, COLLECTION_WIDE_COOKIE);
  // The result line lives in the chassis, so which of the two it draws follows
  // the CHASSIS's breakpoint rather than this file's 768. `isDesktop` still
  // picks the default view, which is its own question.
  const chassisWide = useMinWidth(`(min-width: ${CHASSIS_WIDE_MIN_PX}px)`);

  // The URL's state, parsed by the same function the page runs to cut its first window, so the
  // rows drawn first are the rows the page shipped whole. Shared URLs can carry unknown values;
  // each falls back to its default there.
  const [initial] = useState(() => parseBrowseParams(withStoredSort((key) => search.get(key), viewHint.sort), availabilityOk));
  const [filters, setFilters] = useState<BrowseFilters>(initial.filters);
  // The combos view (Two-card combos pressed): view state beside the filters, never part of them. `?combos=` or
  // `?quick=combos` opens it. Every filter narrows its pairs and leaves the chip pressed (Hugh 2026-11-25); only
  // another quick chip takes it back to the card list.
  const [combosSide, setCombosSide] = useState<ComboSide | null>(() => {
    const c = search.get("combos");
    if (c === "both" || c === "one") return c;
    return search.get("quick") === "combos" ? "both" : null;
  });
  const [newVariantId, setNewVariantId] = useState<string | null>(() => search.get("new"));
  // The sort the cookie holds now: what a URL with no `sort` reads as. Starts as the page's hint and follows every press.
  const remembered = useRef<StoredSort | null>(viewHint.sort ?? null);
  const [sort, setSort] = useState<SortKey>(initial.sort);
  const [sortDirection, setSortDirection] = useState<SortDirection>(initial.direction);
  // null = "auto" (no explicit user choice); resolves to rows on mobile, grid on desktop.
  const [view, setView] = useState<ViewMode | null>(() => {
    const v = search.get("view");
    return isViewMode(v ?? "") ? (v as ViewMode) : null;
  });
  // The choice this browser made on some earlier visit. It sits UNDER the URL
  // and OVER the width default: a shared link carrying `?view=` describes the
  // list its sender meant, and nothing a reader stored should overwrite that.
  //
  // The STORED value is never serialised — arriving at a bare `/collection` and
  // being shown your grid leaves the address bar bare, so the URL still means
  // "somebody chose this here". Pressing the toggle does still write `?view=`,
  // exactly as it did before this file knew anything about storage: that press
  // IS a choice made here, and it is what makes the current list shareable.
  // The two are different acts and only one of them touches the URL.
  //
  // Mirrored into a cookie, so the server render draws the stored choice too.
  const [storedView, chooseView] = useStoredView(COLLECTION_VIEW_KEY, isViewMode, {
    cookie: COLLECTION_VIEW_COOKIE,
    serverValue: viewHint.stored,
  });
  // Null only on a first visit's server render and hydration pass: no `?view=`, nothing stored
  // and no width hint. Both views are drawn then, CSS splits them, and the render after
  // hydration picks one — the toggle below shows neither segment pressed until it does, rather
  // than claiming a view the split is not actually showing.
  const resolvedView: ViewMode | null =
    view ?? storedView ?? (isDesktop === null ? null : isDesktop ? "grid" : "rows");
  const chooseAndKeepView = useCallback(
    (next: ViewMode) => {
      setView(next);
      chooseView(next);
    },
    [chooseView],
  );
  // The modal itself lives in the page's CardDetailProvider, which fetches the card's
  // printings and oracle text on click. The browse list ships without them.
  // Actions and the pending id only. The open card moves on every swipe, and this component owns the whole
  // list: reading it here re-rendered every row on every page. `OpenCardSync` below reads it instead.
  const { open: openDetail } = useCardDetailActions();
  // A row's pending mark answers the press that opens a card. Once the details are up, every page sets and clears
  // the pending id again, behind the modal where no row is seen, so the list reads it only while nothing is open.
  const pendingOracleId = useCardDetailSelect((s) => (s.openOracleId === null ? s.pendingOracleId : null));
  const [shown, setShown] = useState(PAGE_SIZE);
  // Where the latest press of Show more began (E9). Dropped by anything that is not a press: a filter, a search, a sort.
  const [revealFrom, setRevealFrom] = useState<number | null>(null);

  const totalQuantity = useMemo(() => quantityOf(cards), [cards]);
  // The figures beside it count cards, so a token row (drawn in the list) stays out of them too.
  const cardRows = useMemo(() => cards.filter((c) => c.kind !== "token").length, [cards]);
  // What the export file holds, cards and tokens apart (the ⋯ sheet's head and the dialog's line): the whole collection, never the filtered list.
  const holdingCounts = useMemo(
    () => ({ cards: totalQuantity, tokens: cards.reduce((sum, c) => (c.kind === "token" ? sum + c.quantity : sum), 0) }),
    [cards, totalQuantity],
  );

  // Options are rebuilt when the OTHER filters move (counts are filter-aware)
  // but not when the set selection or the search box changes — see set-filter.ts.
  // Depends on the fields buildSetOptions actually reads, not on `filters` —
  // that object is rebuilt on every keystroke, which would recount the lot. The
  // spreads preserve `colors`' array identity, so it is a sound dep as-is.
  const {
    colors: filterColors,
    match: filterMatch,
    types: filterTypes,
    setCodes: filterSetCodes,
    availability: filterAvailability,
  } = filters;
  const setOptions = useMemo(
    () =>
      buildSetOptions(
        cards,
        {
          search: "",
          colors: filterColors,
          match: filterMatch,
          types: filterTypes,
          setCodes: [],
          availability: filterAvailability,
        },
        ownedSets,
      ),
    [cards, filterColors, filterMatch, filterTypes, filterAvailability, ownedSets],
  );

  // Same rule the other way round: type counts move with the colors and the
  // set selection, not with the type selection or the search box.
  const typeOptions = useMemo(
    () =>
      buildTypeOptions(cards, {
        search: "",
        colors: filterColors,
        match: filterMatch,
        types: [],
        setCodes: filterSetCodes,
        availability: filterAvailability,
      }),
    [cards, filterColors, filterMatch, filterSetCodes, filterAvailability],
  );

  // Same rule again: color counts move with the types and sets, not with the
  // color selection or the search box.
  const colorOptions = useMemo(
    () =>
      buildColorOptions(cards, {
        search: "",
        colors: [],
        types: filterTypes,
        setCodes: filterSetCodes,
        availability: filterAvailability,
      }),
    [cards, filterTypes, filterSetCodes, filterAvailability],
  );

  // Same rule a fourth time: availability counts move with the colors, types
  // and sets, never with this panel's own selection — counting under it would
  // make every option read as a subset of itself.
  const availabilityOptions = useMemo(
    () =>
      buildAvailabilityOptions(cards, {
        search: "",
        colors: filterColors,
        match: filterMatch,
        types: filterTypes,
        setCodes: filterSetCodes,
      }),
    [cards, filterColors, filterMatch, filterTypes, filterSetCodes],
  );


  const [announcement, setAnnouncement] = useState("");
  const [announceSeq, setAnnounceSeq] = useState(0);

  /**
   * The one way an announcement is published. Every writer goes through it —
   * filter changes, sort, the panels' arrow-key and search-match messages —
   * because `ResultLine` prefers the id over the text as the event's identity.
   * A writer that set the message without bumping the sequence would have every
   * later message read as the same event and go unspoken until some other path
   * moved the counter.
   */
  const publishAnnouncement = useCallback((message: string) => {
    setAnnouncement(message);
    setAnnounceSeq((n) => n + 1);
  }, []);
  // Bumped whenever an announcement is published, so a repeated sentence is a
  // new event rather than an unchanged string the live region would not re-read.

  // Any filter/sort change resets the window — folded into the update
  // callbacks (not an effect) to avoid a cascading render.
  // The value the reader last pressed, as `dimension:code`, so that pip, option or chip can say the list is still
  // answering it (pending pattern K1). Cleared the moment the rows are whole, below.
  const [pressedValue, setPressedValue] = useState<string | null>(null);
  const updateFilters = useCallback(
    (next: BrowseFilters, intent?: FilterChangeIntent, leavingCombos = false) => {
      setPressedValue(pressedValueOf(filters, next));
      // Turning the last pip off returns the mode to Any, as Sets does (#1172) and as removing
      // the colour chip does: `Exactly` with nothing lit filters nothing, the control greys it,
      // and the URL does not write it, so state that kept it would disagree with both.
      const f: BrowseFilters =
        next.colors.length === 0 && next.match === "exactly" ? { ...next, match: "contains" } : next;
      // The panels' add/remove/clear announcements are composed here rather than
      // in the panel: only this component knows how many cards survive the new
      // filter set, and the string quotes that figure. At most one of the two
      // selections moves per change, so the first non-null wins outright.
      // Pressing In no deck over a pressed fact chip clears `quick` while turning Free on: that change is the
      // availability announcement's to name, not "off".
      const quickMessage =
        f.quick !== filters.quick && (f.quick || f.availability === filters.availability)
          ? f.quick
            ? quickFilterCopy.announceOn(quickChipLabel(f.quick), filterCards(cards, f).length)
            : quickFilterCopy.announceOff(filterCards(cards, f).length)
          : null;
      const message =
        quickMessage ??
        // Short-circuits the per-dimension chain: with every filter emptied at
        // once, whichever dimension answered first would name itself as the
        // thing that changed.
        (intent === "clear-all"
          ? collectionChassisCopy.announceClearedAll(totalQuantity)
          : null) ??
        setChangeAnnouncement(filters, f, cards, setOptions, totalQuantity, intent) ??
        typeChangeAnnouncement(filters, f, cards, typeOptions, totalQuantity, intent) ??
        colorChangeAnnouncement(filters, f, cards, colorOptions, totalQuantity, intent) ??
        availabilityChangeAnnouncement(
          filters, f, cards, availabilityOptions, totalQuantity, intent,
        );
      // The messages count cards; with the combos view up the pairs are what the reader is looking at, so none is spoken
      // rather than a card count that matches nothing on screen.
      if (message && (combosSide === null || leavingCombos)) publishAnnouncement(message);
      // Which control, never the text or the pick; one send a session (the registry ceiling).
      const control = filterControlUsed(filters, f);
      if (control) captureEngagement("collection_filter_used", { control });
      setFilters(f);
      setShown(PAGE_SIZE);
      setRevealFrom(null);
    },
    [filters, cards, setOptions, typeOptions, colorOptions, availabilityOptions, totalQuantity, publishAnnouncement, combosSide],
  );
  const showMore = useCallback(() => {
    setRevealFrom(shown);
    setShown((s) => s + PAGE_SIZE);
  }, [shown]);
  const updateSort = useCallback((s: SortKey, direction: SortDirection) => {
    setSort(s);
    setSortDirection(direction);
    remembered.current = { sort: s, direction };
    // The choice is remembered for the next visit, the default order included: pressing Name is a choice too.
    writeViewCookie(COLLECTION_SORT_COOKIE, serializeSortCookie(remembered.current));
    setShown(PAGE_SIZE);
    setRevealFrom(null);
  }, []);

  const filtered = useMemo(() => filterCards(cards, filters), [cards, filters]);
  const sorted = useMemo(() => sortCards(filtered, sort, sortDirection), [filtered, sort, sortDirection]);
  const shownCardRows = useMemo(() => sorted.filter((c) => c.kind !== "token").length, [sorted]);
  // The Tokens filter leaves no card row, so its counts are tokens.
  const tokensOnly = filters.quick === "token";
  const shownRows = tokensOnly ? sorted.length : shownCardRows;
  const tokenRows = useMemo(() => cards.filter((c) => c.kind === "token").length, [cards]);
  // The combos view: both sides arrive in one request when it first opens, held while `served` (the list as the
  // server sent it, not the art-patched copy) is the same one; the filters narrow the pairs here, so a keystroke costs no request.
  const { load: comboLoad, retry: retryCombos } = useCollectionCombos(combosSide !== null, served);
  const comboPairs = useMemo(() => {
    if (comboLoad.kind !== "ready") return null;
    const kept = new Set(filtered.map((c) => c.oracleId));
    const side = (s: ComboSide) => {
      const { pairs, truncated } = comboLoad.sides[s];
      // Every pair of the side is here (a side is bounded only by the server's ceiling), so the count is of the full set;
      // past the ceiling it is a floor.
      const narrowed = narrowCombos(pairs, kept, filters);
      return { pairs: narrowed, count: narrowed.length, floor: truncated };
    };
    return { both: side("both"), one: side("one") };
  }, [comboLoad, filtered, filters]);
  // Until the pairs land the count is unknown, except Own both's, which the page already carries: showing it over the
  // Own one side (or a failed load) would be another side's number.
  const comboShown: number | null =
    combosSide && comboPairs ? comboPairs[combosSide].count : combosSide === "both" ? comboPairCount : null;
  const comboFloor = combosSide && comboPairs ? comboPairs[combosSide].floor : false;

  const anyFilterActive =
    filters.search.trim() !== "" ||
    filters.colors.length > 0 ||
    filters.types.length > 0 ||
    filters.setCodes.length > 0 ||
    (filters.availability ?? []).length > 0 ||
    filters.quick !== undefined;

  const searchOnly = anyFilterActive && filters.colors.length === 0 && filters.types.length === 0
    && filters.setCodes.length === 0 && (filters.availability ?? []).length === 0 && filters.quick === undefined;

  // The pressed quick chip. In no deck is the Availability menu's Free, so the two are one state and the chip shows
  // pressed whichever control set it; the strip then owns it, and it is never also an active-filter chip.
  const availSelection = filters.availability ?? [];
  const freeAlone = availSelection.length === 1 && availSelection[0] === "free";
  const quickPressed: QuickPressed | undefined = combosSide ? "combos" : filters.quick ?? (freeAlone ? "free" : undefined);
  const listCounts = useMemo(() => quickCounts(cards, filters), [cards, filters]);
  const quickCountsNow = useMemo(() => ({ ...listCounts, combos: comboPairCount }), [listCounts, comboPairCount]);

  // `collectionChips` needs a label per code; the bar already built these.
  const chassisChips: FilterChip[] = collectionChips(filters, {
    types: typeOptions,
    sets: setOptions,
    availability: availabilityOptions,
  })
    .filter((chip) => !(chip.key === "avail" && freeAlone))
    .map((chip) => ({
    key: chip.key,
    label: chip.label,
    spoken: chip.spoken,
    dots: chip.dots,
    // The same marker the list rows draw. `chips.ts` reports the states as
    // codes because it is pure; building the glyph is this layer's job.
    leading:
      chip.markers && chip.markers.length > 0 ? (
        <span aria-hidden className="flex shrink-0 items-center gap-[3px]">
          {chip.markers.map((state) => (
            <AvailabilityGlyph
              key={state}
              // `chips.ts` filters `free` out, which is the markerless state.
              state={state as "soft" | "hard" | "over"}
              seam="var(--bg)"
            />
          ))}
        </span>
      ) : undefined,
    // A chip stands for a whole CONTROL, so removing one is the same event as
    // that control's Clear — `chip.next` empties the dimension outright. Without
    // the intent the change falls through to the per-value branch, and removing
    // a `2 colours` chip unsets both while the live region says only
    // "White removed". The search chip has no clear intent because no
    // announcement claims a search change.
    onRemove: () => updateFilters(chip.next, CHIP_CLEAR_INTENT[chip.key]),
  }));

  // `ChipRow`'s clear also reset the sort. The chassis's Clear names itself
  // "Clear all filters" and promises the sort is unchanged, so it no longer
  // does — a visible behaviour change on this route, and the chassis's promise
  // is the one that has to hold.
  //
  // The intent is what makes the live region say "Filters cleared" — so it is
  // carried only when a filter was actually on. `NoResults` draws its CTA in
  // the catalog-unmatched state too, where the reader has a collection but not
  // one card of it resolved: nothing is filtered, the button changes nothing,
  // and announcing a clear would describe an event that did not happen.
  // The write still goes through, so a search of nothing but whitespace — which
  // `anyFilterActive` trims to inactive — is still emptied.
  const pressQuick = (key: QuickPressed) => {
    if (key === "combos") {
      // Pressing it again turns it off; pressing it on opens own both. Filters are held, not cleared.
      setNewVariantId(null);
      // One quick chip at a time: opening the view takes a pressed quick chip (or Free) back, so no filter the strip
      // no longer shows narrows the pairs unseen.
      if (combosSide === null && (filters.quick !== undefined || freeAlone)) {
        updateFilters({ ...filters, quick: undefined, availability: freeAlone ? [] : filters.availability });
      }
      setCombosSide((side) => (side === null ? "both" : null));
      return;
    }
    // One quick chip at a time: pressing another takes the combos view back.
    setCombosSide(null);
    if (key === quickPressed) {
      updateFilters(
        key === "free" ? { ...filters, availability: [] } : { ...filters, quick: undefined },
        key === "free" ? "clear-availability" : undefined,
        true,
      );
      return;
    }
    // One quick chip at a time: pressing one takes the other back.
    if (key === "free") {
      captureToolEvent("find_a_deck_opened", { from: "quick_chip" });
      updateFilters({ ...filters, quick: undefined, availability: ["free"] }, undefined, true);
    } else {
      updateFilters({ ...filters, quick: key, availability: freeAlone ? [] : filters.availability }, undefined, true);
    }
  };
  const quickStrip = (layout: "wide" | "phone") => (
    <QuickFilterStrip counts={quickCountsNow} pressed={quickPressed} onPress={pressQuick} layout={layout} />
  );
  const quickDrawn = drawnQuickChips(quickCountsNow, quickPressed).length > 0;
  const clearAllFilters = () =>
    updateFilters(
      { search: "", colors: [], types: [], setCodes: [], availability: [] },
      anyFilterActive ? "clear-all" : undefined,
    );
  // THE ROWS ON SCREEN, which are not always the window. A `Show more`, a filter or a search that
  // reaches rows whose draw fields have not arrived keeps the rows already drawn on screen, the
  // list `aria-busy`, until they land: about one round trip, with no drawn waiting state.
  const wanted = useMemo(() => (sorted as CollectionRow[]).slice(0, shown), [sorted, shown]);
  const { resolve, failed: fieldsFailed, retry: retryFields } = useCollectionFields(served, wanted, refreshStale, savedToken);
  // Memoized so the rows keep their identity across a render nothing in them moved for: the views are
  // `memo`, so a render of this component that changed no row draws none of them again.
  const resolvedWanted = useMemo(() => wanted.map(resolve), [wanted, resolve]);
  const complete = resolvedWanted.every((r) => r !== null);
  // A press the cache answered at once never draws the edge; one whose rows are still arriving draws it until they land.
  if (complete && pressedValue !== null) setPressedValue(null);
  const filterBusy = complete ? null : pressedValue;
  // The last rows drawn WHOLE, kept as drawn.
  const [held, setHeld] = useState<{ from: CollectionRow[]; rows: BrowseListCard[] }>(() => ({
    from: wanted,
    rows: resolvedWanted.filter((r): r is BrowseListCard => r !== null),
  }));
  if (complete && held.from !== wanted) {
    setHeld({ from: wanted, rows: resolvedWanted as BrowseListCard[] });
  }
  const windowed = complete ? (resolvedWanted as BrowseListCard[]) : held.rows;
  // The reveal is over once the last tile's fade is (the beat, the capped stagger and the 200ms fade, well inside this),
  // counted from when the new rows are on screen: a Show more whose draw fields are still arriving keeps the rows already
  // drawn, and its boundary has to be there when they mount. Dropping it then means a view switch or a breakpoint change,
  // which mounts a fresh list, replays nothing.
  useEffect(() => {
    if (revealFrom === null || !complete) return;
    const done = setTimeout(() => setRevealFrom(null), REVEAL_DONE_MS);
    return () => clearTimeout(done);
  }, [revealFrom, complete]);

  // The ordered ids Prev/Next pages through — the sorted list, not the window,
  // so paging runs past the 200 cards currently rendered. Carries each card's own
  // art and identity (H23 carousel PR 1b).
  const siblings = useMemo(
    () => sorted.map((c) => ({ oracleId: c.oracleId, name: printedNameOf(c), imageUri: c.imageUri, colorIdentity: c.colorIdentity, foil: c.foil })),
    [sorted],
  );
  const siblingIds = useMemo(() => sorted.map((c) => c.oracleId), [sorted]);

  const onOpen = useCallback(
    (id: string, opener: HTMLElement) => openDetail(id, siblings, undefined, { opener }),
    [openDetail, siblings],
  );

  // Tool discovery call 1: on In no deck alone every Commander-legal card gets the labelled Find a deck button.
  const findADeckOn = findADeck !== null && findADeck.hasDeck;
  const illegalIds = useMemo(() => new Set(findADeck?.illegal ?? []), [findADeck]);
  const findADeckButtons = useMemo<FindADeckButtons | null>(
    () =>
      findADeckOn && freeAlone
        ? {
            illegal: illegalIds,
            onPress: (id, opener, place) => {
              captureToolEvent("find_a_deck_opened", { from: FIND_A_DECK_FROM_PLACE[place] });
              openDetail(id, siblings, undefined, { opener, view: "fits" });
            },
          }
        : null,
    [findADeckOn, freeAlone, illegalIds, openDetail, siblings],
  );

  // A `?card=` on arrival opens the modal, but only when the id is actually in the
  // filtered and sorted list the link also describes — an id filtered out by the
  // rest of the URL is not a card this page is showing. Mount-only: after that the
  // modal owns itself, and re-opening on every sort change would fight the reader.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (deepLinked.current) return;
    deepLinked.current = true;
    const id = search.get("card");
    if (id && siblingIds.includes(id)) openDetail(id, siblings);
  }, [search, siblingIds, siblings, openDetail]);

  // Push state → URL via history, not the router. `/collection` ships the whole
  // list in one payload and its page reads no searchParams, so every filter and
  // sort change is answered from state already in this component — a
  // `router.replace` would fetch an RSC payload identical to the one on screen.
  // Serialize the card param only when the open card is still in the current
  // result set; avoids a stale ?card= after a filter drops it.
  const listKey = siblingIds.join(",");
  const mirror = useCallback(
    (openId: string | null) => {
      const qs = serializeParams(
        filters,
        sort,
        sortDirection,
        view,
        openId,
        // The live URL, not the mount-time one: a param this component does not
        // own can arrive after mount and must survive the next filter change.
        window.location.search,
        remembered.current,
        combosSide ? { side: combosSide, newVariantId } : null,
      );
      mirrorUrl(`/collection${qs}`);
    },
    [filters, sort, sortDirection, view, combosSide, newVariantId],
  );

  return (
    <>
      <OpenCardSync siblings={siblings} siblingIds={siblingIds} listKey={listKey} mirror={mirror} combos={combosSide !== null} />
      <FilterBar
        busy={filterBusy}
        colorOptions={colorOptions}
        shown={combosSide ? (comboShown ?? 0) : shownRows}
        total={tokensOnly && !combosSide ? tokenRows : cardRows}
        chips={chassisChips}
        quickWide={quickDrawn ? quickStrip("wide") : null}
        quickPhone={quickDrawn ? quickStrip("phone") : null}
        quickActive={quickPressed !== undefined}
        onClearAll={clearAllFilters}
        // A counter per announcement, so the same sentence spoken twice — the
        // same search re-run to the same count — is heard twice.
        announceId={announceSeq}
        // What the queue measures staleness against. The count alone cannot:
        // two filters can leave the same number of rows.
        revision={JSON.stringify(filters)}
        warnResult={!combosSide && sorted.length === 0}
        resultLine={
          combosSide
            ? comboShown === null
              ? ""
              : quickFilterCopy.combos.result(comboShown, comboFloor)
            : tokensOnly
            ? chassisWide
              ? collectionChassisCopy.tokens(shownRows)
              : collectionChassisCopy.tokensCompact(shownRows)
            : chassisWide
            ? collectionChassisCopy.result(
                shownCardRows,
                cardRows,
                totalQuantity,
                anyFilterActive,
              )
            : // The phone keeps the shorter line the chip row drew: row 3 also
              // carries the view toggle at 390px.
              collectionChassisCopy.resultCompact(shownCardRows)
        }
        filters={filters}
        sort={sort}
        view={resolvedView}
        setOptions={setOptions}
        typeOptions={typeOptions}
        availabilityOptions={availabilityOptions}
        availabilityOk={availabilityOk}
        announcement={announcement}
        onAnnounce={publishAnnouncement}
        onFiltersChange={updateFilters}
        sortDirection={sortDirection}
        onSortChange={updateSort}
        onViewChange={chooseAndKeepView}
        menu={<CollectionCardsMenu counts={holdingCounts} filtered={anyFilterActive} />}
      />
      {pricesFailed && (setIcons || sort === "price") ? (
        <p className="px-[12px] md:px-[34px] pt-[6px] md:pt-[10px] font-mono text-[11.5px] md:text-[11px]" style={{ color: "var(--fg-faint)" }}>
          {sort === "price" ? collectionPriceCopy.readFailed : collectionPriceCopy.readFailedOtherSort}
        </p>
      ) : null}

      {newCards ? <NewCardsStrip line={newCards} kept={freeAlone} /> : null}
      {/* Wrapping only the cards: the provider is a `div`, and the page's section is a flex column whose
          `flex-1` child is the list, so the wrapper takes over that sizing and the chassis above stays a direct child. */}
      <HoverPreviewProvider className="flex flex-1 flex-col">
      {combosSide ? (
        <CombosView
          side={combosSide}
          onSide={setCombosSide}
          load={comboLoad}
          retry={retryCombos}
          pairs={comboPairs?.[combosSide].pairs ?? []}
          counts={comboPairs ? { both: comboPairs.both, one: comboPairs.one } : null}
          filtered={anyFilterActive}
          newVariantId={newVariantId}
          wide={chassisWide}
        />
      ) : sorted.length === 0 ? (
        <NoResults
          query={filters.search}
          colors={filters.colors}
          searchOnly={searchOnly}
          totalCount={totalQuantity}
          // The same `clearAllFilters` the chassis's Clear uses. This was a
          // second implementation of the same action that still reset the sort
          // and announced itself as a set clear — two visible controls with one
          // name behaving differently.
          onClearAll={clearAllFilters}
          onKeepSearch={() =>
            updateFilters({
              search: filters.search,
              colors: [],
              types: [],
              setCodes: [],
              availability: [],
            })
          }
        />
      ) : resolvedView === null ? (
        // The first visit, before hydration: both views, CSS picks one at the same 768px the
        // default reads. The grid copy may be hidden, so its eager tiles are lazy too
        // (`mayBeHidden`), or a phone downloads a screen of art it never shows.
        <>
          <div className="hidden md:block">
            <GridView cards={windowed} totalCards={sorted.length} onShowMore={showMore} revealFrom={revealFrom} onOpen={onOpen} pendingOracleId={pendingOracleId} busy={!complete} showPrice={sort === "price"} showAdded={sort === "added"} setIcons={setIcons} mayBeHidden findADeck={findADeckButtons} />
          </div>
          <div className="md:hidden">
            <RowsView cards={windowed} totalCards={sorted.length} onShowMore={showMore} revealFrom={revealFrom} onOpen={onOpen} pendingOracleId={pendingOracleId} busy={!complete} showPrice={sort === "price"} showAdded={sort === "added"} setIcons={setIcons} findADeck={findADeckButtons} />
          </div>
        </>
      ) : resolvedView === "rows" ? (
        <RowsView cards={windowed} totalCards={sorted.length} onShowMore={showMore} revealFrom={revealFrom} onOpen={onOpen} pendingOracleId={pendingOracleId} busy={!complete} showPrice={sort === "price"} showAdded={sort === "added"} setIcons={setIcons} findADeck={findADeckButtons} />
      ) : (
        <GridView cards={windowed} totalCards={sorted.length} onShowMore={showMore} revealFrom={revealFrom} onOpen={onOpen} pendingOracleId={pendingOracleId} busy={!complete} showPrice={sort === "price"} showAdded={sort === "added"} setIcons={setIcons} findADeck={findADeckButtons} />
      )}
      </HoverPreviewProvider>
      {!complete && fieldsFailed ? (
        <FieldsFailed
          message={withheldFieldsCopy.collection.failed}
          retryLabel={withheldFieldsCopy.retry}
          onRetry={retryFields}
          className="px-[12px] md:px-[34px] pt-[10px] pb-[16px]"
        />
      ) : null}
    </>
  );
});

/**
 * The two jobs that follow the card on screen: keep the modal's paging order and the URL in step with
 * the list. A leaf of its own, so a swipe re-renders this and nothing else on the page.
 */
function OpenCardSync({ siblings, siblingIds, listKey, mirror, combos }: {
  siblings: readonly Sibling[];
  siblingIds: readonly string[];
  listKey: string;
  mirror: (openId: string | null) => void;
  /**
   * The combos view is up, not this list: a card opened there pages through its own combo's pair, so the list may not
   * re-file itself as the modal's order. Left on, an owned piece of a combo sat in the list and the modal paged through
   * the whole collection ("837 of 2,926").
   */
  combos: boolean;
}) {
  const { setSiblings, close: closeDetail } = useCardDetailActions();
  const openOracleId = useCardDetailSelect((s) => s.openOracleId);
  const openInList = openOracleId !== null && siblingIds.includes(openOracleId);

  // This list is a live filter of a larger one, so the order the modal pages
  // through has to move with it: re-file it on every change, and close the modal
  // outright when the card it is showing is no longer one of these results. Both
  // fell out of the old modal for free, because it read the open card back out of
  // `sorted` on every render and rendered nothing when it was not there.
  //
  // ONLY WHEN THE LIST MOVES. A card outside the list is also one the reader went to
  // on purpose: the combo block's partner name opens its partner in this modal, and
  // a partner is rarely in the filtered results — `q=mystical` does not hold
  // Approach of the Second Sun. Closing on "not in the list" alone shut the modal
  // the instant the partner opened, which is what a reader saw as the link closing
  // everything. So the close fires when the RESULTS change and the open card is not
  // among them, and never because the reader moved to another card.
  //
  // Compared by CONTENT, not by array: an art pick patches the list and hands back a
  // new array with the same ids, and that is not the list moving.
  const lastListKey = useRef(listKey);
  useEffect(() => {
    const listMoved = lastListKey.current !== listKey;
    lastListKey.current = listKey;
    if (openOracleId === null || combos) return;
    if (openInList) setSiblings(siblings);
    else if (listMoved) closeDetail();
  }, [siblings, listKey, openOracleId, openInList, setSiblings, closeDetail, combos]);

  useEffect(() => {
    mirror(openInList ? openOracleId : null);
  }, [mirror, openOracleId, openInList]);
  return null;
}

/**
 * The one value a filter change pressed, as `dimension:code`, or null for anything else (a search, Clear all, a
 * chip's ✕ over several values). A value turned on wins over the ones it turned off, so pressing Colorless over two
 * lit colours names Colorless.
 */
function pressedValueOf(prev: BrowseFilters, next: BrowseFilters): string | null {
  for (const dim of ["colors", "types", "setCodes", "availability"] as const) {
    const was = new Set<string>(prev[dim] ?? []);
    const now = new Set<string>(next[dim] ?? []);
    const on = [...now].filter((v) => !was.has(v));
    const off = [...was].filter((v) => !now.has(v));
    if (on.length === 1) return `${dim}:${on[0]}`;
    if (on.length === 0 && off.length === 1) return `${dim}:${off[0]}`;
  }
  return null;
}

"use client";
// QuickAddBar — retrieval, per §Quick add in the Add Panel handoff.
//
// A combobox, not a dialog. DOM focus never leaves the input: the arrows move
// `aria-activedescendant` over the cells and the input keeps the caret, so a
// user can keep typing to narrow while a row is active. That rules out a focus
// trap, a scroll lock and `useDialogA11y` — all three exist to manage focus
// somewhere else, and there is nowhere else.
//
// The popup is a GRID, not a listbox (small items 2 item 6b, board A): a combobox may own either, and a row
// here does two things. Each row is two cells, the thumbnail and name (opens the shipped card detail, the
// results as its list) and Add. ↑↓ move rows keeping the cell, → moves to the name, ← back to Add, ↵ acts on
// the active cell, and typing puts it back on row 1's Add, so type-and-↵ still adds the top match. A press
// anywhere else on the row still adds. Closing the detail hands focus back to the field, query and list kept.
//
// Replaced search-pane.tsx and search-result-row.tsx, both now deleted.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { notLegalMatch, searchCards, type SearchResult } from "../../app/decks/[id]/search-action";
import { addCardToDeck } from "../../app/decks/actions";
import { DECK_ADD_FALLBACK_MESSAGE } from "../../lib/decks/mutation-result";
import { cardDetailCopy, useCardDetailIfAny, useCardIntentIfAny } from "../cards/card-detail-provider";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import { maybeCopy } from "../../lib/copy/maybe";
import { MaybeMark } from "./maybe-mark";
import { NotLegalKeySample } from "../cards/not-legal-mark";
import { deckNoticesCopy } from "../../lib/copy/notices";
import { useDeckMaybe } from "./deck-maybe-handle";
import { colorLabel } from "../../lib/decks/format";
import { isBasicLand } from "../../lib/decks/grouping";
import { SearchField } from "../ui/text-field";
import { escapeDismisses, useSearchDismiss } from "../../lib/ui/search-dismiss";
import { markerAria } from "../ui/availability-marker";
import { comboClauseSpoken } from "../cards/combo-clause";
import { CardSearchRowBody } from "./card-search-row";
import { CardNote, cardNoteSpoken } from "./card-note";
import { factsFromCandidate } from "../../lib/bracket/facts";
import type { NoteCounts } from "../../lib/bracket/card-note";
import type { Bracket } from "../../lib/bracket/types";
import { cardFactName } from "../../lib/copy/card-mark";
import { MutationError } from "../ui/mutation-error";
import { useAddOptimisticCard } from "./optimistic-deck";
import { useFlushBasicCounts } from "./basic-counts";
import { type CardSearchColumn, type CardSearchInput, SEARCH_TIMEOUT_MS, useCardSearch } from "./use-card-search";
import { QuickAddFailedToast } from "./quick-add-failed-toast";
import { type DeckComboMap, useDeckComboMap } from "./use-deck-combo-map";
import { useDeckMutation } from "./use-deck-mutation";
import { useAddCards, useAddCardsUp } from "../collection/add-cards-host";
import { useCollectionEditScope } from "../cards/collection-edit-scope";
import { noteJustOwned } from "../../lib/decks/just-owned";
import { OWNED_RING_EDGE } from "./use-owned-ring";
import { captureEngagement } from "../../lib/analytics/posthog";

interface QuickAddBarProps {
  deckId: string;
  commanderIdentity: string[];
  /** The committed server list, deliberately — see builder-shell.tsx. */
  deckOracleIds: string[];
  /** Required: the empty state interpolates it, and "in ’s colours" is worse
   *  than a type error at the one call site that supplies it. */
  commanderShortName: string;
  /**
   * The commander is not a `deck_cards` row (availability-query.ts:25), so it
   * is absent from `deckOracleIds` while the availability query still counted
   * its claim. Searching your own commander would otherwise read as another
   * deck's hard claim on it.
   */
  commanderOracleId: string;
  /**
   * The query the bar opens with, and the search behind it. Both default to
   * what every real mounting wants — an empty field and the server action.
   *
   * `/about` supplies them together so its figure can draw the panel WITH
   * RESULTS: the bar's rows come from `useCardSearch`, which needs two
   * characters before it asks anything, so a figure taking the defaults draws
   * a search field and an empty list — which is the one thing that entry is
   * not about.
   */
  initialQuery?: string;
  /**
   * Whether the owned-only toggle starts on. True everywhere a player opens
   * the bar — most adds come from the collection. `/about` passes false: its
   * figure lists a card the player does not own, and a panel showing a `not
   * owned` row under an enabled `Owned only` toggle is a state the real search
   * cannot produce.
   */
  initialOwnedOnly?: boolean;
  search?: CardSearchInput["search"];
  /** The combo map's read. Defaults to the server action; see `useDeckComboMap`. */
  loadComboMap?: (deckId: string) => Promise<DeckComboMap>;
  /**
   * The deck's LIVE declaration, for the card note. Required, like the two hosts that already
   * draw the note: null is a real answer (unanswered) and a default would let a mount site
   * forget the prop and draw every note as though nothing had been declared.
   */
  declaredBracket: Bracket | null;
  /** What the deck's list already holds of each kind — the note's ordinals. */
  noteCounts: NoteCounts;
}

/** Shift, Ctrl, Alt or Meta held: the key belongs to the field's own text editing, never to the grid. */
function modified(e: { shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }): boolean {
  return e.shiftKey || e.ctrlKey || e.altKey || e.metaKey;
}

export function QuickAddBar({
  deckId,
  commanderIdentity,
  deckOracleIds,
  commanderShortName,
  commanderOracleId,
  initialQuery = "",
  initialOwnedOnly = true,
  search,
  loadComboMap,
  declaredBracket,
  noteCounts,
}: QuickAddBarProps) {
  const [query, setQuery] = useState(initialQuery);
  const [ownedOnly, setOwnedOnly] = useState(initialOwnedOnly);
  const listId = useId();
  // Moves on every edit of the field, so an add that lands clears only the search it was made from:
  // text typed since, even the same text typed again, is a new search and survives.
  const editGeneration = useRef(0);
  const beginAdd = useCallback(() => {
    const at = editGeneration.current;
    return () => {
      if (editGeneration.current === at) setQuery("");
    };
  }, []);
  // The shipped card detail, which a row's name opens. Absent only where the bar is drawn outside a deck page's
  // provider (the About figure's test), and there the name is not a control and the cell stays on Add.
  const detail = useCardDetailIfAny();
  // Escape, or a press outside the bar and its results, clears the query, which closes the list
  // with it (one rule for every pick-from-a-list field, `useSearchDismiss`). Not for the whole card detail
  // session: a press inside it (its ✕, or a sheet opened over the card, where the card is held and neither id
  // is set) is outside the bar, and closing it returns to the query and list kept. Escape while the card is
  // still loading is `handleKeyDown`'s: focus is still in the field, and it cancels the open instead.
  const detailUp = detail?.sessionActive ?? false;
  // ONE INVALIDATOR for the bridge's ring: every change the reader makes to the search (typing, clearing, the filter
  // either way, a dismiss) moves it. A ring, or a re-run still on its way, belongs to the input it was made for; and a
  // close that arrives after the reader has changed the input (the sheet leaves the page a beat before its close reaches
  // here) re-runs and rings nothing. A ref for the close to read, mirrored in state for the render to key on.
  const inputRef = useRef(0);
  const [inputEpoch, setInputEpoch] = useState(0);
  const bumpInput = useCallback(() => {
    inputRef.current += 1;
    setInputEpoch(inputRef.current);
  }, []);
  // The bridge's Add cards sheet is up (add a card from anywhere, Dock K3 to K5): every press in it is outside the bar,
  // and none of them is the reader putting the search down. The query waits for the sheet to close (K6). Followed
  // through the host's own state: "asked" until the host takes the ask, "up" while it holds it, and let go when the
  // host lets go, so a close the host does not report (one on the way to another route) cannot leave the dismiss off.
  const hostUp = useAddCardsUp();
  const [bridgeState, setBridgeState] = useState<"asked" | "up" | null>(null);
  if (bridgeState === "asked" && hostUp) setBridgeState("up");
  else if (bridgeState === "up" && !hostUp) setBridgeState(null);
  const bridging = bridgeState !== null;
  const { ref: rootRef, onEscape, insideProps } = useSearchDismiss<HTMLDivElement>(
    query.length > 0 && !detailUp && !bridging,
    () => {
      bumpInput();
      setQuery("");
    },
  );

  const {
    trimmed, results, stale, open, noResults, activeIndex, setActiveIndex, move, activeColumn, setActiveColumn,
    failure, retry, dismissFailure, landings,
  } = useCardSearch({ query, colorIdentity: commanderIdentity, ownedOnly, deckId, search, includeNotLegal: true });
  // The cells a row offers, in the order → walks them: Add, the Maybeboard (a deck page of the reader's own), the name.
  const maybe = useDeckMaybe();
  const order: CardSearchColumn[] = ["add", ...(maybe ? (["maybe"] as const) : []), ...(detail ? (["name"] as const) : [])];
  const column: CardSearchColumn = order.includes(activeColumn) ? activeColumn : "add";
  const stepFrom = (by: 1 | -1) => order[order.indexOf(column) + by];
  // Try again hands focus back to the field, so the keyboard stays up on a phone and ↵ adds as usual.
  const fieldRef = useRef<HTMLInputElement>(null);
  const retrySearch = useCallback(() => {
    retry();
    fieldRef.current?.focus();
  }, [retry]);

  // THE BRIDGE (add a card from anywhere, Dock K2 to K6, K-D1, K-D2; READINESS O6 dock part). With Owned only on and
  // nothing owned matching, one press opens the shell's Add cards sheet with the query typed in its search. Closing it
  // brings the dock back as it was, query and Owned only kept, focus in the field; a sheet that saved has the search run
  // again (the rows are read once per query), and the rows that landed owned are ringed, reading their count in
  // --success, until the reader types or flips the filter. Not on a page outside the shell's collection scope (the
  // About figure, a test with no host), where there is no sheet to open.
  const addCards = useAddCards();
  const addInScope = useCollectionEditScope();
  const canBridgeHere = addCards !== null && addInScope;
  // Only for a query the dock could ADD once its card is owned. The owned-only miss says nothing about that: a card
  // outside the commander's identity is never listed, and one not Commander-legal (an Un-set acorn) is listed held,
  // never added, so saving it would leave the dock with nothing to add and the bridge offered again. One read of the same query with the filter
  // off answers it, through the dock's own search and so its own identity and legality rules (`searchCards` takes no
  // limit; its page is 20 rows, and with every row unowned it skips the availability read). It is made only on an
  // owned-only miss, and the answer is kept per query, identity and deck, so going back to an earlier miss reads
  // nothing again. The bridge waits for it. A read that fails, or is unanswered after SEARCH_TIMEOUT_MS, offers
  // nothing: the shipped escape below still stands. An answer is filed under the query it was asked for, so one that
  // lands after the reader moved on never draws a bridge for the new query.
  const listableKey = `${commanderIdentity.join(",")} ${deckId} ${trimmed}`;
  const [listable, setListable] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const probeListable = canBridgeHere && ownedOnly && noResults && !listable.has(listableKey);
  useEffect(() => {
    if (!probeListable) return;
    const key = listableKey;
    let settled = false;
    const file = (any: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      setListable((m) => (m.has(key) ? m : new Map(m).set(key, any)));
    };
    const deadline = setTimeout(() => file(false), SEARCH_TIMEOUT_MS);
    // Legal rows only (no `includeNotLegal`): a not-legal card is never addable, so it does not make the query
    // listable, and the bridge is not offered for it (banned in deck search R1, S5).
    (search ?? searchCards)(trimmed, commanderIdentity, false, deckId).then(
      (found) => file(found.length > 0),
      () => file(false),
    );
    // No cleanup: the answer belongs to its own key, wherever the reader has gone since.
    // `search` is a constant at every call site (see use-card-search.ts); the key carries the rest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probeListable, listableKey]);
  const canBridge = canBridgeHere && listable.get(listableKey) === true;
  // NOT LEGAL. A miss whose card is not legal in Commander says so, rather than blaming the commander's colours or the
  // filter (Primeval Titan, Green and banned, read "No Green card matches" beside a card details sheet reading Green).
  // One read per missed query and identity, either filter state: legality does not hang on the deck's other cards or
  // the filter. Only for the real search: the About figure's resolver never misses, and has no server to ask. Until it
  // answers, or when it fails, the shipped body and escape stand.
  type NotLegalHit = Awaited<ReturnType<typeof notLegalMatch>>;
  const notLegalKey = `${commanderIdentity.join(",")} ${trimmed}`;
  const [notLegal, setNotLegal] = useState<ReadonlyMap<string, NotLegalHit>>(() => new Map());
  const probeNotLegal = noResults && search === undefined && !notLegal.has(notLegalKey);
  useEffect(() => {
    if (!probeNotLegal) return;
    const key = notLegalKey;
    const file = (hit: NotLegalHit) => setNotLegal((m) => (m.has(key) ? m : new Map(m).set(key, hit)));
    notLegalMatch(trimmed, commanderIdentity).then(file, () => file(null));
    // No cleanup: the answer belongs to its own key, wherever the reader has gone since. The key carries the query
    // and the identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [probeNotLegal, notLegalKey]);
  const notLegalHit = noResults ? (notLegal.get(notLegalKey) ?? null) : null;
  const notLegalName = notLegalHit?.name ?? null;
  // The request the ring answers: the same text and filter. With the epoch, any way the input moves clears it.
  const ringKey = `${ownedOnly ? "owned" : "all"} ${trimmed}`;
  // A saving sheet closed: the re-run's landing (the first to land after the close) rings its owned rows. A failed or
  // timed-out re-run lands nothing, so the wait stands for Try again. Read through a ref at the close, not from the
  // press: a landing in between must not count as the re-run's.
  const landingsRef = useRef(landings);
  useLayoutEffect(() => {
    landingsRef.current = landings;
  });
  const [ringAfter, setRingAfter] = useState<{ epoch: number; key: string; after: number } | null>(null);
  const [ringed, setRinged] = useState<{ epoch: number; key: string; ids: ReadonlySet<string> } | null>(null);
  if (ringAfter !== null && (ringAfter.epoch !== inputEpoch || ringAfter.key !== ringKey)) {
    setRingAfter(null);
  } else if (ringAfter !== null && landings > ringAfter.after && !stale) {
    setRingAfter(null);
    setRinged({ epoch: inputEpoch, key: ringKey, ids: new Set(results.filter((r) => r.owned).map((r) => r.oracleId)) });
  }
  const ringedIds = ringed !== null && ringed.epoch === inputEpoch && ringed.key === ringKey ? ringed.ids : null;
  const bridge = useCallback(() => {
    if (!addCards) return;
    setBridgeState("asked");
    setRinged(null);
    // The sheet leaves the page a beat before the close reaches here (its history entry goes first), and the field is
    // live again in that beat. Input changed then is the reader's own new search, already running: nothing is re-run
    // or ringed for it, and focus is not pulled back.
    const at = inputRef.current;
    const key = ringKey;
    addCards({
      initialQuery: trimmed,
      onClosed: ({ saved }) => {
        setBridgeState(null);
        if (inputRef.current !== at) return;
        if (saved) {
          setRingAfter({ epoch: at, key, after: landingsRef.current });
          retry();
        }
        fieldRef.current?.focus();
      },
    });
  }, [addCards, trimmed, ringKey, retry]);

  // Keyed on the COMMITTED list, which is what this prop is (see its doc): the re-read after an
  // add must see the deck the add produced, and the optimistic list moves before that exists.
  const { map: comboMap, start: startComboMap } = useDeckComboMap(
    deckId,
    deckOracleIds.join(","),
    loadComboMap,
  );

  // The commander counts, though it is no `deck_cards` row: `addCardToDeck`
  // refuses it (`validateCardForDeck` returns `is-commander`), so a row left
  // actionable here is a button that fails every time it is pressed.
  const inDeck = useCallback(
    (r: SearchResult) =>
      r.oracleId === commanderOracleId ||
      (deckOracleIds.includes(r.oracleId) && !isBasicLand(r.typeLine)),
    [deckOracleIds, commanderOracleId],
  );
  // Distinct from `inDeck`, which drives the "In deck" label and the add guard:
  // this one answers "did the excluded query drop a claim of ours on this
  // card", which is the only thing `selfExcluded` is allowed to mean.
  //
  // So it deliberately does NOT reuse `inDeck`, whose basic-land carve-out
  // exists to keep a second Forest addable. A Forest already on the list is
  // still a `deck_cards` row and the read still dropped it, and inheriting that
  // carve-out drew a false `none free` on the last Forest a player owns.
  const selfClaims = useCallback(
    (r: SearchResult) =>
      deckOracleIds.includes(r.oracleId) || r.oracleId === commanderOracleId,
    [deckOracleIds, commanderOracleId],
  );

  // The same formatter the deck header uses. `BG-legal` and `Golgari` were two
  // names for one constraint, thirty pixels apart on the no-results state.
  const identity = colorLabel(commanderIdentity);
  const unownedShown = results.filter((r) => !r.owned).length;

  function cellId(i: number, cell: CardSearchColumn | "row") {
    return `${listId}-${i}-${cell}`;
  }

  // The shipped card detail, opened as `CardDetailTrigger` opens it, with the results as its list. The opener is
  // the field, so closing the card hands focus back to it: DOM focus was never anywhere else.
  const openDetails = useCallback(
    (r: SearchResult) => {
      detail?.open(
        r.oracleId,
        results.map((x) => ({ oracleId: x.oracleId, name: x.name, imageUri: x.imageUri })),
        undefined,
        { opener: fieldRef.current },
      );
    },
    [detail, results],
  );

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "ArrowRight" && !modified(e) && open && stepFrom(1)) {
      // Only while the list is open and the move is a real one; otherwise the caret moves in the text as usual. A
      // modified arrow (Shift to select, Ctrl/Alt/Meta to jump by word or line) is always the field's own.
      e.preventDefault();
      setActiveColumn(stepFrom(1)!);
    } else if (e.key === "ArrowLeft" && !modified(e) && open && stepFrom(-1)) {
      e.preventDefault();
      setActiveColumn(stepFrom(-1)!);
    } else if (e.key === "Enter") {
      if (!open) return;
      e.preventDefault();
      // Typing past the rows on screen and hitting Enter must not act on whatever
      // the previous query matched: not an add, and not a card's details either.
      if (stale) return;
      const active = results[activeIndex];
      if (!active) return;
      if (column === "name") openDetails(active);
      else if (column === "maybe") {
        if (!inDeck(active) && !active.notLegal) maybeRef.current?.(active);
      } else if (!inDeck(active) && !active.notLegal) addRef.current?.(active);
    } else if (detail && escapeDismisses(e, detail.pendingOracleId !== null, detail.close)) {
      // The card's read is in flight and nothing is drawn yet: Escape abandons that open, and the query
      // and list stay, as a close of the card would leave them.
      return;
    } else onEscape(e);
  }

  // The row owns the mutation hook, so Enter reaches it through a ref rather
  // than the bar duplicating the add path. Stable, or the active row's
  // registration effect would re-run on every keystroke.
  const addRef = useRef<((r: SearchResult) => void) | null>(null);
  const maybeRef = useRef<((r: SearchResult) => void) | null>(null);
  const registerAdd = useCallback((fn: (r: SearchResult) => void) => {
    addRef.current = fn;
  }, []);
  const registerMaybe = useCallback((fn: (r: SearchResult) => void) => {
    maybeRef.current = fn;
  }, []);

  return (
    <div ref={rootRef} className="flex flex-col">
      <div className="flex items-center gap-[14px] flex-wrap">
        <SearchField
          // 44px at phone width is the handoff's tap-target floor. The fill and
          // the idle border come from FIELD_CHROME and are deliberately not
          // overridden: pinning the border to accent here made the field look
          // focused at rest, so SearchField's focus-within accent had nothing
          // left to say.
          containerClassName="flex-1 min-w-[220px] max-w-[520px] h-[44px] md:h-[38px] py-0"
          // 16px on mobile so Safari does not zoom the page on focus.
          className="text-[16px] [@media(pointer:fine)]:md:text-[14px]"
          ref={fieldRef}
          role="combobox"
          aria-haspopup="grid"
          aria-expanded={open}
          // Only while the grid is mounted: a reference to an element that is
          // not in the DOM is one an assistive tech cannot follow.
          aria-controls={open ? listId : undefined}
          // The active CELL, not the row: which of the two ↵ acts on is the thing the reader needs to hear.
          aria-activedescendant={open ? cellId(activeIndex, column) : undefined}
          aria-autocomplete="list"
          aria-label={addPanelCopy.quickAdd.fieldAria(identity)}
          placeholder={addPanelCopy.quickAdd.placeholder(identity)}
          autoComplete="off"
          spellCheck={false}
          value={query}
          // Focus is the earliest honest signal that a search is coming; the change handler
          // starts it too, for a value that arrives without a focus event.
          onFocus={startComboMap}
          onChange={(e) => {
            startComboMap();
            editGeneration.current += 1;
            bumpInput();
            setQuery(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          clearLabel={addPanelCopy.quickAdd.clear}
          onClear={() => {
            bumpInput();
            setQuery("");
          }}
        />

        <label
          className="flex items-center gap-[7px] text-[12px] cursor-pointer select-none"
          style={{ color: "var(--fg-muted)" }}
        >
          <input
            type="checkbox"
            className="sr-only peer"
            checked={ownedOnly}
            onChange={(e) => {
              bumpInput();
              setOwnedOnly(e.target.checked);
            }}
            aria-label={addPanelCopy.quickAdd.ownedToggleAria}
          />
          <span
            className="relative inline-block rounded-[999px] peer-focus-visible:ring-2 peer-focus-visible:ring-[color:var(--accent)]"
            style={{ width: 30, height: 17 }}
            aria-hidden
          >
            <span
              className="transition-colors motion-reduce:transition-none"
              style={{
                display: "block",
                width: 30,
                height: 17,
                borderRadius: 999,
                background: ownedOnly ? "var(--accent)" : "var(--elevated)",
              }}
            />
            <span
              className="transition-[transform,background-color] motion-reduce:transition-none"
              style={{
                position: "absolute",
                top: 2,
                left: 2,
                // The knob slides on transform, not `left`: a layout property animates on the main thread.
                transform: ownedOnly ? "translateX(13px)" : "none",
                width: 13,
                height: 13,
                borderRadius: 999,
                background: ownedOnly ? "var(--bg)" : "var(--fg-faint)",
              }}
            />
          </span>
          {addPanelCopy.quickAdd.ownedToggle}
        </label>

        {/* The count is the status for the search itself, so a screen reader
            hears how many matches landed without moving off the field. */}
        <span
          role="status"
          className="font-mono text-[10.5px] ml-auto"
          style={{ color: "var(--fg-locked)" }}
        >
          {/* Empty while idle, and the element stays mounted: a live region has
              to be in the document before it updates, or the first count it
              carries is never announced. Idle used to draw the identity note,
              which the placeholder now carries — a standing line in a live
              region also meant a screen reader heard the identity again every
              time the search emptied. */}
          {open || noResults
            ? ownedOnly
              ? addPanelCopy.quickAdd.resultCountWithIdentity(results.length, identity)
              : unownedShown > 0
                ? addPanelCopy.quickAdd.ownedFilterOffNote(unownedShown)
                : addPanelCopy.quickAdd.resultCountWithIdentity(results.length, identity)
            : ""}
        </span>
      </div>

      {/* §Results panel — "rises off the bar", per the handoff's upward shadow.
          `order-first` lifts it above the field visually while leaving the DOM
          in combobox-then-listbox order, which is what a screen reader wants and
          what `aria-activedescendant` describes. Rendered in flow below the
          field instead, it grew off the bottom of the phone viewport and put the
          no-results escape hatch under the tab bar, unreachable. The negative
          margins bleed it to the edges of the sticky container it sits in. */}
      {(open || noResults) && (
        <div
          // `overscroll-contain` (Hugh, 2026-10-03): stops a scroll of these results at
          // either end from chaining into the page behind, when this dock sits under a
          // scroll-locked dialog.
          className="order-first -mx-[16px] md:-mx-[30px] -mt-[10px] md:-mt-[11px] mb-[10px] md:mb-[11px] px-[16px] md:px-[30px] py-[12px] max-h-[290px] md:max-h-[400px] overflow-y-auto overscroll-contain"
          style={{
            background: "var(--bg)",
            borderTop: "1px solid var(--border-strong)",
            boxShadow: "0 -16px 40px rgba(0,0,0,0.5)",
          }}
        >
      {open && (
        <>
          <ul
            id={listId}
            role="grid"
            aria-label={addPanelCopy.quickAdd.resultsAria}
            className="anim-quickadd-in list-none m-0 p-0 flex flex-col gap-[6px]"
          >
            {results.map((r, i) => (
              <QuickAddRow
                key={r.oracleId}
                rowId={cellId(i, "row")}
                nameCellId={cellId(i, "name")}
                addCellId={cellId(i, "add")}
                maybeCellId={cellId(i, "maybe")}
                activeColumn={i === activeIndex ? column : null}
                onOpenDetails={detail ? () => openDetails(r) : undefined}
                result={r}
                comboPartner={comboMap?.[r.oracleId] ?? null}
                query={trimmed}
                deckId={deckId}
                inDeck={inDeck(r)}
                selfClaimed={selfClaims(r)}
                declaredBracket={declaredBracket}
                noteCounts={noteCounts}
                onActivate={() => setActiveIndex(i)}
                registerAdd={i === activeIndex ? registerAdd : undefined}
                registerMaybe={i === activeIndex ? registerMaybe : undefined}
                beginAdd={beginAdd}
                ringed={ringedIds?.has(r.oracleId) ?? false}
              />
            ))}
          </ul>
          <p
            // Keyboard hint: a touch screen has no arrow keys to name.
            className={`font-mono text-[10px] mt-[8px] [@media(pointer:coarse)]:hidden${detail ? " flex items-center gap-[12px]" : ""}`}
            style={{ color: "var(--fg-locked)" }}
          >
            {detail || maybe ? (
              // The board's hint (A1, A2, `.qp .hint`): three runs 12px apart, the middle one naming the other cell drawn
              // stronger, and swapping with it.
              <>
                <span>{addPanelCopy.quickAdd.keyboardHintMove} ·</span>
                <b className="font-medium" style={{ color: "var(--fg-muted)" }}>
                  {column === "name"
                    ? maybe
                      ? maybeCopy.hint.back
                      : addPanelCopy.quickAdd.keyboardHintBackToAdd
                    : column === "maybe"
                      ? detail
                        ? maybeCopy.hint.toDetails
                        : maybeCopy.hint.back
                      : maybe
                        ? maybeCopy.hint.toMaybe
                        : maybeCopy.hint.toDetails}
                </b>
                <span>
                  ·{" "}
                  {column === "name"
                    ? addPanelCopy.quickAdd.keyboardHintOpensDetails
                    : column === "maybe"
                      ? maybeCopy.hint.send
                      : addPanelCopy.quickAdd.keyboardHintAdd}{" "}
                  · {addPanelCopy.quickAdd.keyboardHintDismiss}
                </span>
              </>
            ) : (
              addPanelCopy.quickAdd.keyboardHint
            )}
          </p>
        </>
      )}

      {noResults && (
        // Centred, and the same shape as the app's other empty states: this is
        // a dead end rather than a row of the list, so it is not left-aligned
        // against results that are not there.
        <div className="flex flex-col items-center text-center py-[26px] px-[30px]">
          <p className="font-display font-bold text-[17px] m-0" style={{ color: "var(--fg)" }}>
            {addPanelCopy.quickAddEmpty.heading}
          </p>
          <p
            className="text-[13.5px] leading-[1.55] mt-[8px] max-w-[420px]"
            style={{ color: "var(--fg-muted)" }}
          >
            {notLegalName !== null
              ? addPanelCopy.quickAddEmpty.notLegal(notLegalName)
              : ownedOnly
                ? addPanelCopy.quickAddEmpty.body(trimmed, commanderShortName)
                : addPanelCopy.quickAddEmpty.bodyAllCards(trimmed, identity)}
          </p>
          {/* The bridge (Dock K2, K-D1): the card may be one the reader holds but has not logged, hidden by the
              filter, so it is offered only while the filter is on, above the escape that drops it. */}
          {ownedOnly && canBridge && notLegalName === null && (
            <button
              type="button"
              onClick={bridge}
              className="mt-[14px] min-h-[44px] rounded-[10px] border border-solid border-[color:var(--border-strong)] bg-transparent px-[16px] inline-flex items-center gap-[8px] font-sans text-[14px] font-medium text-[color:var(--fg)] cursor-pointer hover:bg-[color:var(--elevated)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--accent)]"
            >
              {/* --accent-text, not the board's --accent: the glyph is drawn in currentColor, and an accent drawn as
                  text reads --accent-text (text inks addendum R1; the Phyrexia theme's --accent fails AA here). */}
              <span aria-hidden className="flex text-[color:var(--accent-text)]">
                <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 3.6v12.8M3.6 10h12.8" />
                </svg>
              </span>
              {addPanelCopy.quickAddEmpty.addToCollection}
            </button>
          )}
          {/* The one honest escape, and only while the filter is what is
              standing in the way. With it already off, this really is a miss.
              Under the bridge it sits 8px below, in a 36px box (K2). Under the not-legal line only for a card in the
              commander's colours: the dock lists it, held, once the filter is off (banned in deck search R1, S6). An
              off-colour one is never listed, so dropping the filter would find nothing. */}
          {ownedOnly && (notLegalHit === null || notLegalHit.inIdentity) && (
            <button
              type="button"
              onClick={() => {
                bumpInput();
                setOwnedOnly(false);
              }}
              className={`${canBridge ? "mt-[8px] min-h-[36px] inline-flex items-center" : "mt-[12px]"} text-[12.5px] font-semibold underline cursor-pointer text-[color:var(--accent-text)] bg-transparent border-none`}
              style={{ padding: 0 }}
            >
              {addPanelCopy.quickAddEmpty.dropFilter}
            </button>
          )}
        </div>
      )}
        </div>
      )}

      {/* A search that failed says so in the deck toast and nowhere on the bar (small items 2, item 8). Keyed on the
          failure, so one after another comes back with its own toast window. */}
      {failure !== null && (
        <QuickAddFailedToast key={failure} insideProps={insideProps} onRetry={retrySearch} onDone={dismissFailure} />
      )}
    </div>
  );
}

interface QuickAddRowProps {
  /** The row's id: both cells take its label (the card and its figures) as their description. */
  rowId: string;
  nameCellId: string;
  addCellId: string;
  maybeCellId: string;
  /** The keyboard's cell on this row, or null when another row is active. */
  activeColumn: CardSearchColumn | null;
  /** Opens the card's details; absent with no card-detail provider, where the name is not a control. */
  onOpenDetails?: () => void;
  result: SearchResult;
  /** Null for a card with no combo, and for a map that has not landed. */
  comboPartner: { oracleId: string; name: string } | null;
  query: string;
  deckId: string;
  inDeck: boolean;
  /** This deck holds a claim the availability read excluded. See QuickAddBar. */
  selfClaimed: boolean;
  declaredBracket: Bracket | null;
  noteCounts: NoteCounts;
  onActivate: () => void;
  registerAdd?: (fn: (r: SearchResult) => void) => void;
  /** Enter on the Maybeboard cell reaches the row's press the way Enter on Add reaches its add. */
  registerMaybe?: (fn: (r: SearchResult) => void) => void;
  /** Called as the add starts; the function it returns is called once the add lands, and clears the
   *  bar's query unless the reader has edited it since. Not called on a refusal, which this row
   *  reports, so it has to stay on screen to say it. */
  beginAdd: () => () => void;
  /** The dock's bridge just saved this card to the collection: the row rings and reads its count in --success (K6). */
  ringed?: boolean;
}

function QuickAddRow({
  rowId,
  nameCellId,
  addCellId,
  maybeCellId,
  activeColumn,
  onOpenDetails,
  result,
  comboPartner: comboHit,
  query,
  deckId,
  inDeck,
  selfClaimed,
  declaredBracket,
  noteCounts,
  onActivate,
  registerAdd,
  registerMaybe,
  beginAdd,
  ringed = false,
}: QuickAddRowProps) {
  const maybe = useDeckMaybe();
  const onBoard = maybe?.holds(result.oracleId) ?? false;
  // The cell never adds: a press sends the card to the box, or takes it off when it is already there.
  // BANNED IN DECK SEARCH R1 (S2): a card not legal in Commander is listed, held like an In deck row: thumbnail
  // greyed, no Add, no Maybeboard press, its name still opens card details. Its Add slot says why.
  const notLegal = result.notLegal === true;
  const pressMaybe = useCallback(() => {
    if (!maybe || notLegal) return;
    if (maybe.holds(result.oracleId)) maybe.unpark(result);
    else maybe.park(result, "search");
  }, [maybe, result, notLegal]);
  useLayoutEffect(() => {
    if (registerMaybe) registerMaybe(() => pressMaybe());
  }, [registerMaybe, pressMaybe]);
  const active = activeColumn !== null;
  // Hovering the name reads the card ahead of the press, as a decklist name's trigger does.
  const intent = useCardIntentIfAny(result.oracleId);
  const { applied, isPending, error, run } = useDeckMutation(inDeck, DECK_ADD_FALLBACK_MESSAGE);
  const held = applied || notLegal;
  // In deck wins where both apply (a deck imported before a ban holds the card): the row says what it is to this deck.
  const showNotLegal = notLegal && !applied;
  const addOptimisticCard = useAddOptimisticCard();
  // An add is ONE MORE copy; the basics stepper's pending save is an absolute count. Settle that first, or
  // the stepper's figure lands after the add and erases it.
  const flushBasicCounts = useFlushBasicCounts();
  const ownership = result.owned
    ? addPanelCopy.quickAdd.rowOwned(result.ownedQty)
    : addPanelCopy.quickAdd.rowNotOwned;
  // Matrix 4, "the partner itself": a card in the deck carries no mark. `applied` covers both
  // a card that was in the deck already and one added from this row a moment ago — which is
  // the one clause an add can falsify, so this line is also the instant half of the refresh.
  const comboPartner = applied ? null : comboHit;
  const ownershipShort = result.owned ? addPanelCopy.quickAdd.rowOwnedShort(result.ownedQty) : undefined;
  // THE CARD NOTE, the third host after the Consider tile and the top-off row. The ordinal
  // keys on `inDeck` — the COMMITTED list — never on `applied`, which also turns true the
  // instant this row is pressed. The deck's counts move only when the add lands and the page
  // revalidates, so gating on `applied` counts the card twice for that beat: the Consider
  // tile's note did exactly that, "your 4th" dropping to "your 3rd" under the press.
  const note = {
    facts: result.facts,
    declared: declaredBracket,
    counts: noteCounts,
    density: "row" as const,
    inDeck,
  };
  const marks = factsFromCandidate(result.facts) ?? [];

  // The guard lives here rather than on the click handler alone: Enter reaches
  // the row through registerAdd, which would otherwise re-fire the mutation
  // while the optimistic row is showing but deckOracleIds has not caught up.
  const handleAdd = useCallback(async () => {
    if (held) return;
    // At the press, not after the flush: a search typed while the queue drains is a newer generation, and
    // completing this add must not clear it.
    const added = beginAdd();
    // Settled BEFORE the add's own prediction: a step pressed while the queue drains then lands in the
    // stepper's figure, and the one copy this adds is counted once, on top of it.
    if (isBasicLand(result.typeLine)) await flushBasicCounts();
    run(
      async () => {
        const outcome = await addCardToDeck(deckId, result.oracleId);
        if (!outcome || outcome.ok) {
          captureEngagement("deck_card_added", { via: "search" });
          added();
          // A card the bridge just saved, and the deck accepted: its row on this deck rings too (K7, READINESS O9).
          // Not on a refusal, which leaves no row to ring.
          if (ringed) noteJustOwned(deckId, result.oracleId);
        }
        return outcome;
      },
      () =>
        addOptimisticCard({
          oracleId: result.oracleId,
          name: result.name,
          typeLine: result.typeLine,
          cardTypeGroup: result.cardTypeGroup,
          role: result.role,
          owned: result.owned,
          quantity: 1,
          auto: false,
          // Carried, not left absent: the optimistic row draws before the
          // revalidate lands, and a row whose pips appear a beat after the rest
          // of it reads as the list correcting itself.
          // Null on an optimistic row: the search result carries the oracle
          // name only, and this row exists for the beat before the server
          // answers. The revalidate supplies the printed name; until then the
          // row reads exactly as it does today.
          printedName: null,
          printedSetCode: null,
          printedCollectorNumber: null,
          manaCost: result.manaCost,
          cmc: result.cmc,
          imageUri: result.imageUri,
        }),
    );
  }, [held, run, deckId, result, addOptimisticCard, beginAdd, flushBasicCounts, ringed]);

  // The bar's Enter handler adds through whichever row is active. Layout rather
  // than passive: a passive effect runs after paint, leaving a window in which
  // the row is on screen and Enter still reaches the previous row's handler.
  useLayoutEffect(() => {
    if (registerAdd) registerAdd(() => handleAdd());
  }, [registerAdd, handleAdd]);

  // The label has to carry everything the row draws, or a screen reader
  // hears less than the screen shows: the owned figure and the in-deck
  // state both change whether the row is worth acting on. Composed from the
  // shipped strings rather than a new one.
  const summary = [
    addPanelCopy.quickAdd.rowAria(
      result.name,
      result.typeLine,
      result.owned,
      // `selfClaimed`, not `applied`: `applied` also covers a row the player
      // has just added in this session, whose availability figures were read
      // before the add and are not self-excluded for it.
      result.availability
        ? markerAria(result.availability, { selfExcluded: selfClaimed })
        : null,
    ),
    result.flavorName
      ? `${addPanelCopy.quickAdd.rowFlavorNamePrefix}${result.flavorName}`
      : null,
    result.owned ? addPanelCopy.quickAdd.rowOwned(result.ownedQty) : null,
    // The words the phone row replaces with a glyph, so the ear gets the whole sentence.
    comboPartner ? comboClauseSpoken(comboPartner.name, "completes") : null,
    applied ? addPanelCopy.quickAdd.rowInDeck : null,
    showNotLegal ? deckNoticesCopy.card.spoken : null,
    onBoard && !applied ? maybeCopy.onBoard : null,
    // The marks, then the note that elaborates them — the top-off row's order, and the
    // order they are drawn in. Both are drawn aria-hidden, so this is where they are heard.
    marks.length > 0 ? marks.map(cardFactName).join(", ") : null,
    cardNoteSpoken(note) || null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <li
      role="row"
      aria-label={summary}
      onMouseEnter={onActivate}
      // Keeps focus in the field, so the next search can be typed straight after the add.
      onMouseDown={(e) => e.preventDefault()}
      onClick={handleAdd}
      // An in-deck row is not actionable, so it must not offer a pointer.
      className={`flex flex-col rounded-[9px] min-h-[56px] md:min-h-[52px] px-[10px] md:px-[12px] py-[8px] ${held ? "cursor-default" : "cursor-pointer"}`}
      data-quick-add-ring={ringed || undefined}
      style={{
        background: "var(--surface)",
        border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
        ...(ringed ? { boxShadow: OWNED_RING_EDGE } : {}),
      }}
    >
      <CardSearchRowBody
        result={result}
        query={query}
        ownership={ownership}
        dim={held}
        selfExcluded={selfClaimed}
        seam="var(--surface)"
        comboPartner={comboPartner}
        ownershipShort={ownershipShort}
        ownershipTone={ringed && result.owned ? "var(--success)" : undefined}
        marks={marks}
        nameClassName="flex-1 min-w-0 md:flex-none md:w-[210px] flex flex-col"
        // The first cell: the thumbnail and the name, the full height of the row's line (the phone's first target, A3).
        // A card note drawn under that line is the row's, not the cell's: pressing it adds, as anywhere else on the row.
        nameCell={(cell) => (
          <span
            id={nameCellId}
            role="gridcell"
            // The active descendant is a cell, so each cell carries the row's card and figures as its description:
            // ↑↓ land on a cell, and its action alone ("Add") would not say which card.
            aria-describedby={rowId}
            aria-label={onOpenDetails ? cardDetailCopy.triggerAria(result.name) : result.name}
            {...(onOpenDetails ? intent : {})}
            onClick={
              onOpenDetails
                ? (e) => {
                    // The name's press is the details, not the row's add.
                    e.stopPropagation();
                    onOpenDetails();
                  }
                : undefined
            }
            className="group/name flex-1 min-w-0 md:flex-none self-stretch -my-[8px] py-[8px] flex items-center gap-[10px] md:gap-[12px] rounded-[6px]"
            style={
              activeColumn === "name"
                ? {
                    // The board's active name cell (A2): the focus ring moves here off the row's Add.
                    boxShadow: "0 0 0 2px var(--accent)",
                    outline: "3px solid color-mix(in oklab, var(--accent) 22%, transparent)",
                    outlineOffset: 2,
                  }
                : undefined
            }
          >
            {cell}
          </span>
        )}
        trailing={
          <>
          {/* A not-legal row keeps its Maybeboard cell, empty and zero-width, so → still has a cell to describe (the
              list's columns are the same on every row); its "! Not legal" takes the two cells' room, so the pips and
              the owned column stay in line with the rows above (S2). That holds where the Maybeboard cell is drawn (a
              deck page of the reader's own, where the dock lives); without it the slot is as wide as its words. */}
          {maybe ? (
            <span
              id={maybeCellId}
              role="gridcell"
              aria-describedby={rowId}
              aria-label={applied ? addPanelCopy.quickAdd.rowInDeck : showNotLegal ? deckNoticesCopy.card.spoken : onBoard ? maybeCopy.onBoardAria(result.name) : maybeCopy.sendAria(result.name)}
              // An in-deck or not-legal row has no Maybeboard press: the cell stays, empty, so Add keeps its place.
              aria-disabled={held || undefined}
              onClick={
                held
                  ? undefined
                  : (e) => {
                      // Its own press: never the row's add.
                      e.stopPropagation();
                      pressMaybe();
                    }
              }
              className={`flex-none flex items-center justify-center min-h-[44px] md:min-h-[36px] ${showNotLegal ? "w-0" : "w-[44px] md:w-[36px]"}`}
            >
              {held ? null : (
                <span
                  aria-hidden
                  className="flex items-center justify-center w-[44px] h-[44px] md:w-[36px] md:h-[36px] rounded-[7px] transition-colors"
                  style={{
                    color: onBoard ? "var(--accent-text)" : "var(--fg-muted)",
                    background: onBoard ? "color-mix(in oklab, var(--accent) 18%, transparent)" : "transparent",
                    // A ghost square at rest, as the handoff drew it: a bare glyph beside Add read as a decoration.
                    border: `1px solid ${onBoard || activeColumn === "maybe" ? "var(--accent)" : "var(--border-strong)"}`,
                    ...(activeColumn === "maybe" ? { outline: "3px solid color-mix(in oklab, var(--accent) 22%, transparent)", outlineOffset: 2 } : {}),
                  }}
                >
                  <MaybeMark size={16} />
                </span>
              )}
            </span>
          ) : null}
          <span
            id={addCellId}
            role="gridcell"
            aria-describedby={rowId}
            aria-label={applied ? addPanelCopy.quickAdd.rowInDeck : showNotLegal ? deckNoticesCopy.card.spoken : addPanelCopy.quickAdd.rowAdd}
            // An in-deck or not-legal row's Add is not actionable; its name still opens the card.
            aria-disabled={held || undefined}
            // The phone's second target (A3): 56 x 44, whatever the slot draws.
            // A not-legal row's slot spans the Maybeboard cell's room as well (the zero-width cell and the gap before it):
            // 44 + 10 + 56 on a phone, 36 + 12 + 56 on a desktop, less that gap.
            className={`flex-none flex items-center justify-end min-h-[44px] md:min-h-[36px] ${showNotLegal && maybe ? "w-[100px] md:w-[92px]" : "min-w-[56px]"}`}
          >
            {applied ? (
              // Label as well as greyscale, and aria-disabled on this cell.
              <span
                className="flex-none font-sans text-[12.5px] font-semibold text-right whitespace-nowrap md:w-[56px] md:flex md:justify-end"
                style={{ color: "var(--success)" }}
              >
                {addPanelCopy.quickAdd.rowInDeck}
              </span>
            ) : showNotLegal ? (
              // The app's one not-legal mark and the deck notices' tag word, in the slot Add would take (S2). The bare
              // glyph (no tooltip): the words stand beside it, as In deck carries a label as well as the greyscale.
              <span
                className="flex-none inline-flex items-center justify-end gap-[6px] font-sans text-[12.5px] font-semibold whitespace-nowrap"
                style={{ color: "var(--fg)" }}
              >
                <NotLegalKeySample ground="--surface" />
                {addPanelCopy.quickAdd.rowNotLegal}
              </span>
            ) : (
              <>
                {/* The key caption is for a keyboard: md width AND a fine pointer, as CSS (not
                    useKeyboardLikely, whose query is an OR). Elsewhere the active row draws the
                    same ghost Add as every other row. */}
                {activeColumn === "add" && (
                  <span
                    aria-hidden
                    className="hidden [@media(pointer:fine)]:md:inline flex-none font-mono text-[11px] text-right md:w-[56px]"
                    style={{ opacity: isPending ? 0.5 : undefined, color: "var(--accent-text)" }}
                  >
                    {addPanelCopy.quickAdd.rowAddActive}
                  </span>
                )}
                {/* Drawn as a control, but not one: the gridcell around it is what the keyboard
                    reaches (DOM focus stays in the field), and a press anywhere on the row outside
                    the name adds. A real <button> here would be a second interactive thing in the
                    cell. Border and fill are classes so active: can show the press. */}
                <span
                  aria-hidden
                  className={`flex-none font-sans text-[13px] md:text-[12.5px] font-semibold flex items-center justify-center w-[56px] h-[44px] md:h-[36px] rounded-[7px] bg-transparent text-[color:var(--accent-text)] [border:1px_solid_var(--border-strong)] active:bg-[color:var(--elevated)] active:[border-color:var(--accent)] transition-colors${activeColumn === "add" ? " [@media(pointer:fine)]:md:hidden" : ""}`}
                  style={{ opacity: isPending ? 0.5 : undefined }}
                >
                  {addPanelCopy.quickAdd.rowAdd}
                </span>
              </>
            )}
          </span>
          </>
        }
      />

      {/* Both cells' description: the active descendant is a cell, and its action alone would not say which card.
          Between the row's line and its note, so the line stays the first child and the note the last (both measured). */}
      <span id={rowId} hidden>
        {summary}
      </span>

      {/* Below the row's line, inside its box — §C's host matrix for this row, and NOT indented.
          The matrix gives the name-column indent to the TOP-OFF row alone and says "atom
          unchanged" for this one, and the canvas's quick-add artboard (§1c) draws the note flush
          with the row's own content edge. The top-off row indents because its tick column sits
          under the note's natural start; this row leads with the card's crop instead, and the
          note runs the row's full width beneath it. `probe:card-note` asserts the flush edge. */}
      <CardNote {...note} spokenElsewhere />

      {error && <MutationError message={error} />}
    </li>
  );
}

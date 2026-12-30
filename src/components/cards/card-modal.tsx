"use client";
// Card detail modal per property table §Card Detail Modal.
// - Mobile: full-screen sheet, art up top with color-identity gradient fallback
// - Desktop: 820px centered overlay, two-column (320px art + content), Prev/Next
// - Focus trap (READINESS #5): queries focusable children, wraps Tab/Shift+Tab
// - Escape closes; focus returns to the previously-focused element on close

import { captureClientError } from "../../lib/sentry/capture-client";
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import type { BrowseCard, Finish, PreferredPrinting, BrowsePrinting } from "../../lib/collection/browse";
import {
  printingCaption,
  matchesPreference,
  resolvedPrinting,
  cardArt,
  type CardArt,
} from "../../lib/collection/browse";
import { printingPickerCopy, printingStripCopy } from "../../lib/copy/collection";
import { clearCardArtPreference, setCardArtPreference } from "../../app/collection/actions";
import type { CardCombo } from "../../lib/combos/near-combos";
import { PrintingRegion, printingKey } from "./printing-region";
import { PrintingStrip, orderStrip, stripKey } from "./printing-strip";
import { PanelWishlistFoot, PrintingsButton, PrintingsPanel } from "./printings-panel";
import { setWishlistPrintingAction } from "../../app/collection/wishlist/actions";
import { PriceTag } from "./price-tag";
import { priceKeyFor } from "../../lib/cards/price-lookup";
import { priceOf, priceState } from "../../lib/cards/price-fact";
import { useDialogA11y } from "../../lib/a11y/dialog";
import { useInertWhileOpen } from "../../lib/a11y/inert-page";
import { HELP_STOP_ID, helpStop, useCardDetailsOpen, useCardDetailsUp } from "../../lib/a11y/help-over-dialog";
import { storeCardUrl } from "../../lib/stores/links";
import { STORE_INFO } from "../../lib/stores/info";
import { storeCopy } from "../../lib/copy/store";
import { useTargets } from "../discovery/targets-provider";
import { wishlistPrintingCopy } from "../../lib/copy/wishlist";
import { wishlistPrintingView } from "../../lib/wishlist/printing-line";
import { useCardSheetGestures, type SheetSnap } from "./card-sheet-gesture";
import type { SheetFooterLayout, SiblingCard, ViewFinish } from "./card-detail-provider";
import { useMinWidth } from "../ui/use-min-width";
import { ProxyControl } from "../decks/proxy-control";
import { CardModalMaybe } from "./card-modal-maybe";
import { CardWishlist } from "../wishlist/card-wishlist";
import { TokenCardLine } from "../decks/token-card-line";
import { TokenDeckBox } from "../decks/token-deck-box";
import { deckPrintingsCopy } from "../../lib/copy/deck-printings";
import { STACK_DROP_EASE, STACK_DROP_MS } from "./card-modal-shared";
import { FitsDoor } from "./fits-door";
import { CardModalSheet } from "./card-modal-sheet";
import { CardModalArtSide } from "./card-modal-art-side";
import { runEscapeLadder, useCardTurnHandlers, useFocusReturns, usePagedInitialFocus, usePagingKeys, useSheetSnap } from "./card-modal-hooks";
import { CardZoomLayer, MarketNote, PriceFrom, TurningArt, UnderCard, cardFace, cardPrice, NEIGHBOR_MIN_WIDTH, NeighborPlate, ZOOM_REGION, underCardRows, useOwnHeight } from "./card-modal-parts";
import { ArrivalOrder } from "../ui/arrival-queue";
import { FoilFilm } from "../ui/foil-film";
import { Glare } from "./card-turn";

const pickerCopy = printingPickerCopy.printing;



/** The deck a modal picks a printing for: its current pick (held, or null) and the write. */
export type DeckPrintingScope = {
  pick: PreferredPrinting | null;
  /**
   * Resolves true once the deck's pick is stored, false on any refusal. Absent on a surface that
   * shows the deck's printing but must not offer the pick (the review screen and the update diff,
   * E9): the art follows the deck and the Set field is the plain one.
   */
  save?: (p: PreferredPrinting) => Promise<boolean>;
};

export function CardModal({
  card,
  position,
  total,
  onClose,
  onPrev,
  onNext,
  onPrevPeek = null,
  onNextPeek = null,
  onAtStart,
  onAtEnd,
  prevSibling = null,
  nextSibling = null,
  enterFrom = null,
  enterOffset = 0,
  enterProgress = 0,
  enterLeftFace = null,
  startMinimized = false,
  openCombo = false,
  onOpenCombo = null,
  onMinimizedChange,
  onArtChange,
  openAtPrinting = null,
  deckId = null,
  deckName = null,
  deckPage = false,
  deckHolds = false,
  onShowTokens = null,
  deckPrinting,
  onProxyWrite,
  onWishlistWrite,
  onSelectCard,
  stacked = false,
  backLabel,
  backKind,
  footer = null,
  onFindDeck = null,
  onEditCopies = null,
  browsePrintings = false,
  receiptLink = null,
  commanderBox = null,
  fitsOpen = false,
  fitsReading = false,
  view = null,
  door = null,
  covered = false,
  dropped = false,
  rise = false,
  dropping = false,
  returnFocusRef,
}: {
  card: BrowseCard;
  /**
   * The swap tools' door (addendum §2): drawn under the price tag in the desktop art column, and as
   * a 44px strip under the phone's art header. Passed only for a card opened from a Shopping row
   * (audit F17), and never for a stand-in stacked over the sheet.
   */
  door?: ((layout: "art" | "strip") => ReactNode) | null;
  /**
   * A sheet is open OVER this card (the door's stand-ins sheet). The card stays mounted with its
   * scroll, under the sheet: below it in the stacking order, inert, and deaf to Escape, which peels
   * the layer on top instead.
   */
  covered?: boolean;
  /** Drawn 80px lower on desktop: a stand-in over a sheet over its original, so the original's head shows. */
  dropped?: boolean;
  /**
   * The phone's motion over a sheet (stacked sheets R1): `rise` as a card a sheet opened arrives
   * (`.anim-stack-rise`; desktop and reduced motion draw none), and `dropping` while it leaves (the
   * provider only sets it on the phone with motion allowed).
   */
  rise?: boolean;
  dropping?: boolean;
  /** Where focus goes when this card closes: the control that opened it, when the provider knows it. */
  returnFocusRef?: React.RefObject<HTMLElement | null>;
  /**
   * A sheet is open UNDER this one — the Analysis tab's receipt, whose addendum ruling is that
   * a card opened from it stacks rather than replaces.
   *
   * On the phone (stacked sheets R1, call 1) it REPLACES the sheet: the same full-height geometry as
   * any card, so the card keeps its 320, with the sheet underneath kept mounted and hidden, and the
   * way back is the `← {backLabel}` pill in the ✕'s slot. On desktop the backdrop is not drawn: the
   * sheet has already dimmed the page, and the card sits over it with its own pill.
   */
  stacked?: boolean;
  /**
   * The sheet underneath, by name. When `stacked` with one, the desktop close becomes a
   * `← {backLabel}` pill in the same slot and plate (Analysis tab handoff §3), and on the phone the ✕
   * becomes the same pill on the wash (stacked sheets R1, call 2): the reader sees where a dismissal
   * lands before making it.
   */
  backLabel?: string;
  /** The phone pill's label where the sheet names itself differently there (stacked sheets R1, s2). */
  backKind?: string;
  /**
   * The sheet underneath's own footer for this card (swap tools: a stand-in's Take). It replaces the
   * Mana Pool link in the desktop nav row beside Prev/Next. On the phone (stacked sheets R1, call 9)
   * it shares the teaser's foot row with All details, its note taking one of the oracle's lines,
   * and in the full sheet it pins to the foot. Drawn per layout (`SheetFooterLayout`).
   */
  footer?: ((layout: SheetFooterLayout, priced?: boolean) => ReactNode) | null;
  /**
   * Fits your decks (swap tools, R2): the footer's `Find a deck for it →` door, under the Mana Pool
   * link. Null draws none, which is every card that is not Commander-legal, every reader with no deck,
   * and every card whose footer is a sheet's own (a stand-in's Take).
   */
  onFindDeck?: (() => void) | null;
  /**
   * Collection edit R2 §C: the receipt's `Edit copies` link (or `Add to collection` for a card the
   * reader does not own). Passed only by a provider mounted by `/collection`, so decks, Shopping,
   * search and History keep the receipt read-only. Null draws no link and no receipt that was not
   * already drawn.
   */
  onEditCopies?: ((printingId?: string) => void) | null;
  /**
   * Alternate printings from search (#3002): the details were opened from card search, so a card the reader owns
   * none of offers its catalog printings under the Set field. Selecting one PREVIEWS it (art, caption, price) and
   * stores nothing; the preview is forgotten with the card (the modal remounts per card).
   */
  browsePrintings?: boolean;
  /**
   * I got it's `Bought this card?` (A11), for a card a Shopping row opened: drawn right-aligned on
   * the receipt's label line, in Edit copies' slot, and the receipt draws even with nothing in it.
   * The provider never passes both.
   */
  receiptLink?: ReactNode;
  /** The deck page's Second commander box for this card (#491), drawn after the card's facts, or null. */
  commanderBox?: ReactNode;
  /** The picker the door opened is up, so its close hands focus back to the door. */
  fitsOpen?: boolean;
  /**
   * Find a deck's view (handoff R2, following swap tools): drawn inside this dialog in place of
   * the details pane, over everything right of the desktop art column and over the whole phone
   * sheet. Under it the details stay mounted and inert, with their scroll kept; Prev/Next, the
   * neighbors and the swipe stand down, and Escape goes back to the details.
   */
  view?: { node: ReactNode; onBack: () => void } | null;
  /** A Find a deck read for this card is running: the door carries `reading your decks…`. */
  fitsReading?: boolean;
  /** The deck this card was opened from, which scopes the proxy control. Null
   *  everywhere but the deck page — see `CardDetailProvider.deckId`. */
  deckId?: string | null;
  deckName?: string | null;
  /** Opened on `/decks/[id]` or its `/changes`, where a one-copy shortfall reads a bare `short`
   *  (Hugh, 2026-09-28). Everywhere else it reads `short 1`. */
  deckPage?: boolean;
  /** Whether that deck holds THIS card. The provider wraps surfaces that open
   *  cards the deck does not hold — Consider, search — and the control refuses
   *  every one of them, so it must not be drawn for them. */
  deckHolds?: boolean;
  /** Close to the deck and land on its Tokens group (`Tokens ›` in the deck box). Null where the sheet is stacked. */
  onShowTokens?: (() => void) | null;
  /**
   * Deck printings: opened from a deck that holds this card. The picker then
   * picks for THAT deck: it starts from the deck's own pick, writes through `save`, and the art
   * falls back to the Collection's printing when the deck has none. Absent everywhere else, which
   * is today's collection-scoped picker.
   */
  deckPrinting?: DeckPrintingScope;
  /** Invalidates this card in the provider's cache after a proxy or wishlist write, so the
   *  receipt beside the control stops describing the state before the tap. */
  onProxyWrite?: () => void;
  /** The Wishlist section wrote: the list that owns the provider refreshes (the Wishlist tab). */
  onWishlistWrite?: () => void;
  /**
   * Opens another card IN PLACE of this one — the combo block's partner name is its only
   * caller, and it REPLACES rather than stacks, which the addendum refuses by name.
   *
   * A prop rather than reaching for the provider's context: this component is rendered BY
   * that provider and does not consume it, and the first version of this wiring wrote
   * `open(id)`, which resolved to `window.open` — it typechecked, every test passed, and it
   * would have navigated the browser instead of changing the card.
   */
  onSelectCard?: (oracleId: string) => void;
  position: number;
  total: number;
  onClose: () => void;
  /** Called with the phone band's offset when a swipe paged (carousel R2), and with nothing for
   *  every other way of paging, so the next card enters from wherever the reader let go. */
  /** `leftFace`: the face the card being left was showing (see `enterLeftFace`). */
  onPrev: ((offset?: number, progress?: number, leftFace?: string | null) => void) | null;
  onNext: ((offset?: number, progress?: number, leftFace?: string | null) => void) | null;
  /** The neighbor plate's own press (handoff decision 2), separate from `onPrev`/`onNext` so the
   *  provider can tell a peek from the footer button or an arrow key and restore focus to the
   *  same role across the remount (handoff "Notes for engineering" §3). Null exactly when
   *  `onPrev`/`onNext` is: the plate draws nothing at an end either. */
  onPrevPeek?: ((leftFace?: string | null) => void) | null;
  onNextPeek?: ((leftFace?: string | null) => void) | null;
  /** An arrow key pressed at the start or end of the list (decision 8): announced, nothing else
   *  moves. Undefined where there is no carousel to have an end (a list of zero or one). */
  onAtStart?: () => void;
  onAtEnd?: () => void;
  /** The cards either side of this one, carrying whatever art and identity their opener had
   *  (H23 carousel PR 1/1b). Null at a list's end, or with no list at all. */
  prevSibling?: SiblingCard | null;
  nextSibling?: SiblingCard | null;
  /** Which control led to THIS mount, captured once at construction (the carousel's own
   *  README "Notes for engineering" §1/§3): which side the art slides in from, and which
   *  control gets focus in place of the usual opening ✕. Null on a fresh open, and on any
   *  card change that is not a page. */
  enterFrom?: "prev" | "next" | "prevPeek" | "nextPeek" | null;
  /** Where the phone's card band stood when the swipe that led here committed, in px (0 for any
   *  other page). Captured once at construction, like `enterFrom`. */
  enterOffset?: number;
  /** How far that swipe had carried the swap, 0 to 1 (0 for any other page): the card enters at the
   *  size and opacity the finger left it, and the card left behind shrinks on from where it was. */
  enterProgress?: number;
  /** The face the card left behind was showing (a turned back, the printing it was opened at): it keeps
   *  that face while it shrinks into its peek, which then rests on its own art (m8). */
  enterLeftFace?: string | null;
  /** The phone's sheet opens at its min snap: the reader minimized it on the card before this one
   *  and paged here. Captured once at construction, like `enterOffset`. */
  startMinimized?: boolean;
  /** Opened FOR the combo (a feed item's See the combo): the combo block starts open, and on the phone the sheet opens full so
   *  the block is on screen. Read once at construction; the provider names it for this card alone. */
  openCombo?: boolean;
  /**
   * Opens a combo line's combo over this card (combos one piece away UI-3), from the combo block's
   * near-combos face. The provider's, like `onSelectCard`, and null on a stacked card: nothing in a
   * stacked card opens a further layer.
   */
  /** A combo line's press, with the card as this modal SHOWS it (its printing, name and art: `preview`). */
  onOpenCombo?: ((combo: CardCombo, shown: BrowseCard) => void) | null;
  /** Told whenever the phone's sheet reaches or leaves its min snap, so paging can carry it. */
  onMinimizedChange?: (minimized: boolean) => void;
  /**
   * Called when the art pick is written, so a caller holding a copy of this card can
   * drop it. The write changes what the card says about itself, and a stale copy would
   * show the reader the printing they just replaced. Called twice per write, on purpose:
   * once as the write starts, and once when it lands. A card re-read during the overlap
   * answers with the preference the write has not replaced yet, so dropping the entry
   * only up front would let that pre-write answer be filed as the current one.
   *
   * It carries the art the card should now draw, resolved through the same tiers the
   * server uses, so a list behind the modal can patch its own copy rather than refetch a
   * payload measured in megabytes. Null when the card names no printing to resolve — a
   * caller that only wants the nudge ignores the argument, as the set grid does.
   *
   * `settled` says which of the two calls this is. The optimistic one is a nudge about a
   * write that has not started; only the settled one can say the server holds anything, so
   * a caller that re-READS on this signal must wait for it or spend a round trip fetching
   * the state the write is about to replace.
   */
  onArtChange?: (art: CardArt | null, settled: boolean) => void;
  /**
   * The printing this card was opened AT, when the surface that opened it was showing one
   * in particular. The set grid's cells each ARE a printing, so clicking the dashed #239
   * has to show #239 — not whichever printing the resolver would pick for the card.
   *
   * A VIEW, never a pick. It decides the art, the caption and the shown-now badge, and it
   * does not touch `pick`: the picker still marks the reader's own preference where it is,
   * and nothing is written by looking. The moment the reader picks something in this modal,
   * their choice takes over.
   */
  openAtPrinting?: (PreferredPrinting & {
    imageUri?: string | null;
    /** The target printing's own back face. Both faces travel together or a flip on a cell
     *  opened at an unowned printing draws this printing's front against the oracle row's
     *  back — the mismatch `printings.back_image_uri` exists to close. */
    backImageUri?: string | null;
    scryfallId?: string;
    /** The finish the opener's list holds it in (a precon box's): the face's film, whatever the reader owns. */
    finish?: Finish;
  } | ViewFinish) | null;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  // The page behind is inert while this card is the live layer; a card covered by another is inert as a whole already.
  const inertHost = useInertWhileOpen(!(covered || dropping), { paged: true });
  // Stable, so the host state is not detached and re-set on every render.
  const backdropAndInertRef = useCallback((el: HTMLDivElement | null) => { backdropRef.current = el; inertHost(el); }, [inertHost]);
  // The fixed backdrop — the one ancestor the dialog and the desktop neighbor plates share.
  // The arrow-key listener below attaches here rather than to `dialogRef`, since a peek press
  // can move focus onto a plate, which sits outside the dialog.
  const backdropRef = useRef<HTMLDivElement>(null);
  // Two card modals are up at once while a card is stacked over a sheet over a card, so the
  // covered one takes its own title id: shared, the top dialog would be named by the held card's
  // heading. The top card keeps the canonical id every other reader of the modal looks for.
  const titleId = covered ? "card-modal-title-held" : "card-modal-title";
  // A card dropping off a sheet is leaving (#1268): nothing in it answers a key, a swipe or a press,
  // or Escape-then-ArrowRight could page a new card in while the timer closes it.
  const locked = covered || dropping;
  const viewOpen = view !== null;
  // One trigger per breakpoint tree; only one has layout at a time, and focus() on the
  // display:none one is a no-op, so Escape hands focus to whichever is actually on screen.
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const desktopTriggerRef = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  // The zoom is a layer inside this dialog, never a dialog of its own (table §3.1).
  const [zoomed, setZoomed] = useState(false);
  // The neighbor plates' own threshold: see `NEIGHBOR_MIN_WIDTH`.
  const wideEnoughForNeighbors = useMinWidth(`(min-width: ${NEIGHBOR_MIN_WIDTH}px)`);
  // The phone's peeks, mounted only below `md` as the desktop plates are only above 1252: a
  // hidden duplicate of a control is still a second control to every query that finds it.
  const narrow = !useMinWidth("(min-width: 768px)");
  // Where focus goes back to on close: the art that opened it, at whichever width
  // is actually on screen.
  const zoomTriggerRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const zoomCloseRef = useRef<HTMLButtonElement>(null);
  const zoomFlipRef = useRef<HTMLButtonElement>(null);
  // The layer turns its own copy. `flipped` belongs to the art behind it, which the
  // reader may have turned for their own reasons.
  const [zoomFlipped, setZoomFlipped] = useState(false);
  // THE TILT (foil R2): a turn pins its hosts flat (`data-turning`) from the press to the settle, and only where the turn
  // animates: under reduced motion no transition would end it (G4).
  const desktopTiltRef = useRef<HTMLDivElement | null>(null);
  const phoneTiltRef = useRef<HTMLDivElement | null>(null);
  const zoomTiltRef = useRef<HTMLDivElement | null>(null);
  const [turning, setTurning] = useState(false);
  const [zoomTurning, setZoomTurning] = useState(false);
  // Crossing the 768px line mid-turn hides the tree that was turning, which cancels its transition, and the tree that
  // shows sends no transitionend: end the turn when the width changes, during render, or both hosts stay pinned flat.
  const [turnNarrow, setTurnNarrow] = useState(narrow);
  if (turnNarrow !== narrow) {
    setTurnNarrow(narrow);
    setTurning(false);
  }
  // The zoom tilts on a press that moves past the swipe's slop; its release must not also close the layer.
  const zoomPress = useRef<{ id: number; x: number; y: number; tilting: boolean } | null>(null);
  const zoomDragged = useRef(false);
  /**
   * A face the art landed on while the zoom covered it, waiting for the zoom to
   * close. A ref rather than state: nothing renders from it, and holding it in
   * state would re-render the whole modal to record a sentence nobody can hear
   * yet.
   */
  const heldArtFace = useRef<string | null>(null);
  // The two shipped ✕ buttons, one per breakpoint tree.
  const closeRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Captured ONCE, at this instance's own construction: `enterFrom` is the provider's state and
  // is cleared back to null the moment the arrival is announced (card-detail-provider.tsx), so
  // reading the prop reactively would hand this already-mounted instance's slide and focus back
  // to a fresh open partway through. `CardModal` is keyed on oracle id, so a new value here only
  // ever arrives with a new instance.
  const [enteredFrom] = useState(enterFrom);
  const [enteredOffset] = useState(enterOffset);
  const [enteredProgress] = useState(enterProgress);
  const [enteredLeftFace] = useState(enterLeftFace);
  // The face this card shows when turned, for the arrow keys' listener, which is attached before it is known.
  const leftFaceRef = useRef<string | null>(null);
  // The phone's sheet (carousel R2) is `useSheetSnap`'s, and these two are what the signed-in modal adds to it.
  // A Find a deck landing that waits (R3 addendum, item 12) has the phone open the next card with a Fits door at the full
  // sheet, where the door draws; read once at construction and spent in the effect below (render stays pure).
  const targets = useTargets();
  const [landsFull] = useState(() => narrow && onFindDeck !== null && targets?.wantsFull("find-a-deck") === true);
  useEffect(() => {
    if (landsFull) targets?.takeFull("find-a-deck");
  }, [landsFull, targets]);
  // A combo open has the phone's sheet at the full details column, where the combo block draws.
  const [startsFull] = useState(() => narrow && openCombo);

  // THE DOOR STRIP'S HEIGHT, added to the teaser's fixed 280 (`useSheetSnap`): the stand-ins door's strip at the sheet's
  // head where a card carries one, MEASURED: a renderer can draw nothing for a card (the door does for a locked one), and a
  // figure assumed from the prop would leave a blank gap in the teaser. A stacked stand-in's Take
  // adds nothing: it shares the teaser's own foot row (stacked sheets R1, call 9).
  const doorStrip = door ? door("strip") : null;
  const doorRef = useRef<HTMLDivElement | null>(null);
  const doorHeight = useOwnHeight(doorRef, doorStrip !== null, dialogRef);
  // THE PRINTINGS STRIP, for a card opened from search (alternate printings R2): the catalog's printings of a card, when it
  // has two or more (an owned card counts what it holds and what it does not). On the phone it grows the teaser by its own
  // height, as the door strip does, and where that leaves the card too small the sheet opens full, which drops the strip.
  const stripCount = browsePrintings && card.kind !== "token" && deckPrinting === undefined
    ? card.printings.length + (card.quantity > 0 ? card.otherPrintings?.length ?? 0 : 0)
    : 0;
  const hasStrip = stripCount > 1;
  // Alternate printings R3: the printings panel (the desktop popover under the strip, the phone's taller shelf). Escape closes
  // it before the sheet or the dialog; so does paging, a pull down and a move to another snap.
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelFor, setPanelFor] = useState(card.oracleId);
  if (panelFor !== card.oracleId) {
    setPanelFor(card.oracleId);
    setPanelOpen(false);
  }
  const { setSnap: setSheetSnap, gentle, sheetFull, teaserHeight, cramped, full, sheetOpen, min, panelRoom, panelUp } = useSheetSnap({
    startMinimized,
    forceFull: landsFull || startsFull,
    onMinimizedChange,
    narrow,
    doorHeight,
    panelOpen,
    dialogRef,
  });
  // A pull down with the panel up closes the panel, not the sheet; any other snap closes it as the sheet moves.
  const setSnap = (next: SheetSnap) => {
    if (panelOpen) {
      setPanelOpen(false);
      if (next === "min") return;
    }
    setSheetSnap(next);
  };
  // THE DROP (stacked sheets R1, motion): from wherever the card is, so a dismissal during the
  // rise (a beat, then `--motion-duration`) reverses it rather than snapping the card to the top first (#1268). The rise class
  // stays on, still running, and this animation, being script-made, composites over it.
  useLayoutEffect(() => {
    const el = dialogRef.current;
    if (!dropping || !el || typeof el.animate !== "function") return;
    const from = getComputedStyle(el).transform;
    const drop = el.animate(
      [{ transform: from === "none" ? "translateY(0)" : from }, { transform: "translateY(100%)" }],
      { duration: STACK_DROP_MS, easing: STACK_DROP_EASE, fill: "forwards" },
    );
    return () => drop.cancel();
  }, [dropping]);
  const bandRef = useRef<HTMLDivElement | null>(null);
  /** The box that sizes the phone card; a drag writes its size there as it moves. */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  // The sheet's scrolling body: a pull down from its top returns the full sheet to the teaser.
  const sheetBodyRef = useRef<HTMLDivElement | null>(null);
  const gripRef = useRef<HTMLButtonElement | null>(null);
  const prevPhonePeekRef = useRef<HTMLButtonElement | null>(null);
  const nextPhonePeekRef = useRef<HTMLButtonElement | null>(null);
  const prevButtonRef = useRef<HTMLButtonElement | null>(null);
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const prevPeekRef = useRef<HTMLButtonElement | null>(null);
  const nextPeekRef = useRef<HTMLButtonElement | null>(null);
  // THE NAME BLOCK'S RESERVE follows whatever sits in the close slot. The ✕ is 34px, and 46px
  // clears it; a back pill is as wide as its label, which runs from `Game changers` to `How we
  // determined bracket 4`, so it is measured rather than assumed (readiness finding 10).
  const back = stacked && backLabel ? backLabel : null;
  const phoneBack = back;
  const backRef = useRef<HTMLButtonElement | null>(null);
  const [closeReserve, setCloseReserve] = useState(46);
  useLayoutEffect(() => {
    const el = backRef.current;
    if (!back || !el) {
      setCloseReserve(46);
      return;
    }
    // The ✕ is 34 wide and the name keeps 46, so the reserve is the control's width plus 12.
    // Observed rather than read once: the pill is `display: none` below `md`, so a modal opened
    // on a narrow window measures 0 until the window widens.
    const measure = () => setCloseReserve(el.offsetWidth + 12);
    measure();
    // Guarded, as `use-head-collapse.ts` guards its own: an unconditional constructor throws on
    // mount in any engine without the API. The `measure()` above has already sized the reserve.
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [back]);
  // Where the dialog puts focus when it opens: the ✕ that has layout, or on a paged mount the control that led here.
  const initialFocusRef = usePagedInitialFocus({
    enteredFrom, prevButtonRef, nextButtonRef, prevPeekRef, prevPhonePeekRef, nextPeekRef, nextPhonePeekRef, closeRefs,
  });
  const [announcement, setAnnouncement] = useState("");
  // No reset on card change: the provider keys this component on oracleId, so
  // Prev/Next remounts and a new card starts on its front face by construction.
  const [flipped, setFlipped] = useState(false);
  const [writing, startWrite] = useTransition();

  // The pick the user just made, before the server action's revalidate lands. Seeding it from
  // the card is only correct because the caller keys this component on oracleId — paging
  // Prev/Next remounts rather than reusing the state of the card you just left.
  // In deck scope the pick is the DECK's, and the Collection's preference is only the fallback
  // the art takes when the deck has none (`effective` below).
  const deckScope = deckPrinting !== undefined;
  const seedPick = deckScope ? deckPrinting.pick : card.preferredPrinting;
  const [pick, setPick] = useState<PreferredPrinting | null>(seedPick);
  const [saveFailed, setSaveFailed] = useState(false);
  // Whether the reader has chosen a printing in THIS modal. Until they do, a card opened at
  // a particular printing shows that one; afterwards their choice wins.
  const [picked, setPicked] = useState(false);
  // The printing previewed from the catalog list (alternate printings from search), by catalog id; null shows the card's own.
  // A card opened from a wishlist line that names a printing opens on it (wishlist printing handoff).
  const [previewId, setPreviewId] = useState<string | null>(browsePrintings ? card.wishlist?.printingId ?? null : null);
  // The printing the card's wishlist line names. The box moves it on a press; a re-read card that says otherwise wins.
  const [wantedId, setWantedId] = useState<string | null>(card.wishlist?.printingId ?? null);
  const [footFailed, setFootFailed] = useState(false);
  // Read when a foot pick settles: a refusal answered after the panel closed has no line on screen, so it is said instead.
  const panelOpenNow = useRef(panelOpen);
  useEffect(() => {
    panelOpenNow.current = panelOpen;
  }, [panelOpen]);
  // The box moved the line's printing (or the line went): the strip's mark and the link follow, and the move is said.
  const onWantedChange = (id: string | null, chosen = false) => {
    setWantedId(id);
    if (!chosen) return;
    // A pick the reader made (box or foot) answers any earlier refused foot pick: its line goes.
    setFootFailed(false);
    const p = id === null ? undefined : [...card.printings, ...(card.otherPrintings ?? [])].find((x) => x.scryfallId === id);
    setAnnouncement(p ? wishlistPrintingCopy.announce(p.setCode.toUpperCase(), p.collectorNumber) : wishlistPrintingCopy.announceAny);
  };
  // The panel foot's own write (the box keeps its own): each pick shows at the press and the same action runs behind it. Picks
  // run one after another; a refusal puts back what the server last said (unless a later pick has since drawn its own) and says
  // so. The box and strip follow `wantedId`.
  const footChain = useRef<Promise<void>>(Promise.resolve());
  const footQueued = useRef(0);
  const footPress = useRef(0);
  const footConfirmed = useRef<string | null>(null);
  const chooseFromFoot = (id: string | null) => {
    setFootFailed(false);
    if (footQueued.current === 0) footConfirmed.current = wantedId;
    footQueued.current += 1;
    const press = ++footPress.current;
    onWantedChange(id, true);
    const settle = async () => {
      let out: Awaited<ReturnType<typeof setWishlistPrintingAction>> | null = null;
      try {
        out = await setWishlistPrintingAction(card.oracleId, id);
      } catch (e) {
        captureClientError("cards.wishlist-printing", e);
      }
      footQueued.current -= 1;
      if (!out?.ok) {
        // The newest press draws the line under the foot (role alert, so it is heard); a superseded one, or one that
        // answers after the panel closed (no foot on screen to hold the line), is said.
        if (press === footPress.current) {
          onWantedChange(footConfirmed.current);
          if (panelOpenNow.current) setFootFailed(true);
          else setAnnouncement(wishlistPrintingCopy.failed);
        } else {
          setAnnouncement(wishlistPrintingCopy.failed);
        }
        return;
      }
      // The line is gone when the collection already holds the want: no printing stands.
      const gone = out.status !== "wanted";
      footConfirmed.current = gone ? null : id;
      if (gone && press === footPress.current) onWantedChange(null);
      onProxyWrite?.();
      onWishlistWrite?.();
    };
    footChain.current = footQueued.current === 1 ? settle() : footChain.current.then(settle);
  };
  const onlyPrinting = browsePrintings && card.kind !== "token" && !deckScope && card.quantity === 0 && card.printings.length === 1;
  // An owned card from search: the catalog printings it holds none of, listed after the reader's own and previewed alike.
  const others = useMemo(
    () => (browsePrintings && card.kind !== "token" && !deckScope && card.quantity > 0 ? card.otherPrintings ?? [] : []),
    [browsePrintings, card.kind, card.quantity, card.otherPrintings, deckScope],
  );
  const previewAt = useMemo(() => {
    const p = previewId === null ? undefined : [...card.printings, ...others].find((x) => x.scryfallId === previewId);
    return p === undefined
      ? null
      : { setCode: p.setCode, collectorNumber: p.collectorNumber, scryfallId: p.scryfallId, imageUri: p.imageUri, backImageUri: p.backImageUri, finish: undefined };
  }, [previewId, card.printings, others]);

  // A caller can hand this component a re-read of the same card, so the seed above is not
  // the last word: without this, a preference that moved on the server would be ignored for
  // as long as the modal stayed open, and the art, caption and selected tile would all keep
  // showing the printing it replaced.
  //
  // Every arriving read reconciles, not only one that reports a different printing. A write
  // can be refused — `setCardArtPreference` returns without writing when the chosen printing
  // is no longer one the reader owns — and a refusal reads back exactly the preference that
  // was already there. Reconciling on the value alone would take that for "nothing changed"
  // and leave the refused pick on screen as though it had taken.
  //
  // A write of the reader's own is the exception: its optimistic pick is the thing this state
  // exists to hold, and it is held until the write settles either way.
  const [seeded, setSeeded] = useState(card);
  if (!writing && seeded !== card) {
    setSeeded(card);
    if (!deckScope) setPick(card.preferredPrinting);
    // The server's line moved to another printing (or went): the box, strip mark and link follow it.
    if ((seeded.wishlist?.printingId ?? null) !== (card.wishlist?.printingId ?? null)) setWantedId(card.wishlist?.printingId ?? null);
  }
  // The deck's pick re-read (the deck page refreshes after a write), reconciled the same way.
  const [seededDeckPick, setSeededDeckPick] = useState(deckPrinting?.pick ?? null);
  if (deckScope && !writing && seededDeckPick !== deckPrinting.pick) {
    setSeededDeckPick(deckPrinting.pick);
    setPick(deckPrinting.pick);
  }

  // The read the write's own eviction starts can answer before the write does, and the card
  // it brings back predates the write. Holding it while the write runs is not enough: the
  // write's second eviction starts the read that supersedes it, and nothing waits for that
  // read, so the transition ends first and the stale card reconciles a moment later — the
  // reader watches their pick revert to the printing they replaced. Marking such a card as
  // seeded on the way out of the write retires it without reconciling, so the pick stands
  // until the read taken after the write answers.
  const arrived = useRef(card);

  // What the server is known to hold, and the only safe thing to put back when a write does
  // not take. The card on screen is not that: a write's own re-read can fail, leaving the
  // reader looking at a card older than a pick the server accepted, and rolling a later
  // refusal back to it would revert past a choice that landed.
  const serverPick = useRef<PreferredPrinting | null>(seedPick);
  const writes = useRef(0);
  const settled = useRef(0);
  /**
   * The pick currently on screen, for the art reported to `onArtChange`.
   *
   * A ref rather than `pick` read through a closure: a write settles in a callback created
   * when it STARTED, so a reader who picked again while it ran would have the older render's
   * pick reported as current and watch the list revert to a printing they had replaced.
   */
  const livePick = useRef<PreferredPrinting | null>(seedPick);

  useEffect(() => {
    arrived.current = card;
    // A read taken while a write is outstanding predates it, so its preference is not what
    // the server holds — only the write can say that, and it does so when it settles.
    if (writes.current === settled.current) serverPick.current = deckScope ? deckPrinting.pick : card.preferredPrinting;
  }, [card, deckScope, deckPrinting?.pick]);

  /** The preference the art resolves through: the deck's pick, else the Collection's (deck scope). */
  const effective = useCallback(
    (next: PreferredPrinting | null): PreferredPrinting | null => (deckScope ? next ?? card.preferredPrinting : next),
    [deckScope, card.preferredPrinting],
  );

  // Everything the modal shows about the current printing — art, caption, shown-now badge —
  // reads from this one object, so an optimistic pick moves all three together or none.
  const preview = useMemo<BrowseCard>(() => {
    // A preview wins over a pick made in this modal (picking an owned tile clears it), so an other printing can follow a pick.
    const at = previewAt ?? (picked ? null : openAtPrinting);
    // A finish with no printing (a list card its holder owns none of): the reader's own printing, in the list's finish.
    if (at && at.setCode === undefined) {
      const next = { ...card, preferredPrinting: effective(pick), printings: card.printings.map((p) => ({ ...p, viewedFinish: at.finish })) };
      // A deck's own pick names a printing the server did not name the card for, as the plain branch below works out.
      if (!(deckScope && pick)) return next;
      const shown = resolvedPrinting(next);
      return { ...next, printedName: shown ? cardArt(card.name, shown).printedName : null };
    }
    if (!at) {
      const next = { ...card, preferredPrinting: effective(pick) };
      // Only once the reader has actually picked. `card.printedName` is the server's
      // answer and is right until then — recomputing it unconditionally would resolve a
      // different printing than `aggregateCollection` did and rename cards nobody touched.
      // After a pick it is stale by construction: it was resolved for the preference the
      // pick just replaced, so the art and caption moved while both headings did not.
      // A deck's own pick is a different printing from the one the server named the card for, so
      // its printed name is worked out here too, as it is after a pick in this modal.
      if (!picked && !(deckScope && pick)) return next;
      const shown = resolvedPrinting(next);
      return { ...next, printedName: shown ? cardArt(card.name, shown).printedName : null };
    }
    // For an OWNED card `card.printings` is what the reader owns, and a holding matched by
    // name carries no collector number — so the printing the caller is showing is often
    // absent and the resolver would fall back to an unrelated set. Injected at quantity 0
    // so it resolves; the picker reads `card.printings`, not this, and never sees it.
    // A row matching by set and collector number is not necessarily carrying that
    // printing's art: `collection_items.scryfall_id` is nullable, and `aggregateCollection`
    // falls back to the set representative when the exact join is missing — so a Moxfield
    // or Archidekt holding can match here and still hold another printing's image. When the
    // caller handed over the exact art, it wins over that fallback.
    // Identity is the caller's id where it gave one, and the (set, collector number)
    // pair where it did not. The distinction matters because the pair is not unique:
    // `printings` puts no constraint on it, so a fetched row can share the pair and
    // still BE a different printing. Stamping the caller's id onto that row would put
    // one printing's price under another's art — so a row whose own id disagrees does
    // not count as the printing being opened, and the exact one is injected below.
    // A row that names no id is taken as the printing being opened only where the
    // pair names ONE catalog printing. Where the catalog gives it to two — which the
    // price snapshot has already worked out, and is the only place that knows — an
    // id-less holding could be either sibling, and stamping the caller's id onto it
    // would put the opened printing's figure under a picture that may be the other
    // one's. There the exact row is injected instead.
    const pairAmbiguous = card.prices?.ambiguousKeys.includes(priceKeyFor(at)) ?? false;
    const isTarget = (p: BrowsePrinting) =>
      at.scryfallId
        ? p.scryfallId === at.scryfallId
          || (!pairAmbiguous && p.scryfallId === undefined && matchesPreference(p, at))
        // With no id from the caller either, an ambiguous pair identifies nothing at
        // all: rewriting an owned row's art here would leave that row's id — and so
        // its price — under a picture that may belong to its sibling. The caller's
        // printing is injected instead, and prices itself or nothing.
        : !pairAmbiguous && matchesPreference(p, at);
    const known = card.printings.some(isTarget);
    // The row the caller's id names, first — whether it was already owned or has just been
    // injected. Resolution matches a preference on the (set, collector number) PAIR, and the
    // pair is not unique, so a sibling that happens to sort first wins it and the modal
    // draws, prices and turns that sibling under the identity the reader clicked. An id is
    // the one thing that settles which row is meant; without one there is nothing to put in
    // front, and the ambiguous cases below are deliberate about preferring the owned row.
    const idFirst = (rows: BrowsePrinting[]) =>
      at.scryfallId === undefined
        ? rows
        : [...rows].sort((x, y) =>
          Number(y.scryfallId === at.scryfallId) - Number(x.scryfallId === at.scryfallId));
    const printings = known
      ? idFirst(card.printings.map((p) => {
          if (!isTarget(p)) return p;
          // The caller's id names the printing exactly, and travels whether or not it
          // also handed over art: the row's own id may be absent, or dropped because
          // two holdings disagreed about it, and the price is looked up by it.
          const withId = at.scryfallId ? { ...p, scryfallId: at.scryfallId } : p;
          if (!at.imageUri) return withId;
          // The flavour name goes with the art it described — but only when the art
          // actually changes. `aggregateCollection` fills the name from the set
          // REPRESENTATIVE when a holding has no `scryfall_id`, and it is that fallback
          // the exact art replaces; where the two URLs already agree, the row is the
          // printing and its name is the right one. Clearing unconditionally took the
          // name off an owned Secret Lair whose art was never in question.
          return {
            ...withId,
            imageUri: at.imageUri,
            // The caller's exact art IS this printing's own (the same provenance the back carries below), so a foil
            // holding opened from its own set-grid cell draws its film (foil R2, `faceFilm`).
            hasOwnArt: true,
            // The back moves with the front, on the same condition: this row is being
            // repointed at the printing the caller named, and half a repointing is the
            // two-printing pairing the column exists to prevent.
            //
            // A NULL FROM THE CALLER IS NOT AN OVERRIDE. Every printing row carries null
            // there until the catalog is re-seeded against the new column, and this row's
            // own back has already fallen through the tiers to the oracle-level image —
            // so writing the null over it would take the second face off a card that has
            // one, on exactly the printings the column has not reached yet.
            ...(at.backImageUri
              // Provenance travels WITH the override, never on its own: the caller handed
              // this row's own back art, so it is this printing's. Left alone where the
              // override is absent, so the loader's answer stands.
              ? { backImageUri: at.backImageUri, hasOwnBack: true }
              : {}),
            flavorName: at.imageUri === p.imageUri ? p.flavorName : null,
            ...(at.finish ? { viewedFinish: at.finish } : {}),
          };
        }))
      : (() => {
        const injected = {
      setCode: at.setCode,
      setName: at.setCode,
      scryfallId: at.scryfallId,
      collectorNumber: at.collectorNumber,
      releasedAt: null,
      quantity: 0,
      finishes: {},
      // Only over the opener's own art: the fallback below is the oracle's, which no finish belongs to.
      ...(at.finish && at.imageUri ? { viewedFinish: at.finish } : {}),
      // `resolveImageUri`'s card-level fallback, not a hard null: a set cell whose
      // full-size art the catalog does not hold would otherwise open on the identity
      // gradient, where the modal used to show the card's own image.
      imageUri: at.imageUri ?? card.imageUri,
      backImageUri: at.backImageUri ?? card.backImageUri ?? null,
      // TRUE ONLY FOR THE CALLER'S OWN BACK, never for the card-level fallback beside it.
      // A reversible printing opened from a set page reaches the modal through here, so
      // without this the turn control is absent on exactly the path the feature was built
      // for — and the fallback's image belongs to whatever printing seeded the oracle row,
      // which is the conflation `hasOwnBack` exists to end. Raised by review.
      hasOwnBack: at.backImageUri != null,
      // The card-level back is the same fallback `imageUri` takes above, and the same one a
      // printing ingested before the column existed falls to. What it must not do is stay
      // absent: an injected row with no back reads as "this printing has no second face",
      // and `resolved?.backImageUri ?? card.backImageUri` would then pair this printing's
      // front with the oracle row's back without either of them saying so.
      flavorName: null,
        };
        // ORDER DECIDES WHICH ROW RESOLUTION FINDS, because a preference matches on the
        // (set, collector number) PAIR and the pair is not unique — which is the very case
        // this row is injected for. An owned sibling sharing the pair matches too, and
        // `find` returns whichever comes first.
        //
        // It goes first only when the caller named the printing BOTH ways — an id and its
        // art. Then this row is the one being shown and must win the pair match, or the
        // sibling that happens to sort first is drawn under the clicked cell's identity.
        //
        // With either half missing it is appended and loses, deliberately. No id and the
        // art could be the sibling's; no art and there is nothing to draw with. In both
        // cases the owned row keeps the picture, and its price, name and back stay with it
        // — one printing named by all four — which is what the ambiguous-pair cases in
        // `card-modal-price.test.tsx` pin.
        // Same rule as the owned branch, with one extra condition: this row has no art of
        // its own unless the caller sent some, and a row with no picture cannot be the one
        // being shown. With either half missing it goes last and loses, deliberately — no
        // id and the art could be the sibling's, no art and there is nothing to draw with.
        // Both are pinned by the ambiguous-pair cases in `card-modal-price.test.tsx`.
        return at.imageUri && at.scryfallId
          ? idFirst([injected, ...card.printings])
          : [...card.printings, injected];
      })();
    // The title follows the art. `printedName` is a CARD-level field, set from whichever
    // printing the collection resolved to — so left alone it would print the owned
    // holding's flavour name over the printing the cell actually opened at, which is the
    // pairing `BrowseCard` documents and this whole branch exists to keep. Derived from the
    // row the preview resolves to: the injected row carries no flavour name, so an
    // unowned target falls back to the oracle name, which is the honest answer for a
    // printing the reader has no copy of.
    const row = printings.find((p) => matchesPreference(p, at));
    // The same exact-equality rule `aggregateCollection` applies, verbatim: a printing whose
    // flavour name IS the oracle name has renamed nothing, and copying it here would print
    // the name twice and add an oracle-name line under it that says the same thing.
    // Only off a printing the reader OWNS. `catalogCard` fills `printings` with the whole
    // catalog at quantity 0 for a card nobody owns, so a renamed catalog row would put a
    // printed name on a card with no copy of it — which locked decision 2 forbids
    // (`card-detail.ts`): there is no printing in hand to print one.
    const renamed =
      row !== undefined && row.quantity > 0
      && row.flavorName != null && row.flavorName !== card.name
        ? row.flavorName
        : null;
    return { ...card, printings, preferredPrinting: at, printedName: renamed };
  }, [card, pick, picked, previewAt, openAtPrinting, effective, deckScope]);
  const resolved = resolvedPrinting(preview);
  /**
   * The art a list behind this modal should draw once `next` is the card's preference.
   *
   * Resolved through `resolvedPrinting` rather than off the picked tile directly, because a
   * cleared pick falls back through the same tiers the server does — and because the pick
   * wins even when its own image is null, which only that resolver knows.
   */
  const artFor = useCallback(
    (next: PreferredPrinting | null): CardArt | null => {
      const shown = resolvedPrinting({ ...card, preferredPrinting: effective(next) });
      return shown ? cardArt(card.name, shown) : null;
    },
    [card, effective],
  );
  // The picker is about the printings you OWN — every string it renders says so, and picking
  // one only decides which of your copies represents the card. `card.printings` is not that
  // list for an unowned card: `catalogCard` fills it with the whole catalog at quantity 0, so
  // the modal offered a pick between sixteen printings of a card the user owns none of, under
  // the heading "16 printings you own". For an owned card every row already has copies, so
  // this filter changes nothing.
  const ownedPrintings = useMemo(
    () => card.printings.filter((p) => p.quantity > 0),
    [card.printings],
  );
  // A token's details (`loadTokenDetail`) draw only what a token has: no rarity, identity or owned
  // count, and a buy link only to the Mana Pool product its price is for (none when it lists none).
  const isToken = card.kind === "token";
  // A token has no Collection-wide printing preference to write, so its picker is the DECK's alone (token
  // printings TP2): drawn only where a deck can save the pick.
  const hasPicker = ownedPrintings.length > 1
    && (isToken ? deckPrinting?.save !== undefined : deckPrinting === undefined || deckPrinting.save !== undefined);
  // The reader's store (store preference): the payload names it, so the modal needs no provider. Absent, Mana Pool.
  const store = STORE_INFO[card.priceStore ?? "manapool"];
  const buyUrl = isToken ? card.tokenBuyUrl ?? null : storeCardUrl(store.id, card.name, card.layout);
  // A wishlist line that names a printing reads it on the link. Mana Pool has no per-printing page, so the URL stays the
  // card's; a printing that is sold out falls back to the any-printing words, which is what the link is then for.
  const wantedPrinting = !isToken && browsePrintings && !deckScope && wantedId !== null ? card.printings.find((p) => p.scryfallId === wantedId) ?? (card.otherPrintings ?? []).find((p) => p.scryfallId === wantedId) : undefined;
  const wantedSoldOut = wantedPrinting?.scryfallId !== undefined && card.prices != null
    && priceState(card.prices.byScryfallId[wantedPrinting.scryfallId] ?? null, card.prices.newestAsOf) === "soldOut";
  // With no figure from another store, the link is a search, not a claim the store sells it (`Look for it at`). Mana
  // Pool keeps its shipped words in every state, so the switch off changes nothing.
  // "A figure" is any live printing in any finish: the link is for any printing, so one priced printing makes it true.
  const storeHasFigure = store.id === "manapool" || (card.prices != null
    && Object.values(card.prices.byScryfallId).some((f) => priceOf(f, priceState(f, card.prices!.newestAsOf)) !== null));
  const buyLabel = !storeHasFigure
    ? storeCopy.lookFor(store)
    : isToken
      ? storeCopy.tokenLinkOut(store)
      : wantedPrinting && !wantedSoldOut
        ? storeCopy.linkOutPrinting(store, wantedPrinting.setCode.toUpperCase(), wantedPrinting.collectorNumber)
        : storeCopy.linkOut(store);
  // M8 (discovery R1): Find a deck's moment is for a card the reader owns and no deck uses, read off this card's own
  // claims (`fitsDoor` decides only that the door is drawn). A card with no availability read is not counted as unused.
  const fitsMoment = card.quantity > 0 && !deckHolds && card.availability != null
    && card.availability.hard === 0 && card.availability.soft === 0;

  /**
   * Closing unmounts the layer.
   *
   * IT USED TO PLAY OUT over 160ms, per the motion table's exit row, and that one
   * animation cost five rounds of review: a layer that is mounted but leaving has to
   * answer Escape without restarting its own timer, ignore a keyboard press that
   * `pointer-events-none` does not stop, not steal focus back from whatever the next
   * Escape stage claimed, and not let a stale timer unmount a zoom the reader has
   * reopened. Every one of those was a real defect, and all of them were the exit's.
   *
   * The enter animation is what makes the zoom feel picked up rather than pasted in;
   * the exit was a 160ms fade nobody is waiting for. Dropping it was a deviation from
   * row 5.2 as Design drew it; Hugh ruled it on 2026-09-13 and that row now reads "no
   * exit, the layer unmounts", with E13 kept as the record of what changed.
   */
  const closeZoom = useCallback(() => {
    setZoomed(false);
    setZoomTurning(false);
    // The layer unmounts with any press still down (Escape mid-drag), so its release never arrives: drop the press
    // here, or a later open would read plain mouse movement as that press and tilt with no button held.
    zoomPress.current = null;
    zoomDragged.current = false;
    // The layer's own announcements go with it. Reopening shows the front, and a live
    // region still reading "Showing <back face>" would describe a card that is no
    // longer there.
    //
    // Unless the ART landed on a face while the layer covered it — that face is
    // what the reader is now looking at, and it has not been said yet. It REPLACES
    // the clear rather than preceding it: two `setAnnouncement` calls in one
    // handler are one render, and the last one wins.
    const held = heldArtFace.current;
    heldArtFace.current = null;
    setAnnouncement(held ?? "");
  }, []);
  const openZoom = useCallback(() => {
    // A zoom is a look, not a setting (table row 4.10): it always opens on the front,
    // whatever the last one was turned to. Its own face rather than the art's, so
    // closing the layer never reaches out and turns the card behind it back.
    setZoomFlipped(false);
    // Whatever the art behind announced belongs to the art behind. The zoom opens on
    // the front, and a region still reading "Showing <back face>" would describe it
    // wrongly from the first frame.
    setAnnouncement("");
    setZoomTurning(false);
    setZoomed(true);
  }, []);

  // Four rungs: the zoom, the phone's full sheet, the printing region (returning focus to
  // the Set field), then the dialog. The region's shipped two-stage shape with rungs added
  // on top rather than a new shape to learn (§3.11).
  const onEscape = useCallback(() => runEscapeLadder([
    // A locked card answers no key: Escape is handled, and does nothing.
    () => locked,
    () => {
      if (!zoomed) return false;
      closeZoom();
      return true;
    },
    // The printings panel closes before the sheet or the dialog (alternate printings R3).
    () => {
      if (!panelOpen) return false;
      setPanelOpen(false);
      return true;
    },
    // Find a deck's view goes back to the details, one layer (handoff R2, D2).
    () => {
      if (!view) return false;
      view.onBack();
      return true;
    },
    // The phone's sheet (README R2 "Escape": full, then teaser, then close). The min snap steps
    // up to the teaser too, as a tap on it does.
    () => {
      if (!(sheetOpen || min)) return false;
      setSnap("teaser");
      return true;
    },
    // In the phone's teaser the printing region is out of sight with the rest of the full
    // column, so an Escape that collapsed it would change nothing a reader can see: it closes.
    () => {
      if (expanded && !narrow) return false;
      onClose();
      return true;
    },
    () => {
      setExpanded(false);
      // Collapsing by Escape has to empty the live region for the same reason toggleExpanded
      // does: reopening writes the identical open string, and a live region whose text did not
      // change is silent in most screen readers.
      setAnnouncement("");
      for (const ref of [mobileTriggerRef, desktopTriggerRef]) {
        if (ref.current && ref.current.getClientRects().length > 0) {
          ref.current.focus();
          return true;
        }
      }
      return true;
    },
  ]),
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `setSnap` reads `snap`, which `min` and `sheetOpen` track
  [closeZoom, locked, expanded, narrow, onClose, sheetOpen, min, zoomed, view, panelOpen]);

  // Focus trap + Escape + focus-return — shared hook, shared with the export dialog.
  // The ? lifted over the backdrop at 1280 is one more stop in the cycle, and only while this card is in front.
  useDialogA11y(dialogRef, onEscape, { initialFocusRef, returnFocusRef, extraStop: locked ? undefined : helpStop });
  useCardDetailsUp(!locked);
  // Open, in front or not: covered by a sheet or picker it opened, it has not closed (a ? sheet under it keeps waiting).
  useCardDetailsOpen(!dropping);


  const gestures = useCardSheetGestures({
    bandRef,
    sheetRef,
    stageRef,
    full,
    min,
    canMinimize: !cramped,
    teaserHeight,
    canPrev: onPrev !== null && !viewOpen,
    canNext: onNext !== null && !viewOpen,
    onPage: (dir, offset, progress) => (dir === "next" ? onNext?.(offset, progress, leftFace) : onPrev?.(offset, progress, leftFace)),
    onSnap: setSnap,
    bodyRef: sheetBodyRef,
    // Every card that has a teaser, stacked or not: since stacked sheets R1 a card opened from a sheet
    // draws at the unstacked geometry, so the old stacked exception (a squeezed card, grip-only) left
    // only a set of surfaces without the pull, Change Commander's candidates among them.
    canCollapse: !cramped,
    disabled: locked,
    tiltRef: phoneTiltRef,
  });

  // Focus follows the sheet's snap and the zoom layer when the control that moved them is gone.
  useFocusReturns({ dialogRef, sheetFull, gripRef, zoomed, zoomFlipRef, zoomCloseRef, zoomTriggerRefs });

  function toggleExpanded() {
    const next = !expanded;
    setExpanded(next);
    setAnnouncement(next ? pickerCopy.announceOpen(ownedPrintings.length) : "");
  }

  // A write the server refused and a write that never reached it leave the same thing on
  // screen: a printing the reader chose and the server does not hold.
  //
  // Only the newest write may roll anything back. Nothing stops the reader picking again while
  // a write is still running, so an older write can settle with a newer pick already painted,
  // and rolling back blindly would erase the choice the reader made last.
  function settleWrite(generation: number, wrote: boolean, written: PreferredPrinting | null) {
    settled.current++;
    setSeeded(arrived.current);
    if (wrote) serverPick.current = written;
    else if (generation === writes.current) {
      setPick(serverPick.current);
      livePick.current = serverPick.current;
    }
    // Whatever stands now, which for an older write settling under a newer pick is that
    // newer pick — untouched by this settlement and still the thing on screen.
    onArtChange?.(artFor(livePick.current), true);
  }

  function onPick(p: { setCode: string; collectorNumber: string }) {
    const written = { setCode: p.setCode, collectorNumber: p.collectorNumber };
    setPick(written);
    livePick.current = written;
    setPicked(true);
    setSaveFailed(false);
    onArtChange?.(artFor(written), false);
    const generation = ++writes.current;
    startWrite(async () => {
      let wrote = false;
      try {
        wrote = deckPrinting
          ? (await deckPrinting.save?.(written)) ?? false
          : await setCardArtPreference(card.oracleId, p.setCode, p.collectorNumber);
      } catch (e) {
        captureClientError("cards.art-pick", e);
        wrote = false;
      }
      settleWrite(generation, wrote, written);
      // The region announced the pick; a refusal is said in the region, where the tiles reverted.
      if (deckPrinting && generation === writes.current) setSaveFailed(!wrote);
    });
  }

  function onClearPick() {
    setPick(null);
    livePick.current = null;
    setPicked(true);
    onArtChange?.(artFor(null), false);
    const generation = ++writes.current;
    startWrite(async () => {
      let wrote = false;
      try {
        await clearCardArtPreference(card.oracleId);
        wrote = true;
      } catch (e) {
        captureClientError("cards.art-clear", e);
        wrote = false;
      }
      settleWrite(generation, wrote, null);
    });
  }

  // Announced here rather than in the region: the string names the printing that becomes
  // current once the pick is gone, and only the resolver knows which one that is.
  function onReset() {
    onClearPick();
    const fallback = resolvedPrinting({ ...card, preferredPrinting: null });
    if (fallback) setAnnouncement(pickerCopy.announceReset(fallback.setName ?? fallback.setCode));
  }

  // The base resolves off `preview`, so it names the printing actually on screen; the count
  // is of what the reader OWNS, so an injected row is art and not a holding.
  const caption = printingCaption(preview, ownedPrintings);
  // A token's details show no card, so the button names the token; in a deck the pick is the deck's.
  // The strip's order: an unowned card's printings as the card lists them; an owned card's own, the pick first, then the rest.
  const stripPrintings = useMemo(
    () => (!hasStrip ? [] : card.quantity === 0 ? card.printings : orderStrip(null, ownedPrintings, others, pick)),
    [hasStrip, card.quantity, card.printings, ownedPrintings, others, pick],
  );
  const shownKey = resolved ? stripKey(resolved) : null;
  // The panel's wishlist foot: the same Printing line the box draws, for a card on the wishlist that browses printings.
  const footView = card.wishlist && browsePrintings && !isToken && !deckScope
    ? wishlistPrintingView({ cardName: card.name, printings: [...card.printings, ...others], wantedId, previewId, prices: card.prices })
    : null;
  const panelFoot = footView && footView.count >= 2
    ? <PanelWishlistFoot view={footView} onChoose={chooseFromFoot} failed={footFailed ? wishlistPrintingCopy.failed : null} />
    : null;
  const strip = hasStrip
    ? (paddles: boolean) => (
        <PrintingStrip
          printings={stripPrintings}
          shownKey={shownKey}
          cardName={card.name}
          colorIdentity={card.colorIdentity}
          paddles={paddles}
          panelOpen={panelOpen && !narrow}
          onPanelOpen={() => setPanelOpen(true)}
          onPanelClose={() => setPanelOpen(false)}
          wantedId={wantedId}
          panelFoot={panelFoot}
          // Viewing, never choosing: the printing on screen, and nothing stored.
          onSelect={(p) => setPreviewId(p.scryfallId ?? null)}
          onAnnounce={setAnnouncement}
        />
      )
    : null;
  // THE PHONE'S PRINTINGS BUTTON AND PANEL (alternate printings R3): the Set line becomes `{n} printings ▾` at 2+ printings,
  // and the panel takes the sheet's shelf at 400 while it is open. Where the phone is too short for the taller shelf the
  // button is not offered and the plain line stays.
  const printingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasPanelUp = useRef(false);
  useEffect(() => {
    // Focus returns to the button only when it was lost with the panel (its ✕, Escape), not when a swipe or a snap closed it.
    if (wasPanelUp.current && !panelUp && (document.activeElement === null || document.activeElement === document.body)) {
      printingsButtonRef.current?.focus();
    }
    wasPanelUp.current = panelUp;
  }, [panelUp]);
  const printingsButton = hasStrip && panelRoom && resolved
    ? (
      <PrintingsButton
        setCode={resolved.setCode}
        collectorNumber={resolved.collectorNumber}
        total={stripPrintings.length}
        open={panelUp}
        onPress={() => setPanelOpen(true)}
        buttonRef={(el) => { printingsButtonRef.current = el; }}
      />
    )
    : null;
  const printingsPanel = hasStrip && panelUp
    ? (
      <PrintingsPanel
        printings={stripPrintings}
        shownKey={shownKey}
        cardName={card.name}
        colorIdentity={card.colorIdentity}
        cols={5}
        wantedId={wantedId}
        foot={panelFoot}
        onClose={() => setPanelOpen(false)}
        onSelect={(p) => {
          setPreviewId(p.scryfallId ?? null);
          setAnnouncement(printingStripCopy.announceShowing(p.setName ?? p.setCode, p.collectorNumber, p.mine === true));
        }}
      />
    )
    : null;
  const triggerAria = deckScope
    ? deckPrintingsCopy.picker.triggerAria(ownedPrintings.length, caption, isToken ? card.name : undefined)
    : pickerCopy.triggerAria(ownedPrintings.length, caption);
  // A token whose printing read failed has no set to name, and so no meta block at all.
  const tokenNoSet = card.kind === "token" && caption === "";

  // The mobile and desktop meta blocks are parallel trees with one hidden by CSS, so the
  // region is instantiated twice and each instance needs its own id for aria-controls.
  const keyOf = (p: BrowsePrinting | undefined) => (p === undefined ? null : printingKey(p));
  const ownedRegion = (id: string) => (
    <PrintingRegion
      id={id}
      printings={ownedPrintings}
      preferred={pick}
      // In deck scope `Shown now` names what the deck falls back to without its pick: the
      // Collection's printing (handoff R3, plan call 6), not the art on screen.
      // Once the deck has a pick, no tile is `Shown now` (STATES, "Picked, open"): the badge marks
      // what the deck falls back to, and only while it is falling back.
      resolvedKey={keyOf(deckScope ? (pick === null ? resolvedPrinting(card) : undefined) : resolved)}
      scope={deckScope ? "deck" : "collection"}
      notice={deckScope && saveFailed ? deckPrintingsCopy.picker.failed : null}
      cardName={card.name}
      colorIdentity={card.colorIdentity}
      // Picking one of the reader's own printings ends a preview of another (alternate printings, owned card).
      onPick={(p) => { setPreviewId(null); onPick(p); }}
      onReset={() => { setPreviewId(null); onReset(); }}
      onForget={() => { setPreviewId(null); onClearPick(); }}
      onAnnounce={setAnnouncement}
    />
  );
  const renderRegion = (id: string) => (hasPicker && expanded ? ownedRegion(id) : null);

  // Arrow-key paging (`usePagingKeys`); a covered or dropping card, and one with a view open, attaches no listener.
  usePagingKeys({
    backdropRef, total, enabled: !(locked || viewOpen), onPrev, onNext, onAtStart, onAtEnd, narrow, full, leftFaceRef,
  });

  const face = cardFace({ card, preview, resolved, flipped, zoomFlipped });
  const { backImage, twoFaced, showingBack, flipLabel, shownLabel, frontFilm, faceImage, artStyleOf } = face;
  // A pick that takes the back away mid-turn unmounts the turn box, so its transitionend never comes: end the turn
  // here, during render, or a later pick that brings a back would find the host still pinned and refuse every tilt.
  if (!twoFaced && (turning || zoomTurning)) {
    setTurning(false);
    setZoomTurning(false);
  }

  const { onZoomFlip, onTurnSettled, onFlip, onArtTurnSettled, tiltHover, tiltLeave, endZoomPress, turningAttr } = useCardTurnHandlers({
    flipped, setFlipped, zoomFlipped, setZoomFlipped, turning, setTurning, setZoomTurning, setAnnouncement,
    twoFaced, showingBack, shownLabel, zoomed, heldArtFace, zoomPress, zoomDragged, desktopTiltRef, phoneTiltRef, zoomTiltRef,
  });

  // A one-faced card's art box IS its face, and draws the front.
  const oneFaceFilm = twoFaced ? null : <><FoilFilm {...frontFilm} size="large" /><Glare /></>;

  // Handed to the page, so the card being left keeps the face it shows (a turned back, a printing it
  // was opened at) while it shrinks into its peek, whatever art the peek then rests on.
  const leftFace = faceImage ?? null;
  useEffect(() => {
    leftFaceRef.current = leftFace;
  });
  const artStyle = artStyleOf(faceImage);
  // THE ZOOM'S WASH follows the face the zoom shows, which can differ from the art behind it: the
  // zoom opens on the front and turns on its own (table row 4.10).
  const zoomWashStyle = artStyleOf(zoomFlipped ? backImage : resolved?.imageUri);

  const { price, fromCents, figured } = cardPrice(card, resolved);
  const priceTag = price ? (
    <PriceTag fact={price.fact} newestAsOf={card.prices?.newestAsOf ?? null} standalone store={store} />
  ) : null;
  // The same split `PriceTag` makes, and for the reason recorded there: an
  // `aria-label` on a bare span lands on the generic role and is dropped, so the
  // visible words go `aria-hidden` and an `sr-only` sibling carries the sentence.
  // A COMPANION to the tag, never a replacement for it. Where `priceFor` returns
  // null the modal draws nothing at all — the holding names no printing, so the
  // store was never asked — and a cheapest figure alone there would answer a
  // question about a card under a picture of a printing nobody identified. The
  // stack keeps its silence; this line only ever qualifies a figure that is
  // already on screen.
  // A market store's note rides after the figure, and after `from $x` when it shows; never beside `no stock`.
  const marketNote = store.figure === "market" && figured;
  const fromLine = (phone: boolean) =>
    fromCents === null && !marketNote ? null : (
      <>
        {fromCents !== null && <PriceFrom cents={fromCents} phone={phone} store={store} />}
        {marketNote && <MarketNote phone={phone} />}
      </>
    );

  /**
   * The art in the modal ITSELF turns now (#2). It used to swap one background
   * for another with no motion, so the only place a two-faced card behaved like
   * one object was inside the zoom — two treatments for one act, and the quieter
   * one was the surface the reader meets first.
   *
   * Both faces are drawn, both hide their own back, and this box rotates: the
   * zoom's own construction, moved to a helper so the two cannot drift. It is an
   * INNER box rather than the art element itself, because the zoom trigger is
   * stretched over the art and must not ride the rotation — on the back face it
   * would be mirrored and pointing the wrong way, which is the bug the zoom's
   * own flip control was lifted out of the turning box to avoid.
   *
   * `perspective` belongs to the art element that contains this, not here.
   */
  const turningArt = (radius: string) =>
    twoFaced ? <TurningArt radius={radius} face={face} onTurnSettled={onArtTurnSettled} /> : null;

  /**
   * What sits under the desktop card (#3, #4): the zoom hint, then the turn
   * control, then the price. The phone's stack retired with its art header and
   * its zoom (carousel R2): the turn plate sits at the card's bottom centre there, and
   * the price on the sheet's second line.
   *
   * The ⤢ plate that used to sit in the art's bottom-left corner is gone, and
   * the turn control has come off the art with it. A glyph on the picture had to
   * be decoded; a line of words under it does not, and the two controls no
   * longer sit on top of the thing they are about.
   *
   * The hint is `aria-hidden` rather than spoken: the art's own button is
   * already named "Look at {card} up close", and a second voice saying "Click to
   * zoom" beside it would be the same instruction twice.
   */
  /**
   * How much room the stack under the art needs, in px, at DESKTOP — the width
   * whose column has a fixed height to fit inside. 10px clears the art, the hint
   * is a 15px line, and each further row is a 6px gap plus its own height: 32 for
   * the turn control, and **21** for the tag.
   *
   * 21, not 18: the tag is 10px text at the inherited 1.5 line-height, 2px of
   * padding each side and a 1px border — measured in Chromium, and the same 21px
   * the plate fix in `price-tag.tsx` was measured against. An 18px guess put the
   * reservation 3px short, which is a clipped row on a short window and nothing at
   * all on a tall one.
   *
   * A number rather than a measurement: it feeds a CSS `calc` that sizes the art,
   * and measuring the stack to size the box the stack is positioned against is a
   * loop. These are the same figures the markup below sets.
   *
   * THE TAG'S ROW IS RESERVED WHETHER OR NOT THERE IS A TAG. Row 1.14: a pick that
   * turns an absent figure into a priced one must move nothing above it — and if
   * the reservation followed `priceTag`, the art would change width under the
   * reader at the moment the tag appeared, which is the same defect one level up.
   */
  const underCardHeight = underCardRows(twoFaced, !!door);

  const underCard = (
    <UnderCard twoFaced={twoFaced} flipAria={flipLabel(!showingBack)} onFlip={onFlip} priceTag={priceTag} fromLine={fromLine(false)} />
  );

  return (
    // One reading order for the neighbors' art, plates and peeks alike (`ArrivalOrder`): a pair fades in together.
    <ArrivalOrder>
    {/* Fixed backdrop wrapper — §Backdrop at 0.72, mixed against the canvas so the
        dim tracks the theme; blurred collection behind is decorative and out-of-scope */}
    <div
      ref={backdropAndInertRef}
      className={
        "fixed inset-0 flex items-center justify-center"
        + (covered ? " z-[49]" : " z-50")
      }
      inert={locked}
      role="presentation"
      onClick={locked ? undefined : onClose}
      style={{
        // A stand-in over a sheet over its original draws its own lighter scrim (addendum §3), so the
        // two layers under it read as two steps down; any other stacked card leaves the sheet's.
        background: dropped
          ? "color-mix(in oklab, var(--bg) 60%, transparent)"
          : stacked ? "transparent" : "color-mix(in oklab, var(--bg) 72%, transparent)",
      }}
      data-stacked={stacked || undefined}
      data-stack-dropping={dropping || undefined}
    >
      {/* Positioned OFF the centering flex row, not beside it (pre-open review, round 1): a
          plate sized as a flex sibling shifts the centered dialog by its own width-plus-gap
          whenever only one side has a neighbor (a list's first or last card), moving the
          dialog and footer controls under the reader mid-page. Anchored instead from the
          backdrop's own center, by the same 820px dialog half-width and 24px gap the 1252px
          threshold is built from — so the dialog never moves, with a neighbor on one side,
          both, or neither. Hidden while the zoom is open (decision 1: "a look, not a
          browser" — a visible, clickable plate behind the zoom could still page past it). */}
      {wideEnoughForNeighbors && prevSibling && !zoomed && !viewOpen ? (
        <NeighborPlate ref={prevPeekRef} sibling={prevSibling} direction="previous" onPress={() => onPrevPeek?.(leftFaceRef.current)} />
      ) : null}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        // The ? lifted over the backdrop (R2·9) belongs to this modal's accessibility tree; absent, the id names nothing.
        aria-owns={locked ? undefined : HELP_STOP_ID}
        onClick={(e) => e.stopPropagation()}
        // A swipe that began on a peek, the grip or the turn plate ends in that control's click;
        // a drag that locked an axis is not a press, so the gestures swallow it here.
        onClickCapture={gestures.onClickCapture}
        // Mobile: full-screen sheet (§Mobile: Full-Screen Sheet Container: bg var(--surface-sunken))
        // Desktop: 820px centered, bg --surface-rail, border 1px --border-strong, radius 16px, shadow --modal-shadow
        // Desktop height is fixed rather than h-auto: oracle text runs from one
        // line to twelve, and paging Prev/Next through the collection resized
        // the dialog under the cursor on every step. The content column scrolls
        // instead.
        // `relative` is load-bearing, not decoration: the zoom layer is absolute and
        // takes its box from the nearest positioned ancestor. Without it that ancestor
        // is the fixed backdrop, so the layer would cover the viewport — a second
        // full-screen thing over a dialog over a backdrop, and clicks outside the
        // dialog would dismiss the zoom instead of reaching the backdrop.
        className={""
          // 80px down, or as far as the room under a centred card allows on a short window.
          + (dropped ? "md:translate-y-[min(80px,calc((100dvh-min(620px,85dvh))/2-8px))] " : "")
          + (rise ? "anim-stack-rise " : "")
          + "relative flex flex-col overflow-hidden w-full h-full md:h-[620px] md:max-h-[85dvh] md:w-[820px] md:flex-row md:rounded-2xl bg-[color:var(--surface-sunken)] md:bg-[color:var(--surface-rail)] md:[border:1px_solid_var(--border-strong)]"}
        style={{
          boxShadow: "var(--modal-shadow)",
        }}
      >
        <CardModalArtSide
          artStyle={artStyle} preview={preview} oneFaceFilm={oneFaceFilm} turningArt={turningArt} turningAttr={turningAttr}
          twoFaced={twoFaced} showingBack={showingBack} flipLabel={flipLabel} onFlip={onFlip}
          underCard={underCard} underCardHeight={underCardHeight} door={door}
          narrow={narrow} min={min} full={full} zoomed={zoomed} viewOpen={viewOpen} teaserHeight={teaserHeight}
          bandRef={bandRef} stageRef={stageRef} onBandPointerDown={gestures.onBandPointerDown}
          prevSibling={prevSibling} nextSibling={nextSibling} onPrevPeek={onPrevPeek} onNextPeek={onNextPeek}
          prevPhonePeekRef={prevPhonePeekRef} nextPhonePeekRef={nextPhonePeekRef}
          leftFace={leftFace} enteredLeftFace={enteredLeftFace} enteredFrom={enteredFrom}
          enteredOffset={enteredOffset} enteredProgress={enteredProgress} phoneTiltRef={phoneTiltRef}
          total={total} position={position} phoneBack={phoneBack} backKind={backKind} registerCloseRef={(slot, el) => { closeRefs.current[slot] = el; }} onClose={onClose}
          desktopTiltRef={desktopTiltRef} tiltHover={tiltHover} tiltLeave={tiltLeave}
          registerZoomTriggerRef={(slot, el) => { zoomTriggerRefs.current[slot] = el; }} openZoom={openZoom} zoomRegion={ZOOM_REGION}
        />

        {/* Content column — desktop: padding 30px 32px, a flex stack whose body scrolls while
            the Prev/Next row stays bottom-aligned whatever the oracle text length.

            ON THE PHONE IT IS THE SHEET (carousel R2): risen over the card band, at the teaser's
            top or at y 64, in `--surface-rail` with an 18px top radius. One element at both widths
            rather than a second copy of the details for the phone, so nothing in it is drawn
            twice; the phone-only rows inside are `md:hidden`. A drag writes `--sheet-drag-top`
            over the snap until the release, and the top transitions to whichever snap it chose. */}
        <CardModalSheet
          rules card={card} preview={preview} resolved={resolved} titleId={titleId} caption={caption} ownedPrintings={ownedPrintings}
          onlyPrinting={onlyPrinting} strip={strip} printingsButton={printingsButton} printingsPanel={printingsPanel}
          hasPicker={hasPicker} isToken={isToken} tokenNoSet={tokenNoSet} pick={pick} deckScope={deckScope} total={total} position={position}
          deckPage={deckPage} deckName={deckName} buyUrl={buyUrl} buyLabel={buyLabel}
          min={min} full={full} zoomed={zoomed} viewOpen={viewOpen} cramped={cramped} gentle={gentle} sheetFull={sheetFull}
          teaserHeight={teaserHeight} closeReserve={closeReserve} back={back} backKind={backKind}
          onSheetPointerDown={narrow ? gestures.onSheetPointerDown : undefined} setSnap={setSnap}
          priceTag={priceTag} fromLine={fromLine} doorStrip={doorStrip} footer={footer} figured={figured}
          printingRegion={renderRegion}
          wishlistBox={card.wishlist ? (
            <CardWishlist
              key={card.oracleId}
              oracleId={card.oracleId}
              want={card.wishlist.want}
              owned={card.quantity}
              onWrite={() => { onProxyWrite?.(); onWishlistWrite?.(); }}
              store={store}
              printingView={browsePrintings && !isToken && !deckScope
                ? wishlistPrintingView({ cardName: card.name, printings: [...card.printings, ...others], wantedId, previewId, prices: card.prices })
                : null}
              onWantedChange={onWantedChange}
            />
          ) : null}
          proxyBox={deckId && deckHolds ? (
            <ProxyControl
              deckId={deckId}
              deckName={deckName ?? ""}
              oracleId={card.oracleId}
              cardName={card.name}
              proxied={(card.proxiedBy ?? []).some((d) => d.id === deckId)}
              known={card.proxiedBy !== null && card.proxiedBy !== undefined}
              onSaved={onProxyWrite}
              footer={<TokenCardLine oracleId={card.oracleId} onShowTokens={onShowTokens} />}
            />
          ) : null}
          maybeBox={deckId && !deckHolds && !isToken ? <CardModalMaybe oracleId={card.oracleId} name={card.name} /> : null}
          tokenDeckBox={deckId && isToken ? <TokenDeckBox oracleId={card.oracleId} onSelectCard={onSelectCard} /> : null}
          openCombo={openCombo} onOpenCombo={onOpenCombo} onSelectCard={onSelectCard}
          expanded={expanded} triggerAria={triggerAria} onToggleExpanded={toggleExpanded}
          fitsDoor={onFindDeck ? (layout) => (
            <FitsDoor cardName={card.name} onPress={onFindDeck} pickerOpen={fitsOpen} moment={fitsMoment} layout={layout} reading={fitsReading} />
          ) : null}
          onEditCopies={onEditCopies ? () => onEditCopies(previewAt?.scryfallId) : null} receiptLink={receiptLink} commanderBox={commanderBox} onPrev={onPrev} onNext={onNext}
          sheetRef={sheetRef} gripRef={gripRef} doorRef={doorRef} sheetBodyRef={sheetBodyRef}
          mobileTriggerRef={mobileTriggerRef} desktopTriggerRef={desktopTriggerRef}
          prevButtonRef={prevButtonRef} nextButtonRef={nextButtonRef}
          registerCloseRef={(el) => { closeRefs.current[1] = el; }}
          registerBackRef={(el) => { closeRefs.current[1] = el; backRef.current = el; }}
          onClose={onClose}
        />
        {/* The modal's one live region (handoff §Accessibility). Do not add a second.
            A direct child of the dialog rather than of the content column, because the
            zoom marks that column `inert` — and an inert subtree is out of the
            accessibility tree, so every announcement the layer makes would have been
            written where nothing could read it. */}
        <div aria-live="polite" className="sr-only">{announcement}</div>

        {view ? (
          // Inert under the zoom, as the details are: the zoom covers the whole dialog, and the view's controls
          // must leave the focus trap with it.
          <div data-testid="card-modal-view" inert={zoomed} className="absolute inset-0 z-10 flex flex-col md:left-[320px]">
            {view.node}
          </div>
        ) : null}

        {/* THE ZOOM LAYER — a region inside this dialog, never a dialog of its own and
            never the viewport (table §3.1). `absolute inset-0` against the dialog
            element, so the backdrop's click-to-close survives underneath and no second
            focus trap or live region is introduced. */}
        {zoomed && (
          <CardZoomLayer
            face={face}
            preview={preview}
            zoomDraggedRef={zoomDragged}
            closeZoom={closeZoom}
            zoomWashStyle={zoomWashStyle}
            zoomTiltRef={zoomTiltRef}
            zoomTurning={zoomTurning}
            tiltHover={tiltHover}
            tiltLeave={tiltLeave}
            zoomPressRef={zoomPress}
            endZoomPress={endZoomPress}
            zoomFlipped={zoomFlipped}
            onTurnSettled={onTurnSettled}
            artStyle={artStyle}
            oneFaceFilm={oneFaceFilm}
            zoomFlipRef={zoomFlipRef}
            onZoomFlip={onZoomFlip}
            zoomCloseRef={zoomCloseRef}
          />
        )}
      </div>
      {wideEnoughForNeighbors && nextSibling && !zoomed && !viewOpen ? (
        <NeighborPlate ref={nextPeekRef} sibling={nextSibling} direction="next" onPress={() => onNextPeek?.(leftFaceRef.current)} />
      ) : null}
    </div>
    </ArrivalOrder>
  );
}

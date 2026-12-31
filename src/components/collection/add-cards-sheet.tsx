"use client";
// The Add cards sheet, add mode (collection edit R1 §B; collection screens plan, PR 2).
//
// A 480px side sheet on desktop with no scrim (the collection behind it is how a player checks
// "did I already enter that?"), full height on the phone. The page behind is `inert` rather than
// scrimmed (`useInertPage`). The list is local until Save, and Save is ONE ledger entry under the
// action id minted when the sheet opened and kept across retries, so a retry after a dropped
// response cannot add the cards twice.
//
// Adding never lowers a count, so there is no deck check and no `Checking decks` phase (B7).

import { formatCents } from "../../lib/cards/price-fact";
import { captureClientError } from "../../lib/sentry/capture-client";
import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useId, useMemo, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { addToCollection, collectionSaveLanded, loadPrintingChoices, searchCollectionCards, searchCollectionTokenNames } from "../../app/collection/edit-actions";
import { useInertPage } from "../../lib/a11y/inert-page";
import { leaveDialogsForNavigation, useBackDismiss, useDialogA11y } from "../../lib/a11y/dialog";
import { PICK_FROM_COLLECTION_HREF } from "../../lib/precons/pick";
import {
  addTokenLine, asksPrinting, canSave, choosePrinting, listedPrintings, listTotal, openLine, removeLine, setFinish, setQuantity, summarize, swapScannedCard,
  toPayload, tokenPayload, type AddLineState,
} from "../../lib/collection/add-lines";
import { identityGradient } from "../../lib/cards/gradients";
import type { CatalogCardResult, PrintingChoice } from "../../lib/collection/catalog-read";
import type { TokenSearchResult } from "../../lib/tokens/catalog-read";
import { TokenTag } from "../cards/token-tag";
import { captureEngagement } from "../../lib/analytics/posthog";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { PendingReporter } from "../shell/pending-reporter";
import { usePendingPush } from "../shell/pending-push";
import { useDiscardedScroll } from "../ui/scroll-reset";
import { PRIMARY } from "../ui/button";
import { useSheetHost } from "../ui/sheet-host";
import { SearchField } from "../ui/text-field";
import { escapeDismisses } from "../../lib/ui/search-dismiss";
import { useIsDesktop } from "../ui/use-is-desktop";
import { AddedReceipt, type WentInputs } from "./added-receipt";
import { AddLine } from "./add-line";
import { ReplaceIcon } from "./replace-icon";
import { EditCopiesSheet, type EditResult } from "./edit-copies-sheet";
import { useVisualViewportFrame } from "../ui/visual-viewport";
import { SHEET_PANEL_CLASS } from "./sheet-frame";
import { CardScanner } from "./scan/card-scanner";
import { useScanReader } from "./scan/frame-reader";
import { useUnsavedCardsReader } from "./unsaved-cards-scope";
import { FitsGlyph } from "../cards/fits-glyph";
import { newCardsCopy } from "../../lib/copy/new-cards";
import { newCardsHref } from "../../lib/new-cards/range";
import { useNewCards } from "../new-cards/new-cards-scope";
import { useScannerRelease } from "./scanner-release-scope";
import type { AddOutcome, ScanCapture, ScanPicked } from "./scan/use-card-scan";
import type { ScanGuess, ScanMode } from "./scan/scan-view";
import { matchedPrinting } from "../../lib/scan/printing-order";
import type { ScoredPrinting } from "../../lib/card-scan/match";
import { clearUnsavedCards, holdUnsavedCards, readUnsavedCards, writeUnsavedCards, type SaveAttempt } from "../../lib/collection/unsaved-cards";
import type { EditCard } from "../../lib/collection/edit-lines";
import { ArtLayer } from "../ui/art-layer";
import { ArrivalOrder } from "../ui/arrival-queue";
import { useMomentHold } from "../../lib/moments/hold";
import { BUSY_HOST, held, waiting } from "../ui/pending-mark";
import { FLOOR_PHONE } from "../ui/held-height";
import { GRAB_AREA, SheetGrabber } from "../ui/sheet-grabber";
import { useSheetDrag } from "../ui/sheet-drag";
import { matchRanges } from "../../lib/cards/fold-name";

const copy = collectionEditCopy.add;
const scanCopy = collectionEditCopy.scan;

/** A precon box, 16px, in the row's accent (S18). */
function BoxIcon() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M3 8l9-5 9 5v8l-9 5-9-5z" />
      <path d="M3 8l9 5 9-5M12 13v8" />
    </svg>
  );
}
const SEARCH_DEBOUNCE_MS = 150;
/** Between two reads of a kept scan's printings, while they fail. */
const RESTORED_RETRY_MS = 4000;
/** How many of those reads may fail with a connection up before the line is given up, as a scan just made is. */
const RESTORED_TRIES = 5;
/** How long a kept list waits to hear whether its last save was written, before it comes back asking the player to check. */
const LANDED_WAIT_MS = 5000;

/** Whether a save was written, or null when nobody could say. */
async function askLanded(actionId: string): Promise<boolean | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      collectionSaveLanded(actionId),
      new Promise<null>((r) => {
        timer = setTimeout(() => r(null), LANDED_WAIT_MS);
      }),
    ]);
  } catch (e) {
    captureClientError("collection.save-landed", e);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** What a save of these lines sends, as one string: a retry is the same save only while this is the same. */
const payloadOf = (lines: AddLineState[]) => JSON.stringify([toPayload(lines), tokenPayload(lines)]);

type Phase = "editing" | "saving" | "failed" | "saved";

/** A search row: a card, or a token (task 8.12) listed after the cards, its tag at the end. */
type SearchRow = { kind: "card"; card: CatalogCardResult } | { kind: "token"; token: TokenSearchResult };

/** A card the sheet opens with already on its list (add a card from anywhere, READINESS O5): what a pick needs of it. */
export type InitialAddCard = Pick<CatalogCardResult, "oracleId" | "name" | "imageUri">;

export type AddCardsSheetProps =
  | {
      mode: "add";
      /**
       * The sheet is done. `leaving` is true when it closed on the way to another route (See it in History, the
       * precon pick), so a host that would bring something back on a close (the shell's search) leaves it be.
       */
      onClose: (leaving?: boolean) => void;
      /** Called once with the copies a save added, so the head can re-read its figures. */
      onSaved?: (copiesAdded: number) => void;
      returnFocusRef?: RefObject<HTMLElement | null>;
      /** The collection's size before this session, for the saved state's `4,492 → 4,500`. */
      totalCards?: number;
      /**
       * The way into Precons I own (no-collection entry S18): a row in the empty state, at both widths. The host decides
       * it from the line's own switch; absent, the empty state is as shipped.
       */
      preconPick?: boolean;
      /** Collection edit on, decided by the host: the Scan press beside the search (card-scan PR 3). Absent, as shipped. */
      scan?: boolean;
      /** Opens with the scanner already up (the first run's Scan your cards row, landing PR 7b). Needs `scan`. */
      initialScan?: boolean;
      /**
       * Opens with this card on the list and its printing step open, exactly as picking it in the sheet's own search
       * would (READINESS O5): the same printing read, no default printing, Save waiting on the pick.
       */
      initialCard?: InitialAddCard;
      /** Opens with this typed in the sheet's search, its read already running (READINESS O5, the dock's bridge). */
      initialQuery?: string;
    }
  | {
      /** One card's holdings, one line each (collection edit R2 §C). */
      mode: "edit";
      card: EditCard;
      /** Called once, with the saved entry when the sheet wrote one. */
      onClose: (result: EditResult) => void;
      returnFocusRef?: RefObject<HTMLElement | null>;
    };

/** Add mode and edit mode are one sheet to a caller; each mode keeps its own state below. */
export function AddCardsSheet(props: AddCardsSheetProps) {
  return props.mode === "edit" ? <EditCopiesSheet {...props} /> : <AddMode {...props} />;
}

function AddMode({
  onClose,
  onSaved,
  returnFocusRef,
  totalCards: totalCardsNow,
  preconPick = false,
  scan = false,
  initialScan = false,
  initialCard,
  initialQuery,
}: Extract<AddCardsSheetProps, { mode: "add" }>) {
  // The size when the sheet opened: the head re-reads its figure after a save, and the saved state
  // reports the move from the old one.
  const [baseline, setBaseline] = useState(totalCardsNow);
  const phone = !useIsDesktop();
  const host = useSheetHost(true);
  useInertPage(host, true);
  // The precon row's press closes this sheet, which unmounts the row, so a report the row owned would end before
  // the pick arrived: the push runs in the navigation-pending provider instead, as the account menu's does.
  const leave = usePendingPush();
  /** A link that closes the sheet as it opens its page. Closing alone would step back off the sheet's history entry, which
   *  cancels the navigation; and the push runs outside the sheet, since the link unmounts with it. */
  const leaveFor = (href: string) => (e: { preventDefault: () => void }) => {
    e.preventDefault();
    leaveDialogsForNavigation();
    onClose(true);
    leave.go(href);
  };

  const titleId = useId();
  const listId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const shelfCloseRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  // Minted once per session of adding, and re-minted by `Add more`: one Save is one entry.
  // The id belongs to ONE payload. A retry of the same list reuses it (the first try may have
  // committed with its response lost); an edited list gets a fresh id, or the server would answer
  // `alreadyApplied` for a write that never carried the edit.
  const attempt = useRef<SaveAttempt | null>(null);
  const [lines, setLines] = useState<AddLineState[]>([]);
  // Every write to the list goes through `writeLines`, which applies it to the newest list, not the one a render or an
  // await began with: a search pick and a scanned add each finish after a network read, and a write built on the list
  // they started from would drop whatever landed in between.
  const linesRef = useRef<AddLineState[]>([]);
  const writeLines = useCallback((next: AddLineState[] | ((ls: AddLineState[]) => AddLineState[])) => {
    const value = typeof next === "function" ? next(linesRef.current) : next;
    linesRef.current = value;
    setLines(value);
  }, []);
  /** The camera put a card or token on this list. Its own mark, because a scanned line that joins a searched one drops its scan. */
  const scannedRef = useRef(false);
  const chipFocus = useRef<{ id: string; finish: string } | null>(null);
  useEffect(() => {
    const want = chipFocus.current;
    if (!want) return;
    chipFocus.current = null;
    const list = document.querySelectorAll<HTMLElement>("[data-line-id]");
    const line = Array.from(list).find((el) => el.dataset.lineId === want.id);
    line?.querySelector<HTMLElement>(`[data-finish-chip="${want.finish}"] button`)?.focus();
  }, [lines]);
  const [phase, setPhase] = useState<Phase>("editing");
  // The phase as a scanned add's await sees it, which a closure from before the save would not.
  const phaseRef = useRef<Phase>("editing");
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);
  // `went`: what the block is built from, so its foot can follow each row's Change (`whereItWent`).
  const [saved, setSaved] = useState<{ copies: number; cards: number; tokens: number; entryId: string; went: WentInputs | null } | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const [pickerChosen, setPickerFor] = useState<string | null>(null);
  // 3.10: the line last taken off, and where it stood, so its place on the list offers it back until the next add or Save.
  const [removed, setRemoved] = useState<{ line: AddLineState; at: number } | null>(null);
  const [loadingCard, setLoadingCard] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; kind: "combined" | "error" } | null>(null);
  const [announce, setAnnounce] = useState("");
  const [pulse, setPulse] = useState<{ id: string; n: number } | null>(null);
  // The scanner over the sheet (phone) or in place of the search (desktop), card-scan PR 3.
  const [scanning, setScanning] = useState(scan && initialScan);
  // Review (scanner release, R7): on a phone the list slides up over the open camera, which rests beneath it.
  const release = useScannerRelease();
  const newCards = useNewCards();
  const [shelf, setShelf] = useState(false);
  const onShelf = release && shelf && scanning && phone;
  /** The scanner is over the list: it says its own problems, and no printing is asked for behind it. */
  const scannerUp = scanning && !onShelf;
  // The scanner's models, kept from the first Scan press until the sheet closes, so closing the scanner and coming back
  // finds it loaded (Hugh, 2026-12-27).
  const [scannerLoaded, setScannerLoaded] = useState(scanning);
  if (scanning && !scannerLoaded) setScannerLoaded(true);
  const reader = useScanReader(scannerLoaded);
  // The sheet opened with the scanner already up (the first run's Scan your cards row) is a scan started as well, once
  // (a remount in development runs the effect again; the ref holds across it).
  const scanOpened = useRef(false);
  useEffect(() => {
    if (scanOpened.current || !scanning) return;
    scanOpened.current = true;
    captureEngagement("card_scan_started", {});
    // On open only: the button's press sends its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Whether the scanner is still up when a scanned add's printings answer: it says its own failures, the sheet the rest.
  const scanningRef = useRef(false);
  useEffect(() => {
    scanningRef.current = scannerUp;
  }, [scannerUp]);
  // Scanned adds whose printings are still loading: the printing step waits for them before it asks.
  const [scanPending, setScanPending] = useState(0);
  // The scanned line whose name was pressed, its fix open (card-scan L2): the scan's photo and closest cards.
  const [fixChosen, setFixing] = useState<string | null>(null);
  // A swap waiting on its card's printings: like a scanned add, it builds from the list it started with.
  const [swapping, setSwapping] = useState(false);
  // The line whose printing is being asked for: the one opened, else (Normal mode's scanned lines wait for theirs)
  // the first still without one, once the scanner is closed and every scanned add has landed.
  const pickerFor =
    pickerChosen ?? (!scannerUp && scanPending === 0 ? (lines.find(asksPrinting)?.id ?? null) : null);

  // The fix is open only while its line is on the list with its scan and nothing else is being asked: a line folded
  // into a twin (by a swap, a printing or a finish) takes its fix with it, a line a search pick joined keeps no scan,
  // and a printing step asked elsewhere shows over it.
  const fixing =
    fixChosen !== null && phase !== "saved" && pickerFor === null && lines.some((l) => l.id === fixChosen && l.scan)
      ? fixChosen
      : null;
  // However the fix closes (Escape, its own name press, a swap that folds the line into another), focus that was in
  // it has nowhere to stand and falls to the page: it goes back to the line's name, or, when the line folded away,
  // to the line it folded into, else the search. Focus already moved on (Search for it instead) is left where it is.
  const fixWas = useRef<string | null>(null);
  useEffect(() => {
    const was = fixWas.current;
    fixWas.current = fixing;
    if (was === null || was === fixing) return;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (!lost) return;
    const target =
      document.querySelector<HTMLElement>(`[aria-controls="scan-fix-${was}"]:not([disabled])`) ??
      (pulse ? document.querySelector<HTMLElement>(`[data-line-id="${pulse.id}"] button:not([disabled])`) : null) ??
      searchRef.current;
    target?.focus();
  }, [fixing, pulse]);

  // Seeded once, at open: the sheet's own search takes it from there.
  const [query, setQuery] = useState(() => initialCard ? "" : (initialQuery ?? ""));
  const [results, setResults] = useState<SearchRow[]>([]);
  const [searched, setSearched] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  // A failed search is not an empty one: it must not tell the player the card does not exist.
  const [searchFailed, setSearchFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const ticket = useRef(0);

  // A pending line (Auto's scan, its printings still being read) asks nothing: it gets its printing or leaves the list.
  const choosing = lines.find(asksPrinting) ?? null;
  const blocked = choosing !== null || loadingCard !== null;
  const saving = phase === "saving";
  // The receipt takes the lines' place in the same scroll box, and Add more gives it back.
  const bodyRef = useDiscardedScroll<HTMLDivElement>([phase === "saved", onShelf]);
  // A scanned card still loading its printings lands on the list later: a search pick in the meantime would build
  // from a list without it, and drop it.
  const searchDisabled = blocked || saving || scanPending > 0 || swapping;
  // Something is loading or saving: the search and the scan press are held at full ink (aria-disabled, never native
  // disabled, so focus stays). Only a printing still to choose is unavailable and keeps native disabled.
  const waits = saving || loadingCard !== null || scanPending > 0 || swapping;
  const trimmed = query.trim();

  // The debounced search. A ticket drops an answer that a newer keystroke has outdated.
  useEffect(() => {
    if (trimmed === "") {
      ticket.current++;
      return;
    }
    const mine = ++ticket.current;
    const t = setTimeout(() => {
      // The token read never holds the cards back: its failure leaves the cards, and is reported.
      const tokens = searchCollectionTokenNames(trimmed).catch((e) => {
        captureClientError("collection.add-search-tokens", e);
        return [] as TokenSearchResult[];
      });
      Promise.all([searchCollectionCards(trimmed), tokens])
        .then(([cardRows, tokenRows]) => {
          if (mine !== ticket.current) return;
          setResults([
            ...cardRows.map((card): SearchRow => ({ kind: "card", card })),
            ...tokenRows.map((token): SearchRow => ({ kind: "token", token })),
          ]);
          setSearched(trimmed);
          setSearchFailed(false);
          setActive(0);
        })
        .catch((e) => {
          if (mine !== ticket.current) return;
          captureClientError("collection.add-search", e);
          setResults([]);
          setSearched(trimmed);
          setSearchFailed(true);
        });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [trimmed, retry]);

  // After a required step ends, focus returns to the card search (B4a, step 3).
  const wasBlocked = useRef(false);
  useEffect(() => {
    if (wasBlocked.current && !blocked) searchRef.current?.focus();
    wasBlocked.current = blocked;
  }, [blocked]);

  // The list is kept in this browser until it is saved or discarded (`unsaved-cards.ts`): a phone that closes the app,
  // a reload or a navigation brings it back at the next open. Nothing is written before the kept list has been read.
  const userId = useUnsavedCardsReader();
  const [keeping, setKeeping] = useState(false);
  /** Whether the list as it stands is kept, so leaving loses nothing. */
  const keptRef = useRef(false);
  const openRef = useRef(false);
  useEffect(() => {
    openRef.current = true;
    return () => {
      openRef.current = false;
    };
  }, []);
  useEffect(() => {
    if (userId === null || !keeping) return;
    if (phase === "saved" || lines.length === 0) {
      clearUnsavedCards(userId);
      keptRef.current = false;
    } else {
      keptRef.current = writeUnsavedCards(userId, { lines, scanned: scannedRef.current, attempt: attempt.current });
    }
  }, [userId, keeping, lines, phase]);

  // A scanned card still loading its printings is on its way to the list: closing now would lose it unasked.
  const dirty = (lines.length > 0 || scanPending > 0) && phase !== "saved";
  const unlisted = scanPending > lines.filter((l) => l.pending).length;
  useEffect(() => {
    if (!dirty) return;
    // A kept list comes back, so there is nothing to warn about; a scan with no line yet is not on it.
    const warn = (e: BeforeUnloadEvent) => {
      if (!keptRef.current || unlisted) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, unlisted]);
  useEffect(() => {
    if (discarding) keepRef.current?.focus();
  }, [discarding]);

  const cancelPicker = useCallback(() => {
    // The line being asked about goes if it never got its printing; a reopened one keeps the printing it had. Only
    // that line: scanned Normal-mode lines still waiting keep their place, and the next is asked for.
    writeLines((ls) => ls.filter((l) => l.printing !== null || l.id !== pickerFor));
    setPickerFor(null);
  }, [pickerFor, writeLines]);

  // Escape and the close button share one answer, in order: the question, the picker, the list.
  // Every way out of the scanner (✕, Escape, Back) puts focus back on the search it was opened beside.
  const closeScanner = useCallback(() => {
    setScanning(false);
    setShelf(false);
    queueMicrotask(() => searchRef.current?.focus());
  }, []);

  // The shelf goes back to the camera it came up over, and focus to the press that opened it.
  const shelfFocus = useRef<"close" | "search">("close");
  const shelfWas = useRef(false);
  const openShelf = useCallback((at: "close" | "search") => {
    shelfFocus.current = at;
    setShelf(true);
    // Already open (a line's Search for it instead), nothing below runs to move focus.
    if (at === "search" && shelfWas.current) queueMicrotask(() => searchRef.current?.focus());
  }, []);
  const closeShelf = useCallback(() => setShelf(false), []);
  useEffect(() => {
    if (shelfWas.current === onShelf) return;
    shelfWas.current = onShelf;
    if (onShelf) (shelfFocus.current === "search" ? searchRef : shelfCloseRef).current?.focus();
    // Any other way off the shelf (a save, a turn to desktop) places focus itself.
    else if (scannerUp && phone) document.querySelector<HTMLElement>("[data-testid=scanner] [data-scan-review]")?.focus();
  }, [onShelf, scannerUp, phone]);

  const requestClose = useCallback(() => {
    // A write in flight cannot be called back, so it cannot be discarded either.
    if (saving) return;
    // Escape and Back close the scanner first, back to the list it fills.
    if (scannerUp) return closeScanner();
    if (discarding) return setDiscarding(false);
    // A swap waiting on its printings cannot be called back, as a save cannot: the fix stays until it lands, so focus
    // has a line to come back to.
    if (swapping) return;
    if (fixing !== null) return setFixing(null);
    if (pickerFor !== null) return cancelPicker();
    if (onShelf) return closeShelf();
    if (dirty) return setDiscarding(true);
    onClose();
  }, [saving, swapping, scannerUp, closeScanner, discarding, fixing, pickerFor, cancelPicker, onShelf, closeShelf, dirty, onClose]);

  useDialogA11y(panelRef, requestClose, { initialFocusRef: searchRef, lockScroll: false, returnFocusRef });
  // The phone sheet is the visible window, which the keyboard shrinks (sheet-frame.ts).
  const visible = useVisualViewportFrame(phone);
  // It locks no scroll, so it holds moments and the tour off itself while it is up (hold.ts).
  useMomentHold(true);
  // The ✕'s own path: a list not saved is asked about, so the sheet comes back up to hold the question.
  const drag = useSheetDrag(!(scanning && phone) && !discarding, requestClose, { leaves: lines.length === 0 && !saving });
  // A question still open on the list is answered first, as Escape has it, so the shelf then stays.
  const shelfDrag = useSheetDrag(onShelf && !discarding, requestClose, { leaves: !saving && !swapping && fixing === null && pickerFor === null });
  const discardDrag = useSheetDrag(discarding, () => setDiscarding(false));
  // `lockScroll: false` also turns the hook's Back handling off; Back still has to ask before
  // it throws away an unsaved list.
  useBackDismiss(true, requestClose);

  async function pick(row: SearchRow) {
    // Rows from an earlier query stay drawn while the next is pending: they are not this search.
    if (searchDisabled || searched !== trimmed) return;
    if (row.kind === "card") await addCard(row.card);
    else addToken(row.token);
  }

  /** A token onto the list: no printing step, one tap (a second tap adds one more). A scan names the printing it matched. */
  function addToken(token: TokenSearchResult, scanned: Pick<ScanGuess, "tokenPrintingId" | "tokenFinishes"> = {}) {
    setFixing(null);
    setRemoved(null);
    const r = addTokenLine(linesRef.current, {
      id: crypto.randomUUID(), tokenOracleId: token.tokenOracleId, name: token.name, imageUri: token.imageUri, owned: token.owned,
      tokenPrintingId: scanned.tokenPrintingId, tokenFinishes: scanned.tokenFinishes,
    });
    writeLines(r.lines);
    setQuery("");
    setResults([]);
    setSearched(null);
    if (r.merged) {
      setPulse({ id: r.merged.id, n: (pulse?.n ?? 0) + 1 });
      setNotice({ text: copy.combined(r.merged.name, r.merged.quantity), kind: "combined" });
      setAnnounce("");
    } else {
      setNotice(null);
      setAnnounce(copy.announceAdded(token.name));
    }
  }

  /** A card onto the list: its printings read, then the printing step (or the one printing taken). */
  async function addCard(card: InitialAddCard, picked = true) {
    // A search pick is a new line of its own: an open fix closes rather than coming back once the pick is done.
    setFixing(null);
    setRemoved(null);
    setLoadingCard(card.name);
    setNotice(null);
    let choices: PrintingChoice[] = [];
    try {
      choices = await loadPrintingChoices(card.oracleId);
    } catch (e) {
      captureClientError("collection.printings-add", e);
      choices = [];
    }
    setLoadingCard(null);
    if (choices.length === 0) {
      setNotice({ text: copy.printingsFailed, kind: "error" });
      return;
    }
    // A card the reader picked from the search results (a scanned one is `card_scan_added`; the opener's seeded card is
    // not a pick).
    if (picked) captureEngagement("card_manual_added", {});
    const id = crypto.randomUUID();
    setQuery("");
    setResults([]);
    setSearched(null);
    const base = { id, oracleId: card.oracleId, name: card.name, imageUri: card.imageUri, choices };
    if (choices.length === 1) {
      // A card with a single printing skips the step: the one printing is the answer.
      finish(choosePrinting(openLine(linesRef.current, base), id, choices[0]), id, card.name);
      return;
    }
    writeLines((ls) => openLine(ls, base));
    setPickerFor(id);
    setAnnounce(copy.announceChoose(card.name, choices.length));
  }

  // The card the sheet was opened with goes on the list as a pick would put it, once (a remount in development runs
  // the effect again; the ref holds across it).
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || !initialCard) return;
    seeded.current = true;
    void addCard(initialCard, false);
    // On open only: the card is the opener's, not a value the sheet follows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * A scanned card onto the list, as a search pick lands (card-scan PR 3). Auto takes the printing the scan matched; Normal's pick
   * in the camera brings the printing it chose. The update is functional, because adds arrive faster than this
   * component re-renders.
   *
   * Auto is OPTIMISTIC (Hugh, 2026-10-16): the card goes on the list at once as a pending line, and its printings are
   * read behind the camera. The scanner says Added straight away and reads on; once the printings land the line takes
   * the one the scan matched (`matchedPrinting`), and when they cannot be read the line comes back off and `settled` answers false, so the scanner says
   * so. `scanPending` holds the save, the search and the printing step while a line is pending.
   */
  const listRead = () => phaseRef.current === "saving" || phaseRef.current === "saved";

  async function addScanned(guess: ScanGuess, mode: ScanMode, scan: ScanCapture, picked?: ScanPicked): Promise<AddOutcome> {
    // A save in flight (or done) has already read the list: a card scanned now would land behind it, unsaved.
    if (listRead()) return false;
    scannedRef.current = true;
    // Token scan pick P2: a picked token goes on as the search's token does, one copy, at the printing the scan matched, no printing read (the card path
    // read a card's printings for it, found none and said it could not, on every token).
    if (guess.kind === "token") {
      addToken({ tokenOracleId: guess.oracleId, name: guess.name, typeLine: guess.typeLine, imageUri: guess.imageUri, owned: guess.owned ?? 0 }, guess);
      captureEngagement("card_scan_added", { mode });
      return true;
    }
    if (!picked && mode === "fast") return { settled: addPending(guess, scan) };
    let choices: PrintingChoice[] = picked?.choices ?? [];
    // Normal's pick in the camera brings the printings it chose from; anything else reads them now.
    if (!picked) {
      setScanPending((n) => n + 1);
      try {
        choices = await loadPrintingChoices(guess.oracleId);
      } catch (e) {
        captureClientError("collection.printings-scan", e);
        choices = [];
      } finally {
        setScanPending((n) => n - 1);
      }
    }
    if (choices.length === 0 || listRead()) {
      // The scanner says this one, over its own feed, while it is up; once it has closed the sheet says it.
      if (choices.length === 0 && !scanningRef.current) setNotice({ text: copy.printingsFailed, kind: "error" });
      return false;
    }
    setRemoved(null);
    const id = crypto.randomUUID();
    // As a search pick does, a scanned card clears the query: its results would cover the printing step it may open.
    setQuery("");
    setResults([]);
    setSearched(null);
    const base = { id, oracleId: guess.oracleId, name: guess.name, imageUri: guess.imageUri, choices, scan };
    captureEngagement("card_scan_added", { mode });
    const printing = picked?.printing ?? (mode === "fast" || choices.length === 1 ? matchedPrinting(choices, guess.printings ?? []) : null);
    writeLines((ls) => (printing ? choosePrinting(openLine(ls, base), id, printing).lines : openLine(ls, base)));
    return true;
  }


  /** Auto's optimistic add: the line now, its printing when the printings land, or the line off again. */
  function addPending(guess: ScanGuess, scan: ScanCapture): Promise<boolean> {
    setRemoved(null);
    const id = crypto.randomUUID();
    setQuery("");
    setResults([]);
    setSearched(null);
    writeLines((ls) => openLine(ls, { id, oracleId: guess.oracleId, name: guess.name, imageUri: guess.imageUri, choices: [], scan, pending: true }));
    return settlePending(id, guess.oracleId, guess.printings ?? []);
  }

  /** A pending line's printings read, then its printing taken. A kept list's pending line is read again from here. */
  function settlePending(id: string, oracleId: string, matched: readonly ScoredPrinting[], restored = false): Promise<boolean> {
    setScanPending((n) => n + 1);
    return (async () => {
      let choices: PrintingChoice[] = [];
      for (let read = false, tries = 0; !read; ) {
        try {
          choices = await loadPrintingChoices(oracleId);
          read = true;
        } catch (e) {
          captureClientError("collection.printings-scan-fast", e);
          // A scan just made is held up again; a kept one is long gone from the camera, so its line stays and is read
          // again. Tries made offline are not counted: the list cannot be saved then either.
          if (navigator.onLine) tries += 1;
          if (!restored || tries >= RESTORED_TRIES) break;
          await new Promise((r) => setTimeout(r, RESTORED_RETRY_MS));
          read = !openRef.current || !linesRef.current.some((l) => l.id === id);
        }
      }
      if (!openRef.current) return true;
      try {
        // The player took the line off meanwhile: nothing is left to fill or to take back.
        if (!linesRef.current.some((l) => l.id === id)) return true;
        if (choices.length === 0) {
          writeLines((ls) => removeLine(ls, id));
          // The scanner says this one over its feed while it is up; once it has closed the sheet says it.
          if (!scanningRef.current) setNotice({ text: copy.printingsFailed, kind: "error" });
          return false;
        }
        writeLines((ls) => choosePrinting(ls.map((l) => (l.id === id ? { ...l, choices, pending: undefined } : l)), id, matchedPrinting(choices, matched)!).lines);
        captureEngagement("card_scan_added", { mode: "fast" });
        return true;
      } finally {
        setScanPending((n) => n - 1);
      }
    })();
  }

  // The kept list back on this sheet, once no other sheet holds it.
  const restore = useEffectEvent(async (userId: string) => {
    const kept = readUnsavedCards(userId);
    // A save whose answer never came may have been written: then these cards are in the collection, and not coming back.
    const landed = kept?.attempt ? await askLanded(kept.attempt.id) : false;
    // This sheet closed or saved a list of its own meanwhile: the kept one waits for the next open.
    if (!openRef.current || listRead()) return;
    const same = kept?.attempt?.payload === payloadOf(kept?.lines ?? []);
    if (kept && !(landed && same)) {
      // Under anything this sheet already put on its list: the kept cards are the older ones.
      writeLines((ls) => [...ls, ...kept.lines]);
      if (kept.scanned) scannedRef.current = true;
      // The same list sent again carries the same id, so it cannot be added twice.
      attempt.current ??= kept.attempt;
      // Written and then changed, or nobody could say: it comes back as a failed save does, asking the player to check.
      if (landed !== false) setPhase("failed");
      for (const l of kept.lines) {
        if (l.pending) void settlePending(l.id, l.oracleId, l.scan?.guesses.find((g) => g.oracleId === l.oracleId)?.printings ?? [], true);
      }
    }
    setKeeping(true);
  });
  useEffect(() => {
    if (userId === null) return;
    return holdUnsavedCards(userId, () => void restore(userId));
  }, [userId]);

  /** L2: the scanned line becomes another of the cards its scan named, at the printing its scan matched for that card. */
  async function swapCard(lineId: string, oracleId: string, name: string) {
    if (swapping || scanPending > 0) return;
    setNotice(null);
    setSwapping(true);
    let choices: PrintingChoice[] = [];
    try {
      choices = await loadPrintingChoices(oracleId);
    } catch (e) {
      captureClientError("collection.printings-swap", e);
      choices = [];
    } finally {
      setSwapping(false);
    }
    // A save that began meanwhile has read the list: the swap would change a line it already sent.
    if (listRead()) return;
    if (choices.length === 0) return setNotice({ text: copy.printingsFailed, kind: "error" });
    const r = swapScannedCard(linesRef.current, lineId, oracleId, choices);
    // A swap onto a card another line already holds folds into that line, which the fix no longer describes.
    if (r.merged) setFixing(null);
    finish(r, lineId, name);
  }

  /** L2's way out, and V6's None of these: the scan is set aside and the sheet's own search by name takes over, on the
   * shelf while the phone's camera is up (R9). */
  function searchInstead(lineId: string | null) {
    if (lineId !== null) {
      writeLines((ls) => removeLine(ls, lineId));
      setFixing(null);
    }
    if (release && scanning && phone) openShelf("search");
    else closeScanner();
  }

  /** Clear (R11): every line off the list, and back to the camera. Nothing was saved, so there is nothing to undo there. */
  function clearList() {
    attempt.current = null;
    scannedRef.current = false;
    writeLines([]);
    setPickerFor(null);
    setFixing(null);
    setRemoved(null);
    setNotice(null);
    setPhase("editing");
    setDiscarding(false);
    setAnnounce(copy.clear.done);
    closeShelf();
  }


  /** Copies of each card on the list, for the scanner's Review and its "again". */
  const listed = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lines) m.set(l.oracleId, (m.get(l.oracleId) ?? 0) + l.quantity);
    return m;
  }, [lines]);

  function finish(r: ReturnType<typeof choosePrinting>, id: string, name: string) {
    writeLines(r.lines);
    setPickerFor(null);
    if (r.merged) {
      setPulse({ id: r.merged.id, n: (pulse?.n ?? 0) + 1 });
      const text = copy.combined(r.merged.name, r.merged.quantity);
      // The visible banner is itself a live region, so the sr-only one stays quiet.
      setNotice({ text, kind: "combined" });
      setAnnounce("");
    } else {
      setNotice(null);
      setAnnounce(copy.announceAdded(name));
    }
    void id;
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (results.length === 0) return;
      e.preventDefault();
      setActive((i) => Math.max(0, Math.min(results.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter") {
      e.preventDefault();
      // Typing past the rows on screen and pressing Enter must not add the previous query's top row.
      if (searched !== trimmed || searchDisabled) return;
      const row = results[active];
      if (row) void pick(row);
    } else {
      // The first Escape clears the query; the sheet's own handler never sees it.
      escapeDismisses(e, query !== "" && !waits, () => setQuery(""));
    }
  }

  const saveHeld = !canSave(lines) || saving || scanPending > 0 || swapping;
  function undoRemove() {
    if (removed === null) return;
    const { line, at } = removed;
    setRemoved(null);
    writeLines((ls) => [...ls.slice(0, at), line, ...ls.slice(at)]);
  }

  async function save() {
    if (saveHeld) return;
    phaseRef.current = "saving";
    setPhase("saving");
    // The scanner stays open beside the desktop's Save and under the shelf's; the save takes the sheet to its receipt, and
    // the scanner goes.
    setScanning(false);
    setShelf(false);
    setNotice(null);
    const payload = toPayload(lines);
    const tokenLines = tokenPayload(lines);
    const json = payloadOf(lines);
    if (attempt.current?.payload !== json) attempt.current = { id: crypto.randomUUID(), payload: json };
    // The id is kept before the save is sent: an app closed before the answer comes back knows what it sent.
    if (userId !== null && keeping) writeUnsavedCards(userId, { lines, scanned: scannedRef.current, attempt: attempt.current });
    try {
      // Cards and tokens ride one save and one History entry (P4: Save stays Waits). No tokens: the call is the old one.
      const id = attempt.current.id;
      const out = scannedRef.current
        ? await addToCollection(id, payload, tokenLines.length > 0 ? tokenLines : undefined, true)
        : tokenLines.length > 0
          ? await addToCollection(id, payload, tokenLines)
          : await addToCollection(id, payload);
      if ("applied" in out) {
        setRemoved(null);
        const s = summarize(lines);
        // Where each copy went, when the save said (collection edit on): absent, nothing is drawn.
        const placed = out.applied.placed;
        setSaved({
          copies: s.copies, cards: s.lines, tokens: s.tokens, entryId: out.applied.id,
          went: placed && s.lines > 0 ? { lines: lines.filter((l) => l.kind !== "token"), placed } : null,
        });
        setPhase("saved");
        setAnnounce(copy.announceSaved(s.copies, s.tokens));
        onSaved?.(s.copies);
        return;
      }
    } catch (e) {
      captureClientError("collection.add-save", e);
      // Falls through to the failed state: the list stays, and the same id is retried.
    }
    setPhase("failed");
  }

  function addMore() {
    attempt.current = null;
    scannedRef.current = false;
    setBaseline((b) => (b === undefined ? undefined : b + (saved?.copies ?? 0)));
    writeLines([]);
    setSaved(null);
    setPhase("editing");
    setNotice(null);
    queueMicrotask(() => searchRef.current?.focus());
  }

  const stats = useMemo(() => summarize(lines), [lines]);
  const showResults = trimmed !== "" && phase !== "saved";
  const failed = showResults && searched === trimmed && searchFailed;
  const noResults = showResults && searched === trimmed && results.length === 0 && !searchFailed;
  // The phone's scanner covers the sheet: what it covers takes no focus and no press. Its list comes back on the shelf.
  const covered = (scanning && phone) || undefined;
  const listCovered = (scannerUp && phone) || undefined;
  // Which question `discarding` asks: Clear's on the shelf, else the sheet's own on the way out.
  const clearing = discarding && onShelf;
  const total = useMemo(() => (release ? listTotal(lines) : 0), [release, lines]);
  const printings = useMemo(() => listedPrintings(lines), [lines]);

  const dialog = (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={SHEET_PANEL_CLASS}
      style={{ ...visible, ...drag.style }}
    >
      <div inert={discarding || undefined} className="flex min-h-0 flex-1 flex-col">
        {covered ? null : <SheetGrabber handlers={drag.handle} className="touch-none cursor-grab" barClassName="mb-0" />}
        <div inert={covered} className="flex items-center gap-[12px] px-[18px] pb-[12px] pt-[16px] md:px-[22px] md:pb-[14px] md:pt-[20px]">
          <h2 id={titleId} className="m-0 flex-1 font-display text-[19px] font-bold md:text-[21px]">
            {copy.title}
          </h2>
          <button
            type="button"
            aria-label={copy.closeAria}
            {...held(saving)}
            onClick={saving ? undefined : requestClose}
            className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[10px] bg-[color:var(--elevated)] text-[color:var(--fg-muted)] md:h-[34px] md:w-[34px] md:rounded-[8px]"
          >
            {"✕"}
          </button>
        </div>

        {/* One place in the tree at every width, so turning a phone across 768px redraws the scanner rather than
            starting it again: its session, its mode and its photos stay. On a phone it covers the sheet, whose own
            controls sit inert beneath it. */}
        {phase !== "saved" && scanning && (
          <div inert={onShelf || undefined} className="contents">
            <CardScanner
              layout={phone ? "phone" : "desk"}
              reader={reader}
              listed={listed}
              printings={printings}
              resting={onShelf}
              onAdd={addScanned}
              onClose={closeScanner}
              // Without the scanner release, Review closes the scanner onto the list, as ✕ does.
              onReview={release ? () => openShelf("close") : closeScanner}
              onNoneOfThese={() => searchInstead(null)}
            />
          </div>
        )}
        {/* The camera above the shelf: a press on it goes back (R7). The shelf's ✕ is the same way out for a keyboard. */}
        {onShelf && (
          <div aria-hidden data-testid="scan-shelf-back" onClick={requestClose} className="absolute inset-0 z-[45] bg-[color-mix(in_oklab,var(--bg)_55%,transparent)]" />
        )}
        {/* The list's one place in the tree, so what is typed or open in it stays as the shelf comes and goes. */}
        <div
          {...(onShelf ? { "data-sheet-panel": "", "data-testid": "scan-shelf", role: "group", "aria-label": copy.review } : {})}
          className={onShelf ? "anim-sheet-in-phone absolute inset-x-0 bottom-0 top-[84px] z-50 flex flex-col overflow-hidden rounded-t-[18px] border-0 border-t border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]" : "contents"}
          style={onShelf ? shelfDrag.style : undefined}
        >
        {onShelf && (
          <>
            <SheetGrabber handlers={shelfDrag.handle} className="touch-none cursor-grab" barClassName="mb-0" />
            <div {...shelfDrag.head} className="flex items-center gap-[12px] px-[18px] pb-[12px] pt-[16px]">
              <h2 className="m-0 flex-1 font-display text-[19px] font-bold">{copy.review}</h2>
              <button
                ref={shelfCloseRef}
                type="button"
                aria-label={copy.reviewClose}
                onClick={requestClose}
                className="flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[10px] bg-[color:var(--elevated)] text-[color:var(--fg-muted)]"
              >
                {"✕"}
              </button>
            </div>
          </>
        )}
        {phase !== "saved" && !(scanning && !phone) && (
          <div inert={listCovered} className={`flex items-center gap-[8px] px-[18px] md:px-[22px]`} style={{ opacity: choosing !== null && !waits ? 0.4 : undefined }}>
            <SearchField
              ref={searchRef}
              role="combobox"
              aria-expanded={showResults && results.length > 0}
              aria-controls={showResults && results.length > 0 ? listId : undefined}
              aria-activedescendant={showResults && results.length > 0 ? `${listId}-${active}` : undefined}
              aria-autocomplete="list"
              aria-label={copy.searchAria}
              placeholder={copy.searchPlaceholder}
              autoComplete="off"
              spellCheck={false}
              disabled={choosing !== null && !waits}
              readOnly={waits}
              {...held(waits)}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onClear={waits ? undefined : () => setQuery("")}
              onKeyDown={onSearchKey}
              enterKeyHint="go"
              containerClassName="h-[48px] min-w-0 flex-1 py-0 md:h-[46px]"
              className="text-[16px] [@media(pointer:fine)]:md:text-[14px]"
            />
            {scan && !onShelf && (
              <button
                type="button"
                disabled={choosing !== null && !waits}
                {...held(waits)}
                onClick={() => {
                  if (waits || choosing !== null) return;
                  captureEngagement("card_scan_started", {});
                  setScanning(true);
                }}
                className="inline-flex h-[48px] flex-none cursor-pointer items-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-sunken)] px-[14px] text-[15px] font-medium text-[color:var(--fg)] md:h-[46px] md:text-[14px]"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                {scanCopy.press}
              </button>
            )}
          </div>
        )}

        {/* Under the desktop's webcam panel the body starts 10px down (W2/W3's inline padding-top), else 12px. */}
        <div ref={bodyRef} inert={listCovered} className={`min-h-0 flex-1 overflow-y-auto px-[18px] pb-[12px] md:px-[22px] ${scanning && !phone ? "pt-[10px]" : "pt-[12px]"}`}>
          {notice && (
            <p
              role={notice.kind === "error" ? "alert" : "status"}
              className="mx-0 mb-[10px] mt-0 flex items-center gap-[10px] rounded-[8px] border border-solid border-[color:var(--border)] bg-[color:var(--surface-rail)] px-[12px] py-[10px] text-[13px] text-[color:var(--fg-body)]"
            >
              {notice.kind === "combined" && <span aria-hidden style={{ color: "var(--success)" }}>{"✓"}</span>}
              {notice.text}
            </p>
          )}
          {phase === "failed" && (
            <p role="alert" className="mx-0 mb-[10px] mt-0 rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] px-[12px] py-[10px] text-[13px] text-[color:var(--fg-body)]">
              {copy.failed}
            </p>
          )}

          {phase === "saved" && saved ? (
            <AddedReceipt
              title={copy.savedTitle(saved.copies, saved.tokens)}
              body={saved.cards > 0 ? copy.savedBody(saved.cards) : copy.savedBodyTokens(saved.tokens)}
              counts={baseline !== undefined && saved.copies > 0 ? copy.countsAfter(baseline, baseline + saved.copies) : null}
              went={saved.went}
              historyHref={`/collection/history?entry=${saved.entryId}`}
              historyLabel={copy.seeInHistory}
              onNavigate={leaveFor(`/collection/history?entry=${saved.entryId}`)}
            >
              {/* Decks for your new cards, on this save's cards (handoff C7). Tokens alone have no deck to find. */}
              {newCards && saved.cards > 0 ? (
                <Link
                  href={newCardsHref("last")}
                  onNavigate={leaveFor(newCardsHref("last"))}
                  className="mt-[8px] flex min-h-[44px] w-full items-center justify-center gap-[8px] rounded-[8px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)] px-[16px] text-[14px] font-semibold text-[color:var(--fg)] md:min-h-[38px] md:w-auto"
                >
                  <FitsGlyph />
                  {newCardsCopy.receipt}
                  <PendingReporter href={newCardsHref("last")} />
                </Link>
              ) : null}
              <div className={`${newCards && saved.cards > 0 ? "" : "mt-[8px] "}flex w-full flex-col gap-[8px] md:flex-row`}>
                <button type="button" onClick={addMore} className="min-h-[44px] cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] px-[16px] text-[14px] md:min-h-[38px]">
                  {copy.addMore}
                </button>
                <button type="button" onClick={() => onClose()} className={`min-h-[44px] cursor-pointer rounded-[8px] px-[18px] text-[14px] font-semibold md:min-h-[38px] ${PRIMARY}`}>
                  {copy.done}
                </button>
              </div>
            </AddedReceipt>
          ) : showResults ? (
            failed ? (
              <div role="alert" className="flex flex-col items-center gap-[10px] py-[26px] text-center">
                <span className="max-w-[300px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{copy.searchFailed}</span>
                <button type="button" onClick={() => { setSearched(null); setSearchFailed(false); setRetry((n) => n + 1); }} className="min-h-[44px] cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] px-[16px] text-[14px] md:min-h-[38px]">
                  {copy.retry}
                </button>
              </div>
            ) : noResults ? (
              <div role="status" className="flex flex-col items-center gap-[8px] px-[0] py-[26px] text-center">
                <span aria-hidden className="flex h-[34px] w-[34px] items-center justify-center rounded-full border-[1.5px] border-dashed border-[color:var(--border-dashed)] text-[color:var(--fg-faint)]">?</span>
                <span className="font-display text-[17px] font-semibold">{copy.noResultsTitle(trimmed)}</span>
                <span className="max-w-[300px] text-[13.5px] leading-[1.55] text-[color:var(--fg-body)]">{copy.noResultsBody}</span>
              </div>
            ) : (
              <ArrivalOrder>
              <ul id={listId} role="listbox" aria-label={copy.resultsAria} className="m-0 flex list-none flex-col gap-[6px] p-0">
                {results.map((r, i) => (
                  <ResultRow
                    key={r.kind === "card" ? r.card.oracleId : `token-${r.token.tokenOracleId}`}
                    id={`${listId}-${i}`}
                    row={r}
                    query={trimmed}
                    active={i === active}
                    onHover={() => setActive(i)}
                    onPick={() => void pick(r)}
                  />
                ))}
              </ul>
              </ArrivalOrder>
            )
          ) : lines.length === 0 && removed === null ? (
            <div className="flex flex-col gap-[10px] py-[8px]">
              <p className="m-0 text-[14px] leading-[1.6] text-[color:var(--fg-body)]">{copy.emptyBody}</p>
              <p className="m-0 text-[13px] leading-[1.6] text-[color:var(--fg-muted)]">{copy.emptyNote}</p>
              {/* Phone only, and only at zero cards: "Have a file? Upload it instead" (Hugh, 2026-10-09). With cards in,
                  Update collection lives in the Cards toolbar's File menu alone (collection update home R1, M1), so this sheet
                  is only about adding cards. Cards draws no File menu at zero cards, so the upload's lead stays here then. */}
              {(totalCardsNow ?? 0) === 0 && !onShelf ? (
                <Link
                  href="/collection/replace"
                  data-testid="collection-upload-phone"
                  className="mt-[4px] flex min-h-[52px] items-center gap-[12px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] px-[14px] text-[14px] md:hidden"
                >
                  <span className="flex text-[color:var(--accent-text)]"><ReplaceIcon size={16} className="block" /></span>
                  <span className="flex-1">{copy.uploadLead} <span className="text-[color:var(--accent-text)]">{copy.uploadInstead}</span></span>
                  <span aria-hidden className="text-[color:var(--fg-faint)]">{"›"}</span>
                  <PendingReporter href="/collection/replace" />
                </Link>
              ) : null}
              {/* S18: the same shape, under the upload on the phone and the only row on desktop, where the upload is in
                  the head. Closes the sheet as it opens the pick, on a navigation in this tab only (`onNavigate`: a
                  modified click opens a new tab and leaves this one as it was); the sheet's history entry stays under
                  the new route. */}
              {preconPick && !onShelf ? (
                <Link
                  href={PICK_FROM_COLLECTION_HREF}
                  onNavigate={leaveFor(PICK_FROM_COLLECTION_HREF)}
                  className="mt-[4px] flex min-h-[52px] items-center gap-[12px] rounded-[10px] border border-solid border-[color:var(--border)] bg-[color:var(--bg)] px-[14px] text-[14px]"
                >
                  <span className="flex text-[color:var(--accent-text)]"><BoxIcon /></span>
                  <span className="flex-1">{copy.preconLead} <span className="text-[color:var(--accent-text)]">{copy.preconPress}</span></span>
                  <span aria-hidden className="text-[color:var(--fg-faint)]">{"›"}</span>
                </Link>
              ) : null}
            </div>
          ) : (
            <>
              <div className="flex items-baseline gap-[10px] pb-[6px] pt-[6px]">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[color:var(--fg-faint)]">{copy.listHeading(lines.length)}</span>
                <span className="ml-auto hidden text-[10px] text-[color:var(--fg-locked)] md:inline">{copy.newestFirst}</span>
              </div>
              <ul className="m-0 flex list-none flex-col gap-[8px] p-0">
                <ArrivalOrder>
                {lines.flatMap((l, i) => [
                  removed?.at === i ? <RemovedLine key={`removed-${removed.line.id}`} line={removed.line} onUndo={undoRemove} /> : null,
                  <AddLine
                    key={l.id}
                    line={l}
                    worth
                    picking={pickerFor === l.id}
                    collapsed={(choosing !== null && choosing.id !== l.id) || (fixing !== null && fixing !== l.id)}
                    fix={l.scan && choosing === null ? {
                      open: fixing === l.id,
                      onToggle: () => {
                        // The fix and a reopened (optional) printing picker are one question at a time: the fix wins.
                        if (fixing !== l.id) setPickerFor(null);
                        setFixing(fixing === l.id ? null : l.id);
                      },
                      onSwap: (g) => void swapCard(l.id, g.oracleId, g.name),
                      onSearch: () => searchInstead(l.id),
                    } : undefined}
                    pulse={pulse?.id === l.id ? pulse.n : null}
                    phone={phone}
                    lines={lines}
                    disabled={saving || swapping}
                    onOpenPicker={() => setPickerFor(pickerFor === l.id ? null : l.id)}
                    onChoose={(p) => finish(choosePrinting(linesRef.current, l.id, p), l.id, l.name)}
                    finishCounts
                    onFinish={(f, count) => {
                      const r = setFinish(linesRef.current, l.id, f, undefined, count);
                      // A pick that remounts the chip (a line dropping to one copy, a fold into its twin) would leave
                      // focus on the page: it goes to the Foil chip of the line the copies ended on.
                      // Focus follows the copies: onto the line they joined, or the new line a split made right under this one.
                      const movedId = count !== undefined && count < l.quantity ? r.lines.find((x) => x.id.startsWith(`${l.id}~${f}`) && !linesRef.current.some((o) => o.id === x.id))?.id : undefined;
                      // Only a pick that changed the list arms the request (a full twin changes nothing), and only a
                      // special finish has a chip to land on (switching back to nonfoil leaves focus where it was).
                      if (f !== "nonfoil" && r.lines !== linesRef.current) chipFocus.current = { id: r.merged?.id ?? movedId ?? l.id, finish: f };
                      writeLines(r.lines);
                      if (r.merged) finish(r, l.id, l.name);
                    }}
                    onQuantity={(q) => writeLines((ls) => setQuantity(ls, l.id, q))}
                    onRemove={() => {
                      setRemoved({ line: l, at: linesRef.current.findIndex((x) => x.id === l.id) });
                      writeLines((ls) => removeLine(ls, l.id));
                      if (pickerFor === l.id) setPickerFor(null);
                      if (fixing === l.id) setFixing(null);
                    }}
                  />,
                ])}
                {removed !== null && removed.at >= lines.length ? <RemovedLine key={`removed-${removed.line.id}`} line={removed.line} onUndo={undoRemove} /> : null}
                </ArrivalOrder>
              </ul>
            </>
          )}
          {loadingCard !== null && <p className="m-0 pt-[8px] text-[12.5px] text-[color:var(--fg-muted)]">{copy.choosePrinting}{"…"}</p>}
        </div>

        {phase !== "saved" && (
          <div inert={listCovered} className="flex items-center gap-[12px] border-0 border-t border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] px-[18px] pb-[16px] pt-[12px] md:px-[22px] md:pb-[18px] md:pt-[14px]">
            <span className="flex flex-1 flex-col gap-[2px] text-[12px] text-[color:var(--fg-muted)]">
              {!choosing && total > 0 && <b className="font-mono text-[16px] font-semibold text-[color:var(--fg)]">{formatCents(total)}</b>}
              {choosing ? copy.needsPrinting(choosing.name) : lines.length > 0 ? copy.summary(stats.lines + stats.tokenLines, stats.copies, stats.tokens) : copy.nothingYet}
            </span>
            {onShelf && lines.length > 0 && (
              <button
                type="button"
                // A card still on its way to the list would land after it was cleared.
                aria-disabled={waits || undefined}
                onClick={() => {
                  if (!waits) setDiscarding(true);
                }}
                className={`h-[46px] flex-none cursor-pointer rounded-[10px] border border-solid border-[color:var(--border-strong)] px-[14px] text-[15px] ${waits ? "cursor-default opacity-50" : ""}`}
              >
                {copy.clear.press}
              </button>
            )}
            <button
              type="button"
              // A scanned card whose printings are still loading is not on the list yet: Save waits for it. Held is
              // `aria-disabled` (the review table's `.sv.off`), never `disabled`, so Save keeps its place in the tab
              // order; a press while held does nothing.
              aria-disabled={saveHeld || undefined}
              {...waiting(saving)}
              onClick={() => {
                if (!saveHeld) void save();
              }}
              // Held by something else (a scan still loading, nothing to save): dimmed. Waiting on its own write: full ink and the edge.
              className={`${BUSY_HOST} h-[46px] cursor-pointer rounded-[10px] px-[22px] text-[15px] font-semibold md:h-[40px] md:rounded-[8px] md:text-[14px] ${saveHeld && !saving ? "cursor-default opacity-50" : ""} ${PRIMARY}`}
            >
              {phase === "failed" ? copy.retry : copy.save(stats.copies, stats.tokens)}
            </button>
          </div>
        )}
        </div>
      </div>

      {discarding && (
        <div className="absolute inset-0 z-[60] flex items-end justify-center bg-[color-mix(in_oklab,var(--bg)_72%,transparent)] md:items-center">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${titleId}-discard`}
            aria-describedby={`${titleId}-discard-body`}
            className={`anim-sheet-in-phone flex w-full ${FLOOR_PHONE} flex-col rounded-t-[16px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface-rail)] p-[20px] md:w-[360px] md:rounded-[12px]`}
            style={discardDrag.style}
          >
            <SheetGrabber handlers={discardDrag.handle} className={`${GRAB_AREA} -mt-[20px]`} barClassName="mb-[10px]" />
            <p id={`${titleId}-discard`} className="m-0 font-display text-[17px] font-semibold">{clearing ? copy.clear.title(lines.reduce((sum, l) => sum + l.quantity, 0)) : copy.discardTitle(lines.length - stats.tokenLines, stats.tokens)}</p>
            <p id={`${titleId}-discard-body`} className="mb-0 mt-[8px] text-[13.5px] text-[color:var(--fg-body)]">{clearing ? copy.clear.body : copy.discardBody}</p>
            <div className="mt-auto flex gap-[10px] pt-[16px]">
              <button
                type="button"
                onClick={() => {
                  if (clearing) return clearList();
                  if (userId !== null && keeping) clearUnsavedCards(userId);
                  onClose();
                }}
                className="min-h-[44px] flex-1 cursor-pointer rounded-[8px] border border-solid border-[color:var(--border-strong)] text-[14px]"
              >
                {clearing ? copy.clear.press : copy.discard}
              </button>
              <button ref={keepRef} type="button" onClick={() => setDiscarding(false)} className={`min-h-[44px] flex-1 cursor-pointer rounded-[8px] text-[14px] font-semibold ${PRIMARY}`}>
                {copy.keep}
              </button>
            </div>
          </div>
        </div>
      )}

      <p role="status" aria-live="polite" className="sr-only">{announce}</p>
    </div>
  );

  return host ? createPortal(dialog, host) : null;
}

/** 3.10: a line just taken off, held in its place: its thumb and name struck through, and Undo. */
function RemovedLine({ line, onUndo }: { line: AddLineState; onUndo: () => void }) {
  const uri = line.printing?.imageUri ?? line.imageUri;
  // The bin press unmounts the button that had focus: the Undo row takes it, so a keyboard reader keeps their place.
  const undoRef = useRef<HTMLButtonElement>(null);
  useEffect(() => undoRef.current?.focus(), []);
  return (
    <li className="flex min-h-[52px] items-center gap-[12px] rounded-[10px] border border-dashed border-[color:var(--border-strong)] px-[12px] py-[6px] md:min-h-[44px]">
      <span aria-hidden className="relative h-[30px] w-[22px] shrink-0 overflow-hidden rounded-[3px] opacity-40 grayscale">
        {uri ? <ArtLayer src={uri} /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate text-[13.5px] text-[color:var(--fg-faint)] line-through">{line.name}</span>
      <button
        ref={undoRef}
        type="button"
        onClick={onUndo}
        className="flex h-[44px] cursor-pointer items-center rounded-[7px] px-[12px] text-[13px] font-semibold text-[color:var(--accent-text)] md:h-[30px] md:px-[10px]"
      >
        {collectionEditCopy.copies.undo}
      </button>
    </li>
  );
}

function ResultRow({
  id, row, query, active, onHover, onPick,
}: {
  id: string;
  row: SearchRow;
  query: string;
  active: boolean;
  onHover: () => void;
  onPick: () => void;
}) {
  const result = row.kind === "card" ? row.card : row.token;
  const flavorName = row.kind === "card" ? row.card.flavorName : null;
  const name = flavorName ? `${flavorName} (${result.name})` : result.name;
  const [hit] = matchRanges(name, query);
  const meta = [result.typeLine, result.owned > 0 ? collectionEditCopy.add.choose.tileOwned(result.owned) : ""].filter(Boolean).join(" · ");
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      onMouseMove={onHover}
      onClick={onPick}
      className="flex min-h-[56px] cursor-pointer items-center gap-[12px] rounded-[9px] border border-solid bg-[color:var(--surface-inset)] px-[12px] py-[6px]"
      style={{ borderColor: active ? "var(--accent)" : "var(--border)" }}
    >
      <span
        aria-hidden
        className="relative h-[45px] w-[32px] shrink-0 overflow-hidden rounded-[4px]"
        style={{ background: identityGradient([]) }}
      >
        {result.imageUri ? <ArtLayer src={result.imageUri} /> : null}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span className="truncate text-[14px] font-semibold">
          {hit ? (
            <>
              {name.slice(0, hit[0])}
              <span style={{ color: "var(--accent-text)" }}>{name.slice(hit[0], hit[1])}</span>
              {name.slice(hit[1])}
            </>
          ) : (
            name
          )}
        </span>
        <span className="truncate text-[10.5px] text-[color:var(--fg-faint)]">{meta}</span>
      </span>
      {row.kind === "token" && <TokenTag />}
      {active && <span aria-hidden className="text-[11px] text-[color:var(--fg-muted)]">{collectionEditCopy.add.resultAdd}</span>}
    </li>
  );
}

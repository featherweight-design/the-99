"use client";

import { captureClientError } from "../../lib/sentry/capture-client";
import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { readDeckExport, type DeckExportRead } from "../../app/decks/export-actions";
import { deckHeaderCopy } from "../../lib/copy/decks-builder";
import { deckImportCopy } from "../../lib/copy/deck-import";
import { dialogIsUp } from "../../lib/card-search/shortcut";
import { refreshCopy } from "../../lib/copy/refresh";
import { RenameForm } from "./rename-form";
import { MoveMode } from "./deck-move-mode";
import { ShareMode } from "./deck-share-mode";
import { mintPublicToken } from "../../lib/decks/public-link-token";
import { setDeckPublicLinkAction } from "../../app/decks/public-link-actions";
import { publicDeckCopy } from "../../lib/copy/public-deck";
import { DeleteMode } from "./deck-delete-mode";
import { ANCHORED_PANEL_CLASS, useAnchoredPanel } from "../ui/anchored-panel";
import { DELETE_CONFIRM_WIDTH } from "../ui/delete-confirm";
import { setDeckHiddenFromFriendsAction } from "../../app/decks/hide-actions";
import { socialCopy } from "../../lib/copy/social";
import { setDecksOffWishlistAction } from "../../app/settings/wishlist-actions";
import { wishlistCopy } from "../../lib/copy/wishlist";
import type { StatusPill } from "../../lib/decks/status";
import { SETTINGS_TARGET_HASH, hiddenWhy, settingsHideDeck, type FriendDeckPrefs } from "../../lib/social/deck-visibility-rule";
import { SocialToast, type SocialToastState } from "../social/social-toast";
import { PendingReporter } from "../shell/pending-reporter";
import { COVERED_WITH_MAIN } from "../shell/covered-layer";
import { CardDetailProvider } from "../cards/card-detail-provider";
import { leaveDialogsForNavigation } from "../../lib/a11y/dialog";
import { useIsDesktop } from "../ui/use-is-desktop";
import { DeckMenuSheet, SHEET_ROW } from "./deck-menu-sheet";

/** The menu's own width; the delete pane takes `DELETE_CONFIRM_WIDTH`. */
const MENU_WIDTH = 186;
/** The Share a link step: the link field and Copy need a line of their own (public deck link R1). */
const SHARE_WIDTH = 300;
/** The dialog's code, fetched beside the read; one named export, the shape `check:shared` follows through a dynamic import. */
const loadExportDialog = () => import("./export-dialog").then((m) => m.ExportDialog);
/**
 * The newest Export press across every tile. Each tile's busy flag is its own, so a second tile's menu can
 * press Export while the first tile's read is still out; only the newest press may open a dialog, or two
 * reads landing would stack two modals and the first to close would hand focus to a tile behind the other.
 */
let latestExport = 0;
import { folderCopy } from "../../lib/copy/folders";
import { decksStatsCopy } from "../../lib/copy/decks-stats";
import { MENU_ITEM } from "../ui/menu-item";
import { guidedBuildCopy } from "../../lib/copy/guided-build";
import { useGuidedBuildOverview } from "./guided/guided-gate";
import { captureEngagement } from "../../lib/analytics/posthog";

/** One menu row (`MENU_ITEM`, shared with a card's ⋮ menu). */
const ITEM = MENU_ITEM;

interface DeckCardOverflowProps {
  deckId: string;
  deckName: string;
  /** The commander (and partner) the phone sheet's head names under the deck (decks addendum `addendum-phone-menu-sheet`, C3). */
  commanderName?: string | null;
  /** Cards in the deck. At zero there is nothing to diff, so the update entry
   *  is absent rather than disabled — #277 state 3. */
  built: number;
  /**
   * Where the menu is drawn. On a `tile` it sits on the art's top-right corner over the tile's
   * link and carries every row. In the deck page's `header` it is flowed beside Export, at the
   * header's own button size, and drops Update and Rename, since the header draws its own Update
   * button and rename pencil beside it. It carries Move (the deck page reads the shelves and
   * `useDeckShelfMove` holds the move and the create dialog) and Delete, and no Stats: the header
   * passes no `onAmong`, Stats being a list view.
   */
  placement: "tile" | "header";
  /** The Move row and its mode, with the list view that owns them. Absent, the row is too. */
  move?: DeckMove;
  /** Stats with this deck chosen: absent when the list has no Stats, and the row with it. */
  onAmong?: () => void;
  /** Hidden from friends (`SOCIAL_FRIENDS_ENABLED` for the reader): absent while the switch is off, and the row with it. */
  friends?: DeckFriendsHide;
  /**
   * Keep off my wishlist (cart on your wishlist, M1): the deck's `off_wishlist`, present only while the reader's
   * Settings › Wishlist switch is on, and the row with it. The same column as Settings' deck picker tick.
   */
  wishlist?: { kept: boolean };
  /** Share a link (public deck link R1): the deck's public token, or null with no link. Absent, the row is too. */
  share?: { token: string | null };
}

/** What the Hidden from friends row needs: the deck's own flag, its status and the owner's two Settings rules, and what the why-it-is-hidden block says. */
export interface DeckFriendsHide {
  hidden: boolean;
  statusPill: StatusPill;
  prefs: FriendDeckPrefs;
  /** Cards in the deck and its body size (99, or 98 with a partner): the block's `{n} of {size}`. */
  built: number;
  size: number;
  /** `firstCommitReady`: the deck can take `Commit as v1` now. */
  canCommit: boolean;
}

/** ITEM for the Settings way out, which carries a sub-line: its height follows its two lines, padded 8px (draft hidden row). */
const LOCKED_ITEM =
  "flex min-h-[38px] pointer-coarse:min-h-[44px] pointer-coarse:text-[14px] w-full items-center gap-[10px] border-x-0 border-b-0 border-t border-solid border-t-[color:var(--elevated)] px-[13px] py-[8px] text-left font-sans text-[13px] transition-colors hover:bg-[color:var(--elevated)]";

/** The row's box: 16px at desktop, 18px on a coarse pointer, at the row's right end (friend decks README 4). */
const HIDE_BOX =
  "ml-auto flex h-[16px] w-[16px] flex-none items-center justify-center rounded-[4px] border-[1.5px] border-solid text-[11px] font-bold leading-none text-[color:var(--bg)] pointer-coarse:h-[18px] pointer-coarse:w-[18px] pointer-coarse:text-[12px]";

/** The sheet's box: 20px at radius 5 (decks addendum `addendum-phone-menu-sheet`, C4). */
const SHEET_BOX =
  "ml-auto flex h-[20px] w-[20px] flex-none items-center justify-center rounded-[5px] border-[1.5px] border-solid text-[13px] font-bold leading-none text-[color:var(--bg)]";

/** What the Move row needs from the Decks list, which owns the shelves and the create dialog. */
export interface DeckMove {
  /** Every shelf this deck can be filed on, in the line's own order. */
  folders: readonly { id: string; name: string }[];
  /** The folder it is on now, or null for unfiled. */
  folderId: string | null;
  /**
   * THE LABEL IS THE RECEIPT (handoff decision 17). On All decks a move changes
   * nothing else on screen, so the row returning to the menu reading its new
   * shelf is the whole confirmation — no toast, and no new pattern.
   */
  folderName: string | null;
  /** Opens the route's create dialog — `New folder…` is the move list's last row. */
  onCreateFolder: () => void;
  /**
   * The view's one optimistic move for this deck. The grid, every count and the
   * announcement are the view's, so this panel only says where the deck went;
   * the deck's new shelf comes back down as `folderId` and `folderName` on the
   * press, and a refusal takes it back the same way.
   */
  onMove: (to: { id: string | null; name: string | null }) => void;
  /**
   * Whether this card stays on screen after a move — true on All decks, false on
   * a named shelf, where the deck leaves the grid and the view takes focus.
   */
  keepsFocus: boolean;
  /**
   * A create started from THIS card's move mode, once the route's dialog has
   * made the folder and filed the deck into it. That path never reaches the
   * handlers below — the move is performed by the dialog, not by the destination
   * list — so the panel is told directly, and closes exactly as it would have.
   * A `seq`, so a second create on the same card is a new instruction. Null for
   * every other card.
   */
  closeAfterCreate: { seq: number } | null;
}

/**
 * A deck the owner's Settings rules hide (draft hidden row, #2988; the shipped row drew a ticked, locked checkbox it would not let
 * the player change). Not a control: a block that says why, then one row per way out the player really has, each a normal menu row.
 * `Commit as v1` only where the deck can commit now; the Settings row lands on the exact box (`/settings#settings-decks-…`).
 * Nothing flips from here: Settings stays the one place for account rules.
 */
function HiddenByRule({ deckId, friends, sheet = false }: { deckId: string; friends: DeckFriendsHide; sheet?: boolean }) {
  const w = socialCopy.hideDeck;
  const r = hiddenWhy({ statusPill: friends.statusPill, prefs: friends.prefs, built: friends.built, size: friends.size, canCommit: friends.canCommit });
  const line =
    r.why === "draftShort" ? w.why.draftShort(friends.built, friends.size)
    : r.why === "building" ? w.why.building(friends.built, friends.size)
    : w.why[r.why];
  const settingsHref = `/settings#${SETTINGS_TARGET_HASH[r.settings]}`;
  const settingsLabel = w.settings[r.label];
  const commitHref = `/decks/${deckId}/changes?commit=1`;
  // In the phone sheet (decks addendum `addendum-phone-menu-sheet`, C4): the same three pieces at the sheet's sizes,
  // `--border` hairlines, and each a `data-sheet-row` the cap snaps against. Its links leave a dialog, so they release it first.
  const sheetRow = sheet ? { "data-sheet-row": "", onClickCapture: () => leaveDialogsForNavigation() } : {};
  if (sheet) {
    return (
      <>
        <div
          data-hide-from-friends="why"
          data-sheet-row=""
          className="flex w-full flex-col border-x-0 border-b-0 border-t border-solid border-t-[color:var(--border)] px-[6px] pt-[12px] pb-[13px] text-left font-sans first:border-t-0"
        >
          <span className="text-[15px] leading-[20px] text-[color:var(--fg)]">{w.row}</span>
          <span className="mt-[3px] text-[13px] leading-[1.45] text-[color:var(--fg-muted)]">{line}</span>
        </div>
        {r.commit ? (
          <Link href={commitHref} data-hide-from-friends="commit" className={`${SHEET_ROW} font-medium text-[color:var(--accent-text)] no-underline`} {...sheetRow}>
            <PendingReporter href={commitHref} />
            {w.commit} <span aria-hidden className="ml-[4px]">›</span>
          </Link>
        ) : null}
        <Link
          href={settingsHref}
          data-hide-from-friends="settings"
          aria-label={w.settingsAria(settingsLabel)}
          className={`${SHEET_ROW} min-h-[58px] py-[9px] text-[color:var(--fg)] no-underline`}
          {...sheetRow}
        >
          <PendingReporter href={settingsHref} />
          <span className="flex min-w-0 flex-col gap-[3px]">
            <span className="truncate">{settingsLabel}</span>
            <small className="font-mono text-[11px] leading-[14px] text-[color:var(--fg-muted)]">
              {w.inSettings} <span aria-hidden>›</span>
            </small>
          </span>
        </Link>
      </>
    );
  }
  return (
    <>
      <div
        data-hide-from-friends="why"
        className="flex w-full flex-col gap-[2px] border-x-0 border-b-0 border-t border-solid border-t-[color:var(--elevated)] px-[13px] pb-[11px] pt-[10px] text-left font-sans first:border-t-0"
      >
        <span className="text-[13px] pointer-coarse:text-[14px] text-[color:var(--fg)]">{w.row}</span>
        <span className="text-[12px] pointer-coarse:text-[12.5px] leading-[1.45] text-[color:var(--fg-muted)]">{line}</span>
      </div>
      {r.commit ? (
        <Link
          href={commitHref}
          data-hide-from-friends="commit"
          className={`${ITEM} cursor-pointer bg-transparent text-[color:var(--accent-text)] font-medium no-underline`}
        >
          <PendingReporter href={commitHref} />
          {w.commit} <span aria-hidden className="ml-[4px]">›</span>
        </Link>
      ) : null}
      <Link
        href={settingsHref}
        data-hide-from-friends="settings"
        aria-label={w.settingsAria(settingsLabel)}
        className={`${LOCKED_ITEM} text-[color:var(--fg)] no-underline`}
      >
        <PendingReporter href={settingsHref} />
        <span className="flex min-w-0 flex-col gap-[2px]">
          <span>{settingsLabel}</span>
          <small className="font-mono text-[10.5px] text-[color:var(--fg-muted)]">
            {w.inSettings} <span aria-hidden>›</span>
          </small>
        </span>
      </Link>
    </>
  );
}

/**
 * "⋯" overflow menu for a deck card.
 * Opens a popover with "Rename" and "Delete" actions.
 * Rendered as a `relative z-10` sibling to the absolute-inset Link overlay
 * so clicks here do NOT navigate.
 */
export function DeckCardOverflow({
  deckId,
  deckName,
  commanderName,
  built,
  placement,
  move,
  onAmong,
  friends,
  wishlist,
  share,
}: DeckCardOverflowProps) {
  const header = placement === "header";
  // Guided v2 M1: a guided-built deck's header menu opens its Ready overview again. Tiles never sit under the provider.
  const guidedOverview = useGuidedBuildOverview();
  const closeAfterCreate = move?.closeAfterCreate ?? null;
  const keepsFocus = move?.keepsFocus ?? true;
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"menu" | "rename" | "move" | "delete" | "share">("menu");
  // Share a link: Instant (press registry, "Deck menu Share a link"). The newest press's token is held until every queued
  // write has answered AND the deck reads it, so a quick select-deselect-select never shows an earlier write's redraw in
  // between (the Hidden from friends row's pattern, kept across a queue). The marks on the tile, the header and the /decks
  // key follow that redraw, as Hidden from friends' mark does. Writes run one after another, in the order pressed.
  const [anticipatedShare, setAnticipatedShare] = useState<{ to: string | null } | null>(null);
  const [sharePending, setSharePending] = useState(0);
  const [shareFailed, setShareFailed] = useState<"on" | "off" | null>(null);
  const shareQueue = useRef<Promise<unknown>>(Promise.resolve());
  const shareFrom = share?.token ?? null;
  if (anticipatedShare && sharePending === 0 && shareFrom === anticipatedShare.to) setAnticipatedShare(null);
  const tokenNow = anticipatedShare ? anticipatedShare.to : shareFrom;
  function handleShare(on: boolean) {
    const to = on ? mintPublicToken() : null;
    setShareFailed(null);
    setAnticipatedShare({ to });
    setSharePending((n) => n + 1);
    shareQueue.current = shareQueue.current.then(async () => {
      let failed = false;
      try {
        const r = await setDeckPublicLinkAction(deckId, to);
        failed = !r.ok;
        if (r.ok && on) captureEngagement("feature_used", { feature: "public_link" });
      } catch (e) {
        captureClientError("deck.public-link", e);
        failed = true;
      }
      setSharePending((n) => n - 1);
      if (failed) {
        // Only this press's own anticipation rolls back (W1 line under the row); a later press still queued keeps its own.
        setAnticipatedShare((a) => (a && a.to === to ? null : a));
        setShareFailed(on ? "on" : "off");
      }
    });
  }
  // Raised by the delete pane while its action is in flight. The pane's own
  // guards die with the pane, and the ⋯ trigger sits OUTSIDE the panel and stays
  // reachable by Shift+Tab and by pointer: without this, toggling the panel
  // unmounts the pane mid-request, resets its guard, and a reopened menu can
  // submit the same delete again. `ShelfMenu` holds the same fact for the same
  // reason.
  const [busy, setBusy] = useState(false);
  /**
   * Export (tile only: the deck header draws its own Export button). The deck page's own dialog, fed by a read
   * made on the press (`readDeckExport`), never by /decks' cached payload. While the read is in flight the row
   * is busy and the menu stays open; the dialog's code is fetched beside the read, so neither waits on the other.
   */
  const [exporting, setExporting] = useState<{ read: Omit<Extract<DeckExportRead, { ok: true }>, "ok">; Dialog: typeof import("./export-dialog").ExportDialog } | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  /**
   * Viewport coordinates for the panel, fixed rather than `absolute`, clamped, flipped near the
   * fold and kept clear of the phone's tab bar: `useAnchoredPanel`, which was lifted out of this
   * file so the game log's delete confirm floats the same way. The delete pane is wider than the
   * menu (Hugh, 2026-09-27), so the width follows the mode and the panel is re-placed with it.
   */
  // C1: below 768px the menu is a bottom sheet, as the account menu switches its popover for its sheet.
  const isDesktop = useIsDesktop();
  const { at, place, triggerRef: buttonRef, panelRef } = useAnchoredPanel({
    open: open && isDesktop,
    width: mode === "delete" ? DELETE_CONFIRM_WIDTH : mode === "share" ? SHARE_WIDTH : MENU_WIDTH,
    remeasure: mode,
  });
  // A window resized across 768px while the menu is open would swap the sheet for a dropdown that was never
  // placed (or the reverse, mid-step), so the menu closes on the crossing instead. Not while an action is in
  // flight: nothing closes then (C8), and the step's own result is still to land.
  const [drawnDesktop, setDrawnDesktop] = useState(isDesktop);
  if (drawnDesktop !== isDesktop) {
    setDrawnDesktop(isDesktop);
    if (open && !busy) {
      setOpen(false);
      setMode("menu");
    }
  }
  // Every deck card renders one of these, so the id has to be per-instance.
  const panelId = useId();
  const headId = useId();

  function handleToggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    if (!open && isDesktop) place();
    setOpen((o) => !o);
    setMode("menu");
  }

  function handleMove(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    // While Export reads, the menu's other rows wait: a pane opened now would be closed under the reader when
    // the export lands, and a delete confirmed now would lose the guard \`busy\` holds for it.
    if (busy) return;
    setMode("move");
  }

  function handleRename(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setMode("rename");
  }

  function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setMode("delete");
  }

  // A ref, not state: the delete pane's cancel unmounts holding focus, and this
  // is a one-shot instruction to the DOM after a commit. Holding it in state
  // would mean setting state inside the effect that consumes it — the cascading
  // render this repo's lint rejects.
  // The row that opened a step, focused again when the reader steps back to the rows (C6): Delete's, and now
  // Move's and Rename's too, which the sheet's ‹ and Back return from.
  const returnTo = useRef<"move" | "rename" | "delete" | "share" | null>(null);
  const deleteRow = useRef<HTMLButtonElement>(null);
  const moveRow = useRef<HTMLButtonElement>(null);

  const shareRow = useRef<HTMLButtonElement>(null);
  const renameRow = useRef<HTMLButtonElement>(null);
  // No override of its own: the view's optimistic list hands the new shelf down
  // on the press, and drops it again on a refusal.
  const shelfLabel = move?.folderName ?? folderCopy.shelves.unfiled;

  // The seq already acted on. A ref because this is a one-shot instruction
  // after a commit, and holding it in state would set state inside the effect
  // that reads it — the cascading render this repo's lint rejects.
  const closedSeq = useRef(closeAfterCreate?.seq ?? null);
  useEffect(() => {
    if (closeAfterCreate === null || closeAfterCreate.seq === closedSeq.current) return;
    const { seq } = closeAfterCreate;
    // EVERYTHING A FRAME LATER, and for one reason: the dialog that performed
    // this move is unmounting in the same commit, and its focus trap restores
    // focus to the control that opened it — a destination row that has gone with
    // the list, which lands focus on the body. Taking focus after that is the
    // only ordering that holds, and keeping the state with it means nothing is
    // set synchronously inside an effect.
    const frame = requestAnimationFrame(() => {
      // MARKED HERE, not in the effect body. Cleanup cancels an undelivered
      // frame, and an effect that re-ran before it fired — the parent's
      // callbacks are inline, so it does — would then see its own instruction as
      // already handled and drop it.
      closedSeq.current = seq;
      // Errata E21: the act is finished, so the panel goes. On All decks the ⋯
      // survives and takes focus; on a named shelf the deck has left the shelf
      // being viewed with the move, and the view's dialog rescue puts focus on
      // the shelf control.
      setOpen(false);
      setMode("menu");
      if (keepsFocus) buttonRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [buttonRef, closeAfterCreate, keepsFocus]);

  useEffect(() => {
    if (mode !== "menu" || !returnTo.current) return;
    const to = returnTo.current;
    returnTo.current = null;
    (to === "delete" ? deleteRow : to === "move" ? moveRow : to === "share" ? shareRow : renameRow).current?.focus();
  }, [mode]);

  async function handleExport(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    const ticket = ++latestExport;
    setBusy(true);
    setExportFailed(false);
    try {
      const [read, Dialog] = await Promise.all([readDeckExport(deckId), loadExportDialog()]);
      // A newer press on another tile superseded this one: its answer is dropped, success or failure.
      if (ticket !== latestExport) return;
      if (!read.ok) {
        setExportFailed(true);
        return;
      }
      setOpen(false);
      setMode("menu");
      setExporting({ read: { deckName: read.deckName, commanderName: read.commanderName, partnerName: read.partnerName,
        commanderPrinting: read.commanderPrinting, partnerPrinting: read.partnerPrinting,
        decklistCards: read.decklistCards }, Dialog });
    } catch (e) {
      captureClientError("deck.export", e);
      if (ticket === latestExport) setExportFailed(true);
    } finally {
      setBusy(false);
    }
  }

  // Focus goes back to this tile's ⋯ button through the dialog's own restore (`returnFocusRef`): restoring it here
  // too would be undone by the dialog's cleanup, which runs after and returns focus to whatever had it at mount.
  function closeExport() {
    setExporting(null);
  }

  // Hidden from friends' and Keep off my wishlist's refusal. The menu has closed by then, so the toast is the page's, in a portal like the dialog.
  const [hideToast, setHideToast] = useState<SocialToastState | null>(null);
  const hideToastSeq = useRef(0);
  // The owner's Settings rules already hide this deck: the row draws ticked and locked, and its press opens Settings.
  // Never for a deck hidden on its own: its flag must stay clearable, or a deck hidden while Settings also hid it could
  // not be unhidden until Settings changed (close-out).
  // Both ticks are optimistic: the press anticipates the flipped state, held only while the deck still reads the state the
  // press started from, so the redraw's own answer wins and a refusal (cleared below) leaves the tick where it was.
  const [anticipatedHidden, setAnticipatedHidden] = useState<{ to: boolean; from: boolean } | null>(null);
  const [anticipatedKept, setAnticipatedKept] = useState<{ to: boolean; from: boolean } | null>(null);
  // Once the redraw agrees with the anticipation, it is spent: a later change from another surface must never revive it.
  if (anticipatedHidden && friends && friends.hidden === anticipatedHidden.to) setAnticipatedHidden(null);
  if (anticipatedKept && wishlist && wishlist.kept === anticipatedKept.to) setAnticipatedKept(null);
  const hiddenNow = friends ? (anticipatedHidden && anticipatedHidden.from === friends.hidden ? anticipatedHidden.to : friends.hidden) : false;
  const keptNow = wishlist ? (anticipatedKept && anticipatedKept.from === wishlist.kept ? anticipatedKept.to : wishlist.kept) : false;
  const hideLocked = friends ? !friends.hidden && settingsHideDeck(friends.statusPill, friends.prefs) : false;

  async function handleHide(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy || !friends) return;
    // Ticks, saves and closes, with no confirm: it undoes the same way. The mark and the row follow the redraw.
    handleClose();
    const fail = () => {
      // Only this press's own anticipation: a later press's stays.
      setAnticipatedHidden((a) => (a && a.to === to ? null : a));
      setHideToast({ id: ++hideToastSeq.current, text: socialCopy.hideDeck.failed });
    };
    const to = !hiddenNow;
    setAnticipatedHidden({ to, from: friends.hidden });
    try {
      const r = await setDeckHiddenFromFriendsAction(deckId, to);
      if (!r.ok) fail();
    } catch (e) {
      captureClientError("deck.hide-friends", e);
      fail();
    }
  }

  async function handleKeepOff(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy || !wishlist) return;
    // As Hidden from friends: ticks, saves and closes, with no confirm. The tick follows the redraw.
    handleClose();
    const fail = () => {
      setAnticipatedKept((a) => (a && a.to === to ? null : a));
      setHideToast({ id: ++hideToastSeq.current, text: wishlistCopy.deckMenu.failed });
    };
    const to = !keptNow;
    setAnticipatedKept({ to, from: wishlist.kept });
    try {
      const r = await setDecksOffWishlistAction([deckId], to);
      if (!r.ok) fail();
    } catch (error) {
      captureClientError("deck-menu.keep-off-wishlist", error);
      fail();
    }
  }

  function handleClose() {
    if (busy) return;
    setOpen(false);
    setMode("menu");
    buttonRef.current?.focus();
  }

  /**
   * Back to the rows from a step, not closed: a reader who declines has not finished with the card. Focus is
   * returned EXPLICITLY to the row that opened the step: the step unmounts holding focus, and nothing puts it
   * anywhere afterwards, so without this the reader is dropped on the body.
   */
  function stepBack() {
    if (busy || mode === "menu") return;
    returnTo.current = mode;
    setMode("menu");
  }

  // The dropdown's Escape (the sheet has its own): from a step it closes the menu, as the card ⋮ does, and focus goes back
  // to the ⋯. While a dialog is up over the menu (New folder, Export) the key is that dialog's, and the menu stays.
  useEffect(() => {
    if (!open || !isDesktop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.isComposing || busy || dialogIsUp(document, panelRef.current)) return;
      setOpen(false);
      setMode("menu");
      buttonRef.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, isDesktop, busy, buttonRef, panelRef]);

  /** The sheet's browser Back (C8): inside a step it steps to the rows; a second Back closes. */
  function onBackStep() {
    if (busy || mode === "menu") return false;
    stepBack();
    return true;
  }

  function handleGuided() {
    handleClose();
    guidedOverview?.();
  }

  function handleAmong() {
    handleClose();
    onAmong?.();
  }

  function onMovePick(next: { id: string | null; name: string | null }) {
    if (!move) return;
    // THE MENU CLOSES, ON THE PRESS. Waiting for the action left the panel open over a deck that had not moved
    // for a round trip (Hugh's walk, H24); the view moves it optimistically and takes it back if the server refuses.
    //
    // Design made the Move row the receipt and had the panel return to it; Hugh overruled that on 2026-09-13:
    // the act is finished, so the panel that performed it goes (errata E21). The receipt is the announcement,
    // plus the tile leaving the grid on a named shelf.
    //
    // `handleClose` returns focus to this card's own ⋯ trigger, which survives on All decks; on a named shelf
    // the card leaves and the view focuses the shelf control instead.
    if (keepsFocus) handleClose();
    else setOpen(false);
    // The list, its counts and both denominators live in the view, and so does the move that changes them.
    move.onMove(next);
  }

  /**
   * The rows, in three groups (decks addendum `addendum-phone-menu-sheet`, C4 and Q4): what acts on the deck
   * (Update, Rename, Move, Export, See it among your decks), who sees it (Hidden from friends, Keep off my
   * wishlist), then Delete alone and last. Built once and drawn at both widths, so the sheet and the dropdown
   * cannot drift apart in what they offer or where a row sits. A group with no rows drops with its rule.
   */
  function rows(sheet: boolean) {
    const row = sheet
      ? `${SHEET_ROW} cursor-pointer bg-transparent`
      : `${ITEM} first:border-t-0 cursor-pointer bg-transparent`;
    const sheetRow = sheet ? { "data-sheet-row": "" } : {};
    const box = (on: boolean) =>
      `${sheet ? SHEET_BOX : HIDE_BOX} ${on ? "border-[color:var(--accent)] bg-[color:var(--accent)]" : "border-[color:var(--border-dashed)] bg-transparent"}`;
    // Links in the sheet leave a dialog that holds a history entry: release it first, or Back would land on it.
    const leaving = sheet ? { onClickCapture: () => leaveDialogsForNavigation() } : {};

    const actions: ReactNode[] = [];
    if (header && guidedOverview) {
      actions.push(
        <button
          key="guided"
          type="button"
          data-guided-overview-row
          aria-haspopup="dialog"
          onClick={handleGuided}
          disabled={busy}
          className={`${row.replace(" transition-colors", "")} text-[color:var(--fg)]`}
          {...sheetRow}
        >
          <span className="truncate">{guidedBuildCopy.menu.row}</span>
        </button>,
      );
    }
    if (!header && built > 0) {
      actions.push(
        <Link
          key="update"
          href={`/decks/${deckId}/import`}
          aria-label={deckImportCopy.update.entryAria(deckName)}
          className={`${row} text-[color:var(--fg)] no-underline`}
          {...sheetRow}
          {...leaving}
        >
          <span className="truncate">{refreshCopy.decks.menu.updateFromList}</span>
        </Link>,
      );
    }
    if (!header) {
      actions.push(
        <button
          key="rename"
          ref={renameRow}
          type="button"
          onClick={handleRename}
          disabled={busy}
          // bg/border as utilities, not inline: an inline background outranks hover: and the row never highlights.
          className={`${row} text-[color:var(--fg)]`}
          {...sheetRow}
        >
          <span className="truncate">{refreshCopy.decks.menu.rename}</span>
        </button>,
      );
    }
    if (move) {
      actions.push(
        <button
          key="move"
          ref={moveRow}
          type="button"
          onClick={handleMove}
          disabled={busy}
          aria-label={folderCopy.move.rowAria(deckName, shelfLabel)}
          // ITEM without its `transition-colors`: this round draws no motion, and an easing hover is motion.
          className={`${row.replace(" transition-colors", "")} text-[color:var(--fg)]`}
          {...sheetRow}
        >
          <span className="truncate" title={shelfLabel}>
            {folderCopy.move.row(shelfLabel)}
          </span>
        </button>,
      );
    }
    if (!header) {
      actions.push(
        <button
          key="export"
          type="button"
          onClick={busy ? undefined : handleExport}
          aria-disabled={busy || undefined}
          aria-busy={busy || undefined}
          className={`${row} text-[color:var(--fg)] aria-disabled:cursor-default`}
          {...sheetRow}
        >
          <span className="truncate">{exportFailed ? refreshCopy.decks.menu.exportFailed : deckHeaderCopy.export}</span>
        </button>,
      );
    }
    // Focus goes back to this card's trigger first, so a Stats read that fails leaves it there with Tiles; one
    // that lands moves it to the Stats card.
    if (onAmong) {
      actions.push(
        <button
          key="among"
          type="button"
          onClick={handleAmong}
          disabled={busy}
          className={`${row.replace(" transition-colors", "")} text-[color:var(--fg)]`}
          {...sheetRow}
        >
          <span className="truncate">{decksStatsCopy.menu.among}</span>
        </button>,
      );
    }

    const who: ReactNode[] = [];
    if (share) {
      who.push(
        <button
          key="share"
          ref={shareRow}
          type="button"
          data-share-row
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShareFailed(null); setMode("share"); }}
          disabled={busy}
          aria-label={tokenNow !== null ? publicDeckCopy.menu.rowAriaOn(deckName) : publicDeckCopy.menu.rowAriaOff(deckName)}
          className={`${row.replace(" transition-colors", "")} ${sheet ? "gap-[12px]" : "gap-[10px]"} text-[color:var(--fg)]`}
          {...sheetRow}
        >
          <span className="min-w-0 truncate">{publicDeckCopy.menu.row}</span>
          <span aria-hidden className={`ml-auto flex-none font-mono ${sheet ? "text-[12px]" : "text-[11px]"} ${tokenNow !== null ? "text-[color:var(--accent-text)]" : "text-[color:var(--fg-faint)]"}`}>
            {tokenNow !== null ? publicDeckCopy.menu.on : publicDeckCopy.menu.off} ›
          </span>
        </button>,
      );
    }
    if (friends) {
      who.push(
        hideLocked ? (
          <HiddenByRule key="hide" deckId={deckId} friends={friends} sheet={sheet} />
        ) : (
          <button
            key="hide"
            type="button"
            role="checkbox"
            aria-checked={hiddenNow}
            data-hide-from-friends={hiddenNow ? "on" : "off"}
            onClick={handleHide}
            disabled={busy}
            className={`${row} ${sheet ? "gap-[12px]" : "gap-[10px]"} text-[color:var(--fg)]`}
            {...sheetRow}
          >
            <span className="min-w-0 truncate">{socialCopy.hideDeck.row}</span>
            <span aria-hidden data-hide-box className={box(hiddenNow)}>
              {hiddenNow ? "✓" : null}
            </span>
          </button>
        ),
      );
    }
    if (wishlist) {
      who.push(
        <button
          key="keepoff"
          type="button"
          role="checkbox"
          aria-checked={keptNow}
          data-keep-off-wishlist={keptNow ? "on" : "off"}
          onClick={handleKeepOff}
          disabled={busy}
          className={`${row} ${sheet ? "gap-[12px]" : "gap-[10px]"} text-[color:var(--fg)]`}
          {...sheetRow}
        >
          <span className="min-w-0 truncate">{wishlistCopy.deckMenu.keepOff}</span>
          <span aria-hidden className={box(keptNow)}>
            {keptNow ? "✓" : null}
          </span>
        </button>,
      );
    }

    const then: ReactNode[] = [
      <button
        key="delete"
        ref={deleteRow}
        type="button"
        onClick={handleDelete}
        disabled={busy}
        className={`${row} text-[color:var(--critical-fg)]`}
        {...sheetRow}
      >
        <span className="truncate">{refreshCopy.decks.menu.delete}</span>
      </button>,
    ];

    const groups = [actions, who, then].filter((g) => g.length > 0);
    return groups.map((g, i) => (
      <Fragment key={i}>
        {/* Groups part with 6px, a 1px `--border-strong` rule, 6px (C4; the dropdown takes the same, Q4). */}
        {i > 0 ? <div role="separator" data-menu-group-rule className="my-[6px] h-px bg-[color:var(--border-strong)]" /> : null}
        <div data-menu-group>{g}</div>
      </Fragment>
    ));
  }


  return (
    // z-10 so this sits above the absolute-inset Link overlay. Placed against
    // the art header's top-right corner rather than flowed, because the tile's
    // body is a grid of figures and this is not one of them.
    // In the header it is flowed, so it is only the anchor for the panel's absolute fallback.
    // While open it rises to z-15: this wrapper is a stacking context, so the panel's own z-50 cannot leave it, and the
    // z-10 links drawn after it (this tile's notice mark and To buy figure, the next tiles' and their ⋯) would paint
    // over the panel and take its presses. Still under z-20, so the Sort menu opens over a menu left open. `FriendMenu`
    // (`friends-list.tsx`) rises the same way.
    <div className={header ? "relative" : `absolute top-[8px] right-[8px] ${open ? "z-[15]" : "z-10"} sm:top-[10px] sm:right-[10px]`}>
      {/* §Deck card — "⋯" overflow button */}
      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        // Names the deck it acts on. "Deck options" said the same thing for
        // every tile on the page, so a reader tabbing the grid heard one label
        // repeated as many times as there were decks.
        aria-label={refreshCopy.decks.menu.trigger(deckName)}
        // No aria-haspopup at all. Every value it takes names a pattern this
        // panel does not implement — ARIA defines "true" as equivalent to
        // "menu", and a menu means role="menu" with menuitem children and
        // arrow-key navigation, which `sort-menu` and `account-menu` provide
        // and this does not. Its second mode is a rename form, so it is not a
        // menu under any reading. aria-expanded plus aria-controls state the
        // relationship truthfully and claim nothing further.
        aria-expanded={open}
        // Omitted while closed: the panel is unmounted at rest, and a reference
        // to an absent id is worse than no reference at all.
        aria-controls={open ? panelId : undefined}
        // On a tile: a 44px target on a phone and the unchanged 26px control at
        // desktop, with the 26px plate drawn inside either one. In the header the
        // button is its own plate, at the header's sizes (see the header branch).
        // On the tile it was bare on a phone by ruling — "the
        // drawn plate is desktop-only" — and what made that safe was the top
        // scrim veiling the crop under it. That scrim is gone, so this glyph
        // would be `var(--fg)` on an unmodified crop: the one accessibility
        // exposure in the round, and it is fixed in the same change that creates
        // it rather than a PR later.
        //
        // Hit area unchanged, drawn box now matching desktop, touch floor
        // untouched. The open state is a class, not an inline style: an inline
        // background outranks the hover: utilities beside it and the control
        // stops highlighting the moment the panel is open.
        className={
          header
            ? // The header's own button: the phone row's 44px target, and Export's 32px at desktop.
              `flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-[7px] border border-[color:var(--border-strong)] p-0 font-mono text-[13px] tracking-[1px] transition-colors md:h-[32px] md:w-[32px] md:rounded-[8px] ${
                open ? "bg-[color:var(--elevated)] text-[color:var(--fg)]" : "bg-transparent text-[color:var(--fg-body)] hover:bg-[color:var(--elevated)]"
              }`
            : "flex h-[44px] w-[44px] cursor-pointer items-center justify-center bg-transparent p-0 sm:h-[26px] sm:w-[26px]"
        }
      >
        {/* THE PLATE, as `full-card-trigger.tsx` draws it: opaque `var(--bg)`
            under one hairline at radius 7. Opaque rather than measured per
            theme — ink on `--bg` is the page's own body contrast — which is what
            lets the band underneath carry no scrim at all. Decision 3's
            treatment, now at both widths. In the header the button is its own
            plate, so the glyph sits in it bare. */}
        {header ? "…" : (
        <span
          className={`flex h-[26px] w-[26px] items-center justify-center rounded-[7px] border font-mono text-[13px] tracking-[1px] transition-colors sm:h-full sm:w-full sm:text-[11px] ${
            open
              ? "border-[color:var(--border-strong)] bg-[color:var(--elevated)] text-[color:var(--fg)]"
              : "border-[color:var(--border-strong)] bg-[color:var(--bg)] text-[color:var(--fg-body)] sm:text-[color:var(--fg-body)]"
          }`}
        >
          …
        </span>
        )}
      </button>

      {open && isDesktop && (
        <div
          id={panelId}
          ref={panelRef}
          // `marginTop: 0` because the gap moved into `place()`: the classes below
          // still carry `mt-[6px] sm:mt-[4px]` for the absolute fallback, and a
          // flipped panel must not be pushed back down into its own trigger.
          // The width is inline because it follows the mode: the delete pane is wider.
          // The height is held to the room on the side it hangs (`at.maxHeight`), and each mode's
          // body is the scroll container inside the column, so a short window scrolls the rows
          // rather than hanging them past the fold or under the tab bar.
          style={{
            width: mode === "delete" ? DELETE_CONFIRM_WIDTH : mode === "share" ? SHARE_WIDTH : MENU_WIDTH,
            ...(at ? { position: "fixed", top: at.top, left: at.left, marginTop: 0, maxHeight: at.maxHeight } : {}),
          }}
          className={`absolute right-0 top-full mt-[6px] sm:mt-[4px] flex flex-col ${ANCHORED_PANEL_CLASS}`}
          // Propagation only: the deck-card Link overlay beneath fires on
          // bubbling, so stopping the bubble is the whole fix. preventDefault
          // here would also cancel the browser default for clicks inside the
          // panel, which is what cmd/ctrl- and middle-clicking the Update link
          // rely on to open a new tab.
          onClick={(e) => e.stopPropagation()}
        >
          {/* Keyed: a step in the same slot would take the rows' scroll box, and its offset, with it. */}
          {mode === "menu" ? (
            // Flush 38px rows divided by hairlines inside each group, not inset pills: the panel
            // clips its own corners, so `first:border-t-0` is the whole in-group rule and it
            // survives the Update row being absent. A BLOCK scroller, not a flex column: a capped
            // flex column shrinks its 38px rows toward their text before it scrolls; a block keeps
            // every row at 38px and scrolls the list.
            <div key="menu" data-menu-scroller className="min-h-0 overflow-y-auto">
              {rows(false)}
            </div>
          ) : mode === "share" ? (
            <div key="share" className="min-h-0 overflow-y-auto">
              <ShareMode token={tokenNow} onChange={handleShare} failed={shareFailed} />
            </div>
          ) : mode === "move" && move ? (
            <MoveMode deckName={deckName} folders={move.folders} currentId={move.folderId} onCreate={move.onCreateFolder} onMove={onMovePick} />
          ) : mode === "delete" ? (
            // No scroller here: `DeleteConfirm` keeps its heading (the deck's name) outside its own
            // scrolling body, so scrolling to the buttons never hides which deck is going.
            <DeleteMode deckId={deckId} deckName={deckName} onCancel={stepBack} onBusy={setBusy} />
          ) : (
            <div key="rename" className="min-h-0 overflow-y-auto p-[12px]">
              <RenameForm deckId={deckId} currentName={deckName} onDone={handleClose} />
            </div>
          )}
        </div>
      )}
      {/* The phone's sheet (decks addendum `addendum-phone-menu-sheet`): the same rows and steps, in a bottom
          sheet portalled to the body so the scrim covers the tab bar. Below 768px there is no anchored panel
          to place, so `MENU_WIDTH` and `DELETE_CONFIRM_WIDTH` do not apply. */}
      {open && !isDesktop && (
        <DeckMenuSheet
          panelId={panelId}
          headId={headId}
          deckName={deckName}
          commanderName={commanderName ?? null}
          step={
            mode === "menu" ? null
            : { title: mode === "share" ? publicDeckCopy.step.heading : mode === "move" ? folderCopy.move.heading : mode === "delete" ? refreshCopy.decks.del.heading(deckName) : refreshCopy.decks.menu.rename,
                onBack: stepBack }
          }
          busy={busy}
          onClose={handleClose}
          onBackStep={onBackStep}
          returnFocusRef={buttonRef}
          mode={mode}
        >
          {/* React bubbles a portal's events through its owner tree; the tile behind must not hear them. */}
          <div onClick={(e) => e.stopPropagation()} className={mode === "menu" ? undefined : "flex grow flex-col"}>
            {mode === "menu" ? (
              rows(true)
            ) : mode === "share" ? (
              <ShareMode sheet token={tokenNow} onChange={handleShare} failed={shareFailed} />
            ) : mode === "move" && move ? (
              <MoveMode sheet deckName={deckName} folders={move.folders} currentId={move.folderId} onCreate={move.onCreateFolder} onMove={onMovePick} />
            ) : mode === "delete" ? (
              <DeleteMode sheet deckId={deckId} deckName={deckName} onCancel={stepBack} onBusy={setBusy} />
            ) : (
              <RenameForm sheet deckId={deckId} currentName={deckName} onDone={handleClose} onCancel={stepBack} />
            )}
          </div>
        </DeckMenuSheet>
      )}
      {/* The dialog in a portal on the body: a tile can hold a transform, which would make the dialog's
          fixed overlay fixed to the tile. Outside <main>, so each root goes inert with it under a navigation's
          screen (`COVERED_WITH_MAIN`); the wrappers are static, so the fixed layers inside still place on the viewport. */}
      {exporting
        ? createPortal(
            <div {...{ [COVERED_WITH_MAIN]: "" }}>
              {/* The dialog's Shopping rows are DecklistRows, which read card details; a tile has no provider of its own. */}
              <CardDetailProvider>
                <exporting.Dialog {...exporting.read} open onClose={closeExport} returnFocusRef={buttonRef} />
              </CardDetailProvider>
            </div>,
            document.body,
          )
        : null}
      {hideToast
        ? createPortal(
            <div {...{ [COVERED_WITH_MAIN]: "" }}>
              <SocialToast toast={hideToast} onDone={() => setHideToast(null)} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

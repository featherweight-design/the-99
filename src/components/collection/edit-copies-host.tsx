"use client";
// The host of Edit copies (collection edit R2 §C/§D; collection screens plan, PR 7): what the card
// modal's `Edit copies` link opens. The sheet slides over the card's details, which stay up under it
// (Hugh, 2026-12-23), so closing it is the way back to them and the page behind is never shown between.
// The sheet is `AddCardsSheet mode="edit"`; a Save has the provider redraw the card under it, and a
// removal closes the card with it. A save that wrote announces a toast with Undo, which the shell
// draws (`edit-toast.tsx`): removing the last card unmounts this whole subtree.
//
// A Server Action that revalidates re-renders the page it was called from, and the edit action
// invalidates in `after()` for that reason, so this host settles the write ITSELF once the sheet
// has gone (`settleCollectionWrite`), before the card is read again: the re-read then sees the
// collection as the save left it.

import type { FinishSplit } from "../../lib/collection/edit-reopen";
import { useLayoutEffect, useRef, useState } from "react";
import { settleCollectionWrite } from "../../app/collection/edit-actions";
import type { EditCard } from "../../lib/collection/edit-lines";
import { collectionEditCopy } from "../../lib/copy/collection-edit";
import { AddCardsSheet } from "./add-cards-sheet";
import type { EditResult, OptimisticOutcome } from "./edit-copies-sheet";
import { announceCollectionSaved, announceEditToast, armEditToast } from "./edit-toast";

const c = collectionEditCopy.copies;
const r = collectionEditCopy.remove;

export function EditCopiesHost({
  card,
  opener,
  onCover,
  onPrepare,
  onRedraw,
  onRefresh,
  onGone,
  onDone,
}: {
  card: EditCard;
  /** The link that was pressed, on the card under the sheet: where focus goes back to. */
  opener: HTMLElement | null;
  /** Whether the sheet is over the card, which takes no press or key while it is. */
  onCover: (covers: boolean) => void;
  /** Reads the card again, resolving once it is filed: awaited while the sheet's Save is still waiting, so the redraw is not a pause. */
  onPrepare: () => Promise<void>;
  /**
   * The card under the sheet, drawn as a save left it, re-read. With `ownedDelta` (an optimistic save) it is redrawn at once
   * from what is cached, its owned count moved by the delta, and `onRefresh` reads the truth when the write lands.
   */
  onRedraw: (ownedDelta?: number, finishes?: FinishSplit) => void;
  /** Reads the open card again: an optimistic write settled or failed, or the sheet closed unsaved. */
  onRefresh: () => void;
  /** The card has no details to go back to (its last copy was removed), or they would show the save as not having happened. */
  onGone: () => void;
  /** Nothing is left to show. */
  onDone: () => void;
}) {
  const [sheet, setSheet] = useState(true);
  const returnFocusRef = useRef(opener);
  useLayoutEffect(() => {
    onCover(true);
    return () => onCover(false);
  }, [onCover]);
  // Both in one pass: the card must be out from under `inert` by the time the sheet hands focus back to it.
  function closeSheet() {
    setSheet(false);
    onCover(false);
  }

  async function savedAndClosed(saved: NonNullable<EditResult["saved"]>) {
    // Said before anything can unmount this host: a removal that empties the collection replaces
    // the whole page, and the toast is drawn by the shell, which stays.
    announceEditToast({
      entryId: saved.entryId,
      removed: saved.removed,
      text: saved.removed ? r.toast(card.name, saved.copiesRemoved) : c.saved(card.name, saved.total),
    });
    // The sheet stays up, Save still waiting, until the readers behind it are fresh. A settle that
    // keeps failing leaves them stale, so the card goes with the sheet rather than show the save as
    // not having happened: the toast stands, and the list catches up on its next read.
    let fresh = false;
    for (let attempt = 0; attempt < 3 && !fresh; attempt++) {
      fresh = await settleCollectionWrite().then(() => true, () => false);
    }
    // The card is read BEFORE the sheet goes (the settle above is what makes that read the saved one): closing first would show
    // the old counts for the length of the read. A failed read is the redraw's to repeat.
    if (fresh && !saved.removed) {
      try {
        await onPrepare();
      } catch {
        // silent-catch: expected: offline: a failed early read leaves the redraw to read the card itself.
      }
    }
    closeSheet();
    armEditToast();
    // The head keeps its totals in state of its own: it re-reads them, as it does after an Add.
    announceCollectionSaved();
    // A card that is gone has no details to go back to.
    if (fresh && !saved.removed) onRedraw();
    else onGone();
    onDone();
  }

  // The reader is back on the card before the request leaves. The change is drawn locally (the owned count), and what the server
  // answers decides the rest: a toast with Undo when it wrote, a toast saying so when it did not, and the card re-read either way,
  // which is the roll back. This host stays mounted until then so the card's reread has its edit to name.
  async function optimisticSave(o: NonNullable<EditResult["optimistic"]>) {
    closeSheet();
    // A removed token has no details to go back to (the card is gone from the list), as a removed card does.
    // A card's save carries no finish split, so its redraw takes the delta alone.
    if (o.removed) onGone();
    else if (o.finishes) onRedraw(o.total - o.held, o.finishes);
    else onRedraw(o.total - o.held);
    const out: OptimisticOutcome = await o.send();
    if (out.k === "applied") {
      let fresh = false;
      for (let attempt = 0; attempt < 3 && !fresh; attempt++) {
        fresh = await settleCollectionWrite().then(() => true, () => false);
      }
      announceEditToast({
        entryId: out.entryId,
        removed: o.removed === true,
        text: o.removed ? r.toast(card.name, o.held) : c.saved(card.name, o.total),
      });
    } else if (out.k === "stale") {
      announceEditToast({ entryId: "", removed: false, done: true, text: c.stale });
    } else if (out.k === "failed") {
      announceEditToast({ entryId: "", removed: false, done: true, text: c.failed });
    }
    armEditToast();
    announceCollectionSaved();
    // An unchanged answer with nothing patched needs no re-read; one that follows a patched count does, to take the count back.
    if (!o.removed && (out.k !== "unchanged" || o.total !== o.held)) onRefresh();
    onDone();
  }

  return sheet ? (
    <AddCardsSheet
      mode="edit"
      card={card}
      returnFocusRef={returnFocusRef}
      onClose={(result) => {
        if (result.optimistic) return void optimisticSave(result.optimistic);
        if (result.saved) return void savedAndClosed(result.saved);
        closeSheet();
        // Closed unsaved, but the copies may still have moved: a stale answer, or a save whose reply was lost.
        onRefresh();
        onDone();
      }}
    />
  ) : null;
}

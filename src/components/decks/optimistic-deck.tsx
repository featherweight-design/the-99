"use client";

import { createContext, useContext, useOptimistic } from "react";
import {
  isBasicLand,
  unresolvedCardCount,
  type DeckDetailCard,
  type DeckUnresolvedRow,
} from "../../lib/decks/grouping";

/**
 * Deck-wide optimistic card list.
 *
 * `use-deck-mutation` already made the clicked *button* answer instantly, but
 * the decklist, the counter strip and the All/Shopping tallies all still waited
 * on the server round-trip — so adding a card looked like nothing had happened
 * everywhere except the one control the user had stopped looking at.
 *
 * The override is dispatched inside the mutation's transition, which for a
 * revalidating server action ends when the new server HTML lands rather than
 * when the promise resolves. That is what makes the handoff seamless in both
 * directions: on success the optimistic row is replaced by the real one with no
 * intervening frame, and on failure React drops it with no explicit revert.
 */
type AddOptimisticCard = (card: DeckDetailCard) => void;
/** The whole card, not an id: the shell announces the removal and holds the
 *  spent slot the undo row is drawn from, and both need the name. */
type RemoveOptimisticCard = (card: DeckDetailCard) => void;
/**
 * The two halves of a removal that must not run in the same place. `remove` is
 * the optimistic dispatch and belongs inside the mutation's transition;
 * `markSpent` is ordinary state, which React would hold for the length of that
 * async transition, so the row calls it straight from the click instead.
 */
/** Returns the generation stamped on this removal, for a caller that needs to
 *  pass it back on a later failure — see `ReportRemoveFailure`. */
/** `how` is "sent" when the card left for the Maybeboard (its ⋮ Send) rather than by a removal: the slot then
 *  reads "on the Maybeboard" and its Undo takes the move back (`UndoSpentSlot.sent`). */
type MarkSlotSpent = (card: DeckDetailCard, how?: "sent") => number;
/** Undo's announcement, made from the click rather than inside the transition. */
type AnnounceUndo = (card: DeckDetailCard) => void;

/**
 * Every spent slot's Undo, which is optimistic (Hugh, 2026-09-28). The re-add puts the card
 * straight back in the list, which is the decklist's cue to stop drawing that one slot, so the
 * receipt unmounts before the server answers. A refusal therefore needs an owner that outlives
 * it, exactly as a failed removal does: the shell holds it, keyed on the card's oracle id, and
 * the receipt the reverted prediction draws again reads it back.
 *
 * H29: several receipts stand at once, independent of one another, so both maps below are keyed
 * per card rather than holding one global value — removing card B must not touch card A's own
 * refusal or generation.
 *
 * `restore` is the bare re-add, not the shell's `add`: that one also announces an add, and it would
 * land when the transition settles, over the undo's own announcement.
 */
type UndoSpentSlot = {
  restore: AddOptimisticCard;
  /** `removal` is the generation the undo was pressed under, for THIS card: a report from an
   *  undo that a newer removal of the same card has since overtaken is dropped, or it would
   *  land on that removal's receipt. */
  reportFailure: (oracleId: string, message: string, removal: number) => void;
  /** Keyed on oracle id. A card with no entry has no standing refusal. */
  failure: Record<string, string>;
  /** Keyed on oracle id: each card's own generation, bumped by every removal of that card that
   *  leaves a receipt. */
  removal: Record<string, number>;
  /** Keyed on oracle id: the slots whose card was sent to the Maybeboard, set by THIS removal (`markSpent`'s `how`),
   *  so a card removed with ✕ and later parked from search still reads "removed". */
  sent: Record<string, true>;
};

/**
 * Keeping a card the fill added. The server clears the row's `auto` flag, and
 * until that revalidation lands the deck-wide list still calls the card the
 * fill's — so "Clear all auto", which reads that flag, would offer to sweep a card
 * the player has just told us to keep, and would predict its removal.
 */
type KeepOptimisticCard = (oracleId: string) => void;

/**
 * "Clear all auto", which deletes whole rows rather than decrementing copies. A
 * loop of `remove` would take one copy off each row, leaving 36 of a fill's 37
 * basics on screen until revalidation — so the sweep is its own edit, matching
 * the server's delete-where-auto in a single dispatch.
 */
type SweepOptimisticAuto = (keep?: ReadonlySet<string>) => void;

/**
 * "Keep all auto". Its own edit rather than a loop of `keep` for the sweep's
 * reason: forty dispatches to say one thing, and each one a fresh scan of the
 * list. The server's write is a single statement, and so is this.
 */
type KeepAllOptimisticAuto = () => void;

type DeckEdit =
  | { kind: "add"; card: DeckDetailCard }
  | { kind: "remove"; oracleId: string }
  | { kind: "keep"; oracleId: string }
  | { kind: "keepAll" }
  | { kind: "sweep"; keep: ReadonlySet<string> }
  | { kind: "setQuantity"; oracleId: string; quantity: number };

/**
 * The basics stepper's prediction (plan `2026-10-14-basic-lands-stepper.md`): a basic's count set
 * to a figure, ABSOLUTE as the server's `setBasicQuantity` is, so the header, the tab counts and
 * the group heading move with the row on every press rather than at the settle. Dispatched inside
 * the stepper's own transition, which lasts until its save has answered.
 */
type SetOptimisticQuantity = (oracleId: string, quantity: number) => void;

/**
 * A failed removal has nowhere to draw itself: the prediction has already taken
 * the row out of the deck-wide list, so the row is unmounted by the time its own
 * `useDeckMutation` has a message, and it remounts clean when the transition
 * reverts. The reason has to be handed to something that outlives the row — keyed
 * on the oracle id (H29), so a refusal for one card never touches another's.
 *
 * `from` is the generation `markSpent` stamped at the moment of THIS removal
 * attempt, same rule as the shell's `reportUndoFailure`: a card removed again
 * before this one's rejection arrives has moved past this generation, and the
 * stale failure must not erase the newer attempt's receipt.
 */
/** `quiet`: the caller draws its own refusal (the ⋮ Send's line under the row), so the slot goes and no toast shows. */
type ReportRemoveFailure = (oracleId: string, cardName: string, from: number, quiet?: boolean) => void;

type DeleteOptimisticRow = (rowId: string) => void;

type DeckEdits = {
  add: AddOptimisticCard;
  remove: RemoveOptimisticCard;
  markSpent: MarkSlotSpent;
  announceUndo: AnnounceUndo;
  reportRemoveFailure: ReportRemoveFailure;
  deleteRow: DeleteOptimisticRow;
  keep: KeepOptimisticCard;
  setQuantity?: SetOptimisticQuantity;
  undo?: UndoSpentSlot;
};

const DeckEditContext = createContext<DeckEdits | null>(null);

/**
 * A row at a new count. `free` already has this deck's own ask taken out, so it moves with the count: without it, a ✕ on a
 * partly owned stack would leave Shopping's count and total where they were until the server answered.
 */
function atQuantity(card: DeckDetailCard, quantity: number): DeckDetailCard {
  const a = card.availability;
  return { ...card, quantity, ...(a ? { availability: { ...a, free: a.free + card.quantity - quantity } } : {}) };
}

/**
 * Unresolved rows come through here rather than straight off the server props
 * so the builder has one card list and one unresolved count, from one place.
 * `total` is derived from both, and a count sourced separately from the list it
 * describes is exactly the mid-mutation disagreement deckCounts exists to
 * prevent.
 */
export function useOptimisticDeckCards(
  serverCards: DeckDetailCard[],
  serverUnresolvedRows: DeckUnresolvedRow[] = [],
) {
  const [cards, applyEdit] = useOptimistic(
    serverCards,
    (current, edit: DeckEdit) => {
      // `keep` is the deck's LOCKED cards (Locked, L3): the server's sweep never cuts one, so the
      // prediction must not either, or a locked card vanishes until the revalidation puts it back.
      // Passed in rather than read off `c.locked`, because a lock pressed on this visit lives in
      // the shell's override (`useCardLocks`), above this list.
      if (edit.kind === "sweep") return current.filter((c) => !c.auto || edit.keep.has(c.oracleId));
      if (edit.kind === "setQuantity") {
        // Never below one: the stepper reaches 0 only through the ✕ at 1, which is a removal.
        const at = current.findIndex((c) => c.oracleId === edit.oracleId);
        if (at === -1 || edit.quantity < 1) return current;
        const next = [...current];
        next[at] = { ...atQuantity(next[at], edit.quantity), auto: false };
        return next;
      }
      if (edit.kind === "keepAll")
        return current.map((c) => (c.auto ? { ...c, auto: false } : c));
      if (edit.kind === "keep") {
        const at = current.findIndex((c) => c.oracleId === edit.oracleId);
        if (at === -1) return current;
        const next = [...current];
        next[at] = { ...next[at], auto: false };
        return next;
      }
      if (edit.kind === "remove") {
        // One click removes one copy: the server decrements while more than one
        // remains and only deletes the row on the last. Predicting the whole
        // stack would drop a deck from 99 to 90 and snap back on revalidation.
        const at = current.findIndex((c) => c.oracleId === edit.oracleId);
        if (at === -1) return current;
        if (current[at].quantity <= 1) return current.filter((_, i) => i !== at);
        const next = [...current];
        next[at] = atQuantity(next[at], next[at].quantity - 1);
        return next;
      }
      const { card } = edit;
      const at = current.findIndex((c) => c.oracleId === card.oracleId);
      if (at === -1) return [...current, card];
      // Mirrors the server, which increments quantity for the multi-copy
      // exception and no-ops for everything else. Predicting a second copy the
      // server won't write would show a count it never reaches.
      if (!isBasicLand(card.typeLine)) return current;
      const next = [...current];
      // `auto: false` mirrors the server: the added copy claims the stack.
      next[at] = { ...atQuantity(next[at], next[at].quantity + card.quantity), auto: false };
      return next;
    },
  );
  // Only a delete drops a line optimistically. A resolve waits for the server,
  // since a line that vanished before the answer could not show a refusal.
  const [unresolvedRows, dropRow] = useOptimistic(
    serverUnresolvedRows,
    (current, rowId: string) => current.filter((r) => r.id !== rowId),
  );

  const addOptimisticCard: AddOptimisticCard = (card) => applyEdit({ kind: "add", card });
  const removeOptimisticCard = (oracleId: string) => applyEdit({ kind: "remove", oracleId });
  const deleteOptimisticRow: DeleteOptimisticRow = (rowId) => dropRow(rowId);
  const keepOptimisticCard: KeepOptimisticCard = (oracleId) =>
    applyEdit({ kind: "keep", oracleId });
  const keepAllOptimisticAuto: KeepAllOptimisticAuto = () => applyEdit({ kind: "keepAll" });
  const setOptimisticQuantity: SetOptimisticQuantity = (oracleId, quantity) =>
    applyEdit({ kind: "setQuantity", oracleId, quantity });
  const sweepOptimisticAuto: SweepOptimisticAuto = (keep = NO_IDS) => applyEdit({ kind: "sweep", keep });

  return {
    cards,
    unresolvedRows,
    unresolvedCount: unresolvedCardCount(unresolvedRows),
    addOptimisticCard,
    removeOptimisticCard,
    deleteOptimisticRow,
    keepOptimisticCard,
    keepAllOptimisticAuto,
    sweepOptimisticAuto,
    setOptimisticQuantity,
  };
}

export function AddOptimisticCardProvider({
  value,
  children,
}: {
  value: DeckEdits;
  children: React.ReactNode;
}) {
  return <DeckEditContext.Provider value={value}>{children}</DeckEditContext.Provider>;
}

/**
 * Returns a no-op outside a provider. Add and remove controls render in
 * surfaces that have no deck list to update (and in tests that mount a row
 * alone) — those should still mutate, just without a local prediction.
 */
export function useAddOptimisticCard(): AddOptimisticCard {
  return useContext(DeckEditContext)?.add ?? noop;
}

export function useRemoveOptimisticCard(): RemoveOptimisticCard {
  return useContext(DeckEditContext)?.remove ?? noop;
}

export function useMarkSlotSpent(): MarkSlotSpent {
  return useContext(DeckEditContext)?.markSpent ?? (() => 0);
}

export function useAnnounceUndo(): AnnounceUndo {
  return useContext(DeckEditContext)?.announceUndo ?? noop;
}

export function useDeleteOptimisticRow(): DeleteOptimisticRow {
  return useContext(DeckEditContext)?.deleteRow ?? noop;
}

export function useKeepOptimisticCard(): KeepOptimisticCard {
  return useContext(DeckEditContext)?.keep ?? noop;
}

/** A no-op outside a provider, like the add and the remove: the stepper still saves, with no deck-wide prediction. */
export function useSetOptimisticQuantity(): SetOptimisticQuantity {
  return useContext(DeckEditContext)?.setQuantity ?? noop;
}

/**
 * Null outside a provider, and the row reads that as "no one else will say it".
 * A no-op would be indistinguishable from a shell that took the message, and
 * the row would then swallow a failure nothing else was going to report.
 */
export function useReportRemoveFailure(): ReportRemoveFailure | null {
  return useContext(DeckEditContext)?.reportRemoveFailure ?? null;
}

/** Null outside a provider: a receipt with no shell to own its refusal waits on the server. */
export function useUndoSpentSlot(): UndoSpentSlot | null {
  return useContext(DeckEditContext)?.undo ?? null;
}

function noop() {}

const NO_IDS: ReadonlySet<string> = new Set();

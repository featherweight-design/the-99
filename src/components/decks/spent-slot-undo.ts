"use client";

import { useEffect, useRef } from "react";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { reportMissingWiring, useDeckRowWiring } from "./deck-row-wiring";
import { useAnnounceUndo, useUndoSpentSlot } from "./optimistic-deck";
import { useDeckMutation } from "./use-deck-mutation";

/**
 * The spent slot's Undo, for both of its receipts (the row and the tile).
 *
 * Optimistic under a builder shell: the card is back in the list the moment Undo is pressed, and a
 * refusal brings the receipt back with `addPanelCopy.undo.failed` or the server's own reason. With
 * no shell to own that refusal, it waits on the server and says so itself.
 *
 * `relock` (Locked L1, D2): a card that left locked comes back locked. It revives a dormant lock
 * if the removal left one and does nothing otherwise, so it is passed on every undo.
 */
export function useSpentSlotUndo(deckId: string, card: DeckDetailCard, back?: () => Promise<boolean>) {
  const { isPending, error: ownError, run } = useDeckMutation(false, addPanelCopy.undo.failed);
  const announceUndo = useAnnounceUndo();
  const shell = useUndoSpentSlot();
  const wiring = useDeckRowWiring();

  const error = shell ? shell.failure[card.oracleId] ?? null : ownError;

  function undo() {
    if (wiring === null) return reportMissingWiring("Undo", true);
    // From the click: an announcement made inside the transition waits for the server.
    announceUndo(card);
    const removal = shell?.removal[card.oracleId] ?? 0;
    if (!shell) {
      run(async () => (back ? ((await back()) ? { ok: true as const } : { ok: false as const, message: addPanelCopy.undo.failed })
        : wiring.addCard(deckId, card.oracleId, { relock: true })));
      return;
    }
    run(
      async () => {
        let result;
        try {
          // A card sent to the Maybeboard (⋮ Send) comes back by the move's own undo, which also takes it off the box.
          if (back) {
            const ok = await back();
            if (!ok) shell.reportFailure(card.oracleId, addPanelCopy.undo.failed, removal);
            return ok ? { ok: true as const } : { ok: false as const, message: addPanelCopy.undo.failed };
          }
          result = await wiring.addCard(deckId, card.oracleId, { relock: true });
        } catch (cause) {
          shell.reportFailure(card.oracleId, addPanelCopy.undo.failed, removal);
          throw cause;
        }
        if (!result.ok) shell.reportFailure(card.oracleId, result.message, removal);
        return result;
      },
      // As the server will write it: a fresh add is never auto, and the removal already pruned the
      // card's proxy. `locked` stays, because `relock` revives it.
      () => shell.restore({ ...card, auto: false, proxied: false }),
    );
  }

  return { error, isPending, undo };
}

/**
 * Where focus goes once a slot is spent (Maybeboard addendum-move, readiness item 6). The press that spent it, the ✕ or a
 * row of the ⋮ menu, unmounted with its row and left focus on the body: the slot's Undo takes it, so a keyboard reader
 * carries on from the receipt rather than from the top of the page. Focus anywhere else (the reader has moved on) is
 * left where it is. Programmatic focus after a pointer press draws no ring (focus rule F1).
 */
export function useLandOnUndo() {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const at = document.activeElement;
    if (at === null || at === document.body) ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}

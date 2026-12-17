"use client";

import { useEffect, useRef } from "react";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { reportMissingWiring, useDeckRowWiring } from "./deck-row-wiring";
import type { DeckMaybeValue } from "./deck-maybe-handle";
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
/** `back`: a slot that undoes by another move (the ⋮ Send's own undo): true, or the refusal's own words. */
export function useSpentSlotUndo(deckId: string, card: DeckDetailCard, back?: () => Promise<true | string>) {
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
      run(async () => {
        if (!back) return wiring.addCard(deckId, card.oracleId, { relock: true });
        const answer = await back();
        return answer === true ? { ok: true as const } : { ok: false as const, message: answer };
      });
      return;
    }
    run(
      async () => {
        let result;
        try {
          // A card sent to the Maybeboard (⋮ Send) comes back by the move's own undo, which also takes it off the box.
          if (back) {
            const answer = await back();
            if (answer === true) return { ok: true as const };
            shell.reportFailure(card.oracleId, answer, removal);
            return { ok: false as const, message: answer };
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

/** A sent slot's Undo: the send's own promote, with the server's words when it refuses (99 full, a locked add). */
export async function undoSend(maybe: Pick<NonNullable<DeckMaybeValue>, "undo">, oracleId: string): Promise<true | string> {
  let said: string | null = null;
  const ok = await maybe.undo(oracleId, true, "promote", (message) => { said = message; });
  return ok ? true : (said ?? addPanelCopy.undo.failed);
}

/**
 * Where focus goes once a slot is spent (Maybeboard addendum-move, readiness item 6). The press that spent it, the ✕ or a
 * row of the ⋮ menu, unmounted with its row and left focus on the body: the slot's Undo takes it, so a keyboard reader
 * carries on from the receipt rather than from the top of the page. Focus anywhere else (the reader has moved on) is
 * left where it is. Programmatic focus after a pointer press draws no ring (focus rule F1).
 *
 * Only the slot a press just spent takes it (`expectLanding`, called as the slot is spent): a receipt that remounts
 * (the List/Card toggle, a sheet drawing the slots) leaves focus alone.
 */
let landing: string | null = null;
export function expectLanding(oracleId: string) {
  landing = oracleId;
}
export function useLandOnUndo(oracleId: string) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (landing !== oracleId) return;
    landing = null;
    const at = document.activeElement;
    if (at === null || at === document.body) ref.current?.focus({ preventScroll: true });
  }, [oracleId]);
  return ref;
}

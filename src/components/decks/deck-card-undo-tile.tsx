"use client";

// The spent slot in card view — #185's receipt, transposed into a tile.
//
// `UndoRow` in `decklist-row.tsx` is the same component for the row shell, and
// the rules it settled all hold here: undo is a re-add rather than a rollback,
// it is optimistic (Hugh, 2026-09-28) with its refusal held by the shell, since
// the re-add unmounts the receipt before the server answers (`useSpentSlotUndo`),
// and the control disappears once the undo has been refused, because the message
// below it says where to go instead.
//
// It borrows `TILE_SHELL` and `TILE_ART_RATIO` from the live tile rather than
// restating them, so a removed card leaves a hole exactly its own size and the
// grid does not reflow around the receipt.

import { deckRowName } from "../../lib/decks/row-name";
import { addPanelCopy } from "../../lib/copy/decks-builder";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { MutationError } from "../ui/mutation-error";
import { CARD_TILE_CAPTION_H, TILE_ART_RATIO, TILE_FIELD, TILE_SHELL_SCALED } from "../ui/card-tile-caption";
import { undoSend, useLandOnUndo, useSpentSlotUndo } from "./spent-slot-undo";
import { useUndoSpentSlot } from "./optimistic-deck";
import { useDeckMaybe } from "./deck-maybe-handle";
import { maybeCopy } from "../../lib/copy/maybe";
import { waiting } from "../ui/pending-mark";

export function UndoTile({ deckId, card }: { deckId: string; card: DeckDetailCard }) {
  // Optimistic, and its refusal held by the shell: see `useSpentSlotUndo`.
  const maybe = useDeckMaybe();
  const undoRef = useLandOnUndo(card.oracleId);
  // Sent by the ⋮ rather than removed (the shell records how THIS removal went): Undo takes it back off the box too.
  const sent = useUndoSpentSlot()?.sent[card.oracleId] === true && maybe !== null;
  const { isPending, error, undo: handleUndo } = useSpentSlotUndo(deckId, card, sent && maybe ? () => undoSend(maybe, card.oracleId) : undefined);

  return (
    <li className={`flex flex-col ${TILE_FIELD}`}>
      <div
        className={`${TILE_SHELL_SCALED} bg-surface-sunken border border-dashed border-border-strong`}
      >
        {/* The art's box, empty and holding the shape. The removal sentence sits
            in it rather than under it: on a tile the art is most of the height,
            so a receipt that only wrote in the caption would be a card-shaped
            blank with a line of small print beneath it. */}
        <div
          className="flex items-center justify-center px-[10px] text-center"
          style={{ aspectRatio: TILE_ART_RATIO }}
        >
          <span className="font-mono text-[11px] leading-[1.4] text-fg-locked">
            {sent ? maybeCopy.undo.sent(deckRowName(card)) : addPanelCopy.undo.removed(deckRowName(card))}
          </span>
        </div>
        {/* Same caption slot as the live tile, so the Undo lands where the ✕ it
            answers for was. */}
        {/* The caption's height comes from the live tile's own constant, never
            restated here: the receipt exists to leave a hole exactly the size of
            the card it replaced, and a second copy of the figure breaks that
            invariant the first time the caption moves — silently, because both
            tiles still render. */}
        <div className={`flex items-center justify-center ${CARD_TILE_CAPTION_H} px-[9px] md:px-[11px]`}>
          {!error && (
            <button
              ref={undoRef}
              type="button"
              onClick={isPending ? undefined : handleUndo}
              {...waiting(isPending)}
              className="flex items-center h-[44px] px-[12px] md:h-auto md:px-0
                bg-transparent border-0 md:border-b md:border-b-accent-shadow md:border-accent-shadow
                text-[13px] md:text-[12.5px] font-semibold md:leading-[1.4]
                text-accent-text md:hover:text-accent-hover cursor-pointer aria-disabled:cursor-default transition-colors"
              aria-label={(sent ? addPanelCopy.undo.sentActionAria : addPanelCopy.undo.actionAria)(deckRowName(card))}
            >
              {addPanelCopy.undo.action}
            </button>
          )}
        </div>
      </div>
      {error && <MutationError message={error} />}
    </li>
  );
}

"use client";

/**
 * I got it's second way in (plan PR 4, handoff A4 and A11): card details opened from a Shopping row
 * draw `Bought this card?` on the `In your collection` receipt's label line, in the slot Edit copies
 * takes on /collection, and it opens the same confirm the row's tag does. Never from /collection, a
 * deck's All tab or search: the modal draws it only for a card a Shopping row opened (`door`), and
 * only this deck page registers it.
 *
 * The confirm stacks over the card (stacked sheets): the card is held under it, inert, and comes back
 * when it closes, re-read after a write so its receipt reads the copy in (`none` to `×1`).
 */
import { useEffect } from "react";

import { printedNameOf } from "../../lib/collection/browse";
import { gotItCopy } from "../../lib/copy/i-got-it";
import type { DeckDetailCard } from "../../lib/decks/grouping";
import { deckRowTag } from "../../lib/decks/row-tag";
import { isSpokenFor } from "../../lib/decks/shopping";
import { RECEIPT_LINK_CLASS } from "../cards/card-modal-shared";
import { useCardDetailActions } from "../cards/card-detail-provider";
import { BUSY_HOST, BusyEdge } from "../ui/pending-mark";
import { useGotIt } from "./got-it";
import { MutationError } from "../ui/mutation-error";

const LINK = "got-it-details-link";

/** A row whose tag is the I got it button: the same test the row makes (`pressable`). */
function buysFrom(card: DeckDetailCard): boolean {
  return deckRowTag(card, isSpokenFor(card)) === "buy";
}

/**
 * Back from the confirm, focus lands on the link. The confirm's own focus return cannot do it: the
 * link it was pressed in went with the card that was lifted, and the one drawn now is inert until the
 * card comes back, a render after the confirm goes. A card the purchase took off the list draws no
 * link, so focus lands on the card dialog's first visible control instead.
 */
function landOnLink() {
  let tries = 0;
  const land = () => {
    const live = (el: Element | null): el is HTMLElement => el instanceof HTMLElement && el.closest("[inert]") === null;
    const link = document.querySelector(`[data-testid="${LINK}"]`);
    if (live(link)) return link.focus();
    if (tries++ < 10) return void requestAnimationFrame(land);
    // The dialog itself takes no focus (no tabIndex), so land on its first control a reader can see:
    // the phone and desktop each draw their own close, one of them hidden by CSS.
    const dialog = [...document.querySelectorAll("[role=dialog]")].find(live);
    const controls = dialog ? [...dialog.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])")].filter(live) : [];
    (controls.find((el) => el.getClientRects().length > 0) ?? controls[0])?.focus();
  };
  requestAnimationFrame(land);
}

function GotItDetailsLink({ card, newestAsOf }: { card: DeckDetailCard; newestAsOf: Date | null }) {
  const gotIt = useGotIt();
  const { registerSheet, evict } = useCardDetailActions();
  if (!gotIt) return null;
  // While a write for this card is out (its Add, or an Undo of it) a second write would go stale (A9), as on the tag.
  // Pending pattern K1: the link waits, it is not switched off. It keeps its ink and underline, draws the busy edge
  // and takes no press; `aria-disabled`, not the native attribute, so focus stays on it (K4).
  const undoing = gotIt.undoing.has(card.oracleId);
  const adding = gotIt.pending.has(card.oracleId);
  const waiting = undoing || adding;
  // K6: a write the confirm closed on, refused while this card is up, answers here (error placement W1: the press
  // was made in this modal), with the row's own line under it on the page.
  const refused = gotIt.refused.get(card.oracleId);
  return (
    <>
    <button
      type="button"
      data-testid={LINK}
      aria-disabled={waiting || undefined}
      aria-busy={waiting || undefined}
      className={`${RECEIPT_LINK_CLASS} ${BUSY_HOST} aria-disabled:cursor-default`}
      onClick={(e) => {
        if (waiting) return;
        const id = card.oracleId;
        const withdraw = registerSheet(undefined, undefined, true);
        gotIt.open(card, printedNameOf(card), newestAsOf, e.currentTarget, {
          onClose: (wrote) => {
            withdraw();
            // After the write, by construction: the card's own read is from before it.
            if (wrote) evict(id);
            landOnLink();
          },
          // The confirm was closed before the write landed, so the read above was never evicted.
          onWrote: () => evict(id),
        });
      }}
    >
      {gotItCopy.row.detailsLink}
      {adding ? <span className="sr-only">{gotItCopy.row.pending}</span> : undoing ? <span className="sr-only">{gotItCopy.receipt.undoing}</span> : null}
      {/* The text's own foot: the link is 44 (32 from md) tall, so the edge runs under the words, as the nav link track does. */}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-1/2 h-[24px] -translate-y-1/2 rounded-[1px]"><BusyEdge busy={waiting} /></span>
    </button>
    {refused ? <div className="basis-full"><MutationError message={gotItCopy.row.refused(refused)} /></div> : null}
    </>
  );
}

/**
 * Hands the deck page's card modal I got it's link, for a card a Shopping row opened whose tag is the
 * button: body rows and commander rows alike, as the tag is. Mounted only with I got it on.
 */
export function GotItDoorRegistration({ shoppingCards, newestAsOf }: { shoppingCards: DeckDetailCard[]; newestAsOf: Date | null }) {
  const { registerReceiptLink } = useCardDetailActions();
  // Re-registered whenever the rows are read again, not only when which cards are buyable moves: a
  // partial purchase leaves the card buyable with a smaller need, and the provider renders the link
  // during its own render, so a renderer holding the previous rows would preset the old need.
  // The decklist memoizes `shoppingCards`, so this runs once per read of the list.
  useEffect(
    () =>
      registerReceiptLink((oracleId) => {
        const card = shoppingCards.find((c) => c.oracleId === oracleId);
        return card && buysFrom(card) ? <GotItDetailsLink card={card} newestAsOf={newestAsOf} /> : null;
      }),
    [registerReceiptLink, shoppingCards, newestAsOf],
  );
  return null;
}

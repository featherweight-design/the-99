"use client";
// The one "not legal in Commander" mark (banned mark handoff, C1), drawn on a card wherever it is named: the deck notices'
// red `!` (`NoticeMark`, --danger), in the fact tooltip with the Notices group's words. It goes right after the card's
// name, ahead of the bracket marks, and never folds into a `+N`. Payloads say when with `notLegal` (`lib/cards/not-legal`).
//
// The glyph is aria-hidden. A surface whose accessible name is composed (`aria-label`) speaks `deckNoticesCopy.card.spoken`
// itself, after the card's name; a surface whose marks are read in place passes `speak`, and the mark says it once.
// No `tapOnTouch`: the shipped fact-mark rule (no tooltip on touch) holds, and card details writes the words out (B1).

import { NoticeMark, type NoticeGround } from "../decks/notice-tag";
import { FactTooltip } from "./fact-tooltip";
import { deckNoticesCopy } from "../../lib/copy/notices";

/** The `notice` a single card's mark draws: legality, never data. */
export const CARD_NOT_LEGAL_NOTICE = { kind: "notLegalUnread", count: 1, dataUnread: 0 } as const;

export function NotLegalMark({ ground = "--bg", speak = false }: { ground?: NoticeGround; speak?: boolean }) {
  return (
    <span data-testid="not-legal-mark" className="flex flex-none items-center">
      <FactTooltip sentence={deckNoticesCopy.card.tooltip}>
        <NoticeMark notice={CARD_NOT_LEGAL_NOTICE} ground={ground} />
      </FactTooltip>
      {speak ? <span className="sr-only">{`, ${deckNoticesCopy.card.spoken}`}</span> : null}
    </span>
  );
}

/** The key's sample: the bare glyph on the page's ground, as the deck tiles' key draws its own. */
export function NotLegalKeySample() {
  return <NoticeMark notice={CARD_NOT_LEGAL_NOTICE} ground="--bg" />;
}

"use client";
// The one "not legal in Commander" mark (banned mark handoff, C1), drawn on a card wherever it is named: the deck notices'
// red `!` (`NoticeMark`, --danger), in the fact tooltip with the Notices group's words. It goes right after the card's
// name, ahead of the bracket marks, and never folds into a `+N`. Payloads say when with `notLegal` (`lib/cards/not-legal`).
//
// The glyph is aria-hidden. A surface whose accessible name is composed (`aria-label`) speaks `deckNoticesCopy.card.spoken`
// itself, after the card's name; a surface whose marks are read in place passes `speak`, and the mark says it once.
// No tooltip on touch, by the shipped fact-mark rule: card details writes the words out (B1) and a key glosses the mark.
// The one surface with neither, the public deck page, passes `tapOnTouch` so a phone reader can still read the words.

import { NoticeMark, type NoticeGround } from "../decks/notice-tag";
import { FactTooltip } from "./fact-tooltip";
import { deckNoticesCopy } from "../../lib/copy/notices";

/** The `notice` a single card's mark draws: legality, never data. */
export const CARD_NOT_LEGAL_NOTICE = { kind: "notLegalUnread", count: 1, dataUnread: 0 } as const;

export function NotLegalMark({
  ground = "--bg",
  speak = false,
  tapOnTouch = false,
}: {
  /** The ground the mark sits on (`NoticeGround`), so its tint matches the row or tile under it. */
  ground?: NoticeGround;
  /** Speak the clause in place, for a surface whose marks are read where they sit rather than in a composed name. */
  speak?: boolean;
  /** A tap opens the tooltip, for a surface with no key and no card details to say the words. */
  tapOnTouch?: boolean;
}) {
  return (
    <span data-testid="not-legal-mark" className="flex flex-none items-center">
      <FactTooltip sentence={deckNoticesCopy.card.tooltip} tapOnTouch={tapOnTouch}>
        <NoticeMark notice={CARD_NOT_LEGAL_NOTICE} ground={ground} />
      </FactTooltip>
      {speak ? <span className="sr-only">{`, ${deckNoticesCopy.card.spoken}`}</span> : null}
    </span>
  );
}

/** The bare glyph, no tooltip: a key's sample (on the page's ground, as the deck tiles' key draws its own), or beside the
 *  words themselves in card details. */
export function NotLegalKeySample({ ground = "--bg" }: { ground?: NoticeGround }) {
  return <NoticeMark notice={CARD_NOT_LEGAL_NOTICE} ground={ground} />;
}

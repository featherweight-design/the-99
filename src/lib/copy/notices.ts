// Deck notices — copy (sub-project 9).
//
// Transcribed from the handoff's `deck-notices · copy strings.ts` (design/design_handoff_the99_deck_notices),
// and queued for /copy-review with it. Only the TAG's strings live here so far: the sheet's and the
// overview check's arrive with the PRs that first draw them, so no key ships without a caller.
//
// One split the handoff does not draw: its `tag.aria` strings end `Open notices`, which is the deck
// header's button. The tile's notice is presentation inside a link that opens the DECK, so the
// tile's accessible name carries `spoken`, the sentence without the press. The header adds `aria`
// beside these when it draws the button.

const notices = (n: number) => (n === 1 ? "1 notice" : `${n} notices`);
const cards = (n: number) => (n === 1 ? "1 card" : `${n} cards`);

export const deckNoticesCopy = {
  tag: {
    notLegal: "Not legal",
    spoken: {
      unread: (noticeCount: number) => `${notices(noticeCount)} since this deck was analyzed`,
      notLegal: (cardCount: number) => `${cards(cardCount)} not legal in this deck`,
    },
    /** The header's full face (`● 3 notices`). The tile draws one `!` mark instead (the tile marker addendum). */
    count: notices,
    aria: {
      unread: (noticeCount: number) => `${notices(noticeCount)} since this deck was analyzed. Open notices`,
      read: (noticeCount: number) => `${notices(noticeCount)}, read. Open notices`,
      notLegal: (cardCount: number) => `${cards(cardCount)} not legal in this deck. Open notices`,
    },
  },
  /**
   * The /decks tile's `!` mark (tile marker addendum, #953). Queued for /copy-review. The mark is
   * aria-hidden: the tile link's name says it with `tag.spoken`, both parts when both stand.
   */
  mark: {
    /** FactTooltip `sentence`, desktop only. */
    tooltip: {
      notLegal: (cardCount: number) => `${cards(cardCount)} not legal in this deck. Open the deck to see which.`,
      unread: (noticeCount: number) => `${notices(noticeCount)} since this deck was analyzed. Open the deck to read them.`,
      both: (legal: number, data: number) =>
        `${cards(legal)} not legal in this deck, and ${notices(data)} since it was analyzed. Open the deck to see them.`,
    },
    /** The /decks key; each entry drawn only when a shown tile draws that mark. */
    key: {
      regionAria: "Deck marks",
      notLegal: "not legal in this\u00a0deck",
      unread: "notices since\u00a0analyzed",
    },
  },
  /**
   * One card's own mark (banned mark handoff, 2026-12-18): the same `!`, on the card wherever it is named, with the
   * sheet group's words. `NotLegalMark` draws it; card details writes `line` out under the type line.
   */
  card: {
    /** Card details, under the type line (B1). */
    line: "Not legal in Commander",
    /** A card not out yet (`cards.unreleased`), in the same slot: `Out Apr 9, 2027 · in 4 months` (Announced's when). */
    out: (when: string) => `Out ${when}`,
    /** The mark's tooltip (C1). */
    tooltip: "Not legal in Commander",
    /** A mark key's gloss (B4, C2). */
    key: "not legal in\u00a0Commander",
    /** The clause a row's or tile's accessible name gains after the card's name; the glyph is aria-hidden. */
    spoken: "not legal in Commander",
  },
  sheet: {
    title: "Notices",
    /** The sheet with nothing left in it, as after the foot's Re-analyze absorbs every entry. */
    empty: "Nothing new since this analysis. Your bracket reads the deck as it is now.",
    since: (date: string) => `since analyzed ${date}`,
    closeAria: "Close notices",
    groups: {
      notLegal: "Not legal in Commander",
      outsideColors: "Outside the commander’s colors",
      // gameChangers, twoCardCombos, massLandDenial, extraTurns: deckAnalysisCopy.findings.labels
      rules: "Bracket rules",
    },
    dir: { added: "added", removed: "removed", moved: "moved" },
    /** A Bracket rules row's label: the rules changed, which says nothing about whether this deck's bracket did. */
    ruleDir: "changed",
    /** Under a rules row the deck's reading already follows (`DataNotice.applied`). */
    ruleApplied: "This deck’s bracket already follows these rules.",
    combo: (result: string) => `Spellbook: ${result}.`,
    legal: {
      notLegal: "Not legal in Commander.",
      outside: (cardColors: string, commander: string, identity: string) =>
        `${cardColors}, outside ${commander}’s colors (${identity}).`,
      foot: "These stay until the cards leave the deck. Reading them does not clear them.",
    },
    foot: {
      holds: "Your bracket holds until you re-analyze. Nothing here moves it on its own.",
      dirty:
        "Your bracket holds until you re-analyze. Your own edits are waiting too: the Re-analyze on the Analysis tab reads both.",
      /** Every notice is a rules change the reading already follows: re-analyzing only clears the notice. */
      applied: "Your bracket already follows these rules. Re-analyze to clear this notice.",
      appliedDirty:
        "Your bracket already follows these rules. Your own edits are waiting: the Re-analyze on the Analysis tab reads them.",
      toTab: "Analysis tab",
      /** Undrawn in the handoff: the foot's own press failing. Queued for /copy-review. */
      failed: "We couldn’t re-analyze. Your bracket holds as it was.",
    },
  },
  /** The check before the overview (HANDOFF §6, plan D10): a new overview is withheld while any
   *  legality entry stands. `warning` is the one line no frame draws (Q4): built from `withheld`'s
   *  form over a SAVED overview (H3), and its wording goes to /copy-review with the PR's shots. */
  check: {
    note: "Reads the bracket only. The overview waits until every card is legal in this deck.",
    seeWhich: "See which",
    withheld: "No overview while this deck holds cards that aren’t legal in it.",
    warning: "This deck holds cards that aren’t legal in it right now. This overview was written earlier. A new one waits until every card is legal.",
  },
} as const;

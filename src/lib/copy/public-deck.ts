// Public deck link R1 (design round 2026-12-17): the owner's Share a link step in the deck ⋯ menu, and the signed-out
// deck page a link opens. DRAFT: copy-review. US English, no em dashes.

export const publicDeckCopy = {
  /** The ⋯ menu row (who-sees-it group, above Hidden from friends) and its state hint. */
  menu: {
    row: "Share a link",
    on: "On",
    off: "Off",
    /** The /decks key's word (R2): a deck with a live link. The deck header draws no mark (deck header chips C1). */
    key: "public link",
    rowAriaOn: (deckName: string) => `Share a link to ${deckName}, on`,
    rowAriaOff: (deckName: string) => `Share a link to ${deckName}, off`,
  },
  /** The step the row opens: the dropdown widens to its own 300px (`SHARE_WIDTH`); on the phone the sheet's ‹ step. */
  step: {
    heading: "Share a link",
    lead: "Anyone with the link can see this deck, signed in or not.",
    shows: "They see its commander and cards.",
    hides: "Never prices, what you still need to buy, notes, or what you own.",
    toggle: "Anyone with the link",
    toggleLine: "Off until you select it",
    linkAria: "Link to this deck",
    copy: "Copy",
    copied: "Copied",
    share: "Share",
    open: "Open the page",
    meta: "Works until you deselect it. Selecting it again makes a new link, so old copies stop working.",
    failedOn: "We couldn’t make the link. Try again.",
    failedOff: "We couldn’t turn the link off. It still works. Try again.",
  },
  /** The public page (`/d/[token]`). */
  page: {
    kicker: "Commander deck",
    colorless: "Colorless",
    /** The deck's size; `cardsCount` (`components/public/deck-preview.ts`) picks the form. */
    oneCard: "1 card",
    cards: (countText: string) => `${countText} cards`,
    listNote: "By type, A–Z within each group · press a card for its page",
    listNotePhone: "By type, A–Z · press a card for its page",
    asCommander: (short: string) => `${short} as a commander`,
  },
  /** The link preview. */
  linkPreview: {
    title: (deckName: string) => `${deckName} · a Commander deck on The 99`,
    description: (commanders: string, cards: string, identity: string) => `${commanders} · ${cards} · ${identity}`,
  },
} as const;

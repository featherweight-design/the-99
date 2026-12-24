/**
 * The card details carousel (H23, `design/design_handoff_the99_card_carousel`). The footer's two
 * aria-labels and its counter were inline strings in `card-modal.tsx`; they live here now, beside
 * the strings the carousel's later rounds add. Visible labels `‹ Prev` / `Next ›` are unchanged.
 */
export const cardCarouselCopy = {
  /** The visible counter in the desktop footer (and, from the phone round, its top-left plate). */
  position: (cardNumber: number, total: number) => `${cardNumber.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`,
  prevAria: "Previous card",
  nextAria: "Next card",
  /**
   * The provider's live region, on a successful page (handoff README decision 8, quoted
   * verbatim): "Name, then position." Never spoken on the first open — the visible counter
   * covers that — only on Prev/Next landing.
   */
  arrived: (name: string, cardNumber: number, total: number) => `${name}, ${cardCarouselCopy.position(cardNumber, total)}`,
  /** An arrow key pressed at the start of the list (decision 8, quoted verbatim). */
  firstCard: "First card in this list",
  /** An arrow key pressed at the end of the list (decision 8, quoted verbatim). */
  lastCard: "Last card in this list",
  /**
   * The desktop neighbor plate's accessible name (decision 2). Same action as `prevAria` /
   * `nextAria`, named with the card it leads to when the provider knows it; falls back to the
   * bare form for a sibling carrying only an id.
   */
  neighborAria: (direction: "previous" | "next", name?: string) => {
    const bare = direction === "previous" ? cardCarouselCopy.prevAria : cardCarouselCopy.nextAria;
    return name ? `${bare}: ${name}` : bare;
  },
} as const;

/**
 * The phone's card-first sheet (carousel R2, handoff `card-carousel · copy strings.ts`, quoted
 * verbatim). The teaser's own button and the grip's accessible name, the grip being a real control
 * for a reader who cannot drag it (plan PR 3, engineering call 2026-10-03).
 */
export const cardSheetCopy = {
  /** The teaser's expand button, pinned above the home inset. */
  expand: "All details",
  /** The grip, as a button toggling between the teaser and the full sheet. */
  grabberAria: (expanded: boolean) => (expanded ? "Show less" : "Show all details"),
  /** The grip at the min snap, where a press brings the shelf back up to the teaser. */
  grabberAriaMinimized: "Show details",
  /** The teaser's `set · number` (README R2 "Teaser"): the printing on screen, as data. */
  printing: (setCode: string, collectorNumber: string) => `${setCode.toUpperCase()} · ${collectorNumber}`,
  /**
   * The way back from a card stacked over a sheet (stacked sheets R1, call 3): the pill draws
   * `← Back to {kind}` (`← Back` where the sheet has no short kind), the arrow a glyph hidden from the
   * accessible name, which names the sheet it returns to in full.
   */
  back: {
    /** The pill's words: `Back to {kind}` where the sheet underneath has a short kind, else `Back`. */
    shown: (kind?: string) => (kind ? `Back to ${kind}` : "Back"),
    /** What a card reached through a combo partner link calls the card it came from. */
    partnerKind: "card",
    /** The short kind each sheet a card can stack on goes by, for `Back to {kind}`. A sheet with none reads `Back`. */
    kinds: { combo: "combo", findings: "findings", topOff: "top-off", guided: "guided build", upgradePath: "upgrade path", standIns: "stand-ins", commander: "commander", pull: "deck", trade: "trade" },
    a11y: (label: string) => `Back to ${label}`,
  },
} as const;

/** What opens a card's details, and the wait while they load. */
export const cardDetailCopy = {
  triggerAria: (name: string) => `View details for ${name}`,
  loading: "Loading card details…",
  /** An open that brought no card back, on the page's toast with Try again (W4). */
  openFailed: "We couldn’t open that card.",
  retry: "Try again",
};

/** The card details modal's own labels: the close control, the meta grid's field names, the footer's visible Prev / Next. */
export const cardModalCopy = {
  closeAria: "Close card details",
  unavailable: "Card details are unavailable.",
  meta: {
    set: "Set",
    rarity: "Rarity",
    identity: "Identity",
    youOwn: "You own",
  },
  prev: "‹ Prev",
  next: "Next ›",
} as const;

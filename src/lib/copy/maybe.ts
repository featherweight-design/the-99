// Copy for the Maybeboard (R2 2026-12-04: renamed from Cards you might add; no over-99 line or toast wording).
// Voice is tokens.ts's: labels and figures, every count with its noun, no verdict words. US English, no em dashes.
// `error` is not in the handoff: the three refusals the actions return in words (a thrown action reaches the client as
// an opaque digest). New copy, for /copy-review.

const n = (x: number) => x.toLocaleString("en-US");
const cards = (x: number) => (x === 1 ? "1 card" : `${n(x)} cards`);

export const maybeCopy = {
  box: {
    /** The box's name (locked by Hugh). */
    label: "Maybeboard",
    /** Header note (desktop) / sub-line (phone): said once, as the Tokens box says it. */
    note: "not in the 99 · not counted",
    /** The empty box: one line. */
    empty: "None yet. Send a card here from search, card details, or Tuning.",
  },
  /** The press on Proposed cuts rows and Suggested changes lines. */
  send: "Send to Maybeboard",
  sendAria: (name: string) => `Send ${name} to Maybeboard`,
  /** The quick-add hint line while the Maybeboard cell is on the row (the keyboard's middle stop). */
  hint: { toMaybe: "→ Maybeboard", toDetails: "→ details", back: "← back", send: "↵ to send" },
  /** The quick-add row's lit cell (R3): its tooltip, and its name. */
  onBoard: "On the Maybeboard",
  onBoardAria: (name: string) => `${name} is on the Maybeboard`,
  /** Find a deck for it's presses (addendum-fits): one per deck, so each names its deck. */
  sendToDeckAria: (name: string, deck: string) => `Send ${name} to ${deck}’s Maybeboard`,
  onDeckBoardAria: (name: string, deck: string) => `${name} is on ${deck}’s Maybeboard. Press to take it off.`,
  /** A Proposed cut's answered row, and a Suggested changes line's toggle place, once sent. */
  sent: "Sent to Maybeboard",
  /** The answered cut row's tag (mono caps, beside the list's mark), as `Cut` and `Kept` are. */
  sentTag: "Sent",
  /** A sent Suggested changes line's foot, beside its Undo. */
  line: {
    sentAdd: "On the Maybeboard, not in the deck.",
    sentCut: "Left the deck for the Maybeboard.",
  },
  /** The box's spent slot: the deck list's in-place undo, in its words. No Maybeboard move leaves a toast. */
  undo: {
    removed: (name: string) => `${name} removed`,
    /** A deck row or tile spent slot once its ⋮ sent the card to the Maybeboard. */
    sent: (name: string) => `${name} on the Maybeboard`,
    added: (name: string) => `${name} added`,
    action: "Undo",
    actionAria: (name: string) => `Undo moving ${name}`,
  },
  count: (x: number) => cards(x),
  error: {
    /** Parking a card the deck already holds, or leading it as a commander. */
    inDeck: "That card is already in the deck.",
    /** Sending a card out of the deck that is no longer in it. */
    notInDeck: "That card isn’t in the deck anymore.",
    /** The box holds its limit of cards for one deck. */
    full: "The Maybeboard is full.",
    /** The move did not go through; nothing changed. */
    fallback: "We couldn’t move that card. Give it another try in a moment.",
    fallbackMany: "We couldn’t move those cards. Give it another try in a moment.",
  },
};

/** A card's ⋮ menu (Move to Maybeboard R2): deck rows and tiles, Maybeboard rows and tiles. */
export const cardMenuCopy = {
  trigger: (name: string) => `More for ${name}`,
  send: "Send to Maybeboard",
  removeFromDeck: "Remove from deck",
  add: "Add to deck",
  removeFromBoard: "Remove from Maybeboard",
};

// Copy for the Maybeboard (R2 2026-12-04: renamed from Cards you might add; no over-99 line or toast wording). DRAFT for /copy-review.
// Voice is tokens.ts's: labels and figures, every count with its noun, no verdict words. US English, no em dashes.

const n = (x: number) => x.toLocaleString("en-US");
const cards = (x: number) => (x === 1 ? "1 card" : `${n(x)} cards`);

export const maybeCopy = {
  box: {
    /** The box's name (locked by Hugh). */
    label: "Maybeboard",
    /** Header note (desktop) / sub-line (phone): said once, as the Tokens box says it. */
    note: "not in the 99 · not counted",
    /** The empty box: one line. */
    empty: "None yet. Send a card here from search, card details or Tuning.",
  },
  row: {
    add: "Add to deck",
    /** Below md, where the row is a tight one. */
    addShort: "Add",
    addAria: (name: string) => `Add ${name} to the deck`,
    removeAria: (name: string) => `Remove ${name} from the Maybeboard`,
  },
  /** The press on Proposed cuts rows and Suggested changes lines. */
  send: "Send to Maybeboard",
  sendAria: (name: string) => `Send ${name} to Maybeboard`,
  /** The quick-add row's lit cell (R3): its tooltip, and its name. */
  onBoard: "On the Maybeboard",
  onBoardAria: (name: string) => `${name} is on the Maybeboard`,
  /** A Proposed cut's answered row, and a Suggested changes line's toggle place, once sent. */
  sent: "Sent to Maybeboard",
  /** The answered cut row's tag (mono caps, beside the list's mark), as `Cut` and `Kept` are. */
  sentTag: "Sent",
  /** A sent Suggested changes line's foot, beside its Undo. */
  line: {
    sentAdd: "On the Maybeboard, not in the deck.",
    sentCut: "Left the deck for the Maybeboard.",
  },
  /** The receipt toasts: title, then the line under it. Each carries Undo. */
  toast: {
    added: (name: string) => `${name} is in your deck`,
    addedDetail: "Off the Maybeboard.",
    removed: (name: string) => `Removed ${name}`,
    removedDetail: "From the Maybeboard.",
    /** A card from the 99 (a Proposed cut, a Suggested changes cut). */
    movedOut: (name: string) => `${name} left the deck`,
    movedOutDetail: "It’s on the Maybeboard.",
    /** A Suggested changes addition: never in the deck. */
    parked: (name: string) => `${name} is on the Maybeboard`,
    parkedDetail: "Not in the deck.",
    undo: "Undo",
    undoing: "Undoing…",
    undone: (name: string) => `${name} is back`,
  },
  count: (x: number) => cards(x),
};

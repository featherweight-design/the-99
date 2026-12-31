import type { Range } from "../new-cards/range";
import { collectionFilterCopy, type FilterPanelCopy } from "./collection";

const n = (x: number) => x.toLocaleString("en-US");
const cards = (x: number) => (x === 1 ? "1 card" : `${n(x)} cards`);
/** Decks for your new cards (`design/design_handoff_the99_new_cards/`): the page, the line above the Collection list, and the receipt's button. */
export const newCardsCopy = {
  title: "Decks for your new cards",
  back: "‹ Collection",
  backAria: "Back to Collection",
  range: { last: "Last time you added", "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days" } as Record<Range, string>,
  within: { last: "your last save", "7": "the last 7 days", "30": "the last 30 days", "90": "the last 90 days" } as Record<Range, string>,
  result: (fit: number, all: number) => `${n(fit)} of ${cards(all)} ${fit === 1 ? "stands" : "stand"} out for a deck`,
  matching: "Matching your new cards to your decks",
  deck: (name: string) => `For ${name}`,
  openDeck: "Open deck ›",
  plays: (commander: string) => `${commander} decks often play it`,
  more: (x: number) => (x === 1 ? "1 more deck" : `${n(x)} more decks`),
  showAll: (x: number) => `Show all ${n(x)}`,
  sendAll: (x: number) => (x === 1 ? "Send 1 to Maybeboard" : x === 2 ? "Send both to Maybeboard" : `Send all ${n(x)} to Maybeboard`),
  sentAll: "Sent to Maybeboard",
  undo: "Undo",
  leads: "Could lead a deck",
  fit: (x: number) => `Fit ${x}`,
  rest: "Other new cards",
  none: { head: "No new cards to place", body: (r: Range) => `Nothing you added in ${newCardsCopy.within[r]} is waiting for a deck.`, add: "Add cards" },
  noneStand: { head: "No card stands out for a deck", body: "You can still find a deck for any of them." },
  failed: { head: "Your decks didn’t come back", body: "We couldn’t read your decks just now. Try again in a moment.", retry: "Try again" },
  /** The reader has no deck to match against. */
  noDeck: { body: "You don’t have a deck yet." },
  addFailed: "We couldn’t add that. The deck is unchanged.",
  strip: { line: (x: number) => x === 1 ? "1 new card isn’t in a deck." : `${n(x)} new cards aren’t in a deck.`, press: "Find decks", dismiss: "Not now" },
  receipt: "Find decks for these cards",
};

/** The range picker's panel. It names a stretch of time, never a filter, so nothing in it counts cards. */
export const newCardsRangeCopy: FilterPanelCopy = {
  ...collectionFilterCopy.sort,
  triggerOne: (range) => range,
  triggerOnePrefix: undefined,
  triggerAriaCollapsed: "Which new cards, collapsed",
  triggerAriaWithSelection: () => "Which new cards, collapsed",
  panelAriaLabel: "Which new cards",
  sheetTitle: "Added in",
  groupDefault: "Added in",
  optionAria: (range) => range,
};

// Copy for per-deck card tags (handoff `design_handoff_the99_card_tags`, approved R3 2026-12-17): the player's own
// words for cards in one deck. Voice is tokens.ts's: labels and figures, every count with its noun. US English, no em
// dashes. Named `deck-card-tags` so it doesn't read as a sibling of `card-tags.ts` (the [[ ]] card mention in Notes).
// New copy, for /copy-review: the empty line's "Tag a card" sits on the same page as Notes' "tag a card" sense
// (READINESS clarification 11), and the refusals are not in the handoff.

import { TAG_MAX } from "../decks/card-tag-rules";

const n = (x: number) => x.toLocaleString("en-US");
const cards = (x: number) => (x === 1 ? "1 card" : `${n(x)} cards`);
const decks = (x: number) => (x === 1 ? "1 deck" : `${n(x)} decks`);

export const deckCardTagsCopy = {
  /** The card ⋮ menu's row, first; its hint names the card's tags (T1). */
  menuRow: "Tags",
  /** The hint: the first tag, then +N. */
  hint: (first: string, more: number) => (more > 0 ? `${first} +${more}` : first),
  /** The step's heading: the desktop panel's mono kicker, the phone sheet's step title (T2). */
  heading: "Tags",
  /** The last row: a field takes its place on press (T4). */
  newRow: "New tag…",
  newField: "New tag",
  newAdd: "Add",
  /** A tag row's spoken name. */
  optionAria: (tag: string, on: boolean, count: number) => (on ? `${tag}, ${cards(count)}, on` : `${tag}, ${cards(count)}`),
  /** R2: the step's second section, the reader's tags from their other decks (X1). */
  elsewhereHeading: "From your other decks",
  elsewhereCount: decks,
  elsewhereAria: (tag: string, count: number) => `${tag}, in ${decks(count)}`,
  /** While New tag's field has words and no tag matches them; Add still makes it (X3). */
  noMatch: "No tag by that name yet.",
  /** No tags in this deck or any other yet: one line above New tag… (T8). */
  none: "No tags in this deck yet.",
  /** The grouping switch's third segment (T5), and its short label under 400px. */
  grouping: "By tag",
  groupingShort: "Tag",
  /** The untagged cards' group, last; folded once any tag exists (T6). */
  untagged: "No tag",
  /** By tag with no tags at all: one line under the toolbar (T8). */
  emptyLine: "No tags yet. Tag a card from its ⋮ menu: Tags.",
  /** A tag group's own ⋮ (T7), and its sheet head's type line. */
  groupMenu: (tag: string) => `More for the ${tag} tag`,
  groupTypeLine: (count: number) => `Tag · ${cards(count)}`,
  rename: "Rename tag",
  renameField: "Tag name",
  save: "Save",
  cancel: "Cancel",
  remove: "Delete tag",
  /** Delete tag's receipt, the page's toast: nothing is left on screen to hold a line (W4). */
  removed: (tag: string, count: number) => `${tag} tag deleted from ${cards(count)}`,
  undo: "Undo",
  /** A refused tick or Add: the line under the row or the field (W1, W2). */
  refused: "Couldn't save that tag. Try again.",
  /** A refused Save: the page's toast naming the tag (W4); the step closed at Save, so nothing holds a line. */
  renameRefused: "Couldn't rename that tag. Try again.",
  /** A refused Delete, or a refused Undo of one: the page's toast, naming the tag (W4). */
  deleteRefused: (tag: string) => `Couldn't delete the ${tag} tag. Try again.`,
  undoRefused: (tag: string) => `Couldn't put the ${tag} tag back. Try again.`,
  /** An empty field, said under it (W2). */
  emptyField: "Type a tag name.",
  max: TAG_MAX,
} as const;

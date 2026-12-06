// pending-presses · copy strings.ts. R3, approved 2026-12-05, for /copy-review. Target: src/lib/copy/deck-notes.ts.

export const pendingPressesCopy = {
  /** C: Add a note refused. A line right under the field; the words are still in it (error placement W2). Was "We couldn’t save that. Your note is unchanged." */
  addRefused: "We couldn’t add that note. Try again.",
} as const;

// No longer drawn by these flows (the busy edge replaces label swaps): deckNotesCopy.add.adding ("Adding…"),
// deckNotesCopy.edit.saving ("Saving…"), gotItCopy.confirm.adding ("Adding…"). Retire if nothing else reads them.

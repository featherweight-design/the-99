// Note presses + Edit copies foil split · copy strings (approved R4, 2026-12-05). For /copy-review.
// Error placement R7: say what didn't happen, then what to do next (the same form as the shipped
// add.refused, "We couldn’t add that note. Try again.").

export const deckNotesCopyChanges = {
  row: {
    /** Changed. Under the row (W3), or the toast's title when the row is back under a closed Done (W4). */
    doneRefused: "We couldn’t mark that note done. Try again.",
    /** Changed. Same placement. */
    reopenRefused: "We couldn’t put that note back. Try again.",
    /** New. The W4 toast's detail: the note, quoted, cut at a word to 32 code points with an ellipsis. */
    refusedDetail: (text: string) => `“${text}”`,
  },
  confirm: {
    /** Changed. Under the restored row (W3). */
    refused: "We couldn’t delete that note. Try again.",
    // `deleting` ("Deleting…") is no longer drawn: the row leaves at the press.
  },
} as const;

// Edit copies reuses shipped strings only:
//   collectionEditCopy.add.howManyFoil (finish addendum), copies.was, copies.goesWith, the add fold notice.

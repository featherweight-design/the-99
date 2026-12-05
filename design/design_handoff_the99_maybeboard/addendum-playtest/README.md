# Maybeboard: play-test fixes (addendum, approved 2026-12-05)

Board: `Play-Test.dc.html` (art in `art/`). TODAY frames are Hugh's play-test screenshots. PROPOSED frames are the shipped
deck page (main 89c260b) with `playtest.diff` applied, rendered by `m4.tsx` on the handoff's scratch harness.
`playtest.diff` is a reference, not code to apply. The `(globalThis as any).__X` lines (`__QA`, `__MSPENT`, `__LS`, …) and
the harness patches are render hooks and must not ship. This addendum supersedes the parent handoff's C9 (receipts) and the
receipts drawn on its Moves board.

## Calls
- **P1 The Maybeboard's own mark, never the bookmark.** `maybe-mark.tsx` shipped a bookmark outline, which is the wishlist's
  mark everywhere in the app. As a result, the search row read as "wishlist + Add" and the Maybeboard looked missing.
  - Go back to the handoff's glyph: a dashed card outline with a plus (14 viewBox, 1.3 stroke, currentColor).
  - The quick-add cell draws a ghost square at rest (`--border-strong` edge) and lights on an accent plate once the card is
    on the board (C11).
  - Applies everywhere the mark is drawn: the search cell, card details, Tuning sends and the empty box.
- **P2 No Maybeboard toasts.** Drop `MaybeReceipt` and every receipt toast: Add to deck, ✕, the search cell, card details
  and the Tuning sends.
  - The search cell and card details answer in place, lit or dark. A second press takes the card off (`unpark`, no slot).
  - Tuning rows already answer `Sent` + Undo in place.
  - The refusal toast (`DeckRefusalToast`) stays.
- **P3 In-place undo in the box.** ✕ and Add to deck turn the card's row into the deck list's spent slot:
  - List view uses `UndoShell` on `ROW_SHELL`, a dashed sunken row reading "{card} removed" or "{card} added", with Undo.
  - Card view uses the deck's `UndoTile` treatment.
  - The slot keeps the card's place after the revalidate drops it.
  - The count drops at once.
  - The slot clears on Undo or the next visit, as the deck list's does.
- **P4 Optimistic.** The slot is drawn at the press and the action runs behind it. A refusal takes the slot back and shows
  the refusal line. Undo waits for the move's own undo token. The engineering work is tracked in its own GitHub issue.

## Copy (DRAFT for /copy-review)
- `maybeCopy.undo.removed`: "{card} removed"
- `maybeCopy.undo.added`: "{card} added"
- `maybeCopy.undo.action`: "Undo"
- `maybeCopy.undo.actionAria`: "Undo moving {card}"
- `maybeCopy.toast.*` is retired once the build drops its last reader.

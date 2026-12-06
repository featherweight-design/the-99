# Readiness Review: deck-note Mark done, Reopen and Delete · the Edit copies foil split

**Verdict:** 🟡 Yellow (buildable as drawn; engineering checks below)
**Audited:** 2026-12-05, against main a51f797
**Plan PR target:** TBD

## Summary

There's no new surface. Every call reuses a shipped pattern: the `deck-maybe-context.tsx` anticipated map, `MutationError` and `DeckRefusalToast` placed by `error-placement.md`, the floating `DeleteConfirm` pane from `game-history-row.tsx`, and the finish addendum's `FilterPanel` Foil ▾ and `setFinish` split. All 14 calls are drawn at 390 and 1300 from the proposal diff, and Hugh approved R4.

## Checks before the build

- 🟡 **Rebase onto #3763.** The frames were drawn on 2541aa9. #3763 has since reworked Add and Edit in the same three notes files (Waits, busy edge). Merge the anticipated map and the row's `refusal` prop with that work, and keep Add and Edit as #3763 ships them.
- 🟡 **Visibility after a rollback.** The W3/W4 choice reads `doneOpen` when the refusal lands, not at the press. A row hidden behind `Show all N` (more than 6) counts as on screen only when it's within the shown slice. Otherwise use the toast.
- 🟡 **Floating pane on a phone.** The pane hangs from the ⋯ after the in-row menu closes. Check that `useAnchoredPanel` measures the ⋯ while the menu collapses, and that the tab bar's floor (`--tabbar-h`) and the sticky add bar leave room for it to flip above.
- 🟡 **Focus.** After Delete, or after a row leaves its list, focus goes to the next row's box (N7). When Keep it or Esc closes the pane, focus returns to the trigger (the shipped `restoreFocus` logic, now pointing at the pane's trigger).
- 🟢 **Split logic** is pure (`editSetFinish` with a count, `takeOrigins`) and testable in `edit-lines.test.ts`: split under the line, join the held foil line, rejoin to unchanged, condition carried, `summarizeEdit` pure with `+1 · −1`.
- 🟢 **Foot band.** A layout change in `edit-copies-sheet.tsx` only. Check the last-copy and choose-printing sentences in the band at 360.
- 🟢 **Copy:** three changed strings and one new one (`copy strings.ts`), through /copy-review.
- 🟢 **Registry:** the press-registry row *Notes Mark done, Reopen, Delete* moves from *Design (pending)* to *Instant*, citing this handoff (updated in this PR).
- 🟢 **Parity:** phone and desktop ship in one PR, with the same components at both widths.

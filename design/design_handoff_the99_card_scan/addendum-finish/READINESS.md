# Readiness Review: Card scan addendum, foil or non-foil for each copy

**Verdict:** 🟡 Yellow (buildable as drawn; engineering checks below)
**Audited:** 2026-12-05, against main 88e8ab4
**Plan PR target:** TBD

## Summary

There's no new surface. The change sits on the shipped `AddLine` and `add-lines.ts`, using the shipped `FilterPanel` (Sort ▾) and `FoilMark`. All 8 calls (F1–F8) are drawn at 390 and in the 480 desktop sheet, and every frame is rendered from the proposal diff. Hugh approved it at R4.

## Checks before the build

- 🟡 **FilterPanel inside a dialog.** The phone sheet renders in place inside the Add cards sheet (E3). Check `useInertWhileOpen`, `useScrollLock` and `useBackDismiss` inside the sheet's own `useInertPage` and back-dismiss: Back should close the panel first, then the sheet. Also check that the panel's fixed sheet resolves against the viewport, given the Add sheet's `anim-sheet-in-phone` transform.
- 🟡 **Focus after a split.** After a pick, focus returns to the trigger. If the line becomes ×1, the trigger turns back into a plain toggle chip, so focus needs to land on that chip.
- 🟢 **Splitting logic** is pure (`setFinish` with a count) and testable in `add-lines.test.ts`: split under the line, join a twin, all-of-N folds as shipped, and edit mode unchanged.
- 🟢 **Copy:** one new string (`howManyFoil`), and `afterPrinting` retires. Both go to /copy-review.
- 🟢 **Parity:** phone and desktop ship in one PR, the same component at both widths.

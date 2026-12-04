# Readiness Review: Equal-width chips in the phone Filters drawer

**Verdict:** 🟢 Green
**Audited:** 2026-12-04 (Claude, after Hugh approved R1b)
**Related ticket(s):** none (brief was Hugh's design prompt 4 in the project thread, 2026-12-04)
**Plan PR target:** none needed: one build PR from `scratch-gen/proposal.diff`

## Summary

One rule (EW1 to EW6 in README) for every chip group in the phone Filters drawers: two equal columns at every phone
width, each chip filling its cell, count pinned right, label truncates. It reuses the shipped `SheetChip fill` grid
(H8). Class-only changes to eight shipped files; no new copy, data, state or behavior.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Hugh narrowed scope after R1: drawer chips only. Quick filters, applied chips and desktop panels are untouched.
- ✅ README lists every drawer group that changes and every one that stays, with its file.

### 🎨 Design completeness
- ✅ Drawn at 390 and 360 for Collection, Set page, Decks, Commanders and the one-per-line set list, before and after.
- ✅ Count change, selected, disabled (zero count), long label and a group of one are each shown.

### ✍️ Copy
- ✅ No new or changed strings.

### ♿ Accessibility
- ✅ Targets stay 44 px tall. A truncated label keeps its full accessible name (`SheetChip` `aria-label`; the rack pills' names are their full labels).
- ✅ Roles, keyboard handling and focus order are unchanged.

### 🔧 Build
- ✅ `scratch-gen/proposal.diff` applies to main 781da6f and renders without errors in the harness.

## Checks for the build PR
- No drawer chip changes width when its count changes or when it is pressed.
- Drawer groups are two columns at 320, 360 and 390 (Type and Spares groups no longer drop to one column under 360).
- Deck state's single chip spans the row.

# Readiness Review: Deck page toolbar · R4 addendum (two undrawn states)

**Verdict:** 🟢 Green
**Audited:** 2026-12-04 (Claude, after Hugh approved the addendum canvas)
**Related ticket(s):** R4 handoff #3684 (its READINESS flagged Stats/Notes as undrawn)
**Plan PR target:** none needed: fold `scratch-gen/addendum.diff` into the R4 build PR

## Summary

Draws the toolbar row with Stats or Notes open (provenance line only, left-aligned; no row when Notes has nothing to
say), places the draft note on Shopping's caption line (and nowhere under Stats or Notes), and confirms the 768 stacked
switch is left-aligned. No new copy, data or API.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ All three asks answered: Stats/Notes row at 1440, 1024, 768, 390; the note in Shopping, Stats, Notes at desktop
  and phone; the 768 alignment.

### 🎨 Design completeness
- ✅ Stats and Notes with none at four widths; Notes with notes at 1024 and 390; Shopping with changed rows at 1024 and 390; Shopping
  with none; 768 scrolled down.
- ⚠️ Notes with open notes is drawn at 1024 and 390; it is the same line as Stats at the other widths.
- ⚠️ Shopping's note is drawn at 1024 and 390 only; 1440 and 768 follow the same flex-wrap row.

### ✍️ Copy
- ✅ No new or changed strings.

### ♿ Accessibility
- ✅ DOM order unchanged; no control added or resized, so tap targets hold.
- ✅ When the row returns `null`, the tablist/tabpanel wiring lives in the tab bar (R4 D1), so nothing is orphaned.

### 🔧 Build
- ✅ `scratch-gen/addendum.diff` applies cleanly on top of R4's `proposal.diff` against main 26e73995.
- ✅ `GroupToggle`'s hooks all run before the early return.
- ⚠️ Checked by rendering, not by `pnpm typecheck`/`lint`. The build PR runs the usual gate.

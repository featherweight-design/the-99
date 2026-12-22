# Readiness Review — Guided build addendum: Take cards from your decks? (R4)

**Verdict:** 🟢 Green
**Audited:** 2026-12-22 (self-assessed against main)
**Related ticket(s):** build PR on branch guided/pull-from-words

## Summary
One box on the shipped Cards step, built from shipped parts (the option card's border, the equal-width chip grid of EW1, switch chips). The data is one owner-scoped read riding the commander read; the run already prices a held copy free when the player allows it.

## Per-dimension findings
### 🗺️ Scope clarity
- [✅] Calls B1 to B6 and P1, approved R4.
### 🎭 State coverage
- [✅] None selected, selected, words preselect, phone fold and unfold, desktop all, no decks; phone and desktop.
### 🔌 Data contract
- [✅] `pullDecks` on the commander read answer; `pullDeckIds` on the picks, re-checked at the start.
### 🧱 Codebase fit
- [✅] Copy in `guidedBuildCopy.sheet.cards.pull`, reachable in the copy editor (plain text and a `+ {n} more` template). US English.
### ♿ Cross-cutting
- [✅] Chips are `role="switch"` with `aria-checked`; the box is a labelled group; keyboard ring per the focus rule.
### ⏰ Drift from reality
- [✅] Rendered from the build branch.

## Gaps requiring a Design round-trip
None. Hugh will revisit the copy in his copy audit.

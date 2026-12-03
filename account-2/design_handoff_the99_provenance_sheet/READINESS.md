# Readiness Review — How we make these decisions (8.5 sheet)

**Verdict:** 🟡 Yellow (Design-side note; a cold audit may replace it)
**Reviewed:** 2026-12-03
**Related ticket(s):** walkthrough item 8.5 (follow-up)
**Plan PR target:** TBD

## Summary
One sheet redrawn: `ProvenanceSheet` in `src/components/decks/provenance-panel.tsx`. Same chrome, width and opener; the lead
becomes three group intros, each input a box with its finding mark, misses in dashed wells, Game changers the one box
without one. No backend, data, routes or migrations.

## Notes for the plan
- ✅ **No backend.** Presentational only; every figure is already in the copy constants.
- 🟡 **Mock hooks.** `scratch-gen/copy-and-harness.diff` carries render hooks (`(globalThis as any).__X`) in
  `use-deck-profile.ts`, `synopsis-state.ts`, `use-opening-gate.ts`: do not ship them. Only the copy keys in
  `deck-analysis.ts` and `provenance-panel.diff` are the change.
- 🟡 **Figures (D5).** The mock wraps figures with a regex; the build should mark them in the copy (template parts) so a
  copy edit cannot silently lose or gain emphasis.
- 🟡 **Tests.** Tests that read `copy.provenance.lead` or the row markup (`dl > div`) need updating; keep `data-testid="provenance"`.
- 🟡 **Copy.** `leadHead`/`leadExact`/`leadWorked`/`leadTutors` split the shipped lead; `fromKicker`, `missesKicker` are DRAFT for `/copy-review`.
- ✅ **No verdict marks.** No color, ✓ or warning mark on any row.
- ✅ **Mobile + desktop parity** drawn (S1–S5).

# Readiness Review — Two-cost cards: one row per face (R1)

**Verdict:** 🟢 Green
**Audited:** 2026-12-21

## Summary

Buildable on main as drawn. `scratch-gen/proposal.diff` applies to current src and touches one file
(`card-modal-sheet.tsx`); it uses only existing pieces: `ManaCost` (mana-pips.tsx), `printedNameOf`,
`spokenFullManaCost` (lib/copy/card-surfaces). No data, schema, route or copy change. No new press, so no
press-registry row. Phone and desktop ship together in one PR.

## Notes for the build
- Heading accessibility: the costs inside the h3 must stay `aria-hidden` so the dialog's label (`titleId`) is the name
  alone; the spoken cost follows the heading.
- `probe:mana-symbols` measures the cost's top against the title's: with face rows the first row's cost sits on the
  title's first line, so the check should hold; confirm in CI.

## Addendum R2 (public pages), 2026-12-21: 🟢 Green
`proposal-public.diff` applies to main; `check:public-reads` passes (page-shell imports only the pure face-rows lib).
No data, route, copy or press change.

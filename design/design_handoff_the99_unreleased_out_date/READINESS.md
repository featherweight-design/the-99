# Readiness Review — Preview cards say when they come out (R1)

**Verdict:** 🟢 Green
**Audited:** 2026-12-19
**Related:** fix PR #3965 (cards.unreleased, merged a3b2949b)

## Summary

Buildable on main a3b2949b as drawn. `proposal.diff` applies to current src and names only things that exist:
`cards.unreleased` (migration 0309), `fitsGate` in `src/lib/collection/card-detail.ts`, `loadPublicCard` in
`src/lib/public/card.ts`, `preconsCopy.upcoming.when/until`, `preconDate`, `countdown` (`lib/precons/arrivals`). No
schema change: the date is a subquery over `printings` + `sets` (both indexed on the join keys) run only for an
unreleased card. No new press, so no press-registry row. The public page stays cacheable (no countdown, O3).

## Notes for the build
- `loadPublicCard` must add the same `out_on` read (the proposal diff only adds the type field and the render).
- Tests: `fitsGate` returns `outOn` only with `unreleased`; card-modal-sheet draws `modal-out-date` and not
  `modal-not-legal` for an unreleased card; public card page fact reads "Out {date}".

# READINESS: GREEN (approved by Hugh 2026-12-09 9:33 PM MT, R2)

- Every value is an existing motion token; no new colour, copy beyond foil tooltip/spoken strings (listed in README F5).
- Phone + desktop parity: wash in tab bar and rail (touch + pointer); header motion is phone-only by nature; foil at 390 + 1300 tiles and rows.
- 0.5 dim rule untouched; nothing waiting dims.
- Depends on: engineering's nav lag fix, already on main (#3835 `useHighlightedPath`); the pill reads it, no new store. The header/deck-bar gap is closed by H3 R2 (layout-effect offset + translate on the header clock, 0px measured); engineering's separate gap fix should take this mechanism rather than a `top` transition.
- Build notes: `NavPill` measures slots in a passive effect (the bar's ref attaches after its children's layout effects). nav.test.tsx's "no transition" test is about the lock well and still holds. Tests to update: quick-return constants (AWAY_MS 200, BACK_MS 320), foil-mark copy, grid/rows foil glint tests (card-wide rule), builder-tabs hide thresholds.
- proposal.diff is a reference implementation run in the render harness; not typechecked or linted in the repo.

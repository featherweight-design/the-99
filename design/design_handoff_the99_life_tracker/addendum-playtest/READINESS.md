# Readiness Review: Life tracker addendum, first-playtest fixes

**Verdict:** 🟢 Green (approved by Hugh 2026-12-05, R5)
**Audited:** 2026-12-05, against origin/main b847755. Every frame was rendered from that commit with `scratch-gen/proposal.diff` applied, and Hugh tested the same build in the playable prototype.
**Plan PR target:** one tracker PR: `panel.tsx`, `sheet.tsx`, `spine.tsx`, `setup.tsx`, `play-surface.tsx`, `icons.tsx`, `engine.ts`, `copy/tracker.ts`, `globals.css` and their tests. Phone and tablet ship together.

## Summary

Client-only. No schema, server, switch or token change. One engine change (the `turns` leaf, `GameConfig.turns`,
`GameState.turns` and `SeatState.seen`), replayed from the log like every other leaf, so old logs replay unchanged
(turns default on, `seen` starts empty). `proposal.diff` is a working build; treat it as a reference and write the build to the house rules.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Eight calls in the README, each drawn on a phone (390 × 844) and an iPad (1180 × 820), 4 and 6 seats.
- ✅ Out of scope: the Maybeboard notes from the same playtest (another thread).

### 🎭 State coverage
- ✅ Turns on and off, at setup and mid-game; the Menu open across the switch.
- ✅ Quick stepper from a chip and from a folded +N row; closing by tap-off, chip, ✕ and Escape.
- ✅ Counters at 0 after use; pending gains and losses together; life crossing 10 and 100.
- 🟡 A life past 99 widens the box by one figure, so the figures step out once at 100. Accepted.

### 🔌 Data contract
- ✅ Engine only (above). `localStorage["the99.tracker.turns"]` remembers the setup choice per device.

### ✍️ Copy
- New strings in `trackerCopy`: setup `turns`, `turnsTrack`, `turnsOff`, `turnsOnLine`, `turnsOffLine`; strip `turnsRow`,
  `turnsLine`, `stepAria`; history `turns`; sheet `everyone`, `everyoneAria`, `opponents`, `opponentsAria`. Run `/copy-review` in the build.

### ♿ Accessibility
- ✅ The Track turns row is a `menuitemcheckbox` with the app's switch. The stepper is a labelled group; its chip carries `aria-expanded`.
- ✅ Every new target is 44 px or more. The tap flash is colour only and plays under reduced motion; motion is `motion-safe`.
- 🟡 Without the halo, the ±N relies on the life number's text shadow over bright art (Hugh's call, R3). Check on the
  lightest commander art in the build.
- 🟡 Tap-off swallows one click in the capture phase for 700 ms at most; check that it never eats a later real tap on iOS Safari.

### 🧱 Build notes
- `useTapOff` (panel.tsx) replaces the quick look's and stepper's own outside-press handlers.
- The damage hold lives in the sheet's `Stepper` (`hold` prop) and commits one `damage` action with the run's delta.
- Remove the `HALO` export and its test with the green/red figure classes.

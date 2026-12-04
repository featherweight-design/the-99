# Readiness Review: Deck page toolbar width

**Verdict:** 🟢 Green
**Audited:** 2026-12-04 (Claude, after Hugh approved R1)
**Related ticket(s):** none (Hugh's design prompt; `scripts/probe-deck-locks.mjs` T1)
**Plan PR target:** none needed: one build PR from `scratch-gen/proposal.diff`

## Summary

On desktop, the deck page toolbar decides how it fits by its own width. From 1,320 px it is one line with the draft
note, as shipped. From 1,180 to 1,319 px it is one line and the note steps out, as on the phone. Below 1,180 px it is
two lines, broken between the clusters, with the note back on line 2. There is no new copy, data or API. One component
and the probe change.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ The brief's 1300 and 1024 widths each have a board (`At-1300`, `At-1024`). Its question (fold, shorten, menu) is
  answered in W3 to W5: the note folds, nothing shortens, nothing moves into a menu.
- ✅ Phone is out of scope and untouched (`md:`-scoped classes).

### 🎨 Design completeness
- ✅ Drawn at 1440, 1300, 1280, 1180, 1024 and 900, before and after at 1300 and 1024.
- ✅ The act cluster's other states are drawn at 1300 and 1024: Keep all asking, and Lock cards mode.
- ⚠️ The band lines are fixed numbers measured with two-digit counts. A three-digit All count adds about 8 px; the 1,320
  line has 4 px to spare on Hugh's measured row (Q2). T1b catches the two-line band; the note band is not asserted.

### ✍️ Copy
- ✅ No new or changed strings.

### ♿ Accessibility
- ✅ Reading order is unchanged on one line. On two lines the visual order (tabs, reading cluster, act cluster) differs
  from DOM order (tabs, act, reading), because `order-last` moves the act cluster. Tab order follows the DOM, the same as
  the phone rows already do with `order`. The draft state stays in the list caption and group notes when the note hides.

### 🔧 Build
- ✅ `scratch-gen/proposal.diff` applies cleanly to main 2f67e8c. With `render-hooks.diff` it reproduces the frames.
- ⚠️ The diff was checked by rendering, not by `pnpm typecheck`/`lint`: the scratch render tree can't typecheck. The
  build PR runs the usual gate.
- ⚠️ Tailwind 4's `@max-[1180px]` compiles to `width < 1180px`, and `@min-[1320px]` to `width >= 1320px`. The variants stack
  as `md:@max-[1180px]/deckbar:…`, which the render's CSS build confirmed.

## Checks for the build PR
- `probe-deck-locks` T1 at 1300: one line. T1b at 1024 and 1280: two lines, act cluster on line 2.
- Keep all's question at 1300 stays on one line. Lock cards mode at 1024 keeps Done in place.
- Resize slowly from 1500 to 800: the note leaves at 1,320 toolbar width, and the act cluster drops to its own line at
  1,180, never the reading cluster.

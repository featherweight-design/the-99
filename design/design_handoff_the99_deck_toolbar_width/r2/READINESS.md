# Readiness Review: Deck page toolbar width · R2 (under 880)

**Verdict:** 🟢 Green
**Audited:** 2026-12-04 (Claude, after Hugh chose to hand it off)
**Related ticket(s):** follow-up to #3660 (R1 handoff) and #3665 (its build)
**Plan PR target:** none needed: one build PR from `scratch-gen/proposal.diff`

## Summary

Under 880 px the toolbar keeps the R1 two-line rule down to 700 px, then wraps the reading cluster under the well for
three lines at 654–699 (768 to 813 windows). The hairline is gone under 1,180, and the note stands down while Keep all
asks under 700. The phone handover stays at `md`. There is no new copy, data or API. One component and the probe change.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ The brief's asks map to calls: positions and line count (N1, N2), phone handover (N5), sizes, tab order.
- ✅ 880 and up is unchanged (N6). The phone is unchanged.
- ⚠️ "640 to 879" was read as toolbar widths; a 640 window is the phone layout (README, Source of truth).

### 🎨 Design completeness
- ✅ Drawn at 994, 880, 814, 768, 767 and 640, before and after at 880 and 768, plus Keep all asking and Lock cards mode at 768.
- ⚠️ The line count below 700 follows the natural wrap, so a deck whose counts are wider moves the two-to-three-line
  point by a few px. Only the note rule (N3) is a fixed line.

### ✍️ Copy
- ✅ No new or changed strings.

### ♿ Accessibility
- ⚠️ Visual order differs from DOM order on two and three lines (the act cluster draws last), the same as #3665 ships
  at 880–1,179. Tab order stays the one-line order.

### 🔧 Build
- ✅ `scratch-gen/proposal.diff` applies cleanly to main b499b75.
- ⚠️ Checked by rendering, not by `pnpm typecheck`/`lint`. The build PR runs the usual gate.

## Checks for the build PR
- 768: three lines in the order well, reading, act; no hairline. Keep all asking hides the note and stays one line.
- 880 and 814 windows: two lines, as at 1024.
- 767: the phone's rows, unchanged.

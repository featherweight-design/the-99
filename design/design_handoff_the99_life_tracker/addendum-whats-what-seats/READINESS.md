# Readiness Review: Life tracker addendum, What's what at every seat count

**Verdict:** 🟢 Green for a build once Hugh approves R1 (not yet approved)
**Audited:** 2026-12-04, against origin/main d46763b. Every frame was rendered from that commit with `scratch-gen/proposal.diff` applied.
**Related:** `../addendum-whats-what/` (approved; this round replaces its call 6 and its header card)
**Plan PR target:** one tracker PR: `whats-what.tsx`, `guide-place.ts` and their tests. Phone and tablet are in the same PR.

## Summary

The change is client-only and lives in one component. No schema, server, switch, token, copy string or storage change.
`proposal.diff` is a working build of the rule, and the boards are screenshots of it, not mocks. Treat it as a reference
and write the build to the house rules.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Five calls and the rule G1–G5 are in the README. Every seat count is drawn on a phone (844 and 664 tall) and a tablet.
  Edges adds an upright tablet, a 375 × 560 phone and phone 3 along one side.
- ✅ Out of scope: first open (the same rule with fewer controls), partner panels and desktop (classed as a tablet).

### 🎭 State coverage
- ✅ The README's audit covers all 18 offered layouts at 4 phone sizes and 3 tablet sizes. G1 held on all of them.
- 🟡 The board re-measures on resize (the shipped ResizeObserver plus window resize), so turning a tablet re-places
  everything. The build should keep that.

### 🔌 Data contract
- ✅ None.

### ✍️ Copy
- ✅ No new strings. Each row uses `trackerCopy.whatsWhat[id][0]` with `[2]` on a phone and `[1]` on a tablet, as callouts did.
  The intro moves to the card's foot and is dropped when the card is tight (the ✕, Esc and tap-anywhere still close).
  Per Q3 the strings are still placeholders for `/copy-review` during the build.

### ♿ Accessibility
- ✅ The list is an `<ol>`, and the pins are `aria-hidden` (the order is in the list). Focus stays on the ✕ as before.
- 🟡 A card that scrolls (G4.6, phones under about 600 px tall) needs `overscroll-behavior: contain` (as drawn), and its
  scroll must not count as a tap that closes the guide. Check on a real iPhone SE.
- ✅ Contrast: pin digits are `--bg` on `--accent`, the same pairing as the End turn press.

### 🧱 Build notes
- `guide-place.ts`: `freeRun` is new. `placeRow` and `rowLabelWidth` are no longer used: remove them and their tests.
  `placeLabels` stays, and callouts still use it.
- `whats-what.tsx`: the proposal measures card heights from an invisible copy of the card's parts (`data-ww="measure"`).
  Keep the measure in one place, so the card and its measure can't drift apart.
- Drop `window.__wwAudit` from the build. Port its G1 check into a test over fixed rects instead: one per tier (one
  card, split, dense, flow, scroll) using the rects the audit recorded.
- Pins: `size-[22px]` phone and `size-[26px]` tablet, Plex Mono 600, `shadow-[0_0_0_2px_var(--elevated)]`.
- Not covered by this round: the strip buttons keep their size while the canvas scales down on short screens (a 664 px
  board draws 48 px buttons in a 44 px column). That is the shipped strip's behaviour, so it is left as it is. It is why
  short phones are tight.

### 🧪 Verification
- After the build, render the Seats-* boards' fixtures (`scratch-gen/final.json`) and the audit (`audit.json`) with
  `shot.mjs`. Every report entry should show `hits: []`.

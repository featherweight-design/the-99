# Readiness Review: Loading and busy states

**Verdict:** 🟢 Green
**Audited:** 2026-12-04 (Claude, after Hugh approved R2)
**Related ticket(s):** none (brief was Hugh's design prompt 5, from `docs/superpowers/plans/2026-12-03-walkthrough-followups.md`: 3.12, 8.4, 12.10, #3610)
**Plan PR target:** none needed: one build PR from `scratch-gen/proposal.diff`

## Summary

Four loading and busy states under the never-wait rule (3.12). The Analysis tab gets one fixed-size skeleton for
opening and the first Analyze press, which replaces `OpeningLoader`. A phone press slides the tab row back into view.
Moments get a 6 s dwell and a readable ✕. Start the deck's busy edge is confirmed, with an ink fix so it shows on primary
buttons. There is no new copy, data or API. The changes touch eight files, two of them new.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Each of the brief's four items maps to calls (A1–A6, M1–M6, S1) and to boards. Hugh's R2 asks map to the Moments
  re-shoot and F1–F5.
- ✅ Unchanged states are named: failed first read (empty state + Try again), re-analysis banner, OpeningLoader's timings.

### 🎨 Design completeness
- ✅ Drawn at 390 and 1300, before and after: opening (wait, loader), first press (reading, writing), loaded, failed.
  Moments are shown arriving, held through a stray press and a partial scroll, and closing. Start the deck is shown
  idle, busy (with a zoom on the edge), failed and loaded.
- ✅ Skeleton box heights were measured against the loaded tab: every box top is within 1 px at both widths.
- ⚠️ The skeleton heights are fixed numbers from the fixture deck (Ghalta). A deck with many findings grows inside
  the findings box only, below the fold, as A2 says. The build keeps the numbers as constants beside the skeleton.

### ✍️ Copy
- ✅ No new or changed strings. Band titles and status lines come from `deckAnalysisCopy` and `deckBenchmarksCopy`.

### ♿ Accessibility
- ✅ The ring's line is `role="status"`. Focus moves to the panel after the press (F4), with no second scroll.
- ✅ The scroll is instant under `prefers-reduced-motion` (F3).
- ✅ The moment ✕ keeps its 44 px hit. Esc still closes. Its ink contrast rises (`--fg-muted`).
- ✅ The busy edge stays decorative. `aria-busy` and the steady label carry the state.

### 🔧 Build
- ✅ `scratch-gen/proposal.diff` applies cleanly to main 7013f30. Together with the render hooks, it reproduces the
  rendered frames byte for byte.
- ⚠️ The diff was checked by rendering, not by `pnpm typecheck`/`lint`: the scratch render tree can't typecheck. The
  build PR runs the usual gate.
- ⚠️ F5: the reference wires `revealTabPanel` into `requestAnalysis` only. The build should confirm that Try again,
  Analyze from Notices and Top off reach it, or should call it there.

## Checks for the build PR
- Opening a stored reading on a slow connection: no box moves when the reading replaces the skeleton (390 and 1300).
- Phone: scroll down the deck page, press Analyze. The tab row slides back to the top. With reduced motion it jumps.
  When the row is already on screen, nothing scrolls.
- A moment survives a press elsewhere and a partial scroll for 6 s. Its own control, ✕ and Esc close it at once. No
  moment appears over the Analysis skeleton.
- Start the deck's busy strip is visible on the primary (cream) button in both themes.

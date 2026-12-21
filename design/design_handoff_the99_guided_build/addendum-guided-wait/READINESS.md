# Readiness Review — Guided build addendum: the v2 wait, the gate, How it works, 3 credits (R1 to R5)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21 (self-assessed against main ffcadf42; a cold READINESS audit may replace it)
**Related:** backend shipped in #4054 (stage + stage_facts, `GUIDED_V2_UNITS`, behind `GUIDED_V2_ENABLED`) and #4055 (deck writes refused while a drafted run pends). The build PR follows this one.

## Summary
Every frame is the shipped UI with `scratch-gen/proposal.diff` applied, so the build is that diff rebased onto #4054 plus the gaps below. No new control: the gate is the dialog's frame as a page, the menu row is a shipped `DeckCardOverflow` row, the intro is Help me choose's panel.

## Per-dimension findings
### 🗺️ Scope clarity
- [✅] W1 to W6, P1, P3, P4, G1 to G5, M1 to M3, H1 to H4, A1 to A2, N1 to N4; Q1 to Q3 answered. Superseded calls named (P2, P5, R4's chip).
### 🎭 State coverage
- [✅] Wait at every step, slow, lost; gate running and Ready; menu row and overview window; intro open/folded, with and without art; credits rows.
- [🟡] Failed run in the gate and the no-stage v2 wait: described (STATES.md), drawn only in earlier rounds.
### 🔌 Data contract
- [✅] `stage` / `stageFacts` shipped (#4054, migration 0315).
- [🟡] `guided_builds.ready_seen_at` (new, migration 0316) + `markGuidedSeenAction`; the intro's account mark (seen a v2 build or hid it) needs a home; the commander's `artCropUri` must ride into the sheet.
### 🧱 Codebase fit
- [✅] Shipped parts only; copy in copy files (DRAFT until /copy-review). US English, no em dashes.
### ♿ Cross-cutting
- [✅] One live region for the steps, the clock silent; gate title is the page's h1; menu row `aria-haspopup="dialog"`; Reduce Motion holds the firefly and pending mark; 44px targets.
### ⏰ Drift from reality
- [✅] Names resolve on main ffcadf42 (stages.ts identical to the proposal's).

## Gaps requiring a Design round-trip
None.

## Eng-side clarifications
1. The cost copy follows the switch: 3 credits wherever the reader's `GUIDED_V2_ENABLED` is on (`GUIDED_V2_UNITS`); v1 stays at 2 while it is off. The landing page (no reader) follows the app-wide default.
2. The gate's result page and the overview window sit outside the deck shell's `CardDetailProvider`: each brings its own, so the plan's cards open details.
3. `gateShows`: kind `draft` and (running or not yet seen). `markShows`: kind `draft`, done or short, seen. A pending run older than the #4055 window no longer blocks writes; the gate still shows it until it settles.

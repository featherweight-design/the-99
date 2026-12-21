# Readiness Review — Guided build addendum: Ready trust + commander read themes (R1b)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21 (self-assessed against main edead354; a cold READINESS audit may replace it)
**Related ticket(s):** this PR (design/guided-ready-trust-handoff); backend in the guided build v2 thread (PR #4035 commander read; facts jsonb in the v2 wiring PR)

## Summary
Drawn over the shipped `GuidedRunDialog` and `GuidedSheet` with shipped parts only. The UI is buildable as drawn; it waits on data the v2 thread stores (E1, E3). v1 runs change only by the bracket mark.

## Per-dimension findings
### 🗺️ Scope clarity
- [✅] Rulings R1 to R5, S1 to S5; Q1 to Q3 answered; gaps E1 to E4.
### 🎭 State coverage
- [✅] Ready: roles closed, a role open, phone and desktop. Strategy: read, removed, three themes, reading, next step; phone and desktop.
- [🟡] No themes, failed read, owned-only and budget money rows, no-facts run: described (STATES.md), not drawn.
### 🔌 Data contract
- [🟡] Commander read shape is PR #4035 (S2 notes are sentences, drawn as labels). Weighed facts not stored yet (E1).
### 🧱 Codebase fit
- [✅] No new control: chips are `FilterChipPill`, cards are the shipped option card, role tiles are buttons with the option card's on/off look, marks are `BracketMark` and `StrategyIcon`.
- [✅] Copy in a strings file, DRAFT until /copy-review. US English, no em dashes.
### ♿ Cross-cutting
- [✅] Role tiles `aria-expanded`; chip × named `Remove {label}`; the reading line `role="status"`; unavailable cards native disabled with a reason line that never dims.
- [✅] 44px touch targets on the phone (tiles, chip × hit, + Add cards).
### ⏰ Drift from reality
- [✅] Names resolve on main edead354.

## Gaps requiring a Design round-trip
None.

## Eng-side clarifications
1. Weighed rows are conditional (words, critic); the money row varies by pool mode (STATES.md).
2. A theme with a null key draws no icon in its chip; the Themes fact then leads with the strategy icon of `strategyKey`'s fallback.

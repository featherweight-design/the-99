# Readiness Review — Guided build addendum D9, words read back as chips (R1b)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-20 (self-assessed against main 3706d2fa; a cold READINESS audit may replace it)
**Related ticket(s):** this PR (design/guided-words-read-handoff); backend in the guided build v2 thread

## Summary
Drawn over the shipped `GuidedSheet` with shipped parts only (`FilterChipPill`, `PendingMark`, the unavailable press, the `--warning` line). The UI is buildable as drawn and inert until state is passed. The weight is the read itself (server action, Haiku call, label writer, identity drop) and the create carrying `words`, which the v2 thread builds (E1 to E4).

## Per-dimension findings
### 🗺️ Scope clarity
- [✅] Rulings C1 to C13, Q1 and Q2 answered, gaps E1 to E5.
### 🎭 State coverage
- [✅] Typed, reading, chips, removed, set limit, nothing understood, failed, past the limit; phone and desktop.
- [🟡] All chips removed is described (STATES.md), not drawn.
### 🔌 Data contract
- [🟡] Shape agreed between threads (E1); server read and picks.words land in the v2 thread's PRs.
### 🧱 Codebase fit
- [✅] No new control. `FilterChip` gains one optional field (`removeAria`).
- [✅] Copy in a strings file, DRAFT until /copy-review. US English, no em dashes.
### ♿ Cross-cutting
- [✅] Chip × named `Remove {label}`; rows are labelled lists; the block is `aria-live="polite"`; the failed line is `role="alert"`; text presses have a coarse-pointer hit box.
- [✅] Waiting never dims; the confirm press is unavailable (not waiting) while reading, with a reason line.
### ⏰ Drift from reality
- [✅] Names resolve on main 3706d2fa.

## Gaps requiring a Design round-trip
None.

## Eng-side clarifications
1. A read in flight when the words change is discarded (`wordsKey`).
2. Try again on `off` (model calls switched off) may be hidden; treat as C8 either way.

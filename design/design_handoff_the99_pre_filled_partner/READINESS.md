# Readiness Review — Partner slot on the pre-filled New deck screen

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21 (cold read against main 37fe2194; frames, code and docs read; nothing run)
**Related ticket(s):** none named in the handoff
**Plan PR target:** TBD

## Summary
Buildable as drawn. `proposal.diff` passes `git apply --check` on main, and `createDeck`, the Guided offer, the commander read and the fill already accept a partner. No Design round is needed. Eight engineering clarifications remain; C1 matters most, because the sheet as proposed cannot be pinned by the new sheet-height guard.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ One screen, one slot, one sheet. Backgrounds are out, as in New deck's picker. Nothing is open or tentative.

### 🎭 State coverage
- ✅ Empty, sheet, filled, long list, one match and no match are drawn at 390 and 1300.
- 🟡 Not drawn, but settled by words or shipped patterns: no partners owned (P9), Guided row re-reading (P7, K1), picks line (P6), hand-off (P8).
- 🟡 Unstated: a failed partner-list read (C6), and the slot while the create is in flight (C4).

### 🔌 Data contract
- ✅ `listOwnedLegalCommanders` returns every field the rows need. `createDeck` re-checks the pair and uses a 98-card body.
- ✅ The hand-off's bracket read and the words read have no partner input on main; the diff adds and validates both.
- 🟡 A carried pick can be the chosen partner, which makes P6's count wrong (C3).

### 🧱 Codebase fit
- ✅ Reuses `PartnerSlot`, `SocialModal`, `SearchField` and the picker's row, moved to a shared file. No new token.
- 🟡 `steady={searched}` conflicts with `sheet-height.test.ts`, which accepts only a bare `steady` (C1).
- 🟡 `handOffTrial` now takes an array; `trial.test.ts` still passes one commander (C7).

### ♿ Cross-cutting
- 🟡 The first pick unmounts the button that opened the sheet, so focus has nowhere to return (C2).
- 🟡 The pair's Guided read starts at once, without the picker's 250 ms settle (C5).
- ✅ The partner list is read only when the commander can pair. Analytics events are unchanged; none are asked for.

### ⏰ Drift from reality
- ✅ Every named file exists, and the frames are from current main. The sheet heights agree with `SocialModal`'s classes and the height doc (86% phone, 640px desktop).

### 📝 Decision log
- ✅ Locked calls, new copy and Hugh's approval are recorded.

## Eng-side clarifications (Yellow only)
- C1 Sheet height: split the searched sheet into its own function with a bare `steady` and add it to `HELD` with `within`; the short sheet stays fitted (S1, S3). Heights stay as drawn.
- C2 Focus: pass `returnFocusRef` to a stable target on the visible slot, so a first pick lands on the filled slot (Change); do the same after Remove (Add a partner). Two slots are mounted, so skip the hidden one.
- C3 Picks: when the partner is also a carried pick, leave it out of the picks block, the count and the guided keeps, since `createDeck` drops it. Never print a count below 0 empty slots (99 picks beside a pair gives -1).
- C4 Create in flight: the diff ignores slot presses silently. Give the slot's presses `aria-disabled` with their look kept, never dimmed (K1, K4).
- C5 Guided re-read: use the picker's `OFFER_SETTLE_MS`, since Server Actions queue ahead of Create. While it reads, a Guided pick shows and creates as Free build, then returns, as in the picker (N7).
- C6 Failed partner-list read: draw no slot and report it, as the diff does and as the picks and Guided reads on this page do. Record it, because it looks the same as the bug being fixed.
- C7 Tests: update `trial.test.ts` for the array; cover the slot, sheet, pair create, bracket read and page read.
- C8 Press registry: add a row for Add a partner, Change, Remove and a partner row (Instant, local state), and extend the Guided-row entry to `create-pre-filled.tsx`.

## Decisions inherited
- P1 to P4 as drawn; the sheet follows `docs/agents/sheet-height.md` (Hugh, 2026-12-21).
- A partner is never required. It goes with every build kind, and picks and the hand-off stay.
- Search appears past six partners. A refused create shows where it does today.

## Resolved by engineering (2026-12-21)
- C1 to C8 are taken as written. C1: the searched sheet is its own function with a bare `steady`, listed in `HELD`.
- C6: a failed read draws no slot and is reported to Sentry as `deck.partner-list`.

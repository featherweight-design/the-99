# Readiness Review — Guided build addendum D8, typed direction (R1)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-04 (self-assessed against main a637d46; a cold READINESS audit may replace it)
**Related ticket(s):** this PR (design/guided-typed-direction)

## Summary
R1 is drawn over the shipped `GuidedSheet` and `GuidedRunDialog` with the field from Help me choose's *Anything else?* (`TaggedBox`, `useTaggedField`, `READ_WORDS_MAX_CHARS`, `READ_TAGS_MAX`). Buildable as drawn. The weight is the engine: the guided run sends no free text today, so the words need `playerText`, a column on `guided_builds`, and tag resolution (E1 to E3).

## Per-dimension findings
### 🗺️ Scope clarity
- [✅] Rulings C1 to C12, gaps E1 to E7, open questions answered by the recommendations (LGTM).
### 🎭 State coverage
- [✅] Empty, typed, at the cap, pre-filled, confirm, wait, ready, short, failed, ready without words; phone and desktop.
- [🟡] Desktop short and no-words Ready derive from the phone twins; undrawn states named in the README.
### 🔌 Data contract
- [🟡] E1 `playerText` + `PLAYER_TEXT_SYSTEM_RULE` on the upgrade prompt path (AGENTS.md rule); E2 `guided_builds.direction` (nullable text, migration); E3 tag resolution as Tuning's request.
### 🧱 Codebase fit
- [✅] No new control: the shipped TaggedBox, `from your answers` mark, Help me choose's *You wrote*.
- [✅] Copy in a strings file, DRAFT until /copy-review. US English, no em dashes.
### ♿ Cross-cutting
- [✅] Label, ⓘ and caption tied to the textarea (`aria-describedby`); Edit press has its own accessible name; 44px coarse hit box.
- [🟡] Prompt size: 800 characters inside `UPGRADE_INPUT_CEILING_TOKENS`; confirm in the plan.
### ⏰ Drift from reality
- [✅] Names in the README resolve on main a637d46.

## Gaps requiring a Design round-trip
None.

## Eng-side clarifications
1. The prompt states that the strategy outranks the words (C3, Q1).
2. A retry resends `direction` via `picksOfRun` (C10).
3. `CreatePreFilled` holds the words across sheet closes (C11, E7).

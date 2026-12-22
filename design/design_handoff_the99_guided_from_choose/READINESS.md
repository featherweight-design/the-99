# Readiness Review: Guided build from Help me choose, and no bracket choice on New deck

**Verdict:** 🟡 Yellow (the cold read was 🟠 Orange on G7's frame, since corrected)
**Audited:** 2026-12-22 (cold read against main d325294c; frames, code and docs read; nothing run)
**Related ticket(s):** none
**Plan PR target:** the build PR

## Summary
G1 to G6 can be built as drawn. The first G7 frame showed New deck with Free build selected instead of the Strategy step. It was
re-shot on phone and desktop, and Hugh approved it. Server work matters most: today a run is refused when no strategy is offered (C1),
and the kept themes never reach the draft when the read fails (C2).

## Per-dimension findings
### 🗺️ Scope clarity
- ✅ Results rows, the server path for a bracket buy and Guided v1 stay as they are. New deck's own picker shares G1 and G7.
### 🎭 State coverage
- ✅ Both failed-read states are drawn on phone and desktop. 🟡 Bracket read pending or failed: shipped patterns (C5).
### 🔌 Data contract
- 🟡 `beginGuidedV2` and `beginV2` refuse a pick that is not an offered strategy (C1). `runThemes` runs without a read but its result never reaches the prompt (C2).
- ✅ The commander's EDHREC tags are stored with slug, label and count, so an answered theme is checked with no new table.
### 🧱 Codebase fit
- ✅ Shipped parts and tokens only. 🟡 The sheet reads a failed read as the single pick (C3).
### ♿ Cross-cutting
- ✅ Focus after Try again is specified. The read cache is keyed on the offers, so commanders whose offers change are read once more.
### ⏰ Drift from reality
- ✅ Every named component exists, and nothing it touches changed since 40edbf35.
### 📝 Decision log
- ✅ Recorded, with nothing left open.

## Eng-side clarifications
- C1 One server read, `commanderThemes`, admits a stored tag or the commander's own creature type, worded by us. A plain theme of the read is checked against the cached read, with no call.
- C2 With no read, the kept themes stand in as a read that holds only them, so the draft and the critic see them.
- C3 A failed read with answers uses the chips. With offers and no answers it keeps the single pick. Next needs one kept theme.
- C4 Answers come first in the order asked, then the read's themes, one per key or name, three at most.
- C5 Create keeps its busy edge while the bracket read is out. A failed read keeps today's line and the bracket asked for.
- C6 When no buy could reach the bracket either, the shipped line with its own reason stays, and the create is as today.
- C7 Try again stays when the day's reads are used up: the same line comes back. Not worth its own state at 30 a day.
- C8 Slugs renamed: `lands-matter`, `plus-1-plus-1-counters`, `minus-1-minus-1-counters`, `card-draw`, `enchantress`, `group-hug`. The seventh dead key, `counters`, goes.
- C9 An any-of theme with no figure on the hand-off is not carried. If that figure's read failed, no answer carries and the read stands alone.
- C10 The answers block and its subtitle draw for Free build and Guided build, not for Just the commander.
- C11 Records: a press-registry row for Try again, `bracket.md`, `held-copies.md`, and the bracket choice's tests replaced.

## Decisions inherited
- Only credits turn Guided build off on v2 (Hugh, 2026-12-22). The bracket choice is gone.
- The server never trusts a theme label from the page.

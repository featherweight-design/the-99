# Readiness Review — Tuning intro (addendum R5c)

**Verdict:** 🟡 Yellow
**Audited:** 2026-11-28 (against `origin/main`)
**Related ticket(s):** design PR (addendum to `design_handoff_the99_tuning_hub`)
**Plan PR target:** TBD (one PR: `TuningIntro`, its copy file, one `user_prefs` column, one server action)

## Summary

Buildable as drawn. One new panel on the Tuning landing; every step's state reads data the landing already holds
(the deck count, the shell's games, the held strategy focus, the hub's Suggested changes tile). Phone and desktop are
drawn for every state. The gaps are engineering decisions with a shipped precedent (Help me choose's intro), so none
needs a Design round. G4 (cost wording) is explicitly out of scope.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Landing only; The deck's strategy, the tiles, the tools and the How it's playing footer unchanged (Q3 A). No cost copy change (Q4 B). Q1 to Q4 settled.

### 🎭 State coverage
- ✅ First visit, no games, strategy chosen, after a run, folded, opened again, each step in each state (`States`), phone 390 and desktop.
- 🟡 List under or over 99 is drawn on `States` only (step 1 Next); the press switches to `Proposed cuts ›` over 99.
- ✅ The hub's read pending: draw the panel from what the shell holds; step 4 reads Then until `HubTiles` answers (no flicker to Done).

### 🔌 Data contract
- ✅ Step 1: the deck's count (header). Step 2: `games.length` (builder shell). Step 3: `useStrategyFocus`. Step 4: `HubTiles.suggested?.kind === "ok"`, or a stored ok run beneath a running one.
- 🟡 G1: per-account mark, new nullable `user_prefs.tuning_intro_seen_at timestamptz`, one additive migration after `0278`; null reads open. Write once while null (the `user_data_touch` trigger), as `src/lib/intake/intro-seen.ts` does. Writers: a `hideTuningIntro` action, and the Suggested changes run start, best effort and outside the credit reservation.

### 🧱 Codebase fit
- ✅ Look and Hide/fold copy Help me choose's `ChooseIntro`. Copy goes in `src/lib/copy/tuning-intro.ts`.
- 🟡 G2: step 3's picture reuses the strategy ring geometry (`strategy-ring.ts`) and `StrategyIcon` at card size, not a second drawing. Card art comes from the catalog.
- ✅ No credit logic touched; `credit-gates.test.ts` unaffected.

### ♿ Cross-cutting
- ✅ 44px presses, `Hide` and folded line; folded line carries `aria-expanded` and `foldedAria`. State tags are text, not colour alone.
- 🟡 G3: `Choose ↓` / `Tools ↓` scroll and move focus to the section heading; on phone clear of the tab bar.

### 📝 Decision log
- ✅ Q1 A, Q2 A, Q3 A, Q4 B recorded in the README; G4 noted for engineering.

## Gaps requiring a Design round-trip

None.

## Decisions inherited
- Fold after Hide or the first Suggested changes run, per account; the folded line names this deck's next step.
- Step 2 is optional; nothing waits on a game.
- Feet hold the press only; no fact lines.
- `design/` is reference only: nothing imported, no assets copied.

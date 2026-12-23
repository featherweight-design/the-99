# Readiness Review: Suggested changes, the kept bracket warning

**Verdict:** 🟢 Green
**Audited:** 2026-12-23, main a59fd25c
**Inherits:** `design_handoff_the99_suggested_changes_v2/` (the results bar, the missed aim's look, the confirm sheet)

- **Scope:** words in three places that exist. No new route, press, migration or switch. Phone and desktop in one PR.
- **States:** drawn: a partner that holds, no partner, the set holding, the confirm sheet, the line's flag.
- **Data:** the set's bracket is read today (`readSetPermits`). The card that moves it and the cards that would hold it come from the same rules' arithmetic (`permitsOf`), read only when a Keep set has left its bracket.

## Engineering clarifications
1. Raising is the mirror of lowering: "Adding X takes the deck to 4", with a cut that makes room, or "Leave X out".
2. When no single pick does it: "Together, these picks take the deck to 4. Change your picks to stay at 3, or apply these and move to 4."
3. A deck kept over a range reads "You asked to keep 1 or 2."
4. A deck already outside the bracket before any pick gets no warning, since no pick did it.
5. Precon Upgrade shares the bar but sends no reason, so it draws no warning.

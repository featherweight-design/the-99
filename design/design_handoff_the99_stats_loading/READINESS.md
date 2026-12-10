# READINESS: Decks › Stats loading state (R2)

Verdict: **Green once Hugh approves R2.** Design only, no backend or data change.

- Follows the approved all-decks Stats redesign; depends on it landing first (or in the same build PR).
- Every state drawn at 390 and 1300: the whole page, the fade, and the in-page press it leaves alone.
- Reference implementation in `scratch-gen/proposal.diff` (one new component, four small shell edits, one copy key on a shipped string).
- Layout measured: every Stats card top within 1 px of the loaded page at both widths.
- Motion uses only shipped classes and tokens; reduced motion handled by the existing rules.
- Open: Q1 (seven cards), Q2 (cell shapes), both with recommendations.

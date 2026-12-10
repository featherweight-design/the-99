# READINESS: This deck among yours rank overlap

**Verdict: Green** (R1 approved by Hugh 2026-12-10)

- Scope: one class on two spans in `among-card.tsx`; no data, copy, token or layout change elsewhere.
- Phone 390 and desktop 1300 drawn at the left end, middle and right end, with long and short ranks.
- Measured: nothing in the rank column crosses into the strip at 390 (every gap ≥ 4px); desktop identical to main.
- Tests: none of `lineup-view.test.tsx` / `decks-view-stats.test.tsx` select on `whitespace-nowrap`.

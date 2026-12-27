# Readiness Review: Suggested changes, 1 to 4 swaps for 1 credit

**Verdict:** 🟢 Green
**Audited:** 2026-12-26
**Inherits:** `design_handoff_the99_suggested_two_credits/` (the closed tile, what comes back, repeated misses)

- **Scope:** Suggested changes' tile and form, its results' credit lines, Where credits work, the landing page's credits section, About and Terms wording, and time promises across the app. No switch.
- **States:** phone and desktop: the form at 3 and at 5, the count stopped at 4, the count at 15, the open and closed tile.

## Engineering clarifications
1. A run reserves by the count it asks for (`unitsFor`). A run from before keeps what it was charged.
2. A run aimed at a strategy asks no count. It needs 2 credits when the strategy has 5 cards or more to bring in, and says so.
3. The fourth run in a day that finds nothing keeps 1 credit, whatever it reserved.
4. Kept, because they are facts and not promises: when a code, an invite or a credit expires or comes back, how long to wait before trying again, read times on posts, and the deletion times on the Privacy page.

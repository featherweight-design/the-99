# Readiness Review: Suggested changes at 2 credits

**Verdict:** 🟢 Green
**Audited:** 2026-12-26
**Inherits:** `design_handoff_the99_suggested_changes_v2/` (the form, the wait and the results)

- **Scope:** Suggested changes' tile, form and results, Where credits work, the landing page's credits section, About and Terms wording, and Costs, Per account. No switch.
- **States:** drawn at phone and desktop: the form, the closed tile and panel, a run short of its count, a run that found nothing, and the form after 3 misses in a day.

## Engineering clarifications
1. A run already going, or one that just finished, stays open whatever the credits left.
2. Misses are counted over a rolling 24 hours, and across decks. A failed call is ours and never counts.
3. A run with additions and no cuts left to apply is a miss too. Its result keeps the shipped notice and says what the credits did.
4. The count of misses is optional evidence: unread, the form says nothing and the run gives both credits back.
5. The needs-a-deck line in Where credits work keeps its place, so the order by cost holds above it and below it.
6. Tools that cost the same keep the order they had.

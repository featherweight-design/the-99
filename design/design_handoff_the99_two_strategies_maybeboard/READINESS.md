# Readiness Review: Two strategies and the Maybeboard in Tuning

**Verdict:** 🟢 Green
**Audited:** 2026-12-24
**Inherits:** `design_handoff_the99_strategy_focus/` (the box, the ring, the form's focus row), `design_handoff_the99_suggested_changes_v2/` (the results), `design_handoff_the99_maybeboard/` (the square and its lit look)

- **Scope:** the Strategy box, the Suggested changes form and results, and Proposed cuts' evidence. No new route or switch.
- **States:** drawn: none, one and two strategies picked; an addition from the Maybeboard; the Maybeboard checked with nothing suggested. Phone and desktop.

## Engineering clarifications
1. A pick outside the deck's top five keeps its sixth row, as today; with two picks up to two rows can be outside.
2. The lit square takes the card off the Maybeboard when pressed, as it does in Find a deck for it. "From your Maybeboard" is a fact about the run, so it stays.
3. A card on the Maybeboard when the run started is told apart from one sent there from the results: only the second reads "Sent".
4. An owned-only run suggests a Maybeboard card only when the player owns it; a price cap and a set limit hold for them too.
5. A run from before this ships has no record of the Maybeboard and shows neither the words nor the line.

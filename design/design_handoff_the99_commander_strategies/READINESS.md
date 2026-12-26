# Readiness Review: Strategies for this commander

**Verdict:** 🟢 Green
**Audited:** 2026-12-26
**Inherits:** the commander page, New deck, `design_handoff_the99_guided_build/`, `design_handoff_the99_guided_example/`, the shipped wait and Ready screens, Tuning's landing page and Suggested changes

- **Scope:** the commander page, New deck, Guided build from the Strategy step to Ready, a new Tuning tool, and Suggested changes aimed at a strategy. One new switch.
- **States drawn:** an idea closed and open; no ideas; New deck with and without enough credits, its cards closed and open; none picked, a plan, an addition, both; a plan removed; Only cards I own before and after it is selected; the wait and Ready; a deck measured against each strategy; the swaps with and without a limit that leaves cards out. Phone and desktop, except where only the phone's layout differs.

## Engineering clarifications
1. The switch off: the pages are as they are today, with no gap, and our stored sentence is back in Why this commander.
2. Every new press needs its row in `docs/agents/press-registry.md`. Picking and removing a strategy, How it works and Show all are Instant.
3. A strategy's cards travel as cards the build keeps. Words alone did not bring them in.
4. Under Only cards I own, a held copy is not a free one (`docs/agents/held-copies.md`), so "You own" counts free copies on every screen that builds or changes a deck.
5. The Ready box counts what is really in the deck, and gives Only cards I own as the reason only when that is the reason.
6. "Kept its cards" in the wait is said only when it is true: count them after the second look.
7. A run stores the strategy it was given, so a retry sends it again and an old result still draws if the ideas are rewritten.
8. Toward a strategy, code sets which cards come in. The model chooses only what goes out.
9. The first look at Refine strategy and the strategies on a commander page need loading shapes at their real heights (`docs/agents/pending-pattern.md`), and a strategy the deck already runs in full has nothing to swap: no See the swaps on it.
10. The page's themes come from EDHREC and Guided's from its own read of the card, so their names can differ.
11. Suggested changes moving to a flat 2 credits is its own design. The boards draw today's price; the build shows whatever is live.
12. Owned counts, prices, percentages, stage counts and the game plan on the boards are sample figures. The Strategy step is drawn taller than its window, to show all of it.

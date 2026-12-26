# Strategies for this commander: build and release plan

Handoff: `design/design_handoff_the99_commander_strategies/`. Hugh, 2026-12-25: build it behind a feature flag, as a feature for after launch. Design widened and approved 2026-12-26.

**Switch:** `STRATEGY_IDEAS_ENABLED`, kind `feature`, off with no row, and left out of All features while it is being tested. It decides the commander page's section, the strategies in Guided build, Refine strategy, and whether a run accepts a strategy. A deck already built with one keeps drawing it.

## PRs, in order

Each merges and deploys with the switch off.

1. **Store the ideas.** A catalog table keyed by commander, holding each idea's kind, text, cards with their jobs, early advice, what stops it and a checked mark. The loader refuses a card that doesn't exist, is off color or is not legal, and an idea marked unsound. Built once on staging and copied to production (`docs/agents/catalog-copy.md`). No UI.
2. **The commander page.** Typical strategy and the less obvious ones, as shared components.
3. **New deck carries a strategy**, for all three ways to build. The card row and its line change for ordinary picks too, outside the switch.
4. **Guided build takes a strategy.** The Strategy and Cards steps, the run's stored strategy, its cards kept, and a plan as the strategy in the draft with the read's themes left out. No new model call.
5. **The wait and the Ready screen.** The plan also becomes the deck's answer to "How does this deck win?".
6. **Refine strategy** in Tuning, and Use it there on the commander page. No model call.
7. **Suggested changes toward a strategy.** Code fixes the cards coming in. After the flat 2-credit change, if that is approved, since both change the same form.
8. **The announcement**, from its own design.

## Tests on staging, before anyone else sees it

Paid runs: check the current limits and spend, and get Hugh's go-ahead on the cost, first.

- **Suggested changes follows the strategy.** Every card coming in is one the strategy is missing, none extra; no cut is a card the strategy uses; limits leave out exactly the cards the form named. Across several commanders, plans and additions.
- **Guided build follows the strategy**, on the same commanders with and without one.
- **Only cards I own**, for a player who owns few of a strategy's cards: how closely the deck still follows it. If it doesn't, the line on that option should say so.
- **Cost** of each run beside today's. Toward a strategy only the cuts are chosen, so it may be cheaper. Measure it before saying so.

## Release

1. **Staging**, as each PR lands, with the switch on there.
2. **Hugh's account on production**, once PRs 1 to 5 are in, then again with 6 and 7. The staging tests above come first for each paid tool.
3. **Everyone**, all of it at once, with the announcement. Hugh decides the day. It needs his review of the finished thing on his own decks, the tests passed, ideas for the commanders it will be announced for, and every surface's copy reachable in the staging copy editor.
4. **After.** Watch how many readers open a strategy, build with one and finish; errors; and model cost a run. Turning the switch off takes it away without a deploy, and decks built with a strategy keep it.

Writing ideas for more commanders is a paid run and needs Hugh's go-ahead each time. A commander without any still gets its typical strategy.

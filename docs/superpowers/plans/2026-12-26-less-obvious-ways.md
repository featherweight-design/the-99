# Less obvious ways to play: build plan

Handoff: `design/design_handoff_the99_less_obvious_ways/`. Hugh, 2026-12-25: build it behind a feature flag, as a feature for after launch.

**Switch:** `STRATEGY_IDEAS_ENABLED`, kind `feature`, off with no row, and left out of All features while it is being tested. It decides the section, the group on the Strategy step and whether a run accepts an idea. A run already built with one keeps drawing it.

## PRs, in order

1. **Store the ideas.** A catalog table keyed by commander, holding each idea's kind, text, cards with their jobs, early advice, what stops it and a checked mark. A loader that refuses a card that doesn't exist, is off color or is not legal. Built once on staging and copied to production (`docs/agents/catalog-copy.md`). An idea marked unsound is never loaded. No UI.
2. **The commander page section.** The idea card as one shared component, owned counts read with the page's other personal facts.
3. **Guided build takes an idea.** The Strategy and Cards steps, the run's stored idea, its cards kept, and the plan as the strategy in the draft with the read's themes left out. No new model call. Report the cost and the result of sample builds before and after, on the same commanders.
4. **The wait and the Ready screen.** The plan also becomes the deck's answer to "How does this deck win?".
5. **The announcement**, once its own design is approved.

## Before it is turned on

- PRs 1 to 4 live, and Hugh has tried it on his own account.
- Ideas cover the commanders it will be announced for. Writing more is a paid run and needs Hugh's go-ahead each time.
- Every surface's copy is reachable in the staging copy editor.

## Not in this plan

Refine strategy, the Tuning tool that sharpens or changes how an existing deck wins. It uses the same ideas and gets its own design.

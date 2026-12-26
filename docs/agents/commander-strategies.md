# Strategies for this commander

Handoff `design/design_handoff_the99_commander_strategies/`, plan `docs/superpowers/plans/2026-12-26-commander-strategies.md`. Behind `STRATEGY_IDEAS_ENABLED`, which All features leaves out. It hides surfaces alone: a deck already built with a strategy keeps drawing it.

- **Two kinds.** `build` is a whole deck to build around, in place of the read's themes; `add` is a few cards beside the main strategy. At most three per commander, whole decks first.
- **`commander_strategies` is catalog data**: the same for every reader, no player's row. A pair is stored smaller id first.
- **Loading** (`pnpm db:load:strategies <file.json>... [--dry-run]`): staging only, `STRATEGIES_TARGET_BRANCH` must name the database's own branch, and production is refused. The files stay out of this repository. `planStrategies` (`src/lib/commander-strategies/load-rule.ts`) takes the check's corrections over the first writing, never stores one the check called unsound, and refuses a card that is missing, not legal or off color. It names everything it leaves out: read the dry run first. A commander in the files has its rows replaced; the rest are left alone.
- **Copying** (`pnpm db:copy:strategies`, the manual `Commander strategies` workflow, a dry run by default): the whole table, less any strategy production's own cards no longer fit.
- **Writing more is a paid run** and needs Hugh's go-ahead each time.
- **The commander page** (`src/components/commanders/strategy-ideas.tsx`, read in `src/lib/commander-strategies/read.ts`): Typical strategy is EDHREC's deck count, its themes without the format labels, the 13 cards most tied to the commander by synergy, and `commander_support.prose`, which then leaves Why this commander. No model is asked. A failed read draws the page as it is with the switch off. "Owned" here is owning any copy, with a marker for one another deck holds; what a build can use is counted where the build is.

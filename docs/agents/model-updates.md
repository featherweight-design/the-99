# When a new AI model comes out

A newer model is not a reason to switch. A tool changes model only after a test on real decks, and Hugh approves the spend first. Nothing here is automatic.

## 1. Notice (free, weekly)

`.github/workflows/model-watch.yml`, Mondays 14:41 UTC and on dispatch. It reads Anthropic's model list (`pnpm check:models`), compares it with the models the app calls (`MODELS_IN_USE` in `scripts/lib/model-watch.mts`) and opens an issue labelled `ai-models`, assigned to Hugh, for:

- a newer model in a line we use (Haiku, Sonnet, Opus), with the tools still on an older one;
- a new line of models, in its first 60 days, because it may be cheaper. Fable and Mythos are left out: they cost more than anything we use;
- a model we use that is deprecated, gone from the list, or retires within 120 days.

Each title is used once, open or closed, so a decided issue never returns. The run sends no message, so it spends no tokens. It goes red when the list cannot be read or an issue cannot be opened, never because of what it found.

Add a new tool to `MODELS_IN_USE` by hand. `model-watch.test.mts` fails when the app names a model no entry covers, but not when a new tool shares a model with one already listed.

## 2. Choose what to test

- Test a newer version of a model we use, or a cheaper one. Try a pricier tier only for a tool whose results are weak.
- Check the price first. A new version at the same price can still cost more per run, because it may write more.
- One tool at a time, so a change in quality or cost has one cause.
- A retiring model comes first, whatever else is waiting.

## 3. Test

- Read the fwd-costs data, then ask Hugh for the spend. Expect $1 to $3 a tool.
- Use the same decks for every version, today's included, and add the decks where the tool has been wrong before. The repo and its Actions logs are public: seal reports, and never commit a player's words or card list.
- Try more than one effort level. Effort moved cost and quality as much as the model did for Proposed cuts (Dec 2026).
- Judge what the tool itself suggests, against the cards' own text. Record cost per run and time next to it.
- Say how many decks and runs each version had. One run a deck shows a clear difference, not a small one.

## 4. Decide

- Switch when it is at least as good and a run costs no more.
- When it is better but costs more, Hugh decides, with the cost per run set against what a credit brings in (`payments.md`).
- Otherwise stay, and close the issue with the numbers.

## 5. Switch and watch

- Change the tool's model constant, add the rate row in `src/lib/model/prices.ts`, and bump the prompt version, so old and new runs can be told apart. Precon Overviews and Card labels rewrite the whole catalog on a new prompt version: price that before changing either.
- The PR states cost per run before and after.
- A week later, compare the real cost per run with the test's. If it is well over, go back or lower the effort.

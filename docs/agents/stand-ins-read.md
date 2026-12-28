# Stand-ins read (the saved lists behind Cheaper stand-ins)

A model reads each expensive card's rules text once, beside a shortlist of cheaper cards, and keeps the real replacements, best first. The list is saved in `card_stand_ins`. **No press calls a model**, no credit is spent, and nothing about a deck or a player is sent.

## Why

On 30 cards (Dec 27, 2026; graded by Claude, not blind) the first three picks a real deck could run were good 87% of the time with Sonnet 5.6, 67% with Haiku 5.5 and 45% with the rules alone. Sonnet cost 2.3 cents a card direct, half that by batch. Hugh, Dec 27: read only expensive cards, once, plus a check for cards that rise past the threshold.

## How it works

1. **Shortlist** (`scripts/lib/stand-ins-shortlist.ts`): 40 cards by rules wording and 50 by label jobs, in every color, at half the price or less.
2. **Read** (`src/lib/swaps/read-prompt.ts`): Sonnet 5.6, medium effort, Batch API. `close` or `fair`, at most 15. An empty list is an answer: nothing cheaper replaces it.
3. **Serve** (`src/lib/swaps/saved.ts`, `gather.ts`, `rankStandIns`): the list is cut to the deck's colors, cards not already in it, and copies that are free or half the price or less in the reader's store. The first three are the picks. With a saved list the rules pick nothing; their rows wait behind the press.

Only nonland cards at $10 or more (`READ_FROM_CENTS`) are read. Lands, cheaper cards and unread cards use the rules in `stand-ins.ts`.

**A list goes stale only when the card's own text changes** (`savedInputHash`). A new prompt or model stales nothing; bump `READ_PROMPT_VERSION` and plan a paid run to replace lists.

## Running it

`Stand-ins read` (`.github/workflows/stand-ins.yml`), always the code staging has deployed:

- `dry-run` prices the full read: its likely cost in all, and the first wave at its worst. Writes nothing, calls nothing.
- `build` runs the full read on staging, in waves. Check it there first.
- `copy` installs staging's lists on production. Never calls a model.
- Wednesdays, by itself: new cards and cards risen to $10, then the copy. It reads nothing until 400 lists are stored, so it can never become the full read, and copies nothing until production holds the first hand-made copy.

**Hard caps, in code** (`src/lib/swaps/read-plan.ts`): $10 for the full read over every dispatch, $1 a week for the check. Each wave's worst case must fit in what is left. The ledger is `card_label_batches`, `prompt_version` `s1`, run ids `standins-*`, so the Costs page shows it. A card whose request fails is asked once more, then left to the rules. A request with no batch id (a run that died while sending) stops the next run until someone looks.

# Guided build v2 eval

Plan: "Guided build v2 plan" (2026-12-20), Phase 1. Harness: `scripts/eval/guided/` (cases, code scorers, the app
driver, the runner). Workflow: `Guided eval` (`.github/workflows/guided-eval.yml`), dispatched by hand. Ledger:
`../ledger-guided-v2.jsonl`, $60 hard cap: Hugh pre-approved $60 on 2026-12-20, asked to be checked with past $40, and said to go on to $60 for the commander-read re-run.

## The eval account on staging

The guided build writes (a deck, a pending run, its swaps), so this lane writes to STAGING, and only under the eval
account `eval_guided_hd`. Each run's deck is parked afterwards under `eval_guided_park`, so it stops claiming the eval
account's cards and stays readable for the review page.

`eval_guided_hd` is a clone of Hugh's PRODUCTION account (Hugh, 2026-12-20: his staging decks were out of date). The
clone holds what decides a guided build's pool and money:

- the collection: every card at production's owned quantity (one row per card; the printing is the catalog's first,
  which no availability read depends on);
- every deck: commanders, card list, newest version with its cards and commit time, proxies;
- the account's reservations (89 `card_assignments` across two decks; it has no `pull_releases`), added the same day after
  the pre-open review caught that the claim model reads them.

First clone: 2026-12-20, made through the Neon connector, because the workflow's clone job (`clone.mts`) needs a
staging write URL in `catalog-production` that does not exist yet (`EVAL_STAGING_WRITE_URL`). The two catalogs were
checked identical first (36,057 cards, same id hash), so cards travelled as catalog positions. Verified after the
write: the collection's per-card quantities hash to production's (3,170 cards, 4,952 copies), and all 22 decks' card
lists and newest versions hash to production's, and so do the reservations.

## Decks parked for review

Reference cases (Yuriko, Gods, Scrappy Survivors, Brago, Wizards, Eldrazi, Tovolar, Avatar Aang, and the style reads
Soldiers and Elves) park the real deck for their own case, so its cards read as spare, and hand it back after. A run
killed between the two prints the parked ids; move them back to `eval_guided_hd` by hand.

## Per-deck checks

After the baseline review (2026-12-20) Hugh described what makes each reference deck work, and `checks.mts` turns that
into code checks: a land range, a subtype or rules-text count, named cards that must stay (an alternate win), a share of
cards from named sets (Aang, with-words runs only). Each threshold is set so Hugh's own deck passes it on the staging
clone. Style reads (Soldiers, Elves: built from old cards, expected to differ) run and reach the review page but stay out
of the roll-up. The report's "Per-deck checks" table gives each check's pass count and the values it read.

# Commander index (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- `pnpm db:build:index` rebuilds `commander_support` / `commander_support_cards` from EDHREC,
  about 4,750 rate-limited requests. Since the card-data replicate plan (2026-09-28) it is built
  ONCE, on staging, and copied to production. The `Commander index` workflow chains on every
  successful scheduled `Catalog refresh` and runs four jobs in order:

  - `gate` asks staging whether a build is due (`pnpm db:index-due`, the rule `indexDue`):
    never while the ledger holds no `ok` index build (no baseline: the first build is a
    dispatched catch-up), and otherwise
    monthly from the 3rd when no `ok` index build has started that month, or 14 days after an
    `expansion` or `commander` set releases when no `ok` build has started since. Reality Fracture
    (released 2026-10-02) comes due on 2026-10-16. A dispatch is always due.
  - `build` first runs `db:restamp:prose` on staging, then `db:build:index` and
    `db:build:staples`, each of which records its own ledger row; the staples row is the newest,
    so a copy refuses a build whose derivation failed.
  - `prose` writes staging's sentences for that build (`db:build:prose`), and runs only when the
    build succeeded.
  - `copy`, in `catalog-production`, runs `db:restamp:prose` on production FIRST, then
    `db:copy:index` and then `db:copy:prose`. The re-stamp is a hard dependency of the index copy:
    a legacy prose hash can only be checked against the inputs its sentence was written from, so
    it has to run before the copy replaces them. A refusal fails the job before anything is copied. It runs over a
    failed or skipped `prose`, because the index copy never depends on the sentences.

  A dispatch takes `mode`: `build+copy`, or `copy-only`, which copies staging's last `ok` build or
  refuses, or `prose-only` (2026-12-22), which copies the sentences and leaves the index alone (for sentences rewritten
  between builds, once the catalog has moved past the last one); and `prose`: `generate`, or `skip`, which builds and copies the index and leaves the
  sentences to the next scheduled build (readers serve a stale sentence rather than none). The
  first catch-up after the ledger existed was a `build+copy` with `prose=skip`: a `copy-only`
  refuses on an empty ledger, and generating then would have been paid again five days later. One workflow-wide concurrency group keeps a second EDHREC request stream, and a second
  copy, from ever starting. Needs `COMMANDER_INDEX_ENABLED` set to `'true'` to chain.

- `pnpm db:build:prose` writes one generated sentence per commander into `commander_support.prose`
  — sentence 1 of "Why this commander", and identical for every player, which is why no collection
  change invalidates it. Needs `ANTHROPIC_API_KEY`. The scheduled run is the `prose` job inside
  `Commander index`, on staging, straight after the build whose tags the prompt and the input hash
  are built from; `copy` then installs the sentences on production, so each costs one model call,
  once. The `Commander prose` workflow is dispatch-only since 2026-09-28, for generating against
  one database by hand.

  **Every call goes through the Batch API**, at half price (2026-12-25): the same model, prompt and check. The commanders in
  flight (up to 500) wait together, and what they are waiting on is one batch (`scripts/lib/prose-batch.ts`), so a run is a
  few rounds of sentences, checks and retries. No commander starts after 120 minutes, nothing is sent after
  170 and a batch that takes 45 is canceled, so the run ends inside its job's four hours. A batch can sit unrun for hours (seen 2026-12-25), so a run of up to 50 commanders then sends what is left as its own calls at the full price; a larger one leaves them to the next run. `--check-stored` uses it too; `--diagnose` sends one call on its own.

  **Every run is bounded by MEASURED DOLLARS** (Hugh, 2026-09-28). Each reply's `usage` is priced
  through `scripts/eval/lib/pricing.mts` as it lands, and the run stops cleanly once one more
  commander (three attempts, worst case) could cross `PROSE_MAX_USD`, default $6; a
  `--max-commanders` / `PROSE_MAX_COMMANDERS` ceiling (default 2,000 in the workflow) stands beside
  it. What a ceiling defers is written by the next run, since a written row reads as fresh.
  `--dry-run` counts what a run would generate and calls nothing; the staging job prints that
  count to its summary before the real run. Its last three runs took 1.15, 1.18 and 1.26 attempts per
  commander (40 sentences from 46 attempts, 38 from 45, 19 from 24), 1.19 pooled. A row whose stored `prose_input_hash` still matches its inputs is skipped,
  so a re-run costs nothing for a commander whose tags have not moved, and an interrupted run
  resumes by being dispatched again. A commander whose every attempt fails the accept contract
  keeps its null and renders with no paragraph — the state the design draws, and never a truncated
  sentence nobody wrote.

- **`dry_run` on a `copy-only` `Commander index` dispatch** (2026-11-09) runs `db:copy:index --dry-run` and `db:copy:prose --dry-run` against production and prints each guard's verdict (`targetRefusal` included), with the re-stamp as a dry run too (it reports its count, writes nothing) and no write anywhere; the sentence dry run still runs when the index dry run is refused. The sentence figures are for production's rows as they stand, since the dry re-stamp changes none. It is refused with `build+copy`, which writes staging.
- **A `Commander prose` dispatch against staging runs the code at `staging-deployed`, not main** (`Staging sync` moves it after a successful deploy, so it can sit days behind): a script change merged today is not in a dispatch until the sync has run. The run's summary prints the commit it ran at; check `git merge-base --is-ancestor <sha> origin/staging-deployed` before dispatching a new flag. `null_only` (`--null-only`) fills only the commanders with no sentence and leaves a stale one alone; `diagnose` (`--diagnose "<name>"`) makes one call and prints the reply's shape. An OK reply with no text block stops the run on its first occurrence (`NoTextReplyError`) rather than retrying: it is priced anyway.
- **The prose input hash takes the top eight themes as a SET and the top three IN ORDER**
  (2026-09-28). A theme entering or leaving the eight changes what a sentence may name, and a move
  among the leading three changes what it leads with; a reorder below them changes neither. The
  old hash took all eight in order, and between two index builds 854 of staging's 1,777 stale
  sentences had moved by order alone. `legacyProseInputHash` keeps the old payload for one job
  only: a row current under it is RE-STAMPED with the new hash, with no model call, by
  `db:build:prose` and `db:restamp:prose`. `db:copy:prose` accepts a legacy-stamped SOURCE row
  whose hash fits the target's inputs and installs it under the new hash, but it never touches
  the target's own rows.

- **A sentence is written from the card and fact-checked before it is stored** (since prompt version 3, Hugh, 2026-12-22; version 4 also refuses broken English and overstatement). The version 2
  prompt never saw the rules text, and the contract checks form alone: of 60 stored sentences read by hand, 2 were wrong, 3
  misleading and 5 rested on one or two decks. Now the prompt carries the type line and rules text, a theme is named only with
  5 or more decks (`THEME_MIN_DECKS`), and a commander with no such theme gets a sentence about the card, with no claim about its
  decks (`proseBasis`). A second call (`src/lib/prose/check.ts`) reads each accepted sentence against the card; a reply with no
  verdict never passes. A commander no attempt passes keeps what it had, and is listed in the run's summary when the check was what refused it last. One with no rules text
  and no supported theme has its sentence emptied, on staging by the run and on production by `db:copy:prose`.
  `check_stored` (`--check-stored "A|B"`) runs the check alone on stored sentences and writes nothing; `max_commanders` caps a run
  at a random sample, since the candidates are read in a fixed shuffle.

- `pnpm db:restamp:prose [--dry-run]` makes that move on the database `DATABASE_URL` names, and
  nothing else: legacy-current rows take the new stamp, stale rows stay stale, and a re-run
  re-stamps nothing. It FAILS CLOSED on its target: `RESTAMP_TARGET_BRANCH` is never defaulted,
  and the database must report exactly that branch by `neon.branch_id` or it exits 2 having read
  and written nothing. **Run it on a
  database BEFORE that database's inputs move**, because a legacy hash can only be checked against
  the inputs the sentence was written from; once an index copy or rebuild has replaced them, a
  sentence whose themes only reordered reads stale and costs a model call. Measured on scratch
  branches (2026-09-28): production re-stamped 3,379 of 3,379 and staging 1,605 of 1,605, and
  copying the re-stamped production sentences onto staging then installed 536 more, leaving 1,241
  to generate instead of 1,777.

- `pnpm db:copy:prose [--dry-run]` installs sentences staging has generated onto production,
  through the catalog copy harness: `CATALOG_COPY_SOURCE_URL`, `CATALOG_COPY_TARGET_URL` and the
  named `CATALOG_COPY_TARGET_BRANCH`, one source snapshot, and one target transaction under the
  `catalog-ingest` lock with the catalog stamp in it. A sentence costs a model call to produce and
  nothing to move. A row is installed only when the hash the source stored equals the hash the
  *target's* own inputs produce, so a sentence describing themes the target no longer records is
  never written; those rows keep their null and are picked up by the next `db:build:prose` against
  that target. A suppressed commander is skipped before any of that, exactly as the generator skips
  it: a source generated before an id joined the list still holds that sentence, so the copy is the
  one path that could put a pulled sentence back. No row is deleted; the sentence is emptied where the
  target has nothing to write one from (`proseBasis` "none"). There is no build ledger:
  the input hash is the check that a sentence fits the row it lands on.

- `pnpm db:copy:labels [--dry-run]` installs staging's card labels on production through the same
  harness and the same three variables. PAY ONCE: it never calls a model. A label is installed only
  when it is fresh against production's own card text under the row's OWN prompt version and model
  (`planCopy`, `labelIsFresh`), and it never deletes. Since 2026-10-04 a label stays fresh under the
  version that wrote it (`PROMPT_SYSTEM_SHA256`, append-only); only a card's text moving, or a
  `list:<name>` build redoing it, replaces it. `Card labels` runs it as a `copy` job in `catalog-production` after every
  successful `label` job.

- `pnpm db:index-due` prints whether the commander index is due today, read from the database
  `DATABASE_URL` names, and writes `due=true|false` to `$GITHUB_OUTPUT`. The rule is `indexDue`
  (`src/lib/catalog/index-due.ts`), pure over the catalog's `sets` and the ledger's `ok` index
  builds, and unit tested on the Reality Fracture and Star Trek dates. The release set types are
  one constant, `RELEASE_SET_TYPES`; `draft_innovation` reprint boxes are left out. A ledger
  with no `ok` index build answers NOT due (`no baseline`), so switching the chain on never starts
  a backfill: the first build is a dispatched catch-up, which builds whatever the gate says.
  Only the EDHREC sweep step counts as a build for this rule (`sweepStarts`: an ok row of phase
  `index`, `INDEX_SWEEP_PHASE`, or an unmarked ok row started before `LEGACY_UNMARKED_BEFORE`,
  2026-09-30). The `staples` step fetches nothing from EDHREC, so it does not reset the monthly or
  the release clock (2026-11-08; before then every ok `index` row counted, the staples step
  included), and neither does an unmarked row from after the cutoff (a `db:catalog-build` bracket or
  hand close with no phase). A staples-only ledger therefore has no baseline.

- Every index step stamps its PHASE (`src/lib/catalog/phase.ts`) when its ledger row STARTS, and again
  when it finishes, ok or failed (`recordBuild`'s `phase`), so a step killed by the job's timeout is
  still known by its row. Only code writes the stamp: a hand close (`db:catalog-build finish`, the row
  id in the id file) keeps the phase the start wrote, and refuses a `CATALOG_BUILD_REPORT` that begins
  with `phase=` (`handCloseReport`).

- `db:build:staples` derives from the newest finished-ok `index` row (`staplesBase`,
  `src/lib/catalog/builds.ts`, over the newest `STAPLES_LOOKBACK` rows) and inherits its catalog and
  label fingerprints. It looks back past a FAILED STAPLES row only, closed by its own run or by hand,
  so a staples step that failed after a good index step can be retried. Anything else refuses:
  - an UNFINISHED row, of any phase. A killed staples step is named as one, with the command to close
    it; it is not looked past while open, because an open row may be a run still writing. Once it is
    closed it keeps its staples stamp and the retry looks past it. A killed `index` step refuses open
    or closed: rebuild the index;
  - a FAILED row of any other phase, or of none: a failed or killed sweep's half-replaced lists are
    never vouched for by the older ok row's fingerprints;
  - a ledger of failed staples rows only (no baseline), or a lookback window of nothing else (named
    as the window running out). An ok staples row is a base like any ok row.

  The copy never looks back: it reads the newest row alone (`buildRefusal`), so it refuses while that
  row is failed.

  A failed staples row written BEFORE this rule (2026-11-08) carries no phase stamp: its report is the
  bare error, so it reads as a failed row of no phase and refuses. Its recovery is still the full build
  (`db:build:index`, then staples). The retry covers staples failures from this deploy on.

## Theme pages, measured (engine plan A1, 2026-11-20)

EDHREC serves a page per theme of a commander: `json.edhrec.com/pages/commanders/<slug>/<theme>.json`. It has the same shape as the commander page (`container.json_dict.cardlists`). Each cardview's `potential_decks` is the theme's deck count. A page is about 140 KB.

**Theme slugs come only from the commander page's `tag_counts`.** A guessed slug returns 403: Atraxa's `superfriends` does, while `planeswalkers` is the real slug.

**Request volume (staging, `commander_support.tags`, 3,727 commanders):**

| Rule | Commanders with a theme page | Extra requests per build |
|---|---|---|
| Top 3 tags, at least 50 decks | 1,858 | 4,544 |
| Top 3 tags, at least 100 decks | 1,410 | 3,211 |
| Top 3 tags, at least 200 decks | 991 | 2,064 |

- A percentage floor is wrong. Atraxa's `planeswalkers`, the build the plan exists for, is 1,789 of 46,230 decks (3.9%), so a 5% floor drops it.
- `commander_pair_support` stores no tags, so pairs have no theme list to fetch from.

**Do theme pages reach the primers' cards?** `pnpm measure:build-themes`, read-only, 24 EDHREC requests. It ranks each page's nonland cards and counts how many of the primer's nonland cards land in the first 62. The primer lists and their sources are in `scripts/fixtures/build-themes-primers.json`.

The primer lists come from public decklists and articles, read through a summarizing fetch. Some include upgrade suggestions (Zedruu) or prose mentions, so treat them as "cards a primer names", not as one exact deck. Every name was checked against the catalog, and lands were removed by type line.

| Commander | Primer nonland | Listed on the commander page | Commander page, inclusion | Commander page, score | Top theme, inclusion | Best theme (upper bound) | Best theme, inclusion | Best theme, score |
|---|---|---|---|---|---|---|---|---|
| Atraxa, Praetors' Voice | 68 | 54 | 26 | 25 | infect: 22 | planeswalkers | 36 | 37 |
| Lord Windgrace | 68 | 53 | 33 | 34 | lands-matter: 34 | lands-matter | 34 | 34 |
| Talrand, Sky Summoner | 91 | 68 | 45 | 44 | spellslinger: 44 | spellslinger | 44 | 45 |
| Blim, Comedic Genius | 63 | 39 | 25 | 25 | donate: 25 | donate | 25 | 25 |
| Zedruu the Greathearted | 121 | 53 | 23 | 22 | donate: 23 | donate | 23 | 22 |
| The Ur-Dragon (partial, 17) | 17 | 11 | 7 | 7 | dragons: 7 | dragons | 7 | 7 |

Notes on the table:

- Score = inclusion × (1 + max(0, synergy)).
- "Top theme" is the commander's most-played tag, which the app could choose unprompted.
- "Best theme" is chosen against the primer itself, so it is an upper bound.

What the table shows:

- **A theme page helps only when the player chooses the build.** Atraxa's `planeswalkers` page (the superfriends primer) goes from 26 to 36. Atraxa's top tag, `infect`, ranks worse than the commander page (22). So a theme page is read only for a build the player picks: the Help me choose themes answer or the strategy focus. It is never read by default. For the other five commanders, the theme page ranks like the commander page.
- **Synergy weighting adds nothing,** within plus or minus 1 everywhere, so it does not ship. Inclusion stays the ranking (`byInclusion`).
- **150 of the 428 primer nonland cards (35%) are not listed on the commander page at all.** No ranking of that page reaches them, and with the caveat above, some of these are upgrade or prose mentions. Reaching the rest needs a source other than EDHREC's figures, such as a paid guided read. That gap is the case for one.
## Theme pages in the index build (engine plan A3)

- **What is fetched.** After each commander is written, the build fetches its theme pages: the top 3 tags with at least 50 decks (`themeSlugsToFetch`), serially, behind the same 250 ms delay and User-Agent as the commander walk. It adds about 4,544 requests to a build (measured 2026-11-20).
- **Where they go.** `commander_theme_support` (a commander, a slug, the tag's deck count) and `commander_theme_support_cards` (inclusion and synergy within the theme). Migration 0250.
- **How they are written.** `writeThemes` replaces a commander's themes in one transaction. A theme that left the commander's top tags leaves the table, and an absent commander's themes are cleared.
- **When EDHREC can't serve a page.** An unreachable theme page (429, 5xx, timeout, a 403 whose HTML page exists) keeps its previous rows. This is the commander page's degraded rule, applied per theme.
- **When a page stores nothing.** A chosen theme whose page stores nothing (missing, a shape the parser doesn't know, no resolvable card) also keeps its previous rows, counted as `themesEmpty`. Only a theme that left the commander's top tags is deleted. Without this, a month of a changed upstream shape would wipe every theme. A run whose `themesEmpty` nears its `themePages` has read the pages wrongly.
- **Timeouts.** The build job's timeout is 240 minutes and the build step's is 230. The theme pass adds roughly 40 minutes to a build measured at 92 (2026-11-11).
- **The stop.** After `THEME_STOP_AFTER` (3) unreachable theme pages in a row, the theme half of the run stops. Every later commander keeps its previous themes, and the commander half carries on.
- **A theme failure never fails a commander.** A theme write that throws is counted as `themesFailed`. The commander's own write and tallies stand.
- **A resumed run** (`resumeSince`) refreshes themes only for the commanders it fetches again. A commander it skips keeps the themes its earlier run wrote.
- **What the run prints.** A `Themes:` line reports pages stored, unreachable pages, failed theme writes, and whether the walk stopped.
- **The pass is required.** `buildCommanderIndex` takes `themePages`, with no default, for `loadPairs`'s reason. The job passes `THEME_PASS`. Tests and probes pass `"off"`, so none of them reaches live EDHREC.
- **The copy.** `db:copy:index` carries both tables to production, replaced whole, and verifies both like every other index table.
  - It refuses (`themeCopyRefusal`) when the source holds under half the target's theme pages, so a stopped or pre-theme staging build can't wipe production's themes. A target with none, the first copy, is never refused.
  - The copy reads the theme tables on both sides, so staging must have migration 0250 before an index copy runs. The daily Staging sync applies it.
- **Pairs are not themed.** `commander_pair_support` stores no tags (orchestrator ruling, 2026-11-20).

## Help me choose's themes choose the fill's build (engine plan A4b)

The themes a player picks in Help me choose are stored on the deck: `decks.answer_themes` (the tag labels picked) and `answer_theme_join` (`all` or `any`).

- **Where they're read.** `buildFillPlan` reads them through `retryAnswersOf` / `DeckAnswers.themes`, so the create and every retry fill from the same build.
- **What they replace.** With themes, a single commander's fill lays its stored theme pages over the commander page (`overlayBuild`). The candidate list leads with the theme pages' cards, and a theme page's inclusion figure wins for the cards it lists. Every other card keeps the commander page's figure, so a staple the theme rows omit isn't dropped.
- **What they don't change.** The residual's synergy rank (`readSynergyCards`) still reads the commander page; the fill reads no synergy from `data`.
- **Who reads them.**
  - The create and every retry.
  - The Help me choose previews (`trialFill` rows, the hand-off's Bracket row), so each one predicts the deck its press builds.
  - The top-off (`build`, from the deck's stored columns). It ranks within its own allow-list, the rows the list on screen draws, so a card only a theme page lists can't be added there.
- **When they don't apply.** A pair, no stored page (as before the first theme build), or a failed read fills from the commander page.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- `pnpm db:build:index` rebuilds `commander_support` / `commander_support_cards` from EDHREC (about 4,750 rate-limited requests). It is built ONCE, on staging, and copied to production. The `Commander index` workflow chains on a successful scheduled `Catalog refresh` (needs `COMMANDER_INDEX_ENABLED='true'`) and runs `gate` (`pnpm db:index-due`), `build` (`db:restamp:prose`, `db:build:index`, `db:build:staples`), `prose`, then `copy` in `catalog-production` (`db:restamp:prose` FIRST, then `db:copy:index`, then `db:copy:prose`). A dispatch takes `mode` and `prose` (`generate`|`skip`).
- `pnpm db:build:prose` writes one generated sentence per commander into `commander_support.prose` (needs `ANTHROPIC_API_KEY`); the scheduled run is the `prose` job on staging and `copy` installs the sentences on production. Every run is bounded by MEASURED DOLLARS: `PROSE_MAX_USD` (default $6) and `--max-commanders` (default 2,000 in the workflow). A row whose `prose_input_hash` still matches is skipped; a commander whose attempts all fail keeps its null. `--dry-run` calls nothing.
- **The prose input hash takes the top eight themes as a SET and the top three IN ORDER.** `legacyProseInputHash` keeps the old payload for one job only: a legacy-current row is re-stamped with no model call.
- `pnpm db:restamp:prose [--dry-run]` re-stamps legacy-current rows on the database `DATABASE_URL` names. It FAILS CLOSED: `RESTAMP_TARGET_BRANCH` is never defaulted and must equal the database's `neon.branch_id`, or it exits 2 having read and written nothing. Run it on a database BEFORE that database's inputs move (an index copy or rebuild).
- `pnpm db:copy:prose [--dry-run]` installs staging's sentences on production through the catalog copy harness (`CATALOG_COPY_SOURCE_URL`, `CATALOG_COPY_TARGET_URL`, `CATALOG_COPY_TARGET_BRANCH`). A row is installed only when the source's hash equals the hash the TARGET's inputs produce; a suppressed commander is skipped; nothing is deleted.
- `pnpm db:copy:labels [--dry-run]` installs staging's card labels on production through the same harness and variables. It never calls a model, installs a label only when it is fresh against production's own card text (`planCopy`, `labelIsFresh`), and never deletes. `Card labels` runs it as a `copy` job in `catalog-production` after every successful `label` job.
- `pnpm db:index-due` prints whether the commander index is due (rule `indexDue`, `src/lib/catalog/index-due.ts`) and writes `due=true|false` to `$GITHUB_OUTPUT`. A ledger with no `ok` index build answers NOT due (`no baseline`): the first build is a dispatched catch-up.

# Catalog prices precons (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- `pnpm db:seed:prices` refreshes `printing_prices` from ManaPool. It runs as the LAST step of each
  `Catalog refresh` leg, daily, so a day's prices always follow that day's catalog on both sides
  (card-data replicate plan, 2026-09-28). The `Price refresh` workflow lost its cron in the same
  change and stays for a one-off dispatch naming one environment. The feed omits out-of-stock
  cards rather than listing them at zero, so a printing absent from `printing_prices` has never
  been stocked in any run so far, and a row with a null `price_cents` but a set `price_cents_foil`
  is stocked in foil only — neither is "free" or "unknown". The ingest upserts and never deletes,
  so presence is not the same as being stocked now: a sold-out printing keeps its last row with a
  frozen `as_of`, and any reader needing "stocked now" compares that `as_of` to the newest one in
  the table.

- `pnpm db:seed:precons` replaces `precons` and `precon_cards` from MTGJSON's `Commander Deck`
  files (plan `2026-10-11-commander-precons.md`). It runs in each `Catalog refresh` leg after
  printings and before prices, from the same artifact as the rest: `catalog:fetch` keeps MTGJSON's
  `DeckList.json` as fetched and writes ONE derived file of its own (`mtgjson-precons.json`, the kept
  fields of every Commander deck), because 197 deck responses cannot be one hash-checkable upstream
  file. The 197 deck files (~31MB gzipped) are fetched again only when the decks the index lists
  move or the cached derived file is a week old (`canReuse`); the fetch job keeps it in the Actions
  cache. Cards map by `scryfallOracleId` and `scryfallId`, never by name: a card the catalog lacks
  is dropped and counted on its precon (`unmapped_count`), a printing it lacks keeps the card with
  no printing. Each row also keeps how many of its copies the box holds in foil (`foil_quantity`, from
  MTGJSON's `isFoil`), and `precon_tokens` keeps the deck's `tokens[]` at their token printings; a token the
  token catalog lacks is dropped and counted in the run's line (1 of the feed's tokens on 2026-10-14, when only
  31 of 197 decks listed any). A cached derived file without either field reads as no cache. Twins are one set's decks with identical lists (16 Collector's Editions on
  2026-10-11); a Commander Anthology reprint of an older list is its own row. The publish is one
  transaction under the `catalog-ingest` lock, stamps `catalog_refreshes`, and REFUSES (exit 2,
  nothing written) under 180 kept decks or over 1% unmapped copies. On a database the precon
  migration has not reached it warns and exits 0, and `db:catalog-sources record` records nothing
  for `precons` there, so a refresh that outruns a deploy stays green. `pnpm check:mtgjson` checks
  the contract daily in `Upstream contract checks`; `pnpm measure:precons` runs the planner against
  staging, read-only, and names every precon card a started deck would meet as illegal.

- **When the catalog first showed a set or a precon** is `catalog_first_seen` (`src/lib/catalog/first-seen.ts`; upcoming-precons
  engineering half, 2026-10-14), written at the end of `seed-sets` and `db:seed:precons` and skipped with a warning on a database the
  migration has not reached. A table of its own because `precons` is REPLACED every run, and a column on `sets` would fail an ingest that
  outran its migration. **The first run for a kind is a BASELINE** (`baseline: true`): everything it stamps was already there, so its
  date is the day stamping began, and no reader may call it an arrival. `lib/precons/upcoming.ts` reads the upcoming Commander sets
  (type `commander`, not digital, released after today's UTC day; an upcoming precon is a SET before it is a `precons` row, since MTGJSON
  lists a deck at release). Announced lists only what is not yet released (Hugh, 2026-11-10): a set leaves from the start of its release
  day (UTC), whether or not a `precons` row lists it, so for the day or two before MTGJSON lists the decks it is in neither the group nor the list. `user_prefs.upcoming_seen_codes` holds what a reader has been
  shown: a set code for a set announced, `lists:<code>` for its decklists listed, and `markUpcomingSeen` writes only when it adds a key,
  because `user_prefs` carries the `user_data_touch` trigger since 0123 and any UPDATE moves the stamp. `revealed.ts` reads a set's
  revealed commanders, `arrivals-read.ts` the precons listed in the last 30 days, and `arrivals.ts` holds the pure rules (the banner's
  lines, the seen keys, the countdown, `new`, the Announced filters). **None has a caller beyond its tests and
  `pnpm probe:upcoming-precons`** until the plan's PR 2 and 3 (`2026-10-14-upcoming-precons.md`).

## Store prices (TCGplayer, Card Kingdom)

Store preference plan (lane 58, 2026-11-22). PR 1 writes the tables; PR 2 teaches `loadPrices` to read them; no caller passes a store until the settings action and the STORE_PREFERENCE switch. That switch was on app-wide from 2026-11-28 and retired 2026-12-21: every reader's store is now their own choice.

- **Tables.** `printing_prices` stays Mana Pool's, untouched. `printing_store_prices` and `token_store_prices` hold the other stores, PK `(scryfall_id, store)`, `store in ('tcgplayer', 'cardkingdom')`. A separate table fails closed: a reader not taught about stores keeps reading Mana Pool and can never double a total by missing a store filter. Each finish has its own price, quantity and link column. Card Kingdom sells each finish on its own page with its own stock, and a null foil or etched link falls back to `buy_url`.
- **Liveness is per store**: a row is live when its `as_of` is its store's newest. `as_of` is the SOURCE's time (Scryfall's bulk index `updated_at`, Card Kingdom's `meta.created_at`, read as UTC), never the run's clock. Upserts never delete, and never go backwards (`setWhere existing.as_of <= excluded.as_of`), so a retried older file cannot pull a store behind its mark; the run counts written rows from `RETURNING` and reports the rest as "held back". Each store is one transaction.
- **TCGplayer** is Scryfall `default_cards`' `prices.usd`, `usd_foil` and `usd_etched`: TCGplayer's MARKET price (recent sales), not a listing, so every quantity is null (no stock signal, never 0). Links are built from `tcgplayer_id` (`tcgplayer_etched_id` for etched): `https://www.tcgplayer.com/product/{id}`. Never Scryfall's `purchase_uris`, which carry Scryfall's partner tag. In `Catalog refresh` it reads the fetch job's artifact, so it costs no second Scryfall download. It refuses when under 90% of priced printings carry a `tcgplayer_id` (99.1% on 2026-11-22), so a renamed field fails loudly instead of nulling every link.
- **Card Kingdom** is `api.cardkingdom.com/api/v2/pricelist`, public and unauthenticated (Hugh ruled to include it, 2026-11-22: the public feed is intentional, and the earlier spike found no published terms). It is fetched live by its step, not through the catalog fetch job, so a Card Kingdom outage can never block the catalog. `price_retail` is the NM retail price (a two-decimal string, parsed to cents without floats); `qty_retail` 0 is a real sold out. `meta.created_at` has no zone (read as UTC, likely US local), so a Card Kingdom `as_of` orders its own runs and is never compared with the clock. An etched SKU is a `variation` starting "Foil Etched", whatever `is_foil` says. A `scryfall_id` that is not a uuid is skipped, not sent: the 2026-11-22 feed carried one 35-character id, and Postgres fails the whole lookup chunk on it. Two SKUs for one printing and finish (238 on 2026-11-22, mostly a card and its The List reprint under one Scryfall id) fold to the in-stock one, then the cheaper. A link that resolves off `meta.base_url`'s origin is skipped. Measured 2026-11-22: 154,942 rows, 612 with no Scryfall id, 100,530 printings after the fold, about 69MB.
- **Affiliate ids**: none yet (Hugh, 2026-11-22). `buy_url` is the store's plain page, so an id goes on at the read with no schema change.
- **Running it.** `pnpm db:seed:store-prices` (both, or `--store=tcgplayer|cardkingdom`). The download and parse happen first, then the lookup and writes run under the `catalog-ingest` lock, so no other ingest waits on a network read. A database that has not applied the migration yet (staging migrates at its daily deploy) is skipped with a message and exit 0. In `Catalog refresh` it is the step after "Record what was ingested" (job `all` or `store-prices`), so a store failure fails the leg without skipping anything the catalog needs. A `store-prices` run does not record `default_cards` as ingested. `Price refresh` takes a `store` input (`manapool`, `tcgplayer`, `cardkingdom`, `stores`). One store failing leaves the other written and exits non-zero. No catalog stamp yet: the reads that would need one do not exist.
- **Contract checks**: `check:cardkingdom`, plus `check:scryfall`'s `prices` keys and index `updated_at` (docs/agents/ci.md).
- **The read** (`loadPrices(oracleIds, picks, printingIds, store = "manapool")`, `src/lib/decks/price-query.ts`). Mana Pool's statement is byte for byte what it was before stores, pinned by `price-query.manapool.sql` (every shape the read issues, rendered on main before the change). Any other store joins its rows of `printing_store_prices` (`storeRows`) in all three halves and takes its own newest `as_of`. Stock is turned into Mana Pool's shape at the read: a finish at `quantity` 0 is nulled, so a printing with only its foil in stock reads foil-only; a printing with every priced finish at 0 is `sold_out`, keeps its figures, sorts behind every live printing, and its fact carries `soldOut: true`, which `priceState` draws as sold out. TCGplayer's quantity is null, so its priced finishes always stand.
- `user_prefs.preferred_store` (`manapool`, `tcgplayer`, `cardkingdom`; null reads as Mana Pool, so no backfill) lands in the same migration.
- **The reader's store** (PR 3a, migration 0268) comes from `readerStore(userId)` (`src/lib/stores/preference.ts`): `user_prefs.preferred_store`, or Mana Pool when that is null or not a store the app quotes (a failed read throws, like every other read). (Until `STORE_PREFERENCE_ENABLED` was retired, 2026-12-21, it also took the reader's env and read Mana Pool, and no row, while the switch was off.) `savePreferredStore` (`src/app/settings/store-actions.ts`) writes the choice; it refuses only a store the app does not quote. A choice of Mana Pool is stored as `manapool`, never null, so "chose Mana Pool" stays distinct from "never chose". A save moves the reader's stamp (`user_prefs` carries `user_data_touch`), so the payloads `cachePageForUser` keys on it (Home, `/decks`, shopping, wishlist, precons) redraw in the new store. A cache keyed on anything else must add the store to its key when it starts reading one. Totals never mix stores, and the Mana Pool cart stays Mana Pool only.
- **`wishlist_items.price_store`** (0268) is the store a line's `price_at_add_cents` baseline came from; null means Mana Pool, which covers every baseline older than the column. A want or a printing choice reads its baseline in the reader's store (`readerStore`) and records that store. The price job (`noticePriceDrops`, PR 3b) resolves each reader's store (`storeOf`) and, for a line whose baseline is not in it, re-baselines the line at that store's figure and clears `price_noticed_at` before it judges a drop, so changing store never reads as a price drop. A store with no live figure for the card empties the baseline for a later run to fill, and an empty line is never judged meanwhile (the run counts it `awaiting`): two stores' figures are never compared. The write re-checks the reader's `preferred_store` against the value the run read, so a reader who changed store mid-run (and may have added a line in the new one) is left for the next run; a baselined line whose store still differs is skipped (`otherStore`). With no reader choosing a store, the job reads and writes what it did before, with `price_store` set to `manapool` on each line it fills. A drop in another store than Mana Pool keys its own dedupe week (`priceDropKey`), and its cooldown counts only drops told in that store (`lastFeedItemAt` with `store`), so a drop told in the old store never holds back the new store's.
- **A price drop names its store** (`feed_items.data.store`; absent on older items, read as Mana Pool). The stored feed branch and the push resolver share one standing rule (`standing` in `src/lib/social/feed-items.ts`): a price drop stands only in the reader's store, their `preferred_store` (Mana Pool when unset). Every reader's caller passes `storeOn` true since `STORE_PREFERENCE_ENABLED` was retired (2026-12-21); a builder called without it (the friends-cursor paths, whose kinds hold no price drop) still reads Mana Pool. A drop told in one store is never shown or pushed beside another store's prices.

## Price history

Hugh, 2026-12-17 (feature-gap plan: collection value over time, price trends). `printing_prices` and `printing_store_prices` keep only the newest figure, and a past day's price can never be fetched again, so the history is written from the first run on, before anything reads it.

- **Table.** `price_history`, PK `(scryfall_id, store, day)`, `store in ('manapool', 'tcgplayer', 'cardkingdom')`, the three finish figures (`price_cents`, `price_cents_foil`, `price_cents_etched`). Card printings only. No foreign key to `printings`: a printing leaving the catalog must not take its history with it.
- **Change-only.** A printing writes a row on a day only when one of its three figures differs from its newest row BEFORE that day (or it has none). The price on day D is the newest row on or before D. The first run writes every live printing (about 100k per store); later days write only what moved.
- **Written by every price run, in its own transaction** (`recordPriceHistory`, `src/lib/stores/price-history.ts`), after the upserts: `seedPrices` for Mana Pool, `writeStoreRows` for each other store. It reads the store's LIVE rows from the table (its newest `as_of`), not the run's input, so a store run the never-backwards guard held back rewrites the newest day as it stands. `day` is that `as_of`'s date, never the wall clock. A row with no figure at all is skipped, and a printing absent from the live rows (sold out at Mana Pool) writes nothing: its last price stands.
- **Re-runs are idempotent.** The run deletes the LIVE printings' rows for the live day, then writes, so a second run on one day replaces that day, and a price that went back to the previous day's leaves no row. A printing that sold out between two runs on one day keeps the first run's row.
- **Never backwards.** Mana Pool's upsert has no never-backwards guard, so a stale feed can move its live day back. The history refuses a live day older than the store's newest recorded day (logged, nothing written) rather than rewrite the past from a later fetch.
- **Before the migration.** A database without the table (staging migrates at its daily deploy) skips the history with a log line and still writes the prices (`priceHistoryTableExists`).
- **Readers.** Collection value over time (below) reads it. Price trends will.

## Sealed prices

Hugh, 2026-12-28: save Mana Pool's sealed prices daily now, ahead of price drop alerts for precons, because a past day can never be fetched again. The screens read "Precon prices", below, which is made from them.

- **Source.** `https://manapool.com/api/v1/prices/sealed` (public, no key; redirects to a dated file). Prices are whole cents: `low_price`, and `price_market`, often null. It lists only what is for sale.
- **Tables** (`src/lib/manapool/sealed.ts`). `manapool_sealed_products` holds each product's identity as last listed; `manapool_sealed_prices` holds one row per product, language and day, keyed on the feed's own UTC day. Every Magic sealed product is kept, not only Commander decks. Not change-only: a product with no row on a day others have one had no usable price in that day's feed (not listed, or listed without a price).
- **Running it.** `pnpm db:seed:sealed-prices`, run by the `Sealed prices` workflow daily at 09:40 UTC on both databases. It is apart from `Catalog refresh` so that a failed catalog fetch never loses a day, and a Mana Pool outage never stops the jobs chained on the refresh. A second run on one day updates the products it lists; a feed older than the newest saved writes nothing; a changed shape throws. A database without the migration is skipped with a message.
- **Not confirmed.** Whether `product_id` is MTGJSON's sealed product uuid. Check it against a deck's `sealedProductUuids` before joining to `precons`.

## Precon prices

Handoff `design_handoff_the99_precon_prices`; behind `PRECON_PRICES_ENABLED`, on Hugh's account alone until 2027-01-20.

- **A deck is its set code and folded name** (`deckPriceKey`, `src/lib/precons/price-key.ts`), never a store's product id or our `file_name`: three stores have to agree on it, and a deck a Collecting post names has no file until its list is out. An alert set before release carries over by itself. Editions are `regular`, `premium`, `collector`.
- **`precon_prices`**: one row per deck, edition, store, and store's own day. `quantity` is null at TCGplayer (no count) and 0 at Card Kingdom while it has none (it keeps a price). For sale means the store's NEWEST day with a count that is not 0; an older row is "the last one was". `inside_cents` is the box's own cards at that store, from cards in stock (TCGplayer gives no stock, so any price counts), with no figure where one card has none. Basic lands with no price count as nothing.
- **Sources** (`src/lib/stores/sealed.ts`): Mana Pool from its own tables; Card Kingdom's public `sealed_pricelist`; TCGplayer through tcgcsv.com, run by one volunteer with no stated terms, so requests are paced and a failure keeps the last prices. TCGplayer words a few names its own way, so Mana Pool's `tcgplayer_product_id` answers where the name does not. Anthologies (CMA, CM2) were sold four decks to a box and match nothing. On 2026-12-31 one Secret Lair deck was missing at each of Card Kingdom and TCGplayer by name.
- **Running it.** The same script and workflow as "Sealed prices", after Mana Pool's save, each store on its own: one failing leaves the others saved and exits non-zero. A day with under half the decks of the one before is refused, since a missing deck reads as none for sale.
- **Alerts** (`precon_alerts`, purged with the account; `price-alerts.ts`): a price per deck and edition, not per store, so it follows the reader's store. Saving one turns the `price-drop` news kind on. It ends when the precon is added to the collection.
- **Going off** (`price-notice.ts`), right after the prices are saved: at or under the figure at the reader's store, for sale, and not under half of the market price (a mis-listing). The alert's delete and the `price-drop` feed item, with the deck in `data.precon` (`src/lib/feed/precon-drop.ts`), are one transaction. A precon's push is never folded with another.
- **Reads** (`price-read.ts`) sit beside the cached precon payloads, never inside them: prices move daily and do not move the stamp those are keyed on. A failed read draws the page as it was.

## Collection value over time

Hugh, 2026-12-17 (handoff `design_handoff_the99_collection_value`, Q1: save a daily total per account per store, so the line reaches back past the collection ledger's 90 days and the read is one row per day).

- **Table.** `collection_value_days`, PK `(user_id, store, day)`: `value_cents`, `price_move_cents`, `priced_copies`, `copies`. Per account, so it is in `PURGE_ORDER`. No `user_data_touch` trigger: Home does not read it.
- **One figure.** A holding is worth its copies × ITS printing's price in ITS finish on that day (the newest `price_history` row on or before it). A holding resolves to a printing as `priceFor` does: its id when the catalog knows it, else the one printing its set and number (or its set alone) name; a holding naming two printings is silent. Basic lands are out. This is NOT the Stats collection card's figure, which prices by card with the cheapest-in-stock buy rule (`collection-read.ts`); the two differ by design.
- **Written after each price run commits** (`recordCollectionValuesLogged`, `src/lib/collection/value.ts`), from `scripts/seed-prices.ts` and `scripts/seed-store-prices.ts`, outside the catalog lock, in its own transaction under a per-store advisory lock. Only for the day the run's history wrote: nothing when the history refused an older day or the store had no live prices. Non-fatal: a failure is logged and the run's exit code stays the prices'. Re-runs replace the store's day.
- **Price move.** `price_move_cents` = Σ copies held now × (price on the day − price on the store's previous recorded value day), a missing figure counting 0; 0 on the store's first day. Over a range, prices = the sum of the moves after its start day, and cards = the change − prices.
- **Read** (`src/lib/collection/value-read.ts`): the recorded days, with the newest day replaced by the same figure computed live for the reader (cards added today show today); `rangeRead` per range, add/remove marks from `collection_history` in the reader's zone, movers per range. Cost of the all-accounts write is unmeasured: watch the run's log line.

## Pre-written precon Overviews

Hugh, 2026-10-27: a player sees how a precon plays before choosing it, and a deck started from that precon carries the
Overview over as its own synopsis while its list is the precon's. The Overview depends on nothing about the player (it
reads only the list and the catalog), so it is catalog data, `precon_synopses`, one row per PLAIN precon and contract (a
Collector's Edition twin resolves to its plain edition through `twin_of`). No FK to `precons`: the ingest replaces it daily.
- **The role basis is `labels`.** The reading's roles reach the prompt, so a row carries its `role_basis` and the
  primary key is (precon, contract, basis). Since `LABEL_ROLE_COUNTS_ENABLED` retired (Hugh 2026-10-31) the app counts
  roles only by label, so the build, the copy and the carry-over all work at `labels` (`PRECON_ROLE_BASIS` in
  `scripts/lib/precon-overview-request.ts`); `classifier` rows already stored are never read.

- **`pnpm db:build:precon-overviews`** writes them, ONCE, on staging. Every input is the app's own: the list a start
  writes (`preparePreconDeck`, whose card rule is `preconDeckCards`), `loadDeckProfileFromHead`, `factsWithSource`,
  `buildSynopsisPrompt` at contract 13 (the stages shape; see "Overview contract 13" below), `checkReply`, and one repair through `repairPrompt` and `applyRepair`, then `settleStages`. The transport
  is the Batch API (`scripts/eval/lib/batch.mts`, pinned to `https://api.anthropic.com` because `.env`'s proxy has no batches
  route), with the request built by the eval harness's `buildParams`. Only an Overview whose every section passed is stored.
- **`input_hash`** is the hash of that exact request (`synopsisRequestHash`), so it moves with any card text, combo, label
  or index row the request reads. A row still matching, written by this run's model, is skipped and stamped current; one
  whose request moved is marked `current = false` BEFORE anything is sent, so it is never carried over while it waits.
  `--limit N` caps what is sent, never what is checked: every precon is still hashed and marked.
  A precon whose request cannot be built has its row marked not current too, and each answer is re-checked
  against the database's own request AT THE WRITE: one whose inputs moved during the batch is stored not current.
- **Its "How this deck wins"** (`content.wins`) is written onto the row afterwards by `Win plans` with `precons` (`docs/agents/ops.md`), so it is no part of `input_hash`: the build keeps it through a rewrite of the same list, the copy installs a fitting row again when only its plan is new, and a deck started from the precon carries it. The precon's own page and the landing draw no plan.
- **`PRECON_OVERVIEW_FORCE`** (the workflow's `force` input, comma-separated precon files) rewrites those rows though their hash still matches: for a row stored without a line it should have. Same cap, target guard and checks. A precon whose box has alternates but whose stored content lacks the alternate line is sent to the one repair (`stagesRepairTargets`, through the overview).
- **The cap** is a worst-case stop in dollars: `PRECON_OVERVIEW_MAX_USD` or `--max-usd`, default and CEILING $15
  (`capMicroUsd` clamps), and a batch is sent only while dollars spent plus its worst case (counted input plus the full
  16,000-token output ceiling, at batch rates) fit (`scripts/lib/precon-overview-build.ts`). Spend goes to one
  `model_calls` row per batch, `system`/`precon_overview`, which the Costs page shows. The row is written with the batch's
  WORST case the moment the API accepts it, then replaced by what it cost; strict (one retry), so a row that cannot be
  written fails the run, naming the batch and its dollars. A run that dies while a batch runs prints its id: `--collect
  <id>` picks up its results later (the API keeps them 29 days). Each custom id carries a prefix of its request's hash
  (`customIdFor`), so a collected answer is stored only against the very request it answered.
- **It fails closed on its target**: `PRECON_OVERVIEW_TARGET_BRANCH` must equal the database's `neon.branch_id`, or it exits
  2. Locally name the database with `PRECON_OVERVIEW_DB_URL` (the env import overrides `DATABASE_URL`). `--dry-run` builds,
  hashes and prices every request and calls and writes nothing (input tokens estimated there). `--stub` answers with the
  synopsis stub and refuses anything but a scratch branch (`assertScratchBranch`); a stub row is never current for a live run.
- **The precon's READING** (small items 5, PR 6a) rides the same row: `reading`, `reading_permits`, `reading_list`,
  `reading_catalog`, `reading_profile_version`, `reading_rules_version`, `reading_analyzed_oracle_ids`, `reading_seen_seq`,
  `reading_at` (migration 0185, all nullable): exactly the `deck_profiles` row an Analyze press writes for a deck holding the
  precon's list (`preconReadingColumns`, `src/lib/precons/reading-rule.ts`), the profile with a placeholder `deckId`. It is
  the request's own input (`loadDeckProfileFromHead`), so it costs no model and no extra compute. It is judged by ITS OWN
  rule, never by `current` (the Overview's): its list, this code's `PROFILE_VERSION` and `BRACKET_RULES_VERSION`
  (`preconReadingCurrent`), and no change log entry touching its cards past its `reading_seen_seq` (`readingMoved`, H1;
  `preconReadingFresh` in `reading.ts`). NOT the catalog generation: every ingest and every copy (this one included) stamps
  it, and a deck's stored reading is never judged by it either. The build writes a row's reading, before anything is sent,
  whenever none is stored or it is not fresh (`preconReadingDue`), WHATEVER the Overview's hash says; a newly stored Overview
  takes the reading of the request rebuilt at its write. ONLY A WHOLE LIST HAS A READING: a precon the ingest kept with unmapped copies left out can be short, and Analyze's own size gate (`deckLegality`) refuses it, so its `reading_*` columns stay empty and a stale reading is cleared (`preconReadingWrite`); its Overview is handled exactly as before. `--readings-only` runs that step alone: no model, no key, no
  Overview touched (a backfill, or a scratch branch's seed). `readPreconCarry` is the read a start will make once the arrival copy lands (small items PR 6;
  until then it has no caller outside its tests, and a start still computes its reading in `after()`): a precon's
  Overview and its reading in one row, current or not.
- **A carried-over Overview** is a `deck_synopses` row with `precon_file` set and `model_call_id` NULL (a check constraint
  makes the two exclusive). It holds no allowance unit and no `model_calls` row, so the allowance, credits, `freeRunsFor` and
  the Costs page never count it (`src/lib/synopsis/carried-over.test.ts`, `pnpm probe:precon-overview-ledger`).
- **`pnpm db:copy:precon-overviews`** installs staging's CURRENT, non-stub rows on production through the catalog copy
  harness (`withCopyPair`, a source snapshot under the source's `catalog-ingest` lock, one target transaction under the
  target's). PER ROW, never whole (`planPreconOverviewCopy`, `scripts/lib/precon-overview-copy.ts`): a row is installed only
  when the request the TARGET's own catalog builds for that precon (`buildPreconRequest`, with `src/db` pointed at the target)
  hashes to it, on the same list. It is also the target's re-check: an installed row the target's inputs no longer fit, or
  whose request it cannot build, is marked not current; one that fits again is stamped current again. Nothing is deleted.
  The target's catalog generation (`catalog_refreshes`) is read before its requests are built and again under its lock;
  a moved one refuses the publish (exit 2, nothing written): run the copy again. The READING is the target's own, never the
  source's (a `seen_seq` is a position in its own database's log): every row the publish leaves on the target whose reading
  is missing or not fresh there gets the one its request was just built from (`planReadingCopy`), in the same transaction,
  with the target's log head read before the requests were built.
- **The `Precon overviews` workflow** (`.github/workflows/precon-overviews.yml`) chains on a successful SCHEDULED
  `Catalog refresh` behind `PRECON_OVERVIEWS_ENABLED='true'`: `generate` on `catalog-staging` (`staging-deployed`, the
  `ANTHROPIC_API_KEY` secret, `PRECON_OVERVIEW_TARGET_BRANCH` staging's branch), then `copy` in `catalog-production`. A
  DISPATCH runs without the variable, and its `mode` picks `generate` alone, `generate+copy` or `copy-only`.
- **The arrival copy** (`carryStoredOnArrival`, `src/lib/precons/stored-carry.ts`; small items 5, PR 6, d9's option (c))
  runs INLINE in the deck page's render on the `?from=precon` landing that `createDeckFromPrecon` and `startPreconOwned`
  redirect to (`carryOnArrival`, `arrival-carry.ts`), before the header's chip and the notices read the stored reading. It
  COPIES the precon's stored reading (`readPreconCarry`, PR 6a) as the deck's first reading, its profile given the deck's id
  and pinned to v0, and its Overview by the same rules as below, under the deck's lock and only if the edit stamp has not
  moved since the list was read. Nothing is computed. With an Overview carried, both are dated when the precon's Overview
  was written (the date line's "Analysis from the precon list · date"); with none, the reading is dated now. A stored
  reading that is NOT FRESH for the deck (`preconReadingFresh`: none, another list or version, or a change log entry
  touching it since the build) copies nothing: the computing carry-over below runs in `after()` and the page renders
  WITHOUT the chip, with no pending state drawn. A deck that already has a reading is left alone, silently.
- **The computing carry-over** (`carryOverPreconOverview`, `src/lib/precons/carry-over.ts`) is that fallback, and every deck
  `addPrecons` starts (no landing) runs it in `after()`. A deck that already has a reading returns `has_reading` at once,
  with no log line. With the OWNER's Analysis tab on, it first
  stores the deck's bracket READING through the Analyze press's own call (`computeAndStoreProfile`, no model; a press finds
  the version holding its list, so the reading is v0's; as a FIRST reading, so it never replaces a row a replay or a
  press already wrote), whether or not an Overview follows. Then, unless the deck holds a
  card illegal in Commander, it attaches the precon's Overview at the owner's contract and the labels role basis when that row is
  `current` and its list is the deck's (`carryOverDecision`): a `deck_synopses` row with `precon_file` set and no
  allowance unit, at the deck data log's head as of the row's last check (`checked_seen_seq`, a lower bound written by the build and the copy with every `checked_at`: the build reads it once per run under the `catalog-ingest` lock before any input is hashed, the copy reads it the same way on the target, before building its requests (the publish lock comes later, so it is a lower bound); the deploy's rules entry takes that lock for its insert, so no log entry is uncommitted beside a higher one; a row from before the column, or one whose head was unreadable, falls back to the entries published by `checked_at`, a transaction start; never past the reading's `seen_seq`), so a change published since then reaches the deck's data-moved rule, under the deck's own lock, and named by v0's `deck_version_synopses`. A deck
  that already has a synopsis, or whose list moved, gets none. The first edit makes it stale through today's rules.
  `importDeckOwned` is the pasted-list import, not a precon start, and carries nothing.

## Overview contract 13: the stages shape (lane e7, PR 1a-1)

A PLAYER deck's Overview is written at contract 13 (`SYNOPSIS_CONTRACT_VERSION_STAGES`) always (the Overview v2 switch is retired, and its v1 write path is gone), whatever the benchmarks switch says (the interaction reading is its own axis; 11 and 12 differed only by it). No new switch. PRECON Overviews are written at 13 too (PR 2, below): `PRECON_OVERVIEW_CONTRACT` and every precon reader (`carry-over.ts`, `stored-carry.ts`, `overview-read.ts`) select by `synopsisPreconContractVersion` (13, always). No precon reader selects a 12 row any more (production has every precon at 13); a deck's own contract 12 and older Overview draws and behaves exactly as before, including a 12 row a deck already holds from an earlier carry-over; every `>= 11` comparison (`methodNoticeOf`, the rewrite-eligibility check in `startRun`) treats 13 as the current method, and the two lists of "current method" contracts (`freeRunsFor`, `V2_CONTRACTS` in `fits-read-load.ts`) name it.

- **Shape**: `primer.strategy` is exactly three stage lines (Early, Mid, Close; the labels come from `STAGE_LABELS` by position and are never stored), `primer.tips` exactly two, no Wins by, and a land line `landKeep` stating the deck's own keep number (`landKeepNumber`) with a reason. `alternate` is absent for a player deck. All optional fields on `CheckedSynopsis` and `StoredEvidence`; content is jsonb, so no migration. A row is also a valid contract-8 row, so the shipped renderer draws the stages as numbered steps and the fixed land range from `lands` until the renderer PR draws the labels and `landKeep`.
- **Generation**: `buildSynopsisPrompt` with `stages: { alternates: [], shape: 3, landKeep }` (`stagesPromptOption`), the model call constrained to `stagesSchemaFor(3, [])`, same model, effort and ceiling as contract 11 and 12 (the extra field is about 60 tokens against 16,000).
- **Checks** (`stages-run.ts`, the header comment is the list): the contract-8 validator, then `applyStagesShape` (the Primer must hold 3 stages and 2 tips, else `wrong_count`; the land line is stored only if `checkLandKeep` passes and its refs and marks resolve), then `stagesRepairTargets` (`i3RepairTargets`) adds sections to the ONE repair, and `settleStages` applies the explained-once post-pass to what is stored, refusing Key cards left under their minimum. Every other `stagesChecks` check is advisory, as in the eval harness (`scripts/eval/overview-stages.mts`, which is the reference for any change here).
- **Stub**: `SYNOPSIS_STUB` modes work at contract 13 (`stubReply(..., v2, stages, alternates)`).

### Precon Overviews at contract 13 (lane e7, PR 2)

- **Write**: `buildPreconRequest` builds the prompt with `stagesPromptOption(facts, alternates)` and the params with `stagesSchemaFor(3, alternates)` (`preconRequestParams(prompt, alternates)`), at the same model, effort and 16,000-token ceiling as 12, so the dry-run's worst case and the $15 cap are unchanged. The request hash moves for EVERY precon: each stored 12 row is simply not the current row (the key is `(precon_file, contract_version, role_basis)`), and the next build writes 13 beside it.
- **Alternate commanders** (`src/lib/precons/alternates.ts`, `preconAlternates`): read from this database's `precon_cards` joined to `cards` for the file being built. A card is an alternate when it is on the main board (`is_commander` false), held in foil (`foil_quantity` > 0 on some row), commander legal and `isCommanderCandidate` (the two checks `preparePreconDeck` makes of the face commander), and not the face commander or its partner. Sorted by name; a box without any has `[]` and no alternate line. `stages.ts`'s `alternateCommanders(file)` is the eval harness's MTGJSON-file version (`leadershipSkills` for eligibility); the build and copy use the catalog read, which is what the app can start.
- **Checks and repair** are the player write's own (`stages-run.ts`): `checkReply(.., stages, alternates)` runs `applyStagesShape`, which stores `landKeep` and, for a box with alternates, `alternate` (text, marked cards, `evidence.alternate`) when `checkAlternateLine` passes and its refs and marks resolve, else leaves the line out (the build logs a stored row that lacks it). `stagesRepairTargets(.., { alternates })` adds sections to the ONE repair (`Job.extra`); `repairPrompt(.., { reasons, alternates })` and `applyRepair(.., stages, alternates)` run it; `settleStages` (`Job.settle`) runs before the store, and the row carries `interactionShared: true`. `--collect` leaves a first answer that would have needed a repair to the next run.
- **Copy** installs ONLY rows at the current precon contract (13). **Readers and the carry-over** take the contract-13 row only: production holds all 182 plain precons at 13 (verified 2026-10-30; the 16 Collector's Edition twins carry no row, they resolve through `twin_of`), so the contract-12 fallback (`pickOverviewRow`, `synopsisPreconFallbackContract`) is gone. A deck that already holds a 12 row keeps reading it.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- `pnpm db:seed:prices` refreshes `printing_prices` from ManaPool, as the LAST step of each `Catalog refresh` leg. The feed omits out-of-stock cards, a null `price_cents` with a set `price_cents_foil` is foil-only, and the ingest upserts and never deletes, so "stocked now" means comparing a row's `as_of` to the table's newest.
- `pnpm db:seed:precons` replaces `precons` and `precon_cards` from MTGJSON's Commander decks, after printings and before prices in each `Catalog refresh` leg. Cards map by `scryfallOracleId`/`scryfallId`, never by name. The publish is one transaction under the `catalog-ingest` lock and REFUSES (exit 2, nothing written) under 180 kept decks or over 1% unmapped copies; on a database the migration has not reached it warns and exits 0. `pnpm check:mtgjson` checks the contract daily; `pnpm measure:precons` is read-only against staging.
- `pnpm db:build:precon-overviews` writes every plain precon's Overview (`precon_synopses`) ONCE, on staging, with the app's own synopsis inputs and checks at contract 13, through the Batch API. A row whose request hash still matches is skipped; one whose inputs moved is marked not current first. Each row also stores its precon's bracket READING (`reading_*`, the `deck_profiles` row a press would write, no model), rewritten whenever missing or not fresh by its own rule (list, profile and rules versions, no change log entry touching it; never `current`, never the catalog generation), whatever the Overview hash says; `--readings-only` does that step alone (no key, no Overview touched), and the copy writes the TARGET's own reading. HARD CAP: `PRECON_OVERVIEW_MAX_USD`, default and ceiling $15, a worst-case stop. It refuses any database but `PRECON_OVERVIEW_TARGET_BRANCH`; `--dry-run` calls nothing; `--stub` is scratch-branch only; `--collect <batch id>` recovers a batch a dead run submitted. A carried-over Overview has `precon_file` set and no `model_call_id`, so no call count sees it.
- `pnpm db:copy:precon-overviews [--dry-run]` installs staging's current precon Overviews on production through the catalog copy harness (the same three variables), PER ROW: only when the request the TARGET's own catalog builds hashes to the row's, on the same list. It also re-checks the target's installed rows and marks one its inputs no longer fit not current, and it refuses when the target's catalog generation moved while it built its requests; it never deletes and never calls a model. Both scripts work at the `labels` role basis (a row's `role_basis`, part of its key). The `Precon overviews` workflow chains on the scheduled `Catalog refresh` (needs `PRECON_OVERVIEWS_ENABLED='true'`); a dispatch runs without it, `mode` `generate` (staging only), `generate+copy` or `copy-only`.
- **A precon start carries over its precon's bracket reading and Overview** (for every owner: `ANALYSIS_TAB_ENABLED`, which gated it, is retired, always on, 2026-11-01). On the start's own `?from=precon` landing the deck page's render COPIES the precon's stored reading and Overview (`carryStoredOnArrival`, `precon_synopses.reading_*`, no compute) before it reads the stored reading, so the chip shows at once; a stored reading that is not fresh for the deck copies nothing, the computing carry-over runs in `after()` and the page renders without the chip (`carryOnArrival`). Precons I own, which has no landing, keeps `after()`. A deck that already has a reading is left alone, silently. The computing carry-over (`carryOverPreconOverview`) stores the reading through the Analyze press's own call, then the Overview only when its `precon_synopses` row is current, at the owner's contract and role basis, on the deck's very list, and the deck has no synopsis yet. No model is called and no allowance unit is held. Proof: `pnpm probe:precon-overview-carry`.
- **`catalog_first_seen`** (`src/lib/catalog/first-seen.ts`) records when the catalog first showed a set or precon. A kind's first run is a BASELINE (`baseline: true`): its date is the day stamping began and no reader may call it an arrival. `markUpcomingSeen` writes `user_prefs.upcoming_seen_codes` only when it adds a key (the stamp trigger moves on any UPDATE). Upcoming-precons readers have no caller beyond tests and `pnpm probe:upcoming-precons` until the plan's PR 2 and 3.

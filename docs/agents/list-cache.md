# List cache (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- **Home and `/decks` cache their whole payload per reader, keyed on a stamp the DATABASE
  moves** (Performance PR 6). `user_data_stamps` holds one counter per reader, and every
  per-user table those two pages read carries the `user_data_touch` constraint trigger, which
  bumps it at COMMIT. `cachePageForUser` (`src/lib/cache/page-cache.ts`) reads the stamp fresh
  on every request and puts it in the key, beside the catalog generation, the page's code (see "A release
  keeps the saved lists it did not change"), the switches and, for Home, the UTC date the Ready-to-build pair rotates on. So a write
  invalidates the pages by construction, whoever wrote it: an action, an `after()`, the render
  path's own score write, a job or a script. Nothing has to remember to call anything, which
  is the point: the tag approach had eleven actions writing those tables without clearing it.

  **Deferred to commit, because an immediate stamp can deadlock.** A per-statement trigger
  takes the reader's stamp row at the first statement and holds it, so two transactions for
  one reader that also lock two rows in opposite order form a cycle through the stamp. At
  commit it is the last lock a transaction takes, and nothing in this schema is deferrable, so
  a transaction waiting on a stamp waits on one that is already committing.
  `probe:list-stamp` shows both halves: the interleaving commits with the shipped trigger and
  deadlocks with `set constraints ... immediate`.

  A degraded ranking is served and never stored (`store: false`), because it recomputes on
  every visit by design. A stamp that cannot be read (a preview deploy runs no migrations)
  renders uncached rather than wrong.

  **It ships behind `LIST_CACHE_ENABLED`** (Hugh, 2026-09-27): `'true'` on staging, unset on
  production until he has watched it. Off means OFF: `cachePageForUser` reads no stamp, stores
  nothing and runs the page exactly as before the cache existed. Commanders and Discover alone go back to the reader's
  tag, the deployment and the hour (`unstamped: "tag"`). The triggers run either way.

  **The runbook, and its ORDER is the point:**

  - **A cached page looks stale:** set `LIST_CACHE_ENABLED`'s app-wide row to `killed` (no deploy; its variable no longer decides it since flags-in-DB PR 2, and it falls back ON when the override read fails), or Vercel
    Instant Rollback to the deployment before the cache. Nothing in the database changes.
  - **Writes are failing on a `user_data_touch` trigger:** FIRST turn the cache off or roll back,
    THEN run `pnpm list-stamp:triggers disable` against that database. Never the other way
    round: disabling the triggers while cached code is live freezes every reader's stamp, and
    every cached page is served stale after the writes that should have retired it.
  - **Never drop `user_data_stamps` while the triggers exist.** Every write to a table carrying a `user_data_touch` trigger (`pnpm list-stamp:triggers` reads the live set)
    would then fail on the missing table.
  - **Permanent removal is a follow-up migration**: drop every `user_data_touch` trigger (read the live set, never a count), then the function,
    then the table. `list-stamp:triggers` is the emergency lever, not the way out.
  - **Coming back:** `list-stamp:triggers enable`, then the app-wide row back to `on`. A stamp that
    sat still while writes landed says nothing about them, so `enable` moves every reader's stamp
    and each starts on a fresh miss. A deploy does not do that job (next section).

## One reader's write clears only that reader's lists (2026-12-21)

- **Never `revalidatePath` a page readers share.** Next files the page's path on every `unstable_cache` READ as a soft tag,
  and `revalidatePath` expires that tag, so it retires the entries read there whoever they belong to. Reproduced on Next
  16.4.5 with two readers' entries on one page: clearing one reader's tag left the other's, and revalidating the path
  dropped both. Until then a deck edit named `/`, `/decks`, the cart, `/collection` and more.
- **What to call instead:** `revalidateUserLists(userId)` for the reader's lists, or the deck's own `/decks/<id>`, which has
  one reader. A page keyed on the data stamp needs no call: the write moves the stamp.
- **The browser needs no path either.** Next's client drops every page it holds on any revalidation in an action, and
  redraws the page the action was called from. Inside `after()` the reply has gone, so nothing there reaches the browser.
- `/settings` is still revalidated by its own few switches; it reads the collection list only for a reader with cards kept
  back. `pnpm check:shared-paths` holds the rest.

## A release keeps the saved lists it did not change (2026-12-21)

- **Home, `/decks` and the cart are filed under their CODE, not their deployment** (`src/lib/cache/code-key.ts`).
  `scripts/list-code-keys.mjs` runs in the build script, after the migrations, and fingerprints each page's own
  `cachePageForUser(...)` call: its text, the declarations it names, and every import they use, bundled whole. The
  lockfile, the migrations journal and the build's values of the variables that code reads go in too, so a dependency
  bump, a migration or an environment change resets the lists as a release used to. `next.config.ts` inlines the result
  as `LIST_CODE_KEYS`. Over 149 releases (Dec 16 to 21, 2026) the fingerprints changed in 34 (Home), 35 (Decks) and 33 (cart).
- **It falls back to the deployment** on a local server, when the build could not compute a fingerprint, and when the
  catalog's generation cannot be read. CI runs `pnpm check:list-code-keys`, which fails instead.
- **Every other cached list keeps the deployment in its key** (Collection, Sets, Commanders and Discover moved on 2026-12-22, below). Those that call `cacheForUser` directly are retired by the
  reader's tag, and a deploy hides a missed tag call. The rest of `cachePageForUser`'s (the precon pages, Stats, the
  guided form's reach) are keyed on the stamp and simply not moved yet. Before adding one to `CODE_KEYED_PAGES`, prove every write it depends on reaches its key.
- **To retire every saved list at once without a deploy:** stamp the catalog (`scripts/stamp-catalog.ts`). To stop serving
  them: the `killed` row above. A rollback does neither when both builds carry the same fingerprint.
- **A payload that ages on its own is judged after the cache**, since an entry can now be a day old: `/decks` drops a guided
  run's line past its 24 hours on each request (`guidedTileLive`).

- **Every `unstable_cache` key names the database** (`databaseKey()`, `src/lib/cache/database-key.ts`, 2026-12-21).
  On Pro every project in the team shares one data cache, split only by `VERCEL_ENV`
  (<https://vercel.com/docs/runtime-cache/data-cache#storage-scope-by-plan>), and staging deploys as `production`. The
  catalog and index generations named neither the database nor the deployment, so staging and production could answer
  each other's. The shared wrappers (`cacheForUser`, `cachedWhen`, `servePreview`) add it; a new direct
  `unstable_cache` over a database read must too. The admin's cost entry reads no database and does not.


## Catalog reads every server shares (2026-12-22)

- **The precon figures, the commander printings and the strategy baseline** (`cacheForCatalog`, `src/lib/cache/catalog-read-cache.ts`)
  are read from the catalog alone, so one entry answers for every reader. Each keeps its ten-minute memo in its own process, and
  the shared entry stands behind it. Before, a new server or a release started empty and the first deck opened on it read the whole
  catalog three times: on staging 0.5 to 0.9 s of the wait for the card list, and about 2 s of the rest.
- The key is the catalog generation (with the label generation, for the baseline), the code's fingerprint and the database. An ingest
  that writes a table one of them reads must call `stampCatalogRefresh`; a day's ceiling heals a missed stamp.
- `load` may read nothing of any player's, and must return plain JSON (`storeBaseline` turns the baseline's Maps into pairs).

## The second counter: what a reader owns (migration 0318, 2026-12-22)

- **`user_data_stamps.collection_stamp` moves only for the six tables that say what a reader owns** (`COLLECTION_STAMP_TABLES`:
  cards, art picks and the four token tables). `stamp` is too broad for Collection and Sets: a deck edit and the
  commander scores move it, and neither changes a card. Both sit in one row and move in one upsert, so there is still
  one lock per reader, taken last.
- **The token tables gained the trigger with it.** Until then a token edit moved no stamp. They move `stamp` too, as every
  table carrying the trigger does, so Home rebuilds once after a token edit though it draws none.
- **A table joins the list in two places**: the function (a new migration) and `COLLECTION_STAMP_TABLES`. A test holds
  them equal. `pnpm probe:list-stamp` proves both counters, a transaction that writes both kinds of table included.

- **Collection, the Sets index and a set's grid are saved on it** through `cacheForCollection`
  (`src/lib/cache/collection-cache.ts`): the key names `collection_stamp`, the list's code fingerprint (`CODE_KEYED_PAGES`:
  `collection`, `sets`, `set-grid`) and the catalog generation, and the entry carries NO reader tag, since every deck write
  clears the tag. So a release, a deck edit and a tag clear all leave them alone, and a card, token or art write retires them.
  The ceiling is a day. Behind `LIST_CACHE_ENABLED`; with it off, or the counter unreadable, they are saved under the tag
  and the deployment for an hour, and the writes still clear the tag, so turning it off is safe at any moment.
- **Their loaders may read only the six tables.** `check:list-cache` follows each call function by function
  (`collectionCallTables`), dynamic imports included, and fails on any other per-user table. That is why "You own both" is
  drawn after the cache (`markComboPartners`) and the list's pairs query reads no deck.
- **`set-deck-fits` stays on the tag, on purpose:** it reads the reader's decks and `edhrec_cache`.
- **A write that changes a card must still clear the tag** (`invalidateCollectionReaders`): Settings and the deck lists
  that call `cacheForUser` directly have nothing else, and Commanders and Discover have nothing else while the cache is off.

## Commanders and Discover (2026-12-22)

- **Both are saved on `stamp` through `cachePageForUser`**, from files of their own (`src/lib/commanders/payload.ts`,
  `src/lib/discovery/payload.ts`), under their code. Until then a release emptied them: on production, four rebuilds each
  took 1.3 to 3.7 s (Commanders) and 2.0 to 4.8 s (Discover), against under 0.2 s saved.
- **The key also names** the hidden set, the label generation (a label build moves no catalog stamp) and, for Discover, the
  sort and the store. `check:list-cache` holds the rest (`KEYED_LISTS`).
- **They move with any write that moves `stamp`**, not only the ones that change a ranking, so a logged game or a flip of
  Free cards only costs each one rebuild. The first Commanders visit after a card write saves the reader's scores, which moves `stamp` too, so the next
  visit rebuilds once more.
- **`unstamped: "tag"`**: with `LIST_CACHE_ENABLED` off or the stamp unreadable they go back to the tag, the deployment and
  the hour, as before. Discover's fields route reads the same entry for every batch, so unsaved it would rebuild for each.
- A list built over a read that fell back (availability, prices, the label generation) is served and not saved, so while
  that read keeps failing Discover rebuilds for the page and for each batch. A degraded ranking is not saved either: each
  visit recomputes it and saves the scores, which retires the reader's other lists on the stamp too. On
  2026-12-22 no production reader had a degraded row.
- **Both are packed** (`packed.ts`): `cachePageForUser` files text inside JSON, so every quote costs twice what it did.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **Home and `/decks` cache their whole payload per reader**, keyed on `user_data_stamps`, which every per-user table they read bumps at COMMIT through a deferred `user_data_touch` constraint trigger (`cachePageForUser`, `src/lib/cache/page-cache.ts`; behind `LIST_CACHE_ENABLED`, staging on, production unset). A degraded ranking is served and never stored. **Runbook, and its ORDER is the point:** a cached page looks stale: set `LIST_CACHE_ENABLED`'s app-wide row to `killed` (no deploy, 30 s to reach every instance); a rollback helps only when the older build's code fingerprint differs. Writes failing on a `user_data_touch` trigger: FIRST turn the cache off or roll back, THEN run `pnpm list-stamp:triggers disable`; never the other way round, or every cached page is served stale. Never drop `user_data_stamps` while the triggers exist. Permanent removal is a follow-up migration: drop every trigger (read the live set), then the function, then the table. Coming back: `list-stamp:triggers enable` (which moves every stamp), then the app-wide row back to `on`.
- `pnpm list-stamp:triggers disable|enable` takes every `user_data_touch` trigger out of the
  write path, or puts it back, in ONE transaction. It takes every table lock up front in
  one `lock table` statement under a 5s `statement_timeout`, so the app's writes wait at most ~5s
  once, and a busy database rolls the whole run back. A per-table `lock_timeout` would not do
  that: each table could wait its own 5s while the tables already locked stayed blocked. It reads the triggers the database actually
  has, not a list, and reads them back afterwards. The target is NAMED, the `pull:staging` rule:
  `STAMP_TARGET_URL` and `STAMP_TARGET_BRANCH`, and a branch that does not match what the
  database reports stops the run before anything is altered. Rehearsed on a branch of staging
  migrated to 0073: a wrong branch refused, `disable` took all sixteen and `probe:list-stamp`
  then failed 66 checks, `enable` put them back and it passed. The runbook above says WHEN.

- **The Announced group's deck names ride the precons payload** (#2981 PR B). `loadUpcomingPayload` reads `wizards_collecting_posts.deck_names` (`loadAnnouncedDeckNames`) beside the early lists, so the names are cached on the catalog generation the collecting ingest stamps after a run that saved a post (`stampCatalog`). A failing read falls back to `{}`: the set draws the none plate and the shipped counts, and the failure is recorded with `recordSoftFailure()`, so the payload is not stored. An entry cached before this shipped has no `names` and reads as none.

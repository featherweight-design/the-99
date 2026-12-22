# List payloads (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- **`/discover` ships whole rows for its first window only** (list payload plan, PR 3). The page
  cuts every row outside its URL's first 25 down to the list columns (`cutToWindow`), and the rest
  of each row's draw fields arrive from `GET /api/discovery-fields?sort=&b=&s=` (`b`, the role basis the page's
  payload was counted by, so a later switch flip never mixes bases) — signed in, at most
  `MAX_FIELDS_BATCH` (200) slugs, answered `private, no-store` from the same cached payload the
  page reads (`loadDiscoveryPayload`), so the two cannot disagree about a row. The window is cut
  at the request and never stored: the cache entry stays keyed on the sort (and the role basis) alone. `probe:payload`
  holds what ships to 0.3MB (the worst account measured 0.253MB for `fit` and 0.133MB for `new`,
  against 1.104MB for the whole entry), and fails with every row shipped whole.

  **The server's window must be the client's.** The page finds its first 25 through
  `lib/discovery/window` — the same search, set, order and colour steps the view runs — so a row
  the view draws on arrival always arrived whole. A row it wants and does not have holds the list
  under `aria-busy` with the previous rows standing, and `Show more` goes busy and ignores a press;
  no new visuals (Hugh, option a).

  **The background fetch never renders.** The loop (`ui/use-withheld-fields.ts`, shared with
  `/collection` since PR 4, and `useDrawFields` wraps it) lives outside React state: one
  batch in flight, the reader's waiting rows first, the rest after `requestIdleCallback`, and a
  render only when a batch lands a row the reader is waiting on. A link click, the Navigation
  API's `navigate`, `pagehide` and unmount abort the batch in flight; a `router.push` away is seen
  only at commit.

  **A batch the reader waits on that fails for good says so** (Sentry THE-99-N, 2026-12-12: a
  transport `TypeError` "Failed to fetch" on `/collection`, 5 events, not an abort of ours). The loop
  retries an urgent batch at 1 s, 3 s and 9 s; past the last, `gaveUp` is set and the hook returns
  `failed` and `retry`. `/collection` (`collection/browser.tsx`) and `/discover` (`commanders/discovery-view.tsx`)
  then draw `ui/fields-failed.tsx` under the list while it is still incomplete: one MutationError line
  ("We couldn’t load those cards." / "...commanders.", `lib/copy/withheld-fields.ts`) and Try again, per
  `error-placement.md` W3 (a failed read stays in its surface, never a toast). The list keeps the rows
  already drawn, `aria-busy` at full opacity. Try again restarts the pauses and asks at once; a change
  of window, a new payload or a remount clears the failure. A BACKGROUND batch that fails never draws
  the line: nobody is waiting on it. `pnpm probe:fields-failed` proves it.

  **Measured on the slow profile, the batches cost the next navigation nothing**: pressed at the
  same moment after landing (20s or 30s), `/discover` → `/commanders` reads 1.3s on main and on
  this build, with a batch in flight or with the route blocked. What DID move is WHEN a reader can
  press. The page's document went from 1.41MB (~15.5s to arrive) to 528KB (1.6s), so the page is
  usable at ~7.5s instead of ~17.7s, and a press that early queues behind the app's own startup
  downloads (its JS, the fonts, and at the time Clerk's prebuilt UI, not fetched from `prefetchUI={false}` on 2026-10-12 until 2026-11-14, when it was turned back on for the sign-up challenge, and from 2026-11-28 fetched only on `/sign-up` and `/sso-callback`) and arrives at ~24s. That is startup
  contention, identical with the fields route blocked, and not this feature's cost. It also means
  a harness that presses "2s after the router exists" compares two different moments on two
  builds with different load times; press at a fixed time after landing instead.

- **`/collection`'s cached list lives a day, not an hour** (`LIST_CEILING_SECONDS`, `cacheForUser`'s
  `ceilingSeconds`). The tag, the catalog generation and the deployment name every input, so the ceiling
  backstops a missed tag call and any write made outside a request (a seed or probe script, `pull:staging`; reseeding a fixture account serves its old list for up to a day); at an hour a reader who came back after lunch rebuilt the list
  (~1.3s at 3,000 unique cards). A rebuild logs `[collection] list rebuilt <ms>ms source=<warm|visit> pool=<open/idle/waiting at start>><at end> rows=<ms> prices=<ms> bracket=<ms> combos=<ms> pricesWait=<ms>` (no id, no count; `rebuild-timing.ts`), and a rebuild over 10s also raises a Sentry warning (`collection-rebuild-slow`) with the same fields. It exists because one rebuild took 69s in production on 2026-12-03 (walkthrough 3.1) and nothing named the phase or the pool state. It is the only line: a hit logs nothing, because the fields route reads the list once per batch. Size is by UNIQUE
  cards, not quantity: 3,011 unique (4,663 owned) is ~1.2MB plain. The list is filed GZIPPED
  (`cache/packed.ts`, base64: 0.28 of plain at 2,926 cards), because the plain entry passed the data
  cache's 2MB limit near 5,400 unique cards and a 7,256-card reader rebuilt it on every visit; packed,
  the limit is ~20,000. `probe:payload` measures the packed entry. A columnar re-encoding was planned
  and not needed.

- **`/collection` ships whole cards for its first window only** (list payload plan, PR 4), the same
  shape as `/discover`'s and through the same loop. The page reads its URL (`q c t s avail sort
  dir`), finds the first 200 with `lib/collection/window` (`parseBrowseParams`, then the pure
  `filterCards` and `sortCards` the browser runs), and cuts every other card to the columns a
  filter, a search or a sort reads (`encodeCollection`'s `keep` window). The art, the cost, the facts and the combo
  partners (`COLLECTION_DRAW_KEYS`) arrive from `POST /api/collection-fields` (`{ ids }`) in batches of up
  to 500 oracle ids (500 ids is ~18 KB, too long for a query string; the GET stays at 200 for a client
  that has not reloaded), read for THOSE ids only (`loadBrowseCardsFor`: the reader's rows of those cards,
  the same passes as the list, no prices), never through the page's cached list: a miss there rebuilds the
  whole collection and a visit makes ~50 batches at 10k cards (measured 4.5s and 3.9MB of list per miss). `printedName`
  and `layout` stay on every card (search and the name sort read them). The browser parses its own first render with the
  same `parseBrowseParams`, so the cards it draws on arrival are the ones shipped whole. The page
  cuts through `pageWindowIds`, which JOINS the availability it reads beside the cached list first:
  that list carries none, and `?avail=` filters on it, so a cut over the bare list called every
  card free and drew a busy list on every availability URL (the pre-open pass found it).

  **A withheld card is marked by the decoder** (`withheld: true`, from the wire card's own shape),
  never by the fields present on a row afterwards, because a printing pick lays an `imageUri` over
  a row whether it was drawn or not. Fetched fields sit UNDER the row, so a pick's art wins, and
  they are held against the list the page decoded (`served`), not the pick-patched one, or every
  pick would drop them. A reveal or a filter reaching cards whose fields have not landed keeps the
  cards already drawn under `aria-busy`, and `Show more` ignores a press while it waits; no new
  visuals, as on `/discover`. `probe:payload` holds the shipped wire to 1.05MB (0.915MB measured,
  163.5KB gzipped; the card's availability rides as a short-keyed tuple `a`, absent when null, which
  took it from 1.058MB).

  **One columnar encoding serves the wire AND the cached entry** (`lib/cache/columns.ts`,
  `list-wire.ts`). `toColumns` stores each key once as an array (`{ v, x?, d?, u? }`): `x` lists the
  rows that have the key at all (a withheld card has no `imageUri`, and absent is not null), `d` is a
  dictionary when a column repeats (distinct x 2 <= rows), and `u:1` marks a column of UUIDs (or
  `uuid?stamp`) stored as 22-character base64url. The cached entry is `packCollection` (every card
  whole, columns, brotli q6, base64, `cache/packed.ts`); the page decodes it and re-encodes with
  availability and the first window. Measured at 23,960 unique cards (a scratch branch from
  local-dev, 50k seeded rows): plain rows 9.97MB, the old gzipped-rows entry 2.92MB (over the 2MB
  data-cache limit, so the loader reran on every request), the columnar entry 1.83MB (about 13% under
  the 2 MiB limit: headroom is thin, and the next lever is dropping the draw keys from the entry and
  reading the first window's from the database). Pack 190ms, unpack 55ms. The real largest account
  is 8.4k cards, ~0.7MB. The entry is `collection` (`cacheForCollection`, list-cache.md; it also carries the reader's own-both combo pairs, with the Two-card combos chip's count, and the reader's tokens as `kind: "token"` rows from `loadTokenListCards`, appended after the cards). A list built on a soft-failed quiet read (bracket facts, combo pairs) or a failed price read is served and never stored (`loadCollectionList` watches `recordSoftFailure`), so a flags outage cannot cache a list with no quick-chip bits for the day. The "You own both" marks are NOT in the entry: they depend on decks, so `markComboPartners` draws them from the saved pairs and one read of the reader's decks on every visit. The pairs are packed beside the cards: 0.23MB for a reader who owned all 5,031 two-card combos, so the maximal entry is ~2.06MB against the 2MiB (2.10MB) limit.

  **Its grid's art waits for the page**, except the first screen's: once the server draws the grid
  (`?view=grid`, or a desktop default), a lazy img still starts on the HTML parse, and on the slow
  profile ~2.4MB of art landed before hydration and held the page at ~20s against ~6s. The tile
  draws `HydratedImg` with the first `GRID_EAGER_TILES` (4) eager; the server cannot know the
  width, so that is a fixed count rather than columns times rows. 4 is measured: it hydrates as
  fast as the bare page at both widths, where 12 cost ~4.7s at 1300.

**`/collection` remembers the reader's sort** (`collection_sort` cookie, `<key>.<direction>`). The first window of 200 is cut by sort, so a client-only store would draw the default order and then re-sort; the cookie is read by the page and the browser alike through `withStoredSort` (`lib/collection/sort-options.ts`), which makes the stored sort the URL's default: a URL naming `sort` or `dir` wins whole. Every press of the Sort control writes it, the default included (Name is a choice too). The page cuts per request (not inside the cached list), so no cache key carries it. Proof: `pnpm probe:collection-sort-memory`.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **`/discover` ships whole rows for its first window only** (25): `cutToWindow` cuts the rest to list columns and the draw fields arrive from `GET /api/discovery-fields?sort=&b=&s=` (signed in, at most `MAX_FIELDS_BATCH` 200, `private, no-store`). The server's window must be the client's (`lib/discovery/window`). `probe:payload` holds the wire to 0.3MB.
- **`/collection` ships whole cards for its first window only** (200), the same shape: `encodeCollection`'s `keep` window, fields from `POST /api/collection-fields`, a withheld card marked by the decoder (`withheld: true`). The page cuts through `pageWindowIds`, which joins availability first. Its grid's art waits for the page except `GRID_EAGER_TILES` (4). `probe:payload` holds the wire to 1.05MB.

## A saved copy of the collection's draw fields (browser, IndexedDB)

`/collection` withholds the draw fields of every card outside its first window and fetches them from `POST /api/collection-fields` in batches of 500. At 24,000 cards that is 48 requests and about 2 MB, every visit, though the fields only change when the reader's data does.

- **The token.** The page hands `CollectionClient` a `savedToken` (`lib/collection/saved-token.ts`): a hash of the reader's id, their data stamp (`user_data_stamps`, moved at commit by every write a field depends on: import, scan, edit, printing pick, deck write), the catalog generation, the deployment and the resolved switches. It is the page cache's own key, so it is true for the same reasons, and it carries no Clerk id. It is `null` when `LIST_CACHE_ENABLED` is off or the stamp cannot be read, and then nothing is read or kept: the page behaves as before.
- **The copy.** `ui/saved-fields.ts` keeps ONE entry per list per device in IndexedDB (`the99-saved`). `createFieldsLoop` (`ui/use-withheld-fields.ts`) reads it before the first batch goes, uses it only when its token EQUALS the one the server just handed this page, and writes it once every withheld card has its fields (again only when it grew). A fresh server payload still wins: a changed stamp is a different token, so the copy is not read.
- **Storage is untrusted.** Every call is wrapped and answers "no copy" on any failure (private window, blocked site data, no IndexedDB). A second reader's first visit replaces the first's entry, and sign-out (`account-menu`, `delete-account`, `ghost-session`) deletes the database. A session that ends elsewhere leaves the entry until the next reader's visit replaces it; it can never be used by another reader, whose token differs.
- **The guard.** `scripts/lib/list-cache-tables.mjs` now holds `lib/collection/browse-read.ts` (the loaders behind the fields) to the same rule as the cached pages: every per-user table it reads carries the `user_data_touch` trigger.
- **Not covered.** The page's own first window and the wire's other columns are still sent every visit; only the batches are saved. Production stays off until `LIST_CACHE_ENABLED` is turned on there.


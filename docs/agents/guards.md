# Guards (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- `pnpm check:copy-drift` fails when a design table still quotes a string the code stopped
  emitting, in PUNCTUATION or in WORDS. Two checks, and they are built for different drift.

  **Punctuation** was the original: `MARKS` is `[—:,.]`, and a quotation differing from the code
  in one of those and in nothing else is reported. That is what the em-dash sweep needed.

  **Words** was added 2026-09-19, after the `brew` → `draft` rename left sixteen stale quotations
  across four tables and the check printed `No design table quotes a form the code stopped
  emitting` over every one. A rename leaves the punctuation alone, so the first check cannot see
  it by construction. Review found them by reading, three rounds running.

  The word check compares PROSE only — a class string, a CSS declaration and a filename are not
  copy, and indexing them compared Tailwind against Tailwind — and it looks for the SHAPE OF A
  RENAME: the same words in the same places with one or two swapped. Not set overlap, which
  rewards a table for quoting extra context and flags every label-joiner. Eight words minimum:
  below that `upload your collection` and `in your collection` are one substitution apart and
  unrelated.

  **An EXACT match is checked across every candidate before any near match is taken**, and that
  rule is worth more than it looks. Without it a table quoting a shipped string VERBATIM is
  reported the moment a sibling ships one word apart — which three refusals do
  (`We couldn’t add/clear/fill those. The deck is unchanged.`), so two tables quoting `add`
  correctly were reported as stale copies of `clear`.

  **Allowlisting that pair looked like a fix and was the opposite.** It suppressed the symptom
  and blinded the check to that sentence permanently: a later rename of the string those tables
  really quote would never be reported. Fixing the matcher instead cleared three of the four
  rows AND surfaced real drift the fourth had been hiding — `synergy-discovery.md` still quoted
  `lastSlots.fillFailed`, a key deleted when two refusal strings collapsed into one. **Reach for
  the matcher before the allowlist; an entry that hides a bug hides whatever else that bug hid.**

  **A false positive is allowlisted in `scripts/lib/copy-drift-allowlist.mjs`, with its reason,
  and that is a deliberate act that shows up in a diff.** An exemption granted silently is how
  the next rename hides. A row there says "these two look alike to a machine and are unrelated",
  never "this drift is fine". One used to name `deck-tuning.md` as a table for a feature not yet
  built; it came out when #10 shipped, and the first run without it caught real drift in that
  table (`Nothing has changed.` against the shipped `The deck is unchanged.`).

  **Its own failure paths are pinned** in `copy-drift.test.mts`, and they were run before it was
  believed: the first version reported green over a reverted rename, because `prose` tested the
  raw span and rejected every sentence containing `${…}` or a semicolon. That is the same failure
  as the guard it extends, in the guard that was extending it. The property tables ARE the spec someone implements from and they quote copy
  exactly, so a table that has drifted tells the next reader to ship a sentence the app no
  longer says. It runs in CI beside the other checks: static, no server, no browser, about a
  second.

  It exists because the 2026-09-13 em-dash sweep spent FOUR consecutive review rounds on this,
  each round naming a different partial list. Every fix was right and every round found more,
  because a list assembled by reading has a tail. It found **13 stale quotations across seven
  tables** that three hand-built inventories had all missed, because each of those was scoped
  to one PR's diff while the drift came from another PR entirely.

  Eleven of the 13 were invisible to the check's OWN first version, which is the more useful
  lesson: it printed "no design table quotes a form the code stopped emitting" over rows that
  plainly did, and review found that, not the check. **Run a guard's failure path before
  believing its green.** `scripts/lib/copy-drift.test.mts` now pins one case per failure path,
  each written as the shape that defeated the parser; every one of them was confirmed to fail
  against the version it was written for.

  **Nothing is synthesised.** The first version put a dash back where the punctuation now is
  and searched for that; it reported 46 findings, every one false, having rewritten
  `plural(n, "card", "cards")` into `plural(n — "card", …)` and matched it through wildcards
  loose enough to absorb the difference. Instead both sides reduce to their WORDS — `${…}` and
  every swept mark dropped — and a quotation is a finding only when its words match a shipped
  string exactly while its punctuation does not.

  **It reads components, not only `src/lib/copy`.** The convention here is copy-in-definitions
  and the app does not fully obey it, so `src/components/**/*.tsx` is scanned too — including
  JSX TEXT NODES, which are not string literals and which no amount of careful literal-scanning
  would ever see. `review-screen.tsx` draws its matched-count label that way, and two tables
  quoted the pre-sweep form of it.

  **Three parsing mechanics, each paid for by a miss.** Template literals nest, so an
  interpolation is skipped as a balanced `${ }` region rather than closed on the next backtick.
  A sentence assembled across `+` is folded into one string, because that is one sentence on
  screen and a table quotes it whole. And a table's quoted spans are paired by PARITY, never by
  regex search: a search-based matcher re-pairs from the next delimiter whenever a span falls
  outside its length window, and from there it reads the GAPS BETWEEN code spans as though they
  were the quotations. That one is why the first version reported clean over real drift.

  Two exclusions are deliberate. A quotation whose only extra mark is a LEADING dash is the
  component's label-joiner, not drift: `resolution-expander.tsx` renders `— {copy.prompt}`
  where `prompt` carries no dash, and those joiners were ruled deliberate on 2026-09-13. And
  prose that makes a CLAIM about the copy without quoting it — a module header saying
  "transcribed verbatim from the handoff" — is invisible to any string matcher; four of those
  were found by grepping for the claim instead, and no check covers them.

- `pnpm check:tokens` fails when a component reads a CSS custom property that no theme
  declares. It reads every `var(--x)` in `src/**` — including the interpolated
  `var(--${a ? "b" : "c"})` form, where it resolves each string literal in the expression —
  and compares them against every `--x:` in `globals.css`, plus the tokens components declare
  for their own subtrees (`--row-bg`, `--zoom-w`) and the ones `next/font` declares as
  `variable: "--font-plex-mono"`. Static, no browser, about a second.

  An unset custom property **fails silently by design** — that is what CSS does with no
  fallback — which is the whole hazard. `browse-figure.tsx` built a card-art wash from
  `--surface-2` and `--surface-3`; the palette has never had either (they are
  `--surface-raised`, `--elevated`, `--surface-sunken`), so five card tiles rendered as VOIDS
  with a count badge floating over empty space. TypeScript does not read class strings, the
  linter does not resolve CSS variables, and jsdom computes no styles, so typecheck, lint and
  6,676 tests all passed. A screenshot is what found it, which does not scale to 35 figures.

  Its first run across all 482 source files found `--base` in `review-changes.tsx` and
  `commit-sheet.tsx`, declared by no theme: the phone's sticky action bar on
  `/decks/[id]/changes` had no background at all and content scrolled visibly under it. Three
  design-table rows still specified the dead token and were swept in the same pass — nothing
  else catches a table that spells a token the code stopped reading, because `check:copy-drift`
  compares copy strings and this one reads `src/**`.

  Tests are skipped outright rather than exempted from reads only: a token declared in a test
  fixture is not declared for the app, so a component reading one must still be reported.

  **What it is about is SILENCE**, and two rules follow from that — both of which the first
  version got wrong, and review caught. A read carrying a FALLBACK is a parameter with a
  default, not a miss: `var(--bob-duration, 3s)` is `.anim-bob` letting a caller tune it, and a
  typo inside a fallback renders visibly at the fallback rather than invisibly at nothing. And
  a token a component sets on its own element is declared for THAT FILE'S subtree only — the
  first version unioned every file's declarations, so any component could read `--row-bg` with
  the property unset in its subtree and still pass.

  `globals.css` is scanned too, and is the one asymmetry: it may resolve against any
  component's declaration, because a rule selects by class and the element carrying that class
  is drawn by a component — `art-wash.tsx` sets `--art-wash-reduced-opacity` inline and the
  stylesheet reads it back under `prefers-reduced-transparency`. The reverse does not hold.
  Its own misspellings are still reported.

  `scripts/lib/tokens.test.mts` pins one case per failure path, each written as the shape that
  defeated an earlier version — because every failure mode here is a SILENT PASS, the same
  hazard as the bug it catches.

- `pnpm check:border-collision` fails when a `.tsx`, `.ts` or `.css` file under `src` uses a bare
  `border-r` or `border-b`. The mana palette is registered as theme colors named `w`, `u`, `b`,
  `r`, `g`, and Tailwind 4 turns each into a color utility, so `border-r` and `border-b` are
  ALSO `border-color: var(--r)` / `var(--b)`, and the color rule is emitted after the width rule
  and wins: a neutral divider paints mana red or black. Measured by compiling the real stylesheet
  against every utility prefix with each of the five letters: those two are the only ones that
  collide (`border-t`/`border-l` have no color token, and `rounded-r`/`rounded-b` take no color).
  A bare one needs a SIDE-SPECIFIC color beside it (`border-r-[color:var(--border)]`); a generic
  `[border-color:...]` or `border-{token}` is emitted earlier and loses. The override must carry
  the SAME VARIANT CHAIN as the token it fixes, because variant rules are emitted after the plain
  ones: `md:border-r` repaints red from `md` up over a plain override. Static, no browser, and
  `scripts/lib/border-collision.test.mts` runs the whole check against the shipped tree inside
  `pnpm test` as well as in its own CI step. It first shipped as #1272 (44 files fixed at once);
  the second pass added the variant rule and the `.ts` and `.css` files, and found none
  outstanding: 90 bare tokens in `src`, every one overridden at its own variant.

- `pnpm check:silent-catch` fails when a non-test file under `src` that opens with `"use client"` has a `catch`
  clause or `.catch(` call that neither calls `captureClientError(tag, err)` (`src/lib/sentry/capture-client.ts`, apart from `capture.ts` because that reads `src/db`), nor
  rethrows, nor carries `// silent-catch: expected: refusal | out-of-credits | abort | offline` on its line, the
  line above or inside it. A marker with no reason or an unknown one is a finding. The guard is absolute: there is no
  baseline file (the sweep emptied it), so one new silent client catch fails. Limits: `.then(ok, onRejected)` is not scanned; a file without the directive that still runs in the browser is not scanned. Server
  catches are out of scope (`captureServerError`). The failure path (add a silent catch to a client file, expect exit 1) ran in
  its PR.

- `pnpm check:modal-entry` fails when a non-test file under `src` carries a JSX `aria-modal` attribute and
  neither names a phone entry class (`anim-sheet-in-phone`, `anim-sheet-in`, `anim-sheet-up`) nor imports a shell
  that draws it (`ui/sheet`, `social-modal`, `receipt-modal`), unless the file is in `ALLOW` in
  `scripts/lib/modal-entry.mjs` with a reason. A sheet that forgets the entry opens with no motion on a phone
  and nothing else notices. An `ALLOW` entry the file no longer needs is a finding too, so the list cannot rot.
  The scan reads the TypeScript AST, so a comment naming `aria-modal` does not count. Its first draft matched any
  import ending in `/sheet`, which let `lib/guided/sheet` pass `guided-sheet.tsx` with its class removed; the
  failure path (delete the class, expect exit 1) caught it. A class is necessary, not sufficient (SocialModal
  carried one and still did not slide): `pnpm probe:modal-sweep` presses each sheet at 390 and 1300 and reads the
  computed `animation-name`. Allow-listed: the surfaces that draw their own motion (tour, card modal, guided run
  view, the tracker's rotated seat frame), popovers and anchored confirmations (shelf menu, friends list), and the
  full-screen card search and landing demo.

  **A side override repairs one side only** (#1440, bug 3). The bare utility is `border-color` on
  ALL FOUR sides, so a bare token whose class string also draws another side (`md:border` beside
  `md:last:border-b`, or `border-b` beside `border-l`) is reported even with its own side
  override, unless that other side has a color of its own or a zero width takes it back. The
  repair is the width alone (`border-b-[1px]`). The first run of that rule found two carets in
  `shell/nav.tsx` painting a side in mana black.

- `pnpm check:shared-paths` fails when code calls `revalidatePath` on a page every reader shares and that draws saved
  lists (`/`, and everything under `/decks`, `/collection`, `/commanders`, `/discover` and `/release`), or on an address
  it cannot read. `revalidatePath` expires a page's saved entries for EVERY reader, so one player's edit threw away
  everybody's lists. It replaced `check:collection-routes` on 2026-12-21, which required the opposite: that a collection
  write name every page reading the collection. The reader's own tag does that job now. `list-cache.md`.

- `pnpm check:db-pool` fails when the built server carries its own copy of the Neon driver's `Pool`.
  Run it after `pnpm build`; CI does. `db.transaction` (drizzle-orm/neon-serverless) checks a
  connection out of the pool only when `client instanceof Pool`, with `Pool` from ITS copy of
  `@neondatabase/serverless`. Turbopack used to bundle a second copy for `src/db/index.ts`, so the
  check was false and a "transaction" ran its `begin`, its statements and its `commit` on whatever
  pooled connection was free: connections went back to the pool inside an open repeatable-read
  snapshot, and later writes read a world that was seconds old (zero-row UPDATEs of rows committed
  300ms earlier, "deck not found", `40001`). Measured on a production build, 12 concurrent
  two-statement transactions kept one connection 2 or 3 times out of 12 before the fix and 12 of 12
  after. `serverExternalPackages: ["@neondatabase/serverless"]` in `next.config.ts` is the fix; the
  check reads the build, because nothing in source shows it. `tsx` scripts load one copy and were
  never affected.

- `pnpm check:list-cache` fails when Home or `/decks` reads a per-user table the stamp does
  not cover. It COMPUTES the tables read by following both pages' imports through `src/lib`
  (never `src/components`, which query nothing), and collects every table named by its
  Drizzle binding or by name in raw SQL. The raw half is not optional: `card_assignments`,
  `deck_locks`, `deck_proxies` and `pull_releases` are named only in the claim model's SQL,
  and a binding-only scan passes a page that goes stale on a pull. A table is per-user when
  its own columns carry `user_id`, `deck_id` or `version_id`. The triggers are read out of the
  migrations in the order they apply, a later drop retiring an earlier create, and a trigger
  that is not `DEFERRABLE INITIALLY DEFERRED` does not count. Its failure paths are pinned in
  `scripts/lib/list-cache-tables.test.mts`, which also runs the whole check against the shipped
  tree, so CI runs it inside `pnpm test`. Static, no server, no database.

  **A read a cached page makes PER REQUEST** (outside its cached payload) is listed in `PER_REQUEST_READS`
  (`scripts/lib/list-cache-tables.mjs`), each module with its reason. The page's own import of a listed module is not
  followed, because its tables are read fresh on every request and cannot go stale. The claim is checked, not
  trusted (`perRequestProblems`, read from the page's TypeScript syntax tree): the page imports it by name, and every
  use sits directly in the page's `export default function`, which holds all its `cachePageForUser` calls, each a plain awaited statement of its body (`await cachePageForUser(...)` or `const x = await cachePageForUser(...)`),
  in a statement after the last of them: order is read from the body's statements, never source positions. A use in any other function or at module scope fails without tracing whether the load calls it: the rule is
  strict so it can be exact. No loader on the cached path may import it, and a listed module that is missing,
  unimported or reasonless is reported. This
  is how a surface whose facts move nothing in the key (a friend's rename, a link's expiry, another player's seat) sits
  on Home, rather than a key element plus a trigger.

- `pnpm check:script-loads` transforms every `tsx scripts/<name>.ts` entry in `package.json` as CommonJS, the way tsx loads it, and fails on one esbuild refuses: a top-level `await` took every `Commander prose` run down at load on 2026-11-09 while tsc, lint and vitest passed. A script already broken sits on its `KNOWN_BROKEN` ledger (empty now); the guard fails when one starts to load, so the entry gets removed.
- `pnpm check:mock-factories` fails when a `vi.mock` factory reads or writes test-mutable state AS IT
  RUNS, in its own body rather than inside a function it hands back. Since Vitest 5 (#2693) a factory's
  RESULT is cached after its first success (`ManualMockedModule.resolve`, `@vitest/mocker`) and
  `vi.resetModules` does not clear it; a throw or a rejection is not cached. So an eager read sees only
  the value the state had the first time the factory ran, and every later case gets the first case's
  mock and passes without testing what it claims. Two shipped that way and #2693 fixed them with
  `vi.doMock` per case: `card-modal-warm.test.tsx` counted `loads` and awaited `gate` in the factory,
  and `health/check.test.ts` read `stub.initThrows` there.

  **Test-mutable** is resolved by scope (the TypeScript binder), never by name, and only MODULE-scope
  bindings count; a `const` alias or destructuring (`const s = stub`, `const { x } = stub`) maps back
  to the binding it names. It is a `let`/`var` reassigned anywhere in the file; a property path of a
  module-scope object (`vi.hoisted` included) that is WRITTEN somewhere (`x.p = …`, `x.p++`, `delete`,
  `Object.assign`, `Reflect.set`, `Object.defineProperty`, `vi.spyOn(x, "p")`, or a mutating method
  on it: `push`/`splice`/`set`/`add`/`clear`/…, and a Vitest mock's `mockReturnValue*`,
  `mockResolvedValue*`, `mockImplementation*`, `mockReset`); and `process.env` when the file assigns
  or `vi.stubEnv`s the key read. A read is a finding when a written path is a prefix of it. Reading the
  object ABOVE a written property hands over a reference and is fine, unless the read takes its whole
  contents: a spread, `Object.entries/keys/values`, an `Object.assign` source, `JSON.stringify`,
  `structuredClone`, a `for…of`, or a CALL (`m.rows()` answers whatever the case last set). A
  factory's own locals (a `chain` it builds, a `call` counter it declares) are not test state, and a
  local that shadows a module binding is the local: the first prototype reported five of those, by
  name. **Eager** is the factory body plus what it runs while it runs: an IIFE, a `new Promise`
  executor, a function declared in the file that the body calls, and a callback to
  `then`/`catch`/`finally` or a synchronous array method. Any other nested function, `vi.fn(...)`'s
  implementation included, is lazy. The factory is found through `as`/`satisfies`/parentheses and
  through a name (`vi.mock(path, factory)`).

  The method-write rule found one on its first run: `decks/new/choose/actions.test.ts` installed the
  real `resolveTaggedText` as `tags.resolve`'s implementation inside the factory, once per file, so a
  `mockReset` added later would have dropped it for every later case. It moved to `beforeEach`.

  **Known limits**, none seen: a getter on a module object (`get x() { return state }`) read eagerly
  reads a path nothing assigns; state imported from another module; state on `globalThis` or stubbed
  with `vi.stubGlobal`; a class the factory instantiates; a callback handed to anything off the list.

  **Two annotations**, on the line(s) above the `vi.mock`, each naming ONE variable and a reason:
  `// mock-factory: <kind> <name> <reason>`. Each covers only hits on its variable (`stub` covers
  `stub.x`; `failures` does not cover `other.flag`) and each is CHECKED, never taken on trust: one with
  no variable, no reason, or that covers no hit is itself a finding. It is not an allowlist of files.
  - `rerun-on-throw`: the factory re-runs only because it throws, which is not cached. Valid only when
    the factory throws as it runs AND the file has exactly one test case (`.each` counts as several):
    with a second case, a run after the cached success would need to throw again and cannot, so the
    finding says to use `vi.doMock`. The pre-#2693 health check is the case it refuses: that factory
    threw too, but only in its LAST case, after a success had been cached. `card-modal-retry` and
    `card-modal-retry-idle` carry it for `failures`.
  - `set-once`: the variable is written before the factory first runs and never varies. Valid only when
    every write to it is at module scope, in a `describe` or `vi.hoisted` body, or inside a
    `beforeAll`; a write in a `beforeEach`, a case, an `afterEach`, the factory itself or any other
    function fails, naming the line. The reason must cover load order, which the check cannot: a static
    import of the mocked module runs the factory before any `beforeAll`.

  The fix is `vi.doMock` registered per case (with `vi.resetModules` and a dynamic import), or moving
  the read into a function the factory returns. Static, no server, a few seconds, in CI's `static` job;
  it prints how many test files it read and how many hold a `vi.mock`.
  `scripts/lib/mock-factories.test.mts` feeds it both pre-#2693 files verbatim
  (`mock-factories.fixtures.mts`) and expects `loads`, `gate` and `stub.initThrows`, with a case for
  each rule, each annotation failure (an annotation on X does not hide Y; rerun-on-throw in a two-case
  file fails) and each false-positive shape; both old files were run through the check before it was
  believed.

## check:public-reads

`pnpm check:public-reads` (`scripts/lib/public-reads.mjs`, test `scripts/lib/public-reads.test.mts`) holds the public loaders
(`src/lib/public/**`) to the catalog. From every entry in that directory it follows imports through `src/lib` (the walk
`check:list-cache` uses, with the per-request exemptions switched off) and fails on a table outside `ALLOWED_TABLES` (`cards`,
`printings`, `sets`, `commander_support`, `commander_support_cards`, `commander_strategies`, `lore_pieces`, `magic_story_posts`, `card_bracket_flags`, `catalog_refreshes`, and for the
public landing's numbers and featured Overview `precons`, `precon_cards`, `precon_synopses` and `spellbook_variants`), a reachable file under a forbidden
directory (social, collection, decks, account, invites, payments, switches, wishlist, profile, and the model paths: `model`, `tuning`, `synopsis`, `intake`, `swaps`), a request API (`next/headers`,
`cookies()`, `headers()`, `auth()`, `@clerk/*`) or an import from `src/app` / `src/components`. It is an ALLOWLIST because
`schemaTables`'s per-user test only sees tables that name `user_id`, `deck_id` or `version_id`. Adding a table is a deliberate,
reviewed diff. The same test asserts the proxy's public list does not yet name a card or commander route.

It also holds the public SURFACE (F3): the page files and every component they draw. Its entries are
`PUBLIC_SURFACE_COMPONENTS` (the shared components the pages render, listed before their own directories exist; the landing demo's drawing halves join it one split at a time, `grid-view.tsx` and `commander-row.tsx` first, so the walk keeps them free of per-user modules) plus every
file under `src/app/card`, `src/app/commander`, `src/components/public` and `src/components/landing` (the signed-out `/`, behind the plumbing switch `PUBLIC_LANDING_ENABLED`). From those it follows VALUE imports through
`src/components` and `src/lib` (an `import type` carries nothing at runtime) and fails on:

- a reachable file under a forbidden directory, unless `PURE_MODULES` names it (below);
- `cookies()`, `auth()`, `currentUser()` or `@clerk/*` anywhere;
- `headers()` or `next/headers` anywhere but a `page.tsx` (which hands them to `observeAnonymousHit`); a layout may not;
- a dynamic import, `require` or a side-effect import other than a stylesheet (edges the walk cannot follow);
- a `"use server"` module;
- a reach into another `src/app` file;
- a table off the allowlist, checked only in files that import the schema or write SQL (so a copy string naming "decks" is
  not a read).

`PAGE_ONLY_MODULES` (same file) names the modules a `page.tsx` alone may import without the walk following them, each with its reason: the anonymous counter, the switch resolver, and `src/app/landing-actions.ts`, the launch list's server action, which the card, commander and deck pages hand to the signed-out block as a prop. From any other file they are walked and fail, so a component never imports the action itself.

`PURE_MODULES` (`scripts/lib/public-reads.mjs`, next to `PAGE_ONLY_MODULES`) is the one relaxation of the directory rule, for the SURFACE walk only (the loader walk keeps it whole). It names exact files, no globs, each with a one-line reason it holds no per-user data: pure drawing or arithmetic that sits in `src/lib/intake`, `decks` or `collection` by history. The walk still follows a listed file's imports and judges it like any other, so a table, `auth()`, a request API, a server action or a dynamic import in it still fails, and so does any unlisted forbidden-directory file it imports. An entry is added in the PR that first needs it (a landing demo split), never pre-listed; the test fails an entry whose file is gone or no longer sits in a forbidden directory. Prefer moving a file out of the directory when it is small; list it when the move would be larger than the split that needs it.

`LAZY_IMPORTS` (same file) is the allowance for dynamic imports on the SURFACE walk: an exact client file mapped to the exact string literals it may `import()`, each with a reason (today: the landing demo loading its ~650 KB fixture and the steps that draw it, `./demo-steps`, together when Start is pressed, so neither is in the landing's first load; and `src/lib/demo/card-details.ts`, the card details' loader, importing its generated chunk files `./card-details/{binder,played,over,under,shared}.generated` (the demo's card details, ~680 KB split by step, fetched per step: the chunk of the step on screen on idle after entering it, the next step's once it has landed, or on the first press) — the loader reaches the landing only through `demo-steps`, never from `demo.tsx` statically; `scripts/lib/client-graph.test.mts` pins the deck tools' copy out of that graph). The walk follows each target as if it were a static import and judges it like any file; any other dynamic import in the listed file, `next/dynamic`, `require` or a computed specifier still fails, and the loader walk keeps the refusal whole.

Public-surface code imports the pure side of a split, not the module that re-exports it: `lock-cards-context`, `got-it-context` and `moments-context`, never `lock-cards`, `got-it` or `moments-provider` (which still re-export them for the signed-in callers), and `deck-row-wiring` for what a deck row writes (the builder shell mounts `LIVE_ROW_WIRING`; a surface with no wiring draws a row whose presses do nothing).

The landing's two seams, because the walk forbids what they need: its launch panel calls a server action, so the ROOT PAGE's entry
(`src/app/landing-entry.tsx`, outside every walked directory) imports `saveLandingLaunchEmailAction` and hands it down as a prop; and
`observeAnonymousHit` is called from that same entry, not from `page.tsx`, because Home is a cached page and `check:list-cache` follows
`page.tsx`'s imports through `src/lib` (it does not follow `src/app`). The synopsis contract versions live in
`src/lib/precons/synopsis-contract.ts` (re-exported by `synopsis/limits.ts`) so the featured Overview's loader does not reach `model/`.

Card of the week's `/lore/[slug]` keeps its page the same for every visitor too: the signed-in reader's own lines (You own,
cards by this artist) are a client island (`components/lore/lore-yours.tsx`) that GETs `/api/lore-yours` from the browser.
It imports no action and no session; signed out the proxy turns the request away and the island draws nothing.

A page file imports three modules unwalked (`PAGE_ONLY_MODULES`: the anonymous counter, the switch resolver and the launch list's action); a link-preview
image route (`opengraph-image.tsx`) imports only the switch resolver unwalked (`IMAGE_ROUTE_MODULES`), and may not call
`headers()`.

This is why the WUBRG palette lives in `lib/cards/colors.ts` and `identityGradient` in `lib/cards/gradients.ts`: mana pips
used to reach `lib/decks/availability` through `lib/collection/browse`. Proved by its failure path: pointing `cost-pips.tsx`
back at `lib/collection/browse` fails the standing test.

- `scripts/lib/prompt-identity.test.mts` (in `pnpm test`) holds the privacy page's claim that no model prompt carries
  who the player is (launch epic B1). What a prompt can say is bounded by what its builder is handed, so it walks the
  TYPES of every registered builder's parameters with the type checker, through objects, arrays, maps, unions, index
  signatures, utility types (`Pick`, `Omit`, `Partial`, `Record`: declared in the TypeScript lib, but narrowing an app
  type) and functions (what they take and what they return), and fails on a property named like an identity field: a
  user, Clerk, viewer, owner, sender, friend, actor or account id, an email, a display, first, last or full name, a
  username, a public id, a friend's name snapshot. Only built-ins (`Date`, `Map` itself) and third-party types are skipped. It also fails a builder that imports Clerk, the
  auth helpers, `src/lib/social/` or the admin account readers. Coverage is a CHECKED registry: every file under `src/`
  or `scripts/` that sends a model request (`callModel(`, `new Anthropic(`, a fetch of `/v1/messages`, a
  `.messages.create`/`.stream`/`.countTokens` or `.batches.create` call, a module typed to take an `Anthropic["messages"]`
  client, the eval harness's `buildParams(`) must be listed in `CALLERS` with its builders, so a new SENDING FILE fails
  until it is. Two things it cannot see: text an already-registered caller adds to a prompt itself, outside a builder
  (each such caller carries a `note`; the eval variant tables are registered as builders for exactly this reason), and
  an email typed into a plain `string` (a player's own words go through `playerText` and are not identity fields). Audited 2026-10-18 before it was written: no prompt path carried one. Proved by its failure
  paths: an email nested in a cuts card, a display name on the tuning pack, a `viewerId` reached only through a
  `Pick`, an email in a variant's function return, a display name in a `Record` variant table, an auth import in a
  builder, and an unregistered caller each fail it. Those rejection cases are also standing fixture tests in the same
  file (a scalar `email` parameter, a dynamic `import("../auth")` and a generic `callModel<Reply>(` among them), so a
  guard that always answered clean would fail.

## check:store-reads

`pnpm check:store-reads` (`scripts/lib/store-reads.mjs`, test `scripts/lib/store-reads.test.mts`) holds every call under `src/` to
a read that takes the reader's store (store choice, design #3200) to passing one. A function whose positional `store`
parameter is optional or defaults to Mana Pool (typed `Store`, or defaulted to a store's name) still compiles when a call leaves
it out, and prices a TCGplayer reader in Mana Pool beside figures from their own store. So every such function declared under
`src/` is guarded, the price reads themselves (`loadPrices` in `decks/price-query.ts` and `discovery/price.ts`,
`readBuyRowPrices`, `loadOwnedPrintingPrices`, `loadOpeningArt`) and every wrapper that defaults its own store
(`loadShoppingRollup`, `loadCollectionList`, `toViews`, ...). A `store` that is a database seam (`reverseCharge`'s) is not one.

Each call is resolved to its declaration through import aliases, namespaces, the `@/` path, re-exports, parentheses and string
element access, and judged at that declaration's own `store` position. A call fails when it has no argument there, or one whose
type admits `undefined` (a spread is given the benefit of the doubt). A guarded function referenced any other way (aliased,
`.call`, handed on) fails too, unless it lands where the store must be given: a parameter or variable typed
`(ids, store: Store) => ...`. A store inside an options object is not read: those loaders' required `store` fields are
TypeScript's to enforce. The five price reads are anchors: if one is renamed, moved or loses its default, the check throws rather
than going quiet. Test files are skipped; scripts (the landing demo's exporter, which stays Mana Pool) are outside `src/`.

Calls not yet threaded are listed in `scripts/lib/store-reads-pending.mjs` by file, enclosing function and count, one section
per slice (3c-2, 3c-3). A slice deletes its own entries. An entry whose count no longer matches is a finding, so a new call in a
pending function fails and the list only shrinks; nothing new is added to it. Pass `readerStoreForPage(userId, env)` on a
reader's surface, or `"manapool"` where the store cannot matter or the surface is Mana Pool by rule (the cart, a push, an
announcement, the price refresh). Every failure path above has a fixture case in the test.

## The Fan Content notice's guards

`src/lib/copy/fan-content-notice.test.ts` pins the two passages to the brief's own text (change the brief first). Passage two is the Mana Pool reading of `passageTwoFor(storeName)`: the shell hands `FanContentNotice` the reader's store (`storeOf(env, prefs.preferredStore)`, from the prefs row it already reads), signed out or unset it is Mana Pool, and the test pins each store's reading (Hugh, 2026-11-23). `src/components/shell/fan-content-notice.test.tsx` measures `--fg-muted` against `--bg` in all six theme blocks (>= 4.5:1, at the figures Design measured), fails if the component names a color token beyond `--fg-muted`, `--border` and the link's `--fg`, `--fg-faint`, `--accent`, or uses `fixed`, `sticky`, state or a request API. `shell.test.tsx` asserts the two mounts (one per branch, a sibling AFTER `<main>` signed in, none inside it, so the pending screen's `inert` does not reach it). `pnpm probe:fan-content-notice` reads resolved geometry on the five signed-out routes and, with `E2E_AUDIT_USER_EMAIL`, the signed-in shell, at 390 and 1300: one notice, last in the document, starting at or below the fold (or the tab bar's top edge), not fixed, six lines or fewer at 390, its last line clearing the bar once scrolled.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- `pnpm check:inline-copy` fails on any user-facing string outside `src/lib/copy/`: JSX text with words, a literal JSX child or ternary arm, `aria-label`/`aria-description`/`placeholder`/`title`/`alt`/`label`/`tooltip`/`description`/`heading` props, a string passed to a named sink (`toast`, `toast.error/success/info/warning`; and, with two or more words so a state code such as `setError("unknown")` passes, `setError`, `setErrorMessage`, `setMessage`, `setNotice`, `setToast`, `setLine`, `setHint`, `setAnnounce`, `announce`, `alert`, `confirm`), a sentence held in a component const, object value or `return`, an action's two-word `error: "..."`. AST over every tracked and new file under `src/` (whole tree, no baseline). **Scope limits, on purpose:** object-literal values (`label:`, `message:`) and string arguments to any call NOT in that sink list are not read, since they are as often data as copy; the move PRs and the copy sheet cover them. **No allowlist and no baseline:** the tree is empty of inline copy (the four move PRs emptied it) and stays so. A false positive means the string is not copy (move it into data) or is copy (move it to `src/lib/copy/`). Pure finder in `scripts/lib/inline-copy.mts`, pinned in `inline-copy.test.mts`; failure path run on a seeded component. Feature doc: `copy-sheet.md`.
- `pnpm check:test-copy-literals` fails when any `src/**` or `scripts/**` test in the tree holds a string literal (or a plain template) of two or more words equal to a copy leaf verbatim: the test imports the leaf and asserts on it, so a copy edit passes through the test instead of breaking it. Leaves come from every `src/lib/copy` module through the copy sheet's walker, holes excluded; `src/lib/copy/**` is the one skip, a scope rule that never grows: a copy module's test of its own leaf text proves nothing. Two things are not copy and are never flagged: a card name the about diagrams and landing examples draw (`DATA_ROW` in `scripts/lib/copy-sheet/walk.mts`, matched by the key's position `.parts[n].name` / `.example.rows[`, never by value; the sheet lists those rows read-only, "data, not copy") and a `describe`/`it`/`test` title. Whole tree like `check:inline-copy`, no allowlist, no baseline. It was added-lines only until the migration PRs emptied the tree (4,910 such literals in 670 of 2,177 test files when it landed). A status or other domain value is not copy: a test reads it from the domain's source (`TO_BUY_STATUS` in `src/lib/decks/status.ts`, `WORKSPACE_NAME` in `src/lib/admin/anthropic-cost-rule.ts`), and a string passed INTO the code under test is a `Fixture ...` value. Finder in `scripts/lib/test-copy-literals.mts`, pinned in `test-copy-literals.test.mts`. Feature doc: `copy-sheet.md`.
- `pnpm check:copy-sheet-roundtrip` fails when an unedited export of `src/lib/copy` does not import to zero changes and when a copy hole hides words behind an `{hN}` slot (a same-text ternary, or more word-bearing holes than the baseline), and when the on-page copy editor could not find a line or would refuse every edit to it (`copy-editor.md`, Every line in reach) (feature doc: `copy-sheet.md`).
- `pnpm check:copy-drift` fails when a design table quotes a string the code stopped emitting, in punctuation (`MARKS`) or in words (a rename shape, eight words minimum, prose only). Exact matches are checked across every candidate before near matches. Reach for the matcher before the allowlist: a false positive goes in `scripts/lib/copy-drift-allowlist.mjs` with its reason, as a deliberate diff. It reads `src/lib/copy` and `src/components/**/*.tsx`.
- `pnpm check:tokens` fails when a component reads a CSS custom property that no theme declares (an unset property fails silently). A read with a fallback is not a miss; a token a component sets on its own element is declared for THAT FILE's subtree only; `globals.css` may resolve against any component's declaration. Tests are skipped.
- `pnpm check:border-collision` fails on a bare `border-r` or `border-b` in `.tsx`/`.ts`/`.css` under `src`: the mana palette's `r` and `b` theme colors make them also `border-color`. A bare one needs a SIDE-SPECIFIC color with the SAME variant chain (`border-r-[color:var(--border)]`), and a side override repairs one side only.
- `pnpm check:steady-labels` fails on a button that swaps to a shorter label while pending (a ternary on `busy`, `pending`, `saving` and the like, alone as a `<button>` or `*Button` child) and is not drawn through `SteadyLabel` (`src/components/ui/steady-label.tsx`), which holds the width of the widest string in `hold`. Detection is `scripts/lib/steady-labels.mjs`; a button that holds its width another way is named in `OWN` in `scripts/check-steady-labels.mjs`. (`probe:pending-width` was retired 2026-12-19: its one subject, the landing launch panel, no longer swaps its label under pending K2.)
- `pnpm check:stray-dims` fails on any Tailwind `opacity-*` class in the band 0.2 to 0.65 other than `opacity-50` in non-test `src` files (percent and bracket forms included): an unavailable control dims once, at 0.5 (`pending-pattern.md` K5). Art, ghost stacks and placeholders that are not a control are named in `ALLOWED` in `scripts/check-stray-dims.mjs` by file and line substring, each with a reason. Inline `style={{ opacity }}` and CSS declarations are not read; they stay a review item.
- **No model prompt carries who the player is** (`scripts/lib/prompt-identity.test.mts`, in `pnpm test`): it type-walks every registered prompt builder's parameters and fails on an identity-named field (user or Clerk id, email, display/first/last/full name, username, public id) or an identity import, and every file that sends a model request must be in its `CALLERS` registry. A new prompt path registers there with its builders. The Guided build note call (`src/lib/guided/note-model.ts`) registers with the builders in `src/lib/guided/note-prompt.ts`, which `scripts/measure-note-themes.mts` shares so the measured prompt is the shipped one.
- `pnpm check:client-values` fails when a module the server reaches (from a page, layout, route, the proxy or a `"use server"` file, not crossing a client boundary) value-imports anything but a component (`PascalCase`) from a `"use client"` module: the server gets a client reference, not the value (About PR 5, #2340: `LIT_PARAM` ignored in the browser). Move the value to a module with no directive. Fixture tests in `scripts/lib/client-value-imports.test.mts`.
- `pnpm check:db-pool` (run after `pnpm build`; CI does) fails when the built server carries its own copy of the Neon driver's `Pool`, which makes `db.transaction` silently not transactional. `serverExternalPackages: ["@neondatabase/serverless"]` in `next.config.ts` is the fix.
- **The Fan Content notice** (`src/components/shell/fan-content-notice.tsx`, words in `src/lib/copy/fan-content-notice.ts`, LOCKED by Hugh's L4 and pinned to the brief by a test) follows every page, from TWO mounts in `shell.tsx` and nowhere else: after `ShellMain` inside the signed-in column, and after `children` in the bare signed-out branch (`align="center"`). `ShellMain` is at least a screen tall (the viewport less the phone header and the tab bar; the window from `md`) so the notice always starts at or below the fold, and the tab-bar reserve lives on the COLUMN, not on `<main>`. Ink is `--fg-muted` alone (6.61 to 7.35:1, tested in all six themes; ruled when `--fg-faint` failed in two); it is never fixed, never dismissible, and holds no mana or guild symbol. No other layout mounts it unless it is a separate root layout. **One exemption** (Hugh, 2026-11-22): during a game on the life tracker's `/play` (`html:has([data-full-screen] [data-game-on])` in `globals.css`), the notice is `display: none` and the page is locked to one screen, so it cannot scroll the top seat away; setup on `/play` and every other page keep it. A guard or probe that asserts the notice on every page must exempt that state, not flag it. Proof: `pnpm probe:fan-content-notice`; the exemption, `pnpm probe:tracker-scroll-lock`.
- **The sitemap** (`src/lib/public/sitemap.ts`, F3 PR 4; Hugh, 2026-12-22): `/sitemap.xml` is the index and `/sitemaps/<kind>-<n>.xml` one part, 10,000 addresses each, the home page, then commanders, then cards; `robots.txt` names it. Read per request, cached on the catalog generation and held five minutes by the CDN; a 404 while `PUBLIC_PAGES_ENABLED` is off. `/llms.txt` (`src/lib/landing/llms.ts`) is the landing's own words as plain text for AI agents, built from the copy modules only; a 404 while the landing or the public pages are off. Staging answers `X-Robots-Tag: noindex` on every path (`searchHeaders`, `src/lib/security/headers.ts`); production never does. The landing is indexable (Hugh, 2026-12-22).
- **The public loaders** (`src/lib/public/**`, launch epic F3) read CATALOG tables only, and `/card/[slug]` and `/commander/[slug]` draw from them, each with a link-preview image (`opengraph-image.tsx`, `src/lib/og/serve.ts`) cached on the catalog generation and the id (`/card/*` and `/commander/*` are in `src/proxy.ts`'s public list; the page 404s unless the plumbing switch `PUBLIC_PAGES_ENABLED` is on, app-wide; its read is cached on the catalog generation and the card's id, `cached-card.ts`, and no collection write names a public route): `loadPublicCard` and `loadPublicCommander`, addressed `<kebab-name>-<first 12 hex of the oracle id>` (`slug.ts`; the suffix resolves, a wrong name part redirects to `canonicalSlug`). `pnpm check:public-reads` follows their imports and fails on a table off its ALLOWLIST (an allowlist, because `schemaTables` calls a table per-user only when it names `user_id`, and 48 tables that hold data about people pass that), a forbidden directory, or a request API. It also follows the public pages' components (`PUBLIC_SURFACE_COMPONENTS`, and `src/app/card`, `src/app/commander`, `src/components/public`) and fails on a session read, a per-user module, a server action or a reach into another route; only a page file may call `headers()`. `pnpm probe:public-loaders` is read-only; point it at staging with `PROBE_READ_URL`. **One exception, by name** (Hugh, 2026-12-17): `TOKEN_GRANTED_READS` lets the `/d/<token>` page and its link-preview image (`src/app/d/`) import `loadPublicDeck` (`src/lib/social/public-deck.ts`) unwalked: a deck its owner shared by a public link, matched on the token in the read's own statement and cut field by field (the deck's own printing and film, no price, part-foil count, plan, ids or owner name), read live and never cached. From any other file it is walked and fails.
- `pnpm check:migrations` fails when the drizzle journal's order or numbering, its `.sql` and snapshot files, or the snapshot `prevId` chain disagree, including a last-sorting snapshot that is not the last entry's (drizzle-kit generate's base). Static; the rule and its history are in `docs/agents/ops.md`. Fixture tests in `scripts/lib/migrations-order.test.mts`.
- `pnpm check:list-cache` fails when Home or `/decks` reads a per-user table the stamp does not cover; it COMPUTES the tables by following both pages' imports through `src/lib` (raw SQL names included) and reads the triggers out of the migrations. It runs inside `pnpm test`.

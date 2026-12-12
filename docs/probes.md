# Probe scripts

Every `pnpm probe:*` browser or database script, moved out of AGENTS.md verbatim on
2026-10-03 (Hugh-approved docs-only move). AGENTS.md keeps a short pointer here plus
the standing safety rules; nothing about any probe's behaviour changed in the move.

Signed-in screens: `pnpm probe:routes` (docs/agents/signed-in-probe.md) loads a route list at phone and desktop width and writes a contact sheet.

Safety rules (restated from AGENTS.md, they govern every entry below):

- Probes never touch production.
- `probe:arrivals` deletes the given user's whole collection via `replaceCollection`;
  mutate on `local-dev` or a scratch branch, never anywhere else, and measure
  comparisons on staging.
- **A probe that deletes or reseeds the headless account's (or the busiest account's) whole collection, history,
  uploads or decks runs on a scratch branch off `local-dev`, and nowhere else.** `assertScratchBranch`
  (`scripts/lib/scratch-branch.mjs`) refuses production, staging AND `local-dev` by `neon.branch_id`, before the
  first write. Today that is `probe:collection-sync-ui` and `measure:collection-revert`. The refusal is the guard
  working, not a broken probe: local-dev holds the headless account's real snapshot (`pull:staging`) that every
  other lane's probes read, and one of these wiped its printings on 2026-10-15. To cut a scratch branch, create a
  Neon branch of project `misty-rain-01681654` with parent `br-patient-hall-a6nbonvo` (local-dev; it inherits the
  account's snapshot, migrations and catalog) with a **0.25 CU compute (`compute: {min_cu: 0.25, max_cu: 0.25}` on `create_branch`),
  never the 1 CU default** (a scratch branch's compute is the one cost a probe lane controls; Hugh's cost rule, 2026-10-23), get its connection string, point the worktree's `.env`
  `DATABASE_URL` at it (`env.mjs` reads `.env` over the shell), run the probe, then delete the branch. Never
  cut one from staging or production, and never `restore_snapshot` or `reset_from_parent` anything to make one.
  `probe:onboarding`, `probe:locked-nav` and `probe:issues-sheet` also clear a collection, but only the dedicated
  empty `onboard-probe` account they sign in as, so they may run on local-dev. Each wipe goes through
  `assertDisposableAccount` (`scripts/lib/probe-account.mjs`): it refuses any email but that account's and any
  account that owns a deck, so a `PROBE_EMAIL` pointed at a fixture account cannot be wiped.
- Never `pkill` or `killall` by pattern. Stop a dev server only by the exact PID you
  started, checked first with `ps -o pid=,comm= -p <pid>`.
- **A probe that presses anything model-backed calls `assertModelStandIn` before it can
  press** (`scripts/lib/model-stand-in.mjs`; orchestrator's ruling, 2026-10-15, after a probe
  pointed at `next start` made real overview calls). It fails closed unless the SERVER proves
  every path the probe presses is free: Next's dev pages manifest
  (`/_next/static/development/_devPagesManifest.json`) answers only from `next dev` (`next start`
  404s it), and the dev-only `/api/dev/model-stand-in` (404 from a production build) reports
  each path's mode as the paths themselves decide it. A dev build is not enough alone:
  Suggested changes and Look deeper call the real model in development unless the server has
  `TUNING_STUB_DELAY_MS`, and each other path has a `*_LIVE` opt-in. A live path passes only
  when the server holds no real key (start it with a dummy `ANTHROPIC_API_KEY`) and no
  `ANTHROPIC_BASE_URL`. Every probe that presses a spend path through a server calls it, right
  after its first sign-in and before its first press: `analysis-load-order`,
  `analysis-tab`, `banner-busy`, `bracket-chip`, `brackets-sheet`, `verdict-lean`,
  `verdict-findings`, `verdict-block`, `overview-hold` and `synopsis-ui` (`synopsis`, the overview an
  Analyze or Write one may write), `run-after` (`tuning`), `ai-sweep` (`tuning`, `intake` and
  `fits`), and `help-me-choose-screens` and `help-me-choose-one-loading` (`intake`, the read). Run
  them against `next dev` with their stand-ins set, as each header says, and a dummy
  `ANTHROPIC_API_KEY` with `ANTHROPIC_BASE_URL` empty (the repo `.env` sets one). Against
  `next start` each one exits non-zero with `spend guard: refusing to press anything` and presses
  nothing. `probe:synopsis --live` and `probe:tuning-owned` make real calls in-process on purpose,
  under their own caps, and will not be guarded.

---
- `pnpm probe:precon-notice` walks the one-suggestion precon notice on a deck page at 390 and 1300 (Hugh's walk,
  2026-10-13, after bug batch D item 2 went the wrong way): the ✕ sits in the band's top-right corner, the text and `Link it`
  share ONE row (text left, flexible and wrapping; the button right, centred on it, its top within the text block's height), the
  row's right padding keeps both clear of the ✕'s column, and the band is shorter than the two-row layout it replaced
  (`BEFORE_HEIGHT`, measured on main: 128.1px phone, 108.3px desktop; now 74.1px and 62.3px). local-dev holds no precon catalog, so
  it writes a fixture deck and a fixture precon with the same list (`probe-precon-notice.json`) under the account it
  signs in as and deletes both in a `finally`; it refuses staging and production by `neon.branch_id`. Needs
  a server started fresh for the run (the precon catalog is memoized per server for ten minutes). Putting `Link it` back on its own row fails it at both widths.
- `pnpm probe:precon-own` walks "I own this precon" at 390 and 1300 (precon ownership UI; Hugh specified it, then reshaped it after
  testing): the Start dialog's box is unticked by default, the Printings fact reads "this precon’s copies" ticked or not, and the
  dialog says nothing about a draft; starting (one action: the box, the deck and its reservations) lands on the deck with ONE arrival band ("Started from the Probe Own
  precon", "All 31 cards added to your collection." with a History link, the ✓ at the band's top-left level with the head, the band text
  stopping before its dismiss, no second receipt banner, no Undo, no draft sentence) and `?added=` and `?from=` both stripped; a reload brings
  no receipt; a forged `?added=` draws nothing and is stripped all the same; History titles the
  entry "Added from Probe Own". It writes a fixture precon of 31 cards the account does not own (`ProbePreconOwn`), and removes it, the
  decks it started, the History entries it wrote and the collection rows the adds made in a `finally`; it refuses staging and production
  by `neon.branch_id`. Needs a server started fresh for the run (the
  precon catalog is memoized per server for ten minutes).
- `pnpm probe:cart-scroll` walks Shopping for all decks (`/decks/shopping`) at 390 and 1300 (bug batch D item 3,
  Hugh 2026-10-13). Phone: the document scrolls, the list is not its own scroll box, the switch and heading stay pinned
  at `top: 0` after a 700px scroll, and at least five cards show under them (about two and a half did in the old box).
  Desktop: the page fits the screen, the list scrolls in its own box, and the controls are not pinned. Needs
  an account whose decks miss at least eight cards. Giving the list box
  its overflow back at the phone width fails the "not its own scroll box" check.
- `pnpm probe:history-cart-decks` also walks an add entry whose rows carry `wentTo` (PR 3): the entry line names the decks in
  the rows' order and the opened rows each say their own. It walks a cart purchase's row on `/collection/history` at 390 and 1300 (History deck
  line, PR 1, Hugh 2026-10-13): the line reads `From Shopping for all decks. Bought for A, B, C, 2 more and a deck you’ve
  since deleted.`, the cart link then one link per named deck, and the page does not scroll sideways. It writes three
  `collection_history` entries: a cart purchase sourced `shopping:cart:<ids>` (five of the account's decks and one id that
  is no deck), an add whose two rows kept `wentTo`, and an add mixing a held row with a brew's read; it deletes all three
  in a `finally`; it refuses staging and production by `neon.branch_id`. Needs an account with five decks.
- `pnpm probe:history-went-to` (tsx, a real Postgres; History deck line, PR 2) proves an Add Cards save and an upload's
  receipt keep where the arriving copies went on the history row (`HistoryRow.wentTo`): a card two committed decks want
  is the senior deck's, a card only a brew wants is a `soft` read, a card no deck wants carries nothing, deleting the deck
  afterwards leaves the stored row alone, and a save made without the placement read stores none. It writes under a
  per-run user_id and deletes it in a `finally`; refused on staging and production.
- `pnpm probe:search-clear` presses a search field's ✕ ONCE with a real pointer (a touch tap at phone width, a
  mouse click at desktop) and reports the field's value, whether it is still the focused element, and whether the ✕
  held its box (`PROBE_BASE`, a signed-in `+clerk_test` user like its siblings; mutate-free, it only types into a
  search box). Surfaces: the commanders rack at both widths, /collection's compact field on the phone and its wide field on desktop, and the sets index at both widths. It exists
  because the defect it guards (Safari blurs the field on a button tap, a sibling reappears, and the ✕ moves out from
  under the finger so the first tap does nothing) needs an engine: `text-field.test.tsx` pins the mechanism and
  jsdom cannot press. Run against the mutation (the mousedown guard and the refocus removed) it fails, including
  /collection's phone ✕ moving 337 to 233 px.
- `pnpm probe:set-owned-price` reads the cells a set page drew (the first of the reader's own sets that holds an owned
  card, at both widths, in the default Number order) and fails when an owned cell's accessible name carries no price,
  which is how the figure's absence shows (the name and the visible figure are built from the same read). It exists
  because #1669 drew an owned cell's price only under Sort by cost, so on the default order the missing cells had a
  price tag and the owned ones none (Hugh, 2026-10-13, bug batch D item 1). With the owned figure gated off again it
  fails 14 of 14 owned cells on /collection/sets/msh at both widths.
- `pnpm probe:catalog-copy` proves the harness and `db:copy:combos` against TWO SCRATCH branches
  cut from staging (`PROBE_COPY_SOURCE_URL`/`_BRANCH`, `PROBE_COPY_TARGET_URL`/`_BRANCH`; it
  refuses production, staging and local-dev by id). Every refusal is a fact about what two
  databases hold and the rollback is a fact about what one committed, so no unit test reaches
  them. Its sections: a wrong named target and a same-branch pair; no build, a failed build and
  an unfinished one; a target whose card TEXT differs under equal ids, and a source that moved
  since its build; the floors; a verified copy that makes the target's three tables equal the
  source's, grows its notice log and moves its stamp; a tampering publish refused and rolled back;
  a copy that waits for a running ingest's lock on the target, and one that does not start reading the source while an ingest there holds it; and, with `PROBE_COPY_SOURCE_READER_URL` naming a
  SELECT-only, `default_transaction_read_only` role on the source, a copy through that role, which
  is how production reads staging. The lock check lets go a fixed 6s after the copy finishes
  READING, never on a clock: its first version slept 8s and passed with the lock removed, because
  the source reads alone outlast that. Seven mutations fail it: the lock removed, the
  verify removed, the build refusal removed, the named-target check removed, the floor refusal
  removed, and (in the unit pin) `game_changer` dropped from the fingerprint and a raw
  `cc.rarity` read added to a builder. It writes ledger rows, flags, variants and one
  card's text, and puts the text back in a `finally`. Its index section proves `db:copy:index` over a
  target a staging build would never produce: a commander only the target lists (dated ahead), a
  moved header column, a sentence on a shared row, a stored score, and a pair only a target deck
  holds. A publish that verifies wrong rolls the score clear back; a good one leaves the six tables
  equal to the source's, deletes the target-only commander, keeps the sentence, clears the scores
  and reports the pair. It adds a deck and a score under a per-run user, deleted in the `finally`.

- `pnpm probe:list-stamp` proves the stamp against a real Postgres: every table the check
  computes carries a deferred trigger keyed on the column it owns; an insert, an update and a
  delete on each one move the stamp by exactly one, on the run's own fixture rows; a rollback
  moves nothing, and an update of a whole collection moves it once; `user_prefs` (0123) carries the
  trigger, and a `markUpcomingSeen` that adds a key moves the stamp by one while a repeat of keys
  already held moves nothing; and the deadlock pair above. `--timing` runs only its cost section: a collection replace and a commit at the
  largest account's real sizes, median of 3, which is how the before figure is taken on a
  database the migration has not reached. Measured on a `pull:staging` copy, the median of three
  runs each with every trigger disabled and then enabled: a 3,250-row collection replace went
  544ms to 587ms (about 7 microseconds for each of its ~6,500 row events, a delete and an insert per row), and a 96-row commit
  377ms to 375ms, which is no measurable change. It writes a fixture under a per-run `user_id` and deletes it in a `finally`. Point it
  at `local-dev` or a scratch branch, **never production**.

- `pnpm probe:declaration` proves the declaration's STORAGE against a real Postgres — the two
  columns a commit writes onto a version, and the rule that decides what goes in them.

  The rule is pure and unit-tested; what no unit test here can reach is whether the transaction
  wrote it. Five facts live there. A declaration inside the committed version's permits is
  CARRIED into it, which is the ruling the round rests on: the choice travels with the version
  it was made for, so nothing ever asks a player to change what they said. A declaration the
  version's own cards do NOT permit is not carried — the version records none rather than
  asserting a bracket it contradicts, while the deck keeps its live answer, stated and not
  deleted. **The version's copy never moves afterwards**, which is the whole point of the
  column: without it a version's answer would follow the deck and *Version 1: chose 4* would
  become a lie the moment the player chose again. A commit with no snapshot records neither
  column, which is where every version committed before the migration already is. And the check
  constraint refuses anything but 1–5 or null on BOTH tables.

  **It proves the storage, not the surface.** Nothing draws a declaration yet, so there is no
  action to call and no reader to observe; the header says so rather than letting the name imply
  more.

  Two mutations were run against it and both fail: carrying the declaration unconditionally, and
  skipping the sort on the permits snapshot. Its first run also found that local-dev had never
  had the migration applied — the column did not exist.

  Same fixture discipline as `probe:claims`: a per-run `user_id` deleted in a `finally`, pointed
  at `local-dev` or a scratch branch, **never production**.

- `pnpm probe:tab-opening` times the Analysis tab's opening loader at 1300 and 390 (see the script
  header). Every check passes again since 2026-10-11, at both widths, against `local-dev`. Two
  changes got it there:

  - **An unanalyzed deck draws its empty state at once and never the loader** (Hugh, 2026-10-11).
    #1025 had made `holdsOpening` wait for the whole tab to paint for every deck, so a deck never
    analyzed showed the loader for about 180ms and its empty state at about 2.4s. The hold is now
    only for a deck with a reading to load (`analyzed`: a stored reading or one on screen); the
    hub's tiles below the empty state fill in as their own reads land.
  - **`analyzed: nothing else drawn beside it` reads what PAINTS, not the text.** Since #1025 the
    tab's body is mounted behind the loader, hidden, so the panel's text is never the loader's
    alone; the check now looks for a text leaf outside the loader that is drawn and larger than
    the 1px live region. With both visibility filters removed it fails again with the 5 frames
    the old check reported, so it still sees a body that leaks.

- `pnpm probe:modal-inert [name filter]` (`E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app PROBE_BASE=...`) opens every `aria-modal` surface it can reach, on a phone and on desktop, and proves each holds the page behind it: every visible `nav` landmark is `inert` and none of its links is in the browser's accessibility tree. The account menu is exempt by design (reported `EXEMPT-LIVE`). A surface the audit user cannot reach (no folders, no friends, the admin pages, the CSV replace flow) reports `CANNOT-OPEN`, which is not a pass. Exits 1 on any FAIL or ERROR (an exempt surface that turns inert is a FAIL).
- `pnpm probe:modal-sweep` (`E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app PROBE_BASE=...`, local dev server only, `PROBE_SHOTS=<dir>`) opens About > Report a problem (at 390 and 1300), drawn in `ModalChrome`, and asserts the dialog runs `filter-sheet-in` on the phone and no animation from 768 (the modal phone slide-in sweep, Hugh 2026-11-21). Modal sweep C adds the signed-out landing's "What credits cost" sheet (both widths) and the set page's phone Filters sheet (390 only). Modal sweep B2 adds the collection's Add cards sheet (`SHEET_PANEL_CLASS`, both widths; the phone trigger is `collection-add-phone`). Modal sweep D adds the seeded rows, which WRITE and so need `--branch=<scratch branch id>` equal to the connection's `neon.branch_id` (`assertScratchBranch` refuses production, staging and local-dev): a one-card deck with a committed version holding a once-owned card (the Change copy chooser) and a card the account does not own (the Shopping line's Got it confirm, then the receipt's Undo warning). Each walk seeds and removes its own rows, including the bought card's collection and history rows, and counts them back; without `--branch` the seeded rows fail rather than write. The edit-copies, export-guides and precon dialogs still need state the walk lacks, so they are covered by marker and review only. `pnpm check:modal-entry` is the class-level guard (docs/agents/guards.md).  The landing step needs the dev server started with `STRIPE_PRICE_PACK_40` and `STRIPE_PRICE_PLAN_MONTHLY` set to any text (the sheet shows prices, never calls Stripe). Its writes are a per-user `FEEDBACK_ENABLED` row and app-wide `PUBLIC_LANDING_ENABLED` and `PAYMENTS_ENABLED` rows (each only when none exists), all marked `probe:modal-sweep`, deleted in `finally` and counted back; it refuses production and staging by `neon.branch_id`.
- `node scripts/probe-sheet-drag.mjs` (`E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app PROBE_BASE=...`, local dev server only; read-only, no seeded rows) drags the handle of the three surfaces that take their gesture from `useSheetDrag` (`ui/sheet-drag.ts`) at 390: the collection filter `Sheet`, the commander rack's filter sheet and `FilterPanel`'s phone Sort sheet. A 40px drag snaps back with the sheet open and a 120px drag dismisses it. Red with the hook's dismissal removed (modal series PR 1, 2026-12-01).
- `node scripts/probe-modal-chrome-drag.mjs` (same env as above; read-only, no seeded rows; needs an account that owns a deck) drags `ModalChrome` sheets at 390: a deck's change-commander sheet (About's report form needs the feedback switch on, and the announcements month jump needs posts, which a read-only probe cannot set). Each is dragged by its handle and by its head: 40px snaps back, 120px dismisses, and the close button inside the head still closes (a press on a control is not a drag). Red on main, where the handle is not draggable. The closed-while-held rule (a drag never closes what the ✕ would not) is the `closeHeld` guard in `receipt-modal.tsx` (modal series PR 2, 2026-12-01).
- `node scripts/probe-modal-handles-drag.mjs` (same env as above; read-only, no seeded rows) drags the handle of the sheets that drew a bare grabber before the modal series' PR 3 (`SocialModal`, `cost-sheet`, `export-guides`, the collection confirm and revert dialogs, the admin confirm frame, the copy chooser, the undo warning, the guided run and sheet, the precon upgrade flow). Only Add a friend (`SocialModal`) is reachable read-only on a signed-in fixture account, so it is the one the probe opens; the other ten need a feature switch, a seeded row or an upload. The shared drag and the held rule are unit-tested on two of them (`ConfirmFrame` and `SocialModal`, in `family-handle-drag.test.tsx`); the other nine rest on the review. At 390: the handle takes the gesture, 40px snaps back, 120px dismisses, the close button still closes. Red on main, where the grabber has no handlers (modal series PR 3, 2026-12-01).
- `pnpm probe:admin-email-preview` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE=http://localhost:<port>`, `RESEND_STUB_LOG=<file>`, local dev server only) presses the admin's Email previews button (`/admin/invites`, Send to me) at 390 and 1300 with Resend STUBBED. Start the dev server with `ADMIN_USER_IDS` naming the audit account, `ADMIN_ENV_LABEL=staging`, a stub mail configuration (`RESEND_API_KEY=re_stub…`, `INVITE_EMAIL_FROM`, `INVITE_CODE_SECRET`, `APP_ORIGIN=http://localhost`) and `NODE_OPTIONS="--require ./scripts/lib/resend-stub.cjs"`, which answers Resend's endpoint with a 200 and logs recipient, subject and template tag (never a body or the key) to `RESEND_STUB_LOG`. At each width it checks the button is a 44px target with no horizontal scroll; one press sends three mails (invite, code, launch) all to the admin's own address with subjects starting `[Preview]`, and the card's line says 3 of 3 and names Clerk's emails as excluded; a second press at once draws the cooldown line and sends nothing more. It writes only the audit account's own `admin-mail-preview` and recipient `rate_hits` rows (cleared before each width and after) and adds its six sends to the day's mail count, so it refuses production and staging (`assertNotSharedBranch`). On main the card does not exist and every step fails. Inventory `docs/superpowers/inventories/admin-email-preview.json`.
- `pnpm probe:admin-invites-layout` proves the /admin/invites sections share one column and one gap at 390 and 1300: Launch email and Email previews sit on the Flyer codes table's (or, with the flyer switch off, the invite tree's column) left and right edges, and 12px apart. Signs in as the audit account (needs `ADMIN_USER_IDS` and `ADMIN_ENV_LABEL=staging` on the dev server), writes nothing. Fails on main: the cards run to the viewport edges and touch.
- `pnpm probe:tester-note-preview` (`PROBE_BASE=http://localhost:<port>`, optional `PROBE_SHOTS=<dir>`, local dev server only) proves an admin can preview the card-shop tester note at 390 and 1300. Start the dev server with `ADMIN_USER_IDS` naming the audit account and `ADMIN_ENV_LABEL=staging`, and the flyer switch on for that database (`FLYER_TRIAL_ENABLED` app-wide `on` in `flag_overrides`; run it on a scratch branch from local-dev, never local-dev itself, since that row is a write). It checks the Flyer codes header carries the "Preview the tester note" link (a 44px target at 390), that pressing it lands on Home with the note as a dialog whose foot button reads Close (no tour lead-in), that opening fires no more Server Actions than a plain Home visit and pressing Close fires none, and that Home with no parameter draws no note. It writes nothing itself. The non-admin leg (parameter ignored) is held by `page.test.tsx`.
- `pnpm probe:partner-add` (`E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app PROBE_BASE=...`, local dev server only) presses Add a partner (#491) at 390 and 1300, from the deck header door and from the commander's card details box: opens Change commander on a single-commander deck holding 99 cards, chooses the first partner, confirms with the suggested cut, then asserts from the database that the deck holds the pair at 98 cards, and that the toast's Undo restores one commander and 99 cards. It then repeats both doors with a commander that prints Choose a Background (#491 PR6), where the section is titled Add a Background and the pick is a Background. On main it fails at the first wait (no Add a partner section). Its writes are one deck per width, door and kind (`probe:partner-add`, Tormod or a Choose a Background commander, plus cards copied from the account's largest deck), deleted in `finally`; it refuses production and staging by `neon.branch_id`.
- `pnpm probe:deck-loading-art` (`E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app PROBE_BASE=...`, local dev server only, `PROBE_SHOTS=<dir>` saves a screenshot per state) proves the deck page's loading skeleton draws the commander's art where the loaded header draws it, so the art does not jump on arrival. At 390 and 1300, for a lone commander and a Partner pair, it presses the deck's tile on /decks with the deck route's RSC request held, reads the art layer in the skeleton (its rect inside the band, background-size, background-position, mask), releases the request, reads the loaded header's, and asserts they are equal. Both draw through the shared `DeckHeaderArt` (`src/components/decks/deck-header-art.tsx`). On main it fails at 1300 (the skeleton drew the 340px portrait, the header 560px). It also reads the title and the commander line in both states (font size, weight, family, computed line height, the title's first line box) and asserts they agree; both draw their type from `src/components/decks/deck-header-type.ts`, and on main every title check failed (the skeleton's title was a larger, lighter serif). It then compares the rect of ten parts in both states, within 1px (the gradient behind the label, the name, the tagline, the commander line, the chips row, the Change commander door, the flip strip's previous and next arrows, the progress figure, and on desktop the Export and more-menu action column), at 390, 1200 and 1300; the lone deck carries a tagline and the Partner deck none, so the first proves the description is preloaded and the second that no empty gap is drawn. A part absent from both states is skipped; the commander line's width is compared on a Partner deck too (the partner name and the color name are preloaded). On main it fails 51 checks (no gradient, a different label block, the tagline arriving with the page, and no door, arrows, progress row or action column). Phone and desktop labels draw the loaded header's own block (`PhoneLabel` and the desktop label in `deck-open-loading.tsx`, with geometry from `deck-header-type.ts`); the controls the loaded header draws on arrival (the door, the flip arrows, the progress figure, Export and the more menu) are drawn inert in the loader (`aria-disabled`, not focusable) from `InertChangeCommanderDoor` and `InertFlipSquares`, kept beside their live twins. Its writes are two decks of its own (`probe:deck-loading-art`, no cards), deleted in `finally`; it refuses production and staging by `neon.branch_id`. It also covers a DIRECT LOAD (a typed address or refresh, where no press carried facts): it reads the document stream with the session's cookies, cuts it at the first flush that draws the loading screen (the bars phase), at the first flush that carries the deck's name together with its swap script (the facts phase) and takes the whole body, draws each in a page with its own scripts blocked, and asserts the bars phase draws no name or title (art and gradient only) and that the facts phase draws the gradient, name, tagline, commander line, chips row, progress figure and actions where the loaded header does, within 1px, at 390, 1200 and 1300. `src/app/decks/[id]/page.tsx` awaits one lean read (`readDeckOpenFacts`) inside a Suspense fallback, so a direct load shows bars for about one cheap read, then the header with every line placed once. On main it fails every direct-load check (the stream carries no name before the body).
- `pnpm probe:rule-zero-seat-tiles` (`PROBE_BASE=http://localhost:<port>`, `E2E_AUDIT_USER_EMAIL`, `PROBE_SHOTS=<dir>` keeps a screenshot per width; needs the Rule 0 fixture from `scripts/seed-rule-zero-fixture.mts` on a scratch branch the dev server points at; it writes nothing) opens the "Who's playing?" picker in Chromium, WebKit and the `chromium-fit` emulation at 1180x820, 820x1180, 390 and 1300 and checks each tile is as wide as its grid column, its art is at least 60px wide and as wide as the tile, and the checkbox box lies inside the art. It guards the iPad Safari collapse (a `<button>` grid item shrinks to its content there, so the tile lost its width). Playwright's own WebKit stretches the button and passes on main, so a third run, `chromium-fit`, emulates Safari's shrink-to-fit (`justify-self: start` on the tiles): it fails on main (16 failures, tiles 42 to 48px) and passes with `w-full`. Real iPad Safari is not reproduced here.
- `node scripts/probe-steady-picker.mjs` (`PROBE_BASE=http://localhost:<port>`, `E2E_AUDIT_USER_EMAIL`, `PROBE_SHOTS=<dir>`; writes nothing) opens Home's Who's playing (`/play?from=home`), seats a guest, walks to Tonight's decks and measures the dialog on each screen at 390x844, 1300x900 and 1300x640. Both screens must be the same height: the phone's 86% of the visual viewport, the desktop's min(640px, 80dvh). It fails (6 checks, 431 vs 340px on the two screens) with `SocialModal`'s `steady` branch removed.
- `node scripts/probe-rule-zero-from-home.mjs` (`PROBE_BASE=http://localhost:<port>`, `E2E_AUDIT_USER_EMAIL`, `PROBE_SHOTS=<dir>`; WRITES one friends table for the fixture account) seats Colin and a guest on Home's Who's playing, gives your seat a deck and presses Done, at 390x844 and 1300x900. Done must land on `/friends/table/<id>?from=home`, the table must draw the guest with its not-in-the-read line, the back row must read Home and go to `/`, browser Back from the table must land on Home (not `/play`), Seats must reopen Who's playing with you, the friend and the guest seated, and a game started on the table must show Home's live card Resume pointing at the table's play. It fails (Back lands on `/play`) with `quick-play.tsx`'s table replace put back to `leaveDialogsForNavigation()` + `router.replace`, and (no Resume card) with `home-tracker-card.tsx` reverted. Needs `scripts/seed-rule-zero-fixture.mts` on a scratch branch, and `INVITE_CODE_SECRET` set in the dev server's environment (no roster seals without it). A rerun reseats the same table in place. It fails (the redirect never happens, both widths time out) with `QuickPlay`'s Done redirect disabled.
- `node scripts/probe-skew-reload-retarget.mjs` (`PROBE_BASE=http://localhost:<port>` on a dev server started with `VERCEL_DEPLOYMENT_ID=dpl_probe`, `E2E_AUDIT_USER_EMAIL`; read-only) starts a skew reload (a chunk-load error), holds its document response six seconds, presses a link to another route inside that window and asserts the tab ends on the route the reader chose, at phone and desktop. Before the fix the held document landed on the page the reload started from and pulled the reader back. Mutation: drop the `retargetReload()` line in `skew-guard.tsx`.
- `pnpm probe:skew-nav-bounce` (`PROBE_BASE=http://localhost:<port>` on a dev server started with `VERCEL_DEPLOYMENT_ID=dpl_probe`, `E2E_AUDIT_USER_EMAIL`; read-only) starts a skew reload, holds its document response, moves the reader and then lets the load go, at phone and desktop: case A presses a link 35 s into the held load (past the old 30 s re-aim window), case B changes only the search (`?sort=quantity`) with `history.replaceState`, the way `mirrorUrl` writes. A hash-only change is covered by the unit test alone. Each asserts the tab ends on the address the reader is on. Mutations: A fails with a 30 s expiry restored in `retargetReload`; B fails with the `currententrychange` listener in `skew-guard.tsx` removed. Takes about 2 minutes.
- `node scripts/probe-optimistic-wishlist.mjs` (`PROBE_BASE=http://localhost:<port>`, `PROBE_CARD=<a card with two or more printings the audit account does not want>`, `E2E_AUDIT_USER_EMAIL`) holds every server action reply two seconds (`page.route` on the `next-action` header) and asserts each light wishlist press draws its success at the press, two animation frames later, with nothing dimmed or `aria-busy`: the search's first Add (stepper), card details' stepper +, Remove, the printings panel foot's printing pick and the Cart offer's Add them (strip gone). Each press is then refused (the held request is aborted) and the probe asserts the rollback and the existing failure toast. The Add that card details needs is a real write on the audit account (one line, removed in a `finally`); the Add them check SKIPs when the account has no offer. Phone and desktop. Mutation: restore the HEAD versions of `card-wishlist.tsx`, `wishlist-search.tsx`, `wishlist-groups.tsx`, `card-modal.tsx` and `printings-panel.tsx`; 18 checks fail.
- `pnpm probe:wishlist-trade-optimistic` (`PROBE_BASE=http://localhost:<port>`, `RIN_PUBLIC_ID` and `VEE_PUBLIC_ID` from the trade sheet fixture, `E2E_AUDIT_USER_EMAIL`; a dev server on a SCRATCH branch, the tour's seen flag is the only write) holds every Server Action reply 2 s and presses Trade on a friend's Wishlist tab: a `You have this` sheet's Trade and the call-out's Trade each draw the trade sheet within two frames with no action sent by the press (the sheet's read started on mount, `host.prime`), and a refused read shows the existing failure toast with no sheet. Phone and desktop. Fails (8 checks) with the `host.prime` call in `friend-wishlist.tsx` removed.
- `pnpm probe:notes-pending` (`PROBE_BASE=http://localhost:<port>`, `E2E_AUDIT_USER_EMAIL`, `PROBE_SHOTS=<dir>`; a dev server on a SCRATCH branch, it writes its own deck, its notes and the account's About-seen columns, all removed or restored in `finally`; refuses staging, production and local-dev by `neon.branch_id`) holds every Server Action reply and presses Add note and Edit note's Save at 1300x900 and 390x844. Held 2 s, the pressed button must draw `[data-busy-edge]` and `aria-busy="true"` within two frames, stay enabled with its label unchanged and nothing dimmed, the field and Cancel stay live, a second press and Enter send no second request, and the field clears (Add) or closes (Edit) only when nothing was typed meanwhile. A refused press (the held request aborted, so the action throws) draws one line under the field with the refusal copy, keeps the words, stops the edge and shows no toast. Fails (the edge, aria-busy and editable checks) with the busy edge removed from `note-field.tsx` or `disabled={pending}` added back to the field.
- `pnpm probe:notes-optimistic` (`PROBE_BASE=http://localhost:<port>`, `E2E_AUDIT_USER_EMAIL`, `PROBE_SHOTS=<dir>`; a dev server on a SCRATCH branch, it writes its own deck, its notes and the account's About-seen columns, all removed or restored in `finally`; refuses staging, production and local-dev by `neon.branch_id`) holds every Server Action reply and presses a note's Mark done, Reopen and Delete (after its confirm) at 1300x900 and 390x844. Within one frame of the press the move must be drawn (box checked, row left Done, row gone) with no busy edge or aria-busy; a second press during the Mark done beat sends no second request. A refused press (the held request aborted) rolls the row back and draws one line under it with the refusal copy, or the deck toast naming the note when the reader closed Done meanwhile. Fails (every lit-state check) with the `setAnticipated` call dropped from `press` in `deck-notes-panel.tsx`.
- `pnpm tsx scripts/probe-tuning-owned.mts <deck id>` runs Suggested changes on a real STAGING deck,
  READ-ONLY and PAID (about $0.03 a call): the pack the app builds (owned shortlist included), one
  `callModel` call at production's model, effort and ceiling, and `resolveAnswer`, the code the action
  calls, over the reply. It prints the shortlist, each line kept or dropped, and for a `citation` drop
  the kind of the citation that failed, with its text when the reply is in hand. `--notes` adds run notes, `--limits '{...}'` tries a deck under limits it
  does not carry (read for this run only), `--save` keeps the reply and `--replay` validates a saved
  reply against the pack built now with no call, so a drop can be read back for free. Spend lands on
  `ledger-tuning-lists.jsonl` under a $0.50 cap of its own. The model's reply is NOT stored by the app,
  which is why a past run's `citation` drops could not be read back: `Drop.cite` now keeps the failing
  citation's KIND in the run's report (never its text: the run's notes are not saved).

  **What it found (2026-10-11, HD - Soldiers, owned-only).** Before: 2 of 11 kept, all five adds
  `notOwned`. After: 9 of 10 kept with no notes. With run notes, 3 of 12 kept until a citation of the
  notes filed under `intent` was corrected to `notes` (the model quotes the notes faithfully and picks
  the wrong label on most lines); then 12 of 12. One honest drop remains: an `intent` citation of a card's
  rules text, which the player never wrote.

- `pnpm probe:profile-store` proves the stored deck analysis against a real Postgres, through
  its lifecycle (Hugh's rulings, 2026-09-23), by calling the real `computeAndStoreProfile`,
  `readStoredReading`, `readStoredPermits`, `pinAnalysisToVersion` and `touchDeck`. Pressing
  Analyze writes `deck_profiles`. Opening the Analysis tab reads it back WITHOUT computing, which
  is what lets an analysis survive a reload without breaking Round 4's ruling 7 (no auto-run on
  tab open).

  **A reading never lapses.** It is FRESH while its `fingerprint` still matches the deck and
  `dirty` is clear, and STALE otherwise, and a stale reading is still returned. The fingerprint is
  `listFingerprint`, the list alone. `touchDeck` sets `dirty` in the edit's own transaction, and
  every analysis clears it. A moved catalog and a row eight days old both still read fresh. Only
  a whole deck is analyzed (ruling 1): a short body is refused with its counts, computing and
  writing nothing. A second press on an unchanged list answers from the store (ruling 5).

  **A version bump is not an edit** (Hugh's condition at plan approval). A row an older
  `PROFILE_VERSION` wrote, over an unchanged list, reads back fresh: it is rebuilt quietly and
  never marked dirty. The same row on a dirty or illegal deck reads as nothing, because an old
  document's shape is never shown; version.ts records the NaN that costs.

  **A commit pins the reading** (ruling 2) to the version it wrote. The pin runs in `after()`
  and carries the fingerprint of the list the commit froze, so a pin for a list the deck no
  longer holds writes nothing. That check measured nothing on its first run: it pinned a made-up
  version id, which failed the foreign key, and the pin swallows that error, so the row read null
  on any build. It pins the real id now.

  Five mutations fail it: ignoring `dirty`, dropping the quiet rebuild, dropping the pin's list
  guard, dropping `touchDeck`'s write, and (in the unit suite) dropping the commit's `after`.
  Both functions take their two cached reads as injected deps, because `unstable_cache` raises
  outside a request, so the probe exercises this module's SQL rather than a copy of it. The
  fixture is a whole 99-card deck. Same discipline as `probe:claims`: a per-run `user_id` deleted
  in a `finally`, `local-dev` or a scratch branch, **never production**.

  It also proves the two BRACKET CHIP readers, which HOLD over an edit (ruling 4):
  `readStoredPermits` (the deck header) and `storedPermitsSql`, the deck list's correlated
  subquery. Neither carries a freshness clause, and after an edit both still read the last
  analyzed bracket.

- **PARKED** (Overview v2 retired; its v1 write path is gone): it seeded its old-method contract-7
  overviews through the writer with the switch off, and the writer writes only contract 13 now. Left parked
  rather than retargeted: the fix seeds the old rows by SQL instead and re-checks every case against the
  stages shape and its stub, a rewrite of the probe, not an edit. Do not run it until then.
  `pnpm probe:method-notice` proves the free method-change rewrite against a real Postgres, with an
  injected model that spends nothing: a free try is written `origin = 'system'` and touches no
  credit (even with every credit spent), two tries are the cap and a third falls to the player's
  allowance, a free success ends the notice, reuse is bypassed at both sites, and a section retry
  over an eligible overview is the free write. Refuses any database that is not `local-dev` by
  `neon.branch_id`. `PROBE_USER_ID=<clerk id> ... --seed` leaves eight `mn-probe-fixture-` decks (the eighth, `contract-8`, holds a contract-8 overview with its evidence, for the Based on contact sheet) for
  `docs/superpowers/inventories/method-notice.json`'s contact sheet and prints the ids it reads;
  `--unseed` removes them, and touches only those decks and the calls their overviews hold.
- `pnpm probe:ai-sweep` proves the shared `.ai-sweep` border (the firefly Hugh chose, 2026-10-13: a 30deg arc with a glow) rides each AI
  tool while its read runs and is gone once the result lands, at 1300x900 and 390x844: Help me choose's reading panel,
  Suggested changes' panel, Proposed cuts' Look deeper band and Find a deck's read band. Upgrade this precon's wait box carries
  the same class; the probe does not reach it (a run is a paid model call), so `precon-upgrade-flow-bugs.json`'s contact sheet shows it from
  a pending fixture run on a scratch branch. Per tool and width it checks
  the class is on, the ring (`::before`) runs `ai-sweep` on a conic gradient with a blurred glow (`::after`) on the same
  lap, neither the host nor an ancestor within 10px clips the glow, the lap starts at the top-right corner (`--ai-sweep-start` equals
  atan2(width, height) of the card's own box; every tool at both widths is a different aspect, 27 to 87deg), reduced
  motion holds it as a plain accent border with no glow, and after the read settles NOTHING in the document carries the class. The models are the held
  stand-ins, so the server needs `TUNING_STUB_DELAY_MS=9000`, `INTAKE_STUB_DELAY_MS=10000`,
  `FITS_READ_STUB_DELAY_MS=10000` and the six tool switches (header of the script). Help me choose and Find a deck's
  read spend a stand-in credit on success, so the probe deletes the reads and `model_calls` it made (by its start and
  model `stub`) between widths and at the end; a stored read would otherwise replace the next width's offer. It
  clones one over-100 deck for Proposed cuts and deletes it. `PROBE_SHOTS=<dir>` saves one mid-run shot per tool and
  width. Refuses staging and production. Failure path run: with Suggested changes' class made unconditional the
  probe fails on "nothing carries .ai-sweep once it has" at both widths.
- `pnpm probe:stats-press` proves the `Stats` press on /decks answers in the frame it lands, at 1300x900 and 390x844 under
  Slow 4G and a 4x CPU: from the pointerdown, in the page, the Stats tab is filled and `aria-busy` within 100ms, before
  the view has changed, with Tiles letting go of the selected fill in that same frame (Hugh's walk, 2026-10-13: both read selected for a moment), with the busy edge fully opaque on the tab's bottom edge (after its 120ms beat) while the read runs, and once Stats lands the tab is
  selected with no mark and no busy flag. Measured on a production build 2026-10-13: 44-50ms at both widths, Stats
  itself arriving at 700-800ms; `next dev` reads 110-117ms. Writes nothing.
- `pnpm probe:card-view-radius` proves a card tile's corner clears Scryfall's matte (~3.1% of the rendered width) at 390,
  480, 600, 767 and 1300px, by reading the COMPUTED radius of the shell and of the art button on the precon page's
  read-only tile (the deck tile draws the same constants, `TILE_SHELL_SCALED` and `TILE_ART_CLIP_SCALED`, and needs no
  deck). The tile's root carries `TILE_FIELD`, a size container, and the corners round by `max(9px, 3.4cqw)`, so the
  fixed 9px that let the matte through at 480-767px (a ~361px tile wants 11px) no longer does. Needs
  seeded precons; writes nothing.
- `PROBE_BASE=http://localhost:<port> pnpm probe:foil-tally` proves the Collection's part-foil tally (foil handoff F1 to F5), signed in as
  the audit account, `/collection?quick=foil` at 390 (rows), 390 (grid, toggled) and 1300 (grid): a card held in some, not all, of its copies as foil draws the
  glint and a count 2px after it (+-1) on one line; the count is the `n` of the surface's spoken ", n of m foil"; and the tile or row does not
  grow sideways (scrollWidth within 1px of clientWidth). Local dev only, read-only; the account must hold a part-foil card. The list payload is
  cached per reader under the deployment id, so a mutation to `toListCards` shows only after the cache entry is replaced; mutate the
  client half instead. Mutation: `return { finish }` in place of the part branch of `foilTallyOfCounts` in `src/lib/collection/foil-tally.ts`: no
  card draws a count, 2 FAILED. It also opens the first part-foil card and requires the same glint and count beside the owned count in
  card details (the phone's owned line, desktop's "You own" field): the tally there is `foilTallyOfHeld(card)`. It also requires the foil FILM (`[data-testid='foil-film']`, visible) in that dialog: `faceFilm` reads `heldFoilFinish`, so any foil copy draws it. Mutation: `soleFoilFinish(printing.finishes)` in place of `heldFoilFinish(...)` in `faceFilm` (`browse.ts`): the film claim FAILS.
  The grid views (390 toggled, 1300) also require each of the first six part-foil tiles to carry a `data-foil` equal to the film its card details draws (`cardArt` reads `heldFoilFinish`, ruling 2026-12-11). Mutation: `soleFoilFinish(printing.finishes)` in place of `heldFoilFinish(...)` in `cardArt` (`browse.ts`): the grid claim FAILS (the list payload is cached per reader and deployment: restart the dev server with a new `VERCEL_GIT_COMMIT_SHA` after the mutation).
  Mutation: drop `tally={ownedTally}` from the desktop "You own" field in `card-modal-sheet.tsx` or the tally from `OwnedLine`: the details claims FAIL.
- `PROBE_DECK=<deck id> PROBE_BASE=http://localhost:<port> pnpm probe:matchups-pips` proves the Matchups Colors split draws the shared `IdentityPips` (decks
  stats P1-P3), signed in as the audit account, one deck's Games tab at 390 and 1300: every Colors thumb is a `[data-identity-pips]` host, pips are 7px
  squares 2px apart, the thumb sits on the `--elevated` tile and the pips stay inside it. Local dev only, read-only; the deck's games must have recorded
  opponents. Mutation: swap the `IdentityPips` in the Colors thumb of `src/components/decks/game-matchups.tsx` for a plain `<span>` (`IdentityMark` is retired), every claim fails.
- `PROBE_DECK=<deck id> PROBE_BASE=http://localhost:<port> pnpm probe:deck-part-foil` proves the deck page's part-foil tally (issue #3847, foil handoff F2/Q1),
  signed in as the audit account, one deck at 390 and 1300 in both the card view and the list view: a line the reader holds some, not all, of in foil
  draws the glint and a count 2px after it (+-1) on one line; the count is the `n` of the spoken "n of m foil" (tile label, row description); and the host
  does not grow sideways. Local dev only, read-only; the deck must hold a line of N copies with fewer than N foil held (a ×28 basic with 11 foil does).
  Mutation: drop the `foilCopies` spread in `src/lib/decks/read.ts`: no deck card draws a count, claim 1 FAILED.
- `pnpm probe:foil-film` proves what the foil film draws (foil handoff R1), against the BUILT stylesheet: run
  `pnpm build` first (the stub-DB build will do). It loads the compiled CSS into a static page of five tiles in the
  shipped markup and reads computed styles, with no server, no database and no sign-in: the film holds while the art
  has no source, carries no arrival mark yet (art the server drew, before hydration), is `pending` (under either
  motion preference: art still on its way shows nothing to lie over) or `failed`; it draws a 115° gradient once the art is in, foil and etched differ; the band sweeps only on
  the hovered tile, never under reduced motion, and a phone (coarse pointer, no hover) never creates `::after`;
  reduced transparency swaps the gradient for a 2px inset ring and forced colors drops it. Which tiles carry
  `data-foil` is the component tests' half.
  R2's large views (PR 1, audit G17) add a row of BACKGROUND faces, each with its film span inside it marked `pending`,
  `in`, `done`, `failed` or not at all, and three peeks (an `ArtLayer` div marked by the queue, then the still tile
  film). Under both motion preferences the face's own computed opacity reads 1 in every state while only the film is
  held (`pending`, `failed`); the large film draws at 80% with its `::before` 25% out each side; the peek's film follows
  its layer's mark and never sweeps on hover; a phone plays one delayed band on a large film and none on a peek; and
  reduced transparency and forced colors drop the large film too, the face still drawn. Its failure path was run:
  marking the face itself `pending` reads opacity 0 under no-preference and fails the run.
  Since Hugh's decisions of 2026-10-15 it also reads the WASH (a repeating rainbow at 70% multiply under a 49% dodge
  sheen, the same on a tile and a large view; etched keeps R1's gradient and R2's spread), the band as the span's own
  `foil-band` background animation (960ms on hover, and once on a large film's open at either width, never while the
  film is held), that the span itself never fades, and, from pixels, that the blend REACHES the art: a white tile turns
  pastel and a black one stays black, which a span with its own stacking context would break.
- `pnpm probe:tilt-follow` proves the card tilt and the foil band in a real browser, against a dev server, signed in as
  the audit account (`PROBE_FOIL_CARD` and `PROBE_CARD` name a foil and a nonfoil card it owns; `PROBE_SHOTS=<dir>`
  also saves details and tiles at 1300 and 390). A real mouse moves one step per animation frame while the page logs,
  every frame, the computed `--tilt-*` beside the inline target: the FIRST tilting frame already draws at the target
  (no ease on the way in, Hugh 2026-10-15) and so does every frame of a sweep, leaving still settles flat, a mouse hover
  tilts the zoom and its foil wash moves with it, and under reduced motion a hover tilts nothing. It also reads the band:
  a foil card's details play one `foil-band` on open at 1300 and at 390, after the card's entry, and a nonfoil card
  draws no film and so no band. Writes nothing.
- `pnpm probe:art-layer` proves card art drawn as a CSS background fades in (card-art fades plan), on deployed
  staging only (`MEASURE_DEPLOYED=1`, signed in as `THE_99_E2E_AUDIT_USER_EMAIL` with a ticket from
  `THE_99_CLERK_SECRET_KEY_STAGING`; it reads pages and writes nothing). On a deck (`MEASURE_DECK_ID`, else the first
  `/decks` links to), `/decks`, `/commanders`, the first commander page, the create picker (`/decks/new`), create
  pre-filled (`PROBE_COMMANDER_ORACLE_ID`, an oracle id, since no page carries one; skipped when unset) and
  `/decks/precons`, at 1300 and 390, every element in `main` painting Scryfall art as a background must carry
  `data-arrival` (an `ArtLayer`), and none may still be `pending` after the page is scrolled through and settled. Help
  me choose's best fit needs a model read and is covered by its component test alone. Its failure path is on record:
  against staging before PR 3 deployed, it failed exactly PR 3's surfaces (the commander page's card face, the 273
  `CommanderThumb`s on `/decks/new`, create pre-filled's thumb and face) and passed every page PRs 1 and 2 converted. The card details sheet's main faces and the
  hover preview are left unfaded on purpose and are not opened. `art-layer-guard.test.ts` is the static half.
- `pnpm probe:precon-arrival` proves the precon list's art (/decks/precons) arrives top down, row by row, at 1300x900
  and 390x844 in both views: every art `data-arrival` turning `in` is stamped with its page-relative top, and an
  inversion is a lower row released before an upper one (more than 4px above). Rows (34x48 thumbs) may not exceed 1%
  of pairs, tiles 8%. The queue's small-art cap (`ARRIVAL_SMALL_CAP_MS`, 1,000ms, for boxes under 6,000px squared) is
  what the rows' bar measures: staging at the 80ms cap read 15 of 234 pairs inverted at 1300 and 7 of 135 at 390; a local
  production build at 1,000ms read 0. The view is named in the address (`?view=`), because a stored view applies
  only after hydration and the probe would sample both layouts.
  Tiles keep the LCP caps (80/150ms), so a slow first row lets lower ones go: 0 inversions in most runs and a few pairs
  in some, before and after. Reads only; needs `pnpm db:seed:precons` on local-dev, or
  `MEASURE_DEPLOYED=1` against staging.
- `pnpm probe:upcoming-precons-ui` presses the Announced group on /decks/precons (upcoming precons, plan PR 2) at 390x844
  and 1300x900: a visit with an unseen arrival opens the group by itself, tags the set `new`, draws its revealed
  commanders and the plate for a set with none, and writes the seen key to `user_prefs` (polled), so the next load is
  closed with the next release in its count; a press opens it and is remembered (`the99:precons:announced`); in rows a
  set row opens its own cards and a set with none revealed has no press; with Most owned saved in the browser the plain
  address hides the group while `?sort=newest#announced` lands on it open and in view; `?sort=owned` hides it (T7).
  Revealed commanders open card details (Hugh, 2026-10-15, reversing G2): in tiles they sit in the decklists' grid
  inside each set's dashed block (ruling option 3), with the decklists' column count and a grid narrower by exactly the
  block's inset (both measured); the whole tile is the press (a press on the art, one on the caption's name, and Enter
  open card details titled by that card), Escape hands focus back, the tile's focus ring is visible on all four sides
  (no clipping ancestor cuts into its extent, which a computed-style check cannot see), a long name ends in an ellipsis,
  the none plate stays a small 76/84px note, and a 1300 hover over the art draws the hover preview of its normal art; in
  rows a keyboard-focused strip card's ring is checked the same way, and the opened strip keeps 76x106 (390) and
  84x117 (1300) and the lead thumb 34x48, at 390 it scrolls sideways as a named region whose cards are the Tab stops, at
  1300 it wraps and is no region. The catalog's own many-commander set (Star Trek Commander on local-dev, 15) draws every
  commander as a tile that wraps inside the viewport, the page never scrolls sideways at 390, and no page or console error
  is logged. The rows focus check runs on an address with no fragment: a history pop on `#announced` leaves focus on
  <body> for any card trigger. It PLANTS its own fixtures on local-dev (two `commander` sets `zqa` and `zqb`, six `zqa` printings of legendary
  creatures the catalog holds, `zqa`'s non-baseline `catalog_first_seen` row) and clears the reader's two seen keys
  before each width, and deletes all of it in its `finally`, then puts the account's `user_prefs` row back exactly as it
  was before the run (deleted if the probe created it, else its seen codes restored) and checks it, since a visit
  acknowledges every arrival, not only the fixtures'. Fails closed on its target: `PROBE_DB_BRANCH` must name the
  branch `DATABASE_URL` reports, and staging and production are refused by id. Needs a server on `PROBE_BASE` on the same
  database, started (a `next start` on a free port; stop it by
  its own PID).
- `pnpm probe:maybe-box` proves the deck's Maybeboard (2026-12-04) at 1300, 768 and 390 wide, on a throwaway deck of the
  signed-in account (deleted in a `finally`): open by default with its rows and none in `deck_cards`; the band folds it and
  writes `the99:deck-maybe-fold`; with the action held 2s on the wire, Add to deck draws the spent slot at the press (no toast, count already down) and keeps
  the place after the server drops the card; Undo puts it back, and an Undo pressed before the answer waits for the
  move's token; the ✕ deletes the box row only and keeps a removed slot; a lost answer takes the slot back and says why;
  Card view draws tiles and the spent tile with nothing wider than the page. Since #3741 it also samples the box items' tops every frame across an Undo held 2s and asserts none moves, and a refused move returns the row. The in-place Undo swap is pinned by `maybe-box.test.tsx` too (the probe passes with the fix reverted in dev, where the revalidated cards arrive in the same render as the answer). Needs a server on
  `PROBE_BASE` on local-dev or a scratch branch with migration 0291; refuses staging and production by branch id.
- `pnpm probe:analytics-events` proves the behavior and engagement events of checkout, shopping and install (2026-12-07) at 1300 and 390 wide, against a localhost base only. PostHog is dormant off the production host, so the page loads with `window.__engagementProbe = []`, the sink `captureEngagement` fills under the same per-session ceiling. It presses the real controls and asserts: `/credits?checkout=cancelled` sends `checkout_abandoned` once; Buy sends `checkout_started` with only `kind` (skipped, said so, when this machine has no Stripe keys or the sales switch is off); `/decks/shopping` sends `shopping_list_opened` once and a return visit sends no second; store link-outs send `shopping_linkout` (store, via) three times at most across five presses; on a phone a held `beforeinstallprompt` pressed through the install slot sends `pwa_install_shown`, and `appinstalled` twice sends `pwa_install_accepted` once; a desktop width draws no slot. It writes nothing. Proven to fail with each capture call removed (PR body).
- `pnpm probe:analytics-events-collection` proves the collection-side behavior events (2026-12-07) at 1300 and 390 wide, localhost only, through the same `window.__engagementProbe` seam. It presses the real controls and asserts: typing in the Collection search box sends `collection_filter_used { control: search }` once, and a second edit sends none; Scan in the Add cards sheet sends `card_scan_started` once (skipped, said so, when the sheet draws no Scan button); adding two cards by search sends `card_manual_added` once; the replace flow's pasted list sends `csv_preview_shown` once on Preview and Cancel sends `csv_abandoned` once. It writes a preview row for the probe account and never confirms. `card_scan_added` needs a real camera read and is unit-tested. Not yet run: it was written when no dev server could start on the authoring machine (FSEvent and EMFILE limits), so run it once on a machine that can and record the result, with each capture call removed to see it fail.
- `pnpm probe:maybe-entry` proves the quick-add row's Maybeboard cell (2026-12-04) at 1300, 768 and 390 wide, on a throwaway
  deck of the signed-in account (deleted in a `finally`): the cell is 44px tall on a phone and 36px at md up; pressing it
  writes one `deck_maybe_cards` row with source `search`, no `deck_cards` row, keeps the results open and shows no toast; the pressed cell reads as on the Maybeboard; pressing it again takes the card off; Add still adds and leaves no
  box row. It also opens the card's details from the result row and proves the details' Maybeboard press (Q1): the same
  height, a row with source `details`, the lit label, and the press again takes it off. Since #3740 every press is optimistic: with the action held 2s on the wire the cell is lit within two frames of the press (box still empty), taking it off reads unlit at once, a refused press lights then rolls back with the refusal toast, a second card's press is not blocked by the first, and the details press is lit at once. It also proves the mark itself (#3706): the search cell, the details press and the empty box plate each draw the handoff's dashed card with a plus (14 viewBox) and none draws the Wishlist bookmark path. Needs a server on `PROBE_BASE`
  on local-dev or a scratch branch with migration 0291; refuses staging and production by branch id.
- `pnpm probe:none-free-label` proves a card search result row's `none free` marker (Hugh, 2026-12-12) at 1300, 390 and 320 wide, on both hosts of `CardSearchRowBody` (the quick-add bar, and the unresolved line's resolution search), on a throwaway deck of the signed-in account (deleted in a `finally`, with the one `deck_unresolved_rows` line it seeds): a search for a card the account owns whose copies another deck holds draws the marker reading `none free`, and no other deck's name appears in the row. Candidates are taken longest type line first, and on a phone the probe requires the type line to be truncated (Hugh's Indomitable Might case). It measures what the marker DRAWS, its box united with its text's rects, against each trailing button (Maybeboard and Add, or Use this), and asserts the box is not narrower than its text: #3887's version measured the box, which shrank to 43px while the text ran on under the Maybeboard cell, and passed. Reverting `className="flex-none"` on the row's marker fails the box and overlap checks at 390 on both hosts; reverting `nameless` fails the name check. `PROBE_SHOTS=<dir>` keeps a screen per host and width. Refuses staging and production by branch id. Needs an account with another deck that holds a card it owns (the fictional fixture's Played deck holds Aang's Journey).
- `pnpm probe:press-group-f` proves two light presses are optimistic (2026-12-05) at 1300x900 and 390x844, on two throwaway
  decks of the signed-in account (deleted in a `finally`) and one owned colorless card: card details, `Find a deck for it`
  (the inline fits view). With the Server Action held 2s, `Add` stamps the deck's row `in the draft` within two frames,
  before any `deck_cards` row exists; a forced refusal (held, then aborted) takes the stamp back and shows the add-refused
  line; a second row's Add is never disabled by the first, and the held add lands once the answer comes. The /decks tile's
  overflow menu: the deck starts hidden (a draft deck under the default rule draws the why block, not the box), and
  pressing `Hidden from friends` clears the box on reopen within two frames while the stored flag still reads hidden; a
  refusal puts the box back and shows the existing toast. Reverting `fits-picker.tsx` and `deck-card-overflow.tsx` to
  `origin/main` fails 8 of the 12 checks. Run on local-dev with `PROBE_BASE`; refuses staging and production by branch id.
- `pnpm probe:token-add-save` proves Add cards Save waits on the server and says so when a token rides in the list (task 8.12, PR 7a-2) at 1300x900 and 390x844: typing a fixture token's name lists it with a Token tag, picking it opens a line with no printing step; with every server-action POST held 2 s, Save reads `Saving…` within two frames, the sheet stays open with no receipt, and a second press sends no second action; released, the receipt reads `1 token added` and History holds one entry naming the token; an aborted action keeps the list and offers Try again inside the sheet. Fixture: one token and one printing, deleted with the history and hand rows in a `finally`. **Writes**: run on a scratch branch; refuses staging and production by branch id. Mutation that fails it: send the token lines nowhere (`addToCollection` called with cards only), or let a second press through. The foil leg (token foil, the #3883 regression): on a picked token line the Foil chip is pressable and lights, Save writes one unnamed foil copy (`foil_quantity` 1, no printing row), and the reloaded `/collection?quick=token&view=grid` tile draws the foil glint (one copy, all foil, so F2 draws no count) and no film; it fails with the fix reverted (the chip is unavailable on a line with no printing).
- `pnpm probe:token-edit-optimistic` proves a token's Edit copies Save and the Tokens chip answer at the press (task 8.12, PR 6) at 1300x900 and 390x844: with every server-action POST held 2 s, the Tokens chip lights, mirrors `?quick=token` and lists the token within two frames; a raise and a removal close the sheet within two frames, never waiting on the action, and draw their receipt toast once answered; a refused raise draws the shipped "We couldn’t confirm that saved" toast; a foil split (raise to 4, the Foil count dropdown, choose 1) closes the sheet within two frames, writes one foil copy of four once answered, and the reloaded row draws the part-foil tally and card details draws the tally with no film (token foil, PR B; fails with the "No printing recorded" line's foil finish reverted); then, with 2 nonfoil and 1 foil held of the printing, the Collection token tile in the grid draws the film and the tally (part-foil ruling R6; fails with `loadTokenListCards`' `heldFoilFinish` film reverted). Fixture: one token, one printing (nonfoil and foil) and a hand count of 3 for the signed-in account, deleted in a `finally`; writes its own random-id catalog rows and the account's one hand count for it, so local-dev or a scratch branch; refuses staging and production by branch id.
- `pnpm probe:token-chip` proves a token tile's chip sits above the name (token chip addendum R3) at 1300x900 and 390x844 on `/collection?quick=token`: the `[data-token-tag]` chip is on the meta line above the name and inside its box, drawn as an outline (no border), reads `token` and is not hidden from assistive tech; the sub-line holds the set code alone; the tile carries no availability marker; the list row keeps its full TOKEN tag. Fails with the tag back in the sub-line and off the meta line. Fixture: one token, one printing and a hand count of 3 for the signed-in account, deleted in a `finally`; local-dev or a scratch branch; refuses staging and production by branch id.
- `pnpm probe:tokens-optimistic` proves a token's Join and `I have one` presses are optimistic (2026-12-05) at 1300x900 and 390x844: with every server-action POST held, the press reads `aria-pressed=true` within two animation frames, never disabled or busy (the hold also drops Join and shows the Undo receipt); released it stays; a FAILED action rolls the press back, takes the receipt away and draws the refusal toast (`role=alert`). Two more tokens cover the held count (T9): one held once by an upload (its `✓ I have one` unmarks, optimistic, a refusal rolls back) and one held three times (a `✓ I have 3 ›` link to `/collection?quick=token`, no unmark). Fixture: five tokens, printings and `card_tokens` links, their upload ownership rows, a `token_reads` marker if the account has none, deleted in a `finally`; writes its own random-id catalog rows and the account's ownership and hand rows for them, so local-dev or a scratch branch; refuses staging and production by branch id.
- `pnpm probe:export-busy` proves the Export collection dialog's Download CSV waits correctly (2026-12-08) at 390x844 (Cards toolbar File chip, then Export collection) and 1300x900 (head Export): with the export reply held 2 s, the button carries `[data-busy-edge]` and `aria-busy` within two frames, keeps its label, is never natively disabled and never dims (computed opacity 1 at rest and busy), a second press sends no second request, the slow line waits for 2 s, then the saved line names the file. A refusal (401 JSON, 200 text/html, an aborted body) draws one line under the press with no toast and no saved line, and the next press clears it; closing the dialog while busy aborts the request and draws nothing. Read-only: the route only reads. Fixture: the signed-in `+clerk_test` user needs a collection, plus the About row cleared; local-dev only (`PROBE_BASE` must be localhost). `PROBE_SHOTS=<dir>` photographs the dialog mid-wait. `--expect-fail` inverts the exit code. Mutation: removing `<BusyEdge>` from Download CSV, adding native `disabled={busy}`, removing the busy guard, or not aborting on close fails the matching checks.
- `pnpm probe:filter-busy` proves a Collection filter value pressed while its rows are still arriving waits at full ink (2026-12-08, press registry row "Collection filter value") at 390x844 (Filter sheet) and 1300x900 (filter bar): with the withheld-fields reply (`POST /api/collection-fields`) held, the pressed colour pip is lit, carries `aria-busy` and one `[data-busy-edge]` drawn in the press's own render (under 300 ms on the dev server), never dims (computed opacity 1), and both leave when the rows land. Fixture: the signed-in `+clerk_test` user needs a collection past the first window of 200 (the audit account holds 4.5k cards), plus the About row cleared (its only write); local-dev only (`PROBE_BASE` must be localhost). `PROBE_SHOTS=<dir>` photographs the pip mid-wait. `--expect-fail` inverts the exit code. Mutation: not passing `busy` from `collection/browser.tsx` to the filter bar (or dropping the edge span in `ui/colour-pips.tsx`) fails the `aria-busy` and edge checks at both widths.
- `pnpm probe:fields-failed` proves a batch of draw fields the reader waits on that fails for good draws its line and recovers (2026-12-12, Sentry THE-99-N, press registry row "Try again under a list whose draw fields would not load") at 390x844 and 1300x900 on `/collection` and `/discover`: with the fields route failing at the network (a `TypeError`, not an abort of ours), Show more waits `aria-busy` at full opacity with no line; after the loop's three pauses (about 13 s) one warning line (`role=alert`, `[data-testid=fields-failed]`) draws under the list with a Try again button, the list stays at opacity 1 and no toast draws; with the route let through, Try again asks again, the line leaves and `aria-busy` clears. Fixture: the audit account's collection past the first window of both lists, plus the About row cleared (its only write); local-dev only. `--expect-fail` inverts the exit; fails with `FieldsFailed` not rendered.
- `pnpm probe:got-it-busy` proves the I got it confirm waits correctly (2026-12-05) at 390x844 and 1300x900: with the server reply held 2 s, Add carries `[data-busy-edge]` and `aria-busy` within one frame, keeps its label, is not disabled or dimmed, and a second press sends nothing; Cancel, Escape, the backdrop and (desktop) X close the confirm while it waits; a refused (aborted) or stale (`expected` rewritten) answer shows the banner just above the buttons with no toast; after an early close (Esc, reply held 2 s) the tag keeps its wash and busy edge at full opacity (the row and tag are never dimmed, the figure is not swapped for `adding…`) and a second press, click or Enter, sends nothing; a stale or failed answer then arrives as a `role=alert` line under the row (the cart line on `/decks/cart`), no toast, the tag pressable again, the line cleared on the next press. The door (pending pattern, 2026-12-08): from a Shopping row's card details, with Add held 2 s, the "Bought this card?" link carries `aria-busy` and `aria-disabled`, draws the busy edge at full opacity with its underline kept, and is never natively disabled. Applied is never exercised (it would write); unit tests cover it, and the cart host. Fixture: a deck of unowned cards for the signed-in `+clerk_test` user, dropped in a `finally`, plus the About row cleared; local-dev only (`PROBE_BASE` must be localhost). Mutation: removing `<BusyEdge busy={pending} />` or the `!mounted.current` away branch in `got-it-confirm.tsx`, restoring the row dim, or deleting the `refused` render fails the busy-edge, away-stale and no-dim checks. Putting native `disabled` back on the door link fails the door checks.
- `pnpm probe:tokens-group` proves the deck's Tokens group (2026-10-14) at 1300x900 and 390x844: open by default as rows in
  List view; the heading folds it and writes ONE preference (`the99:deck-tokens-fold`) that folds the group on another
  deck too, leaving the header and its note; in Card view the tokens are tiles in the deck's own grid (two across on a
  phone, the 178px floor from md) with loaded art, names, both presses and the makers fold, nothing wider than the page;
  `Tokens ›` from card details opens a folded group for the visit, focuses its heading and leaves the stored fold
  alone; Shopping still draws its own Tokens group. The fixture is three tokens, their printings and `card_tokens` links
  to cards two of the account's decks share, one join on the first deck, and a `token_reads` marker if the account
  has none, all deleted in a `finally`. Refuses staging and production.
- `pnpm probe:run-after` proves that leaving the page never cancels a Suggested changes or Proposed
  cuts run: it presses the tool, waits for the pending row, CLOSES the browser context while the model
  call is held, and watches the run settle on its own, refunded, and later than the close. The model
  is the held stand-in in `src/lib/tuning/stub.ts`, so the server must be started with
  `TUNING_STUB_DELAY_MS=8000`; the stub never exists in a production build and costs no call. The cuts leg clones an
  over-100 deck under the account and deletes it; every run and unit it made is deleted in a
  `finally`. Point it at `local-dev`. **It does not distinguish `after()` from an in-request run**:
  with the call put back inside the action it still passes on a dev server (measured), so it proves
  the property (a closed tab leaves the run going) and not the mechanism.
- `pnpm probe:the-read` proves Help me choose's two-step read (rework plan PR 1) against a real
  Postgres by calling the real `runTheRead` and the run store, with injected models that spend
  nothing: a read with a pick is `ok`, stores its picks in `result`, clears its phase and spends,
  with BOTH calls billed on the one ledger row, each priced on its own model; the row names its
  phase while the shortlist runs (F2); a repeat answers from the store and reserves nothing; a read
  that finds nothing refunds and still records its cost. There is no Stop (removed 2026-10-12): a
  read always runs to its end.
  **Admission (hardening):** eight concurrent `beginTheRead` presses by one player read the pool
  ONCE (a counted loader, held 500ms so the presses overlap), admit one and answer the other seven
  `in_flight`, reserve one credit, and a press after them, while the read runs, is refused without
  reading the pool. A player whose five credits are spent is served their own stored repeat FREE,
  reserving nothing, and a fresh ask from them reads the pool once (the only way to its
  fingerprint) and is refused `allowance` at the reservation, writing no read or reservation (Hugh,
  2026-10-14: a repeat of the same read is free; no allowance gate stands before the pool read any
  more). A burst of eight DIFFERENT asks at the last credit starts one read and leaves the player at
  exactly the limit. A press that fails in the pool read does not keep the admission (the next press
  is admitted), and a credit held by a read the process died under (pending, seven minutes old: past
  the reaper's cutoff, inside the reservation's ten) is reaped by `startRead` before it reserves, not
  held against the press. **History (case 8, migration 0124):** a read stores the ask it was made
  from (`intake_reads.ask`); `loadChooseHistory` lists the player's own answered and nothing-found
  runs newest first with their words, pick count, first three picks and stored pool, and the run in
  flight on top as `reading`; a row with no ask, a failed read and another player's run are never
  listed; the keyset pages with no row twice and none dropped; a read abandoned past the reaper's
  cutoff is reaped (its credit returned) and not listed; `hasListableRun` answers the New deck door.
  Needs migration 0124 on the target; refuses staging and production by
  `neon.branch_id`. Its failure paths were run: a settle that spent on an empty result fails it; with
  the admission removed the burst reads the pool 8 times; and with the old allowance gate restored
  (main before 2026-10-14) the spent player's repeat is refused `allowance` and fails case 5.
- **PARKED** (Overview v2 retired; its v1 write path is gone): every write is contract 13, and the probe
  asserts contract 7's stored shapes with a stub that answers in contract 8's. Left parked rather than
  retargeted: contract 13 changes the stub, the repair and section-retry cases (the stages settle, the
  recorded interaction reading) and every old-contract fixture row it inserts (which now owes the method
  notice, and the notice bypasses reuse), a rewrite of most of its 774 lines. Do not run it until then.
  `pnpm probe:synopsis` proves the deck synopsis's writes and reads against a real Postgres
  (sub-project 6) by calling the real `writeSynopsisFor`, `retrySynopsisFor`, `readSynopsisState`,
  `readVersionSynopsis` and `pinSynopsisToVersion`. Every rule those apply to what they READ is
  unit tested. What only a database answers is what they WROTE: the run row and its allowance
  unit settled in one transaction, the partial index that allows one run per deck, the reaper that
  frees a deck a crash left pending, and the version copy taken once, at the commit, onto the
  newest version only.

  **The model is injected and spends nothing.** Outside production the synopsis never calls the
  real model unless `SYNOPSIS_LIVE=1` is set; `src/lib/synopsis/stub.ts` answers instead, built from
  the deck it is asked about, and `SYNOPSIS_STUB` switches it to `partial`, `refused`, `malformed`, `rejected`,
  `busy` or `timeout`. So a dev server and every UI probe run free. `--live` is the one path that
  opts in: it needs `ANTHROPIC_API_KEY`, runs `--max-calls` (default 3, capped at 5) real calls,
  and prints tokens and an estimated cost after each, inside Hugh's $25 eval budget. To measure a
  real list, `pull:staging` a deck and name it with `PROBE_SYNOPSIS_DECK`: its cards are COPIED onto
  the run's own fixture deck, so nothing of the named deck or its owner is ever written.

  **Each path of the reaper is proved on its own stranded run**, and that is a lesson paid for:
  with one stranded run read before the write, removing the WRITE's reap passed, because the read
  had already reaped it. Seven mutations fail it: reuse keyed on nothing, a charge that ignores
  what was shown, a failed retry charged, either reap removed, the pin's list guard removed, and the
  pin made an upsert. It writes a fixture under a per-run `user_id` and deletes it, and its ledger
  rows, in a `finally`. Point it at `local-dev` or a scratch branch, **never production**.

- `pnpm probe:bracket-chip` walks the bracket chip on the deck tile and in the deck header at
  1300x900 and 390x844: the header draws it on a FRESH load, from the stored analysis, before any
  tab is pressed; both copies are the handoff's chip, 22px on a phone and 24px from `md`, with a
  mono label, and they share the status pill's line rather than pushing a second one (or, on the ~190-230px tiles of the 640-1000px grid, wraps below the
  pill); nothing paints over the bar, whose track keeps a 40px floor; the tile's copy stays inside
  its tile; and pressing the header's lands on the Analysis tab. It runs at 1300, 700 and 390,
  because 700 is the width where the bar collapsed to 0px before the floor. Two traps it hit, both by running it: the tile's footer is NOT inside the
  tile's link, so a chip searched under `a[href]` reads 0; and both header widths stay mounted,
  so `querySelector` returns the hidden desktop copy at 390 and the phone reads 0 chips on a build
  that draws one. It searches every host and keeps the visible ones. With the phone header's chip
  unmounted, the 390 header check fails; with the bar's floor reverted, the 700 bar reads 0px.
  **It reads a RANGE separately.** The walked deck is the first one the account lists, which on
  local-dev is a single bracket, and there "the high mark is dimmed" holds on any build. So a
  deck whose stored reading is an unanswered range is found by query, and its header is read
  without a press: both names, and only the high mark at 0.65. No such deck fails the run. With
  the dim removed it reads `opacity 1, 1` at both widths.
  It NEVER EDITS A DECK. The rule that an edit HOLDS the header chip (ruling 4) and a change of
  deck retires it is `use-header-bracket.test.tsx`'s, and `probe:verdict-block`'s 2i walk reads
  the held chip in a browser. Pressing Analyze upserts one `deck_profiles` row, which the
  `finally` puts back as it was, each cleanup step on its own so one failing cannot skip the
  rest. Point it at `local-dev`, **never production**.

- `pnpm probe:claims` proves the deck claim model against a real Postgres by calling the real
  `loadAvailability` — a committed version holds its cards against every other deck's draft, an
  uncommitted removal still claims, and per-card `since` decides between two committed decks. The
  claim model is raw SQL no unit test in this repository can reach, so this script is the only
  proof it behaves. It writes a fixture under a per-run `user_id` and deletes it in a `finally`;
  point it at `local-dev` or a scratch Neon branch, **never production**. On a deck's own page
  `free` is a surplus, not a count of copies: 0 means "holds what it needs and no spare", and a
  negative figure is the number of copies that deck has to buy. The claim it subtracts for the
  deck itself is that deck's **draft** ask — its `deck_cards` rows plus its live commander
  columns — not what its committed version asked for. A card staged into the draft therefore
  counts against the supply the moment it is added, which is what makes a shortfall visible
  before the commit rather than after it.

  Its second and third sections cover `card_assignments` — a player's own allocation of a
  contested copy, overriding seniority. They are separate fixtures under their own `user_id`s
  rather than more steps on the first, and that is not tidiness: every figure here is a
  subtraction over EVERY deck claiming the card, and the first section deliberately accumulates
  a brew, a draft-add deck and two list claimants, so a case whose expected value is worked out
  by hand cannot live there. Read against that fixture the folded-commander case reports -2,
  which is correct arithmetic and proves nothing about commanders.

  Eight mutations were run against it and all eight fail. **Four of them failed nothing on the
  first attempt**, and each one bought a case the reading had missed:

  - **The ask cap needs a GENEROUS supply to be visible.** With one copy owned the supply
    ceiling binds first, so a reservation of three grants one whether or not the ask is capped.
    The case owns three.
  - **The commander subtraction from the ask only bites when the folded deck is the one
    RESERVING.** Assigning to a third deck never exercises it; a deck whose ask is
    commander-plus-list booking two copies for an ask of two does, and the copy it steals lands
    on a bystander nobody was choosing between.
  - **A reserved senior is invisible whenever the remainder is 0**, which it is in every
    headline case, because `least(senior, remainder)` absorbs the double count. It takes three
    copies and two reserved seniors for a third deck to report it.
  - **A brew's commander sets no ceiling**, and the brew has to be led BY the contested card for
    the restriction to committed decks to matter at all.

  **A brew can hold a reservation** (2026-10-11, all-decks cart: when a purchase covers fewer
  decks than want the card, the player chooses, brews included). The case that used to assert a
  reservation naming a brew grants nothing now asserts the opposite, in full: the grant lands,
  covers the brew, bills it nothing, makes the senior committed deck it displaced buy instead,
  counts as HARD off any decklist with none of the brew's ask left soft, and is pruned when the
  card leaves the brew's list. The write section adds the brew's own refusals (a brew not listing
  the card; a brew led by it). Measured on a scratch branch of staging the same day:
  `diff:claim-model` against `origin/main` compared 307 buy rows and 64,240 availability rows with
  0 differing (no reservations exist there, so nothing moved), and giving one of Hugh's 17 Sol
  Rings to HD - Gishath moved the purchase to the most junior committed deck, HD - Gods, with the
  roll-up still 307 copies.

  The off-decklist read is asserted too, since it takes the one branch nothing else here
  reaches, and its check is an INVARIANCE: two committed decks claiming one copy read -1 with or
  without a reservation, because a reserved copy is still sleeved in the same deck it was.
  `loadDeckBuyRows` is asserted beside `loadAvailability` rather than assumed to agree — it
  computes the same allocation through a second, independently written expression, and a
  reservation that moved one and not the other would leave the deck page and the receipt
  disagreeing about the same card.

  Its last section covers **the release a `Pull it` writes** (Hugh, 2026-09-27). A pull takes the card out of
  the SOURCE deck's draft and commits nothing; a `pull_releases` row subtracts the pulled copy from
  that deck's committed claim, so the asking deck's buy tag clears before anyone commits. The
  subtraction lives once, in `all_claims`, which `loadAvailability` and `loadDeckBuyRows` both
  read, and every figure in the section is asserted through BOTH. The two readers cannot be
  mutated apart on this rule, because there is one expression: dropping it fails both readers'
  checks at once. The discard, the commit and the add are the REAL functions. Only the source's
  commit and discard DELETE a release; no add does, Put back included. The release is limited
  instead: `all_claims` never subtracts more than the version lists beyond the source's draft, so a
  card back in the draft cancels its own release by any path, and cutting it again before the
  commit makes it count once more. Mutations that fail it: the subtraction dropped (both readers),
  the limit removed, the release left standing by a discard or by a commit, and the chooser
  ignoring the release. The commit case needs a second step to bite: a release a commit leaves
  behind subtracts nothing until the source commits the card AGAIN, and then hands the asker a
  copy nobody gave up.

- `pnpm probe:several-picks` (Move a copy, several picks; `scripts/probe-several-picks.mjs`; `PROBE_BASE=<dev url>`,
  `PROBE_SHOTS=<dir>` keeps a frame per width) presses the chooser behind card details' Change door at 390 and 1300.
  It seeds three `probe` copies of a card the signed-in account owns none of and four committed decks listing it,
  then checks: four checkboxes in a group (not radios), three presses leave three ticked and three
  `card_assignments` rows, a fourth press at the cap ticks and writes nothing and shows the all-picked line, and
  pressing a ticked deck unticks that one alone. It deletes its fixture in a `finally`. It adds rows to a shared
  account, so it runs on a scratch branch made from local-dev only (`assertScratchBranch`). Fails on the
  single-pick chooser (radios; a second press moves the first pick). `pnpm probe:claims`' several-picks section
  holds the same rules against the write functions directly, pending picks and the G4 prune included.

- `pnpm probe:mark-bought` proves I got it's receipt and undo (plan `2026-10-10-i-got-it.md`, PR 1)
  against a real Postgres, where the availability read under the write's lock is the whole point.
  A copy bought for the junior of two committed decks goes to the senior one, the receipt names it
  and the junior still needs one; bought for the senior, it names nobody. A brew reads its own need.
  Two purchases of two printings at once each count exactly their own copies. A revert from History
  warns the source deck, the toast's undo (`ignoreDeckId`) leaves it out, and naming another deck
  excludes nothing. The all-decks cart (cart PR 5): one write for several decks, sourced
  `shopping:cart`, lands the chooser's pick as the card's reservation in the same transaction (a
  brew included), and its receipt reads every deck from its own vantage. A refused pick, a deck that
  dropped the card and a deck that is not the player's each refuse the whole press with nothing
  written, and the cart's undo (`ignoreDeckIds`) leaves out the line's decks only, only for a
  `shopping:cart` entry. Per-run user, cleaned up in a `finally`; refused on production and staging.
  Since added copy PR 2 it also proves Undo drops only a pick the press made: a pick on a deck
  with no reservation reports `assigned.created` and a revert carrying `undoPlacement` removes it in
  the same transaction, while a pick on a deck that already held the reservation reports it did not
  create one and the cart's undo, sending no placement, leaves that older reservation standing.
  A pick that MOVES another deck's reservation reports and records the one it displaced on the
  entry (`placed`), a retry of that press reads the same record back, a restore the entry did not
  record puts nothing back, and Undo with the recorded restore drops the moved pick and puts the
  displaced reservation back at its own `created_at`.
- `pnpm probe:added-at` proves what the collection writers leave in `collection_items.added_at` and
  `added_exact` (Date added, PR 1) against a real Postgres, refused on production and staging. The file that
  fills an empty collection is dated INEXACT, every holding on one day, through the ledger's Replace and the
  legacy `replaceCollection` alike; a hand add is exact; a quantity edit and a second file keep every standing
  holding's date; a second file's new holding is exact; a removal then a re-add is a new date, and the revert
  of the removal puts the old date back. It also runs the backfill (`backfillAddedAt`) on a fixture of two confirmed uploads and ledger entries: a holding
  whose current ownership began with a hand entry takes that entry's time, exact; the first confirmed upload
  holding any other is its date, inexact always; a holding added and then removed is not dated to its first
  life; a holding in none stays null; and a second run changes nothing.
- `pnpm probe:trade-confirm` proves the trade confirm backend (plan `2026-12-04-trade-confirm`, PR 1) against a real
  Postgres on a SCRATCH branch only (`assertScratchBranch`; it needs migration 0290's columns). It writes under per-run
  user ids and deletes them in a `finally`. The Yes's snapshot records the giver's biggest holding; the second mark
  reports `completed`; a confirm adds the friend's card at the snapshot printing and finish, removes the NAMED holding
  (not a bigger stack), writes one `trade` History entry with source `trade:<id>`, and a second press is refused; the
  other side is untouched until it confirms; Undo restores both sides and clears the stamp; a given card the player no
  longer owns is skipped and named while the add still lands; a Traded trade with no snapshot adds the default printing,
  nonfoil; the Trades history read serves both parties and no stranger. Mutation: flip the snapshot's `ci.quantity desc`
  to `asc` and the snapshot and named-holding checks fail.
- `pnpm probe:trade-confirm-sheet` proves the trade confirm sheet and receipt toast (plan `2026-12-04-trade-confirm`, PR 2;
  handoff `addendum-trade-confirm` C1 to C6, C10) in a real browser, one width per run (`PROBE_WIDTH=phone|desktop`, 390
  touch or 1300). It writes, so it needs the trade-sheet fixture (`scripts/seed-trade-sheet-fixture.mts`) on a SCRATCH
  branch (`assertScratchBranch`); reseed between runs. Checks: the Mark traded press that completes the trade opens the
  confirm with +1 and -1 lines; nothing overflows the page; Not now and Escape write nothing; the Traded
  sheet's foot draws Update collection, which closes the trade sheet and opens the confirm; Confirm writes one `trade`
  History entry and draws the receipt with Undo; Undo reverts in place; the foot offers Update collection again. Needs a
  real engine for the history pop and `router.refresh()` interplay. Mutation: make the host's refresh run at once instead
  of after `afterDialogsReleased` and Next falls back to a full page load that drops the receipt (the Confirm check fails).
- `pnpm probe:trade-rows` proves the Traded trade row (plan `2026-12-04-trade-confirm`, PR 3; handoff `addendum-trade-confirm`
  C7 to C9) on the friend page's Trades box, one width per run (`PROBE_WIDTH=phone|desktop`). It needs the trade-sheet fixture
  on a SCRATCH branch (`assertScratchBranch`) and rewrites the mark and confirm stamps of two Traded trades (`TRADE_A`,
  `TRADE_B`) itself, so no reseed between widths. Checks: an unconfirmed Traded row is full with Update collection and no
  ✕; a Traded row three days on folds to a 44px line (cards on desktop only) and keeps Update collection ›; both presses open
  the confirm; a confirmed row says the collection is updated and carries ✕, folded or not. Mutation: edit the `TRADE_FOLD_DAYS` constant
  to 30 (the fold checks fail) or drop the update press from `rowText`'s traded case (the Update checks fail).
- `pnpm probe:trade-one-sided` proves the one-sided trade confirm on the friend page's Trades box (plan `2026-12-05-trade-confirm-one-sided`,
  PR 2; handoff `addendum-one-sided-confirm` D1 to D3, F1), one width per run (`PROBE_WIDTH=phone|desktop`). Same SCRATCH fixture and env
  as `probe:trade-rows` (`assertScratchBranch`, migration 0293 applied) but with `TRADE_A` (the seed's `TRADE_YOU_MARKED`) and
  `TRADE_ACCEPTED`; it rewrites their mark and confirm stamps itself, so no reseed between widths. Checks: the first Mark traded on an
  Accepted row opens the confirm and writes one side only; a marked, unconfirmed row is full with Update collection and no ✕; three days
  after the reader's own mark it folds to a 44px line and keeps Update collection ›, whose press opens the confirm; a confirmed marked
  row waits on the friend (Open only, never folds); nothing overflows. Mutation: restore `trade-rows.tsx` from `main` (the
  mark, the Update and the fold checks fail).
- `pnpm probe:trade-history` proves Request history's Trades tab (plan `2026-12-04-trade-confirm`, PR 4; handoff `addendum-trade-confirm`
  C11) on `/friends/requests`, one width per run (`PROBE_WIDTH=phone|desktop`). Same SCRATCH fixture and env as `probe:trade-rows`
  (`assertScratchBranch`); it also copies `TRADE_A` into thirty extra trade rows for the paging leg and deletes them in a `finally`.
  Checks: the tab lists a cleared, older Traded trade the Friends page hides; no row folds or carries ✕; an unconfirmed Traded row
  keeps Update collection and its press opens the confirm; 31 trades draw 30 and Show older trades appends the last. Mutation: put
  `notCleared` back into the history branch of `tradeRowsQuery` (the cleared-row check fails) or drop `record` from the history's
  `TradeRows` (the no-✕ check fails).
- `pnpm db:backfill:added-at [--dry-run]` dates the holdings the column found already there, ONCE per
  database after its migration (0127). It names its target by branch and fails closed (the `pull:staging`
  rule): `BACKFILL_TARGET_URL` and `BACKFILL_TARGET_BRANCH` are never defaulted, and a database that reports a
  different `neon.branch_id`, or has no `added_at` column yet, exits 2 having read and written nothing. Run
  `--dry-run` first. Never through the Neon MCP.
- `pnpm probe:collection-write` proves the collection ledger's concurrency claims
  (`applyCollectionChange`, plan `2026-10-09-collection-write-path.md`) against a real Postgres:
  a double-submitted add applies once, two tabs editing one row with `expected` produce one
  `stale`, two concurrent reverts of one entry produce one revert, and a lowering that shorts a
  committed deck returns `wouldShort` and writes nothing until it is resent with `confirmShort`.
  It also checks that a zero deletes the row, a write clears the player's scores and moves the
  generation token, an entry past 90 days is pruned and kept, and an oracle id the catalog lacks
  is refused by name. Its upload cases: a Replace preview (`dryRun`) names the committed deck the
  upload would short and writes nothing, a double-confirmed Replace applies once and records an
  `upload_replace` entry naming its upload, edits since the upload count from that entry, and an
  Add upload adds to what is held. Its history cases: the list reads newest first inside the
  90-day window and never a pruned entry, a cursor page holds only older entries, a reverted
  entry and its revert link both ways, a revert whose target aged out still reads as one with no
  link drawn, and one entry reads whole for its owner and not at all for anyone else. It WRITES: every run mints its own `user_id` and deletes every row it made in
  a `finally`, and it refuses production and staging by `neon.branch_id`. With the `expected`
  check and the deck check both disabled, five of its checks fail.

- `pnpm probe:collection-sync` proves Collection Sync's write (plan `2026-10-15-collection-sync.md`, PR 1) against
  a real Postgres, through the real `applyCollectionChange` (kind `sync`), `readSyncBase` and token writes, on a
  per-run account and three token catalog rows of its own, all purged in a `finally`. Its cases: (a) Hugh's shape,
  a Replace of a file, three hand entries, then a Sync of the same file with tokens, is 0 taken, 3 kept and the
  tokens recorded as `upload` rows, and a re-sync of it writes nothing (no entry, the upload unconfirmed); (b) a
  conflict refuses undecided, a confirm with no digest or another one refuses as stale, answered app keeps the
  app's count and answered file writes the file's, and a bulk File decides 501 conflicts, past the 500 the review
  lists; (c) a file-side removal of an untouched holding is taken, after the committed deck it shorts asks first;
  (d) Revert of a Sync puts back only its taken and file-answered rows and leaves the kept rows and the tokens;
  (e) after reverting the last Sync the base is the one before it, and an Add does not move it; (f) Only what it
  adds writes no removal or lowering, takes the greater token count and deletes none, and leaves the base where it
  was. It prints the staleness thresholds rather than asserting them (G2). It WRITES:
  `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging and production are refused by id.
  Point it at a scratch branch from local-dev migrated to 0125. Its header lists the mutations to run against it.

- `pnpm probe:collection-sync-ui` presses Collection Sync's review and confirm in a real browser at 390 and 1300
  (plan PR 3): from a CSV uploaded through `/collection/replace`, Sync picked and continued, it reads the three
  conflicts and their accessible names, presses the held confirm (`aria-disabled`, still focusable) and checks focus
  lands in the first unanswered row with no alert, answers one row App and watches the tiles follow the server's
  re-read, presses `Take the file’s for all 3` as a rule, then confirms and checks the collection holds the merge
  the review drew and one `upload_sync` entry. It WRITES the signed-in account's collection and a base upload, so it
  runs on a scratch branch off local-dev only (it refuses production, staging and local-dev by `neon.branch_id`, `assertScratchBranch`; cut one as in the safety rules above), and puts back every table the confirm can write from a
  snapshot in a `finally`. Run against `next start`.

- `pnpm probe:tool-landing` opens each deck tool's Try it address, `/decks/<id>?tool=<tool>`, in a real browser at
  390 and 1300 (discovery R2·2, E11). For each of Top off, Proposed cuts, Suggested changes, Mana Balance, Cheaper
  stand-ins, Friends' spares and Matchups it tries the account's decks (up to `PROBE_DECKS`, default 12) until one
  draws the tool's target, and asserts the halo on that target alone (a Tuning hub tile, or the panel's head where no
  tile draws; the first other-ways press holding that tool's glyph, ⇄ or the spare, on a Shopping row; the Matchups
  split; the Top off door), `?tool=` stripped with the rest of the address kept, no bubble at all on a haloed landing
  (then and 1.5s on, inside the halo) and the visit taken, since the halo is the visit's one guide (d9), nothing pressed, and the tool's moment spent. A deck that does not draw the target must strip with no halo, spend nothing and leave the visit untouched (taken only
  when a bubble arrived on it); each landing starts on a fresh visit (R1's visit record cleared); a tool no
  deck draws is SKIP, never PASS. Then a stale id (`nope`, `wishlist`, `tour:banner`) is stripped with no halo and
  writes nothing, and a deck id that does not exist (a deleted deck's) lands on `/decks` with no `?tool` and no halo (the route
  streams behind `loading.tsx`, so the redirect answers 200 and the address is the proof). It WRITES only the account's `user_prefs.moments_spent`
  (each tool's id taken out first, so the spend is seen), put back exactly in a `finally`, and refuses production,
  staging and local-dev by `neon.branch_id` (`assertScratchBranch`). Run against `next start`; every deck tool it
  lands is always on.
  Since R2·3 it also lands each tool that has a page of its own, at both widths, each by its `?tool=` on that page.
  Since R12 (G29) only a tool on a busier screen haloes: Help me choose haloes its intro panel while it is open
  (`choose_intro_seen_at` cleared first), with the same halo, strip, spend and no-bubble checks; with the intro folded
  (the mark set) it strips with no halo and spends nothing. A page that IS the tool (Precons and Wishlist with their
  search, Collection Sync's drop zone, Stats for your decks on `/decks?view=stats`, Friends and pods) strips the
  parameter, draws its control, haloes nothing through the halo's window and spends nothing. It writes
  `choose_intro_seen_at` and puts it back in a `finally`. A scratch branch is named by `TOOL_LANDING_PROBE_URL`, since
  the env file overrides an inherited `DATABASE_URL`. Find a deck's landing is deferred: `?tool=find-a-deck` on
  `/collection?avail=free` is stripped at once, nothing haloes, and the probe then presses the first row open so the
  card details' `Find a deck for it` is haloed once. A control the page does not draw even without `?tool=` is SKIP;
  one it draws without the landing but not with it is FAIL. Stale ids on a page (unknown, another page's tool, a deck
  tool) strip with no halo and write nothing. No page tool has a switch any more, so a route gone for the reader (its
  not-found page) fails.

- `pnpm probe:tester-note` presses the card-shop tester's thank-you note (addendum-tester-note) in a real browser at 1300x900, 390x844 and 375x667, signed in as the dedicated first-run account. **Run it on a scratch branch made from local-dev**: it seeds one flag group, one flyer code and one membership and removes them in `finally` (`assertScratchBranch` refuses local-dev, staging and production). It proves the note opens for a flyer-group reader with `tester_note_seen_at` null and spends the stamp as it opens (a reload shows nothing), the first-run tour waits behind the open note and arrives after it closes, the button reads Show me around while the tour is owed and Close once it is spent, the foot button, the ✕, Esc and the scrim each close it, a reader in no flyer group sees nothing, reduced motion pauses every animated piece of the pack band, and at 375x667 the sheet sits inside the screen with the foot button on screen and the letter scrolling under it. `PROBE_SHOTS=<dir>` photographs the open note and the phone sheet.
- `pnpm probe:tour` runs the first-run tour (discovery R3·1b) in a real browser at 1300x900 and 390x844 (and step 1 alone at 375x667, 1280x800 and 768x1024), signed in as
  the dedicated first-run account (`onboard-probe+clerk_test@the99.app`) (About's sheet and the gate's redirect to `/about` retired in About visual PR 6b, so no
  About switch is needed; the tour is always on). It proves every step's cutout sits on its real control (the ring's box is the control's box
  plus its room, within 2px), the app is inert under the scrim and a press on a locked slot opens no note, the tour is
  spent once as step 1 appears (`tour_seen_at` written, a reload shows nothing, the date unmoved), a theme chosen at
  step 5 survives a skip, and with every About entry seen step 6 lights nothing (R3 gap 6) and Esc ends it. Every Next
  samples the card's own opacity each frame for 300ms: only the content inside the card crossfades, so the card never
  dips below 1 and the page under the scrim never shows through it (Hugh's walkthrough, 2026-11-29; it fails on the
  old whole-card fade). Step 1 on the phone is held to discovery r4's acceptance (`step-geometry.md`) at 390x844 and,
  in a step-1-only leg, 375x667: the cutout sits on the box from Upload a CSV's top to Precons I own's foot (read off
  those controls, not the registered box), both are inside it and Scan your cards, Import a deck and Add cards by hand
  are outside, its foot keeps 12 or more above the card's top, the card's foot is 14 above the screen's, and the cutout
  is 14 under the screen's top. The 375x667 leg then widens to 1300 with step 1 up (the cutout moves to the whole
  card) and narrows back (the phone box is measured afresh). Step 1 from md is held to discovery r5 (the setup group
  above step 1, `step-geometry.md`) in step-1-only legs at 1300x900, 1280x800 and 768x1024 (`PROBE_ONLY=step-one-desktop`
  runs those legs alone): the setup group's rows (signature, store, news) come before step 1's card in that order and
  Friends stays under step 3, the cutout is 14 under the screen's top with Upload a CSV inside it, the tour card sits
  below the cutout and 14 or more above the screen's foot, the run pads the page foot by one viewport so a short page
  can scroll that far, and the pad is gone once Esc ends the tour. It prints the group's geometry (kicker, group,
  columns, step 1) for the pinned numbers; with `STORE_PREFERENCE_ENABLED` on, 1300x900 reads columns 363/454/363,
  scroll 281, cutout 82, 14, 1198 x 353 and the card at 373 to 637, x 932 (x 912 at 1280). It fails with the step-one
  scroll held to the phone (every width's cutout lands off 14) and with the foot pad removed. Last, two
  tabs on one first-run Home open the tour once between them: only the tab whose claim stamps `tour_seen_at` runs it. Each width
  resets the account's `tour_seen_at` and About state, and restores the About state after. It refuses staging and
  production by `neon.branch_id`, and an account holding cards or decks. `PROBE_SHOTS=<dir>` photographs every step
  and the fallback: the tour's contact sheet (`discovery-r2-r3.json`, `needsFixture`).

  It also runs **the tour taken again** (R3·2, plan decision 6) at both widths. A first-run account whose tour is
  spent: Home opens nothing by itself, About's `Take the tour →` lands on `/?tour=1`, the first-run tour runs, the
  parameter is stripped and the stamp does not move. A decks-only account (the dedicated account given one empty deck
  for the leg, deleted in a `finally`, so Home is the dashboard under a locked nav): every stop sits on its real-app
  slot and the Commanders body keeps its lock sentence (`Unlocked once you import your collection.`). A dashboard account with cards (`E2E_AUDIT_USER_EMAIL`, nav
  unlocked), started from the account menu's row, which must sit directly under `About The 99`: step 1 lights the
  Collection slot with no precon line, the replay's Commanders body drops the lock sentence, step 6 lights the banner or nothing, and a second
  replay moves no stamp. That account's only write is the tour's own spend, which writes `tour_seen_at` only while it
  is null. Last, the switch OFF for the dedicated account, by an ACCOUNT override on `flag_overrides` (waited past the
  resolver's 30-second memo, deleted in a `finally`): no press at About's head, no menu row, and `/?tour=1` runs
  nothing. The database must carry R3·1a's `tour_seen_at` migration, and the dedicated account must hold no decks or
  cards on its way in. `PROBE_SHOTS` adds `tour-again-open-<step>-<width>.png` and
  `tour-again-locked-<step>-<width>.png`.

  `E2E_AUDIT_USER_EMAIL` must be a `+clerk_test` address (`alpha-test+clerk_test@the99.app`) set in `.env` itself:
  the sign-in takes Clerk's test code, and `scripts/lib/env.mjs` lets `.env` win over the command line, so an
  override typed before the command is ignored and the dashboard leg fails with "Incorrect code". Every context hides
  Next's dev overlay (`nextjs-portal`, `probeContext`): under `pnpm dev` its badge sat over the account button and
  took the dashboard leg's menu press. A failing check prints what it saw (the ring and card edges at step 1, the
  stop and ring count at step 6).

- `pnpm fixtures:about` builds the ONE fully fictional fixture About's screenshots and the landing demo are made from
  (Hugh, 2026-11-08): the invented player Chandra Nalaar, with about 3,000 owned cards from the CATALOG alone (no user's
  collection is read; `scripts/lib/fictional-fixture/`), 40 generic owned commanders plus the cast's, five decks (`under`
  Zimone, 93 cards, Top off and Mana Balance; `over` Giada, 103, Proposed cuts; `played` Ashling, 99 whole, 97 owned and
  2 to buy, Fury a proxy, committed v1, a pending basic-for-card swap, one locked card, a
  Game Changer or tutor, five games with opponents, two notes, a stored analysis; `fresh` 99, never analyzed;
  `versioned`, three versions with a note each), two confirmed uploads, a wishlist want, a price-drop feed item and a
  friend, Alex, in `About pod`. It is DETERMINISTIC: the deck ids are fixed (`ABOUT_DECK_IDS`, uuid v5) and the same
  catalog and seed give the same collection (dates are relative to the run). No `pull:staging` snapshot is needed or used: stage 0 EMPTIES every
  user-keyed table for every user (the branch is made from local-dev, which holds real snapshots) and asserts that only
  the fixture's own ids remain. **It runs in two stages, in this order**, because the cart's friends change the Friends
  page: (1) `pnpm fixtures:about` (the base stage, the default) writes everything above; capture every frame but the
  cart's, the Friends frames among them; (2) `pnpm fixtures:about:cart` then writes the all-decks cart's By friend: four
  more friends (Torin, Merek, Varic, Zev) in `The Bros` and `Thursday pod`, sparing cards the cart needs (the
  spare card, one of Played's two buys, moved from Alex to Torin), three asks to Torin through the app's own writes (yes, open, no), and the invites
  they spent put back to three; then capture `p-cart,d-cart` only. The cart stage runs once on a base stage; to run it
  again, run the base stage again. `pnpm fixtures:about:export` writes the fixture as JSON (shape and the demo's use of
  it: `docs/agents/fictional-fixture.md`). The decks are recorded as marks on Alex's own `user_prefs` row (`deckMark`)
  and the capture finds them there. The account is `ABOUT_FIXTURE_USER`, else `E2E_AUDIT_USER_EMAIL` read through
  Clerk's development instance. It calls `assertScratchBranch` before its first write and refuses production, staging and
  local-dev: run it on a scratch branch made from local-dev.

- `pnpm demo:export` (landing plan 2026-11-08, PR 6a; `scripts/demo-export.mts`) projects the fictional fixture into the demo's committed data file `src/lib/demo/projected.generated.ts`: it runs the signed-in pages' own reads (collection grid: `loadBrowseCards` + `loadAvailability`; commanders: `loadCommanderRankings`; Help me choose: the stored read through `loadResultsPage` and `trialFigureRows`; Analysis: `readStoredReading` + `computeReadingBenchmarks`; the Overview: `readSynopsisState`; Suggested changes: `tuningInputs` + `readTuningState` for the stored run) against the fixture and writes the props the drawing halves take (`src/lib/demo/project.ts`, tested on synthetic input; Dates, Maps and Sets are tagged by `wire.ts`). **Run, after the paid `demo:generate` run:** `DEMO_DATABASE_URL='<the fixture branch connection string>' pnpm demo:export --run scripts/out/demo-generate-<timestamp>.json` is a dry run (checks, counts, writes no file); add `--write` to write the file (it refuses without `--run`: the summary names the stored rows steps 3, the Overview and 6 read). The URL comes from the SHELL only (the script refuses a `.env` that sets it), `assertScratchBranch` refuses production, staging, local-dev and an unknown branch by `neon.branch_id` before the first read, and the database must hold the fixture's five decks at `ABOUT_DECK_IDS`. The name scan (`src/lib/demo/name-scan.ts`) refuses to write on an email, an @handle, an account id or a profile URL, and `projected.generated.test.ts` runs it on the committed file in CI. It prints no connection string and writes no account id. PR 6b (lane a6) adds the deck, Shopping, cuts, Mana Balance, Top off and Which deck steps. Step 5l-c adds card details for every card a press opens (`src/lib/demo/project-cards.ts`) and `deckCombos` (a deck step's own combos read, the deck page's scope, where it differs), written apart from the step data and split by step into `src/lib/demo/card-details/{binder,played,over,under,shared}.generated.ts` (`chunkCardIds`: a card two steps open goes in `shared`; read through `card-details.ts`, fetched per step: the frame loads only the chunk of the step on screen with `shared` on idle after entering it, the next step's once those have landed, or a step's on the first press there, `cardStepsFor` in `demo-detail.ts` naming which: binder for steps 1 to 3, played for 4 to 6, over and under for 7, binder and the Shopping deck's for 8; every chunk at once only when no step is named), prices packed losslessly (`card-details-pack.ts`). Each chunk has its own budget (`CARD_CHUNK_BUDGETS`); the export logs each chunk's cards, compact and gzipped bytes, the bytes by field and the largest cards. **Without the paid run's rows** (its scratch branch deleted), `--merge=<key>[,<key>]` instead reads only free paths on a fresh fixture scratch and replaces just those keys in the COMMITTED file (`MERGERS` in the script; `cardDetails` and `bulk`, Top off's stored bulk-fill plans), refusing when the fixture has drifted from the file (its collection window, or a deck's commanders or rows) or the details read disagree with what the file draws beside them (copies, and other decks' claims: a deck row is read from its own deck's vantage, a card detail from none; deck ids); a merge moves the fresh claims' `since` onto the committed card details' clock (`onCommittedClock`: a claim keeps the committed claim's `since` at the same place when it names the same deck and version), so a re-export reproduces the same bytes; a dry run that would refuse exits 1; it takes no `--run`, and the whole merged file passes the same scans.

- `pnpm probe:demo-inert` walks NINE steps since Precon Upgrade joined as step 7 (A5b): it fails at once when the label reads "of 8" (the Upgrade switch off, or a fixture with no run), so it fails on a build without the step, and at step 7 it asserts the stored run is drawn without Apply, Start the deck or Try another strategy, the ring is on a card name, and every card name opens its details. `PROBE_ONLY_STEP=7` walks to that step pressing nothing on the way and runs only its phase (for a step added alone).
- `pnpm probe:demo-inert` (landing plan, 5l; `scripts/probe-demo-inert.mjs`; `PROBE_BASE=http://localhost:<port>`, the server serving the landing signed out) is the demo's promise, "nothing you press is saved", checked in a real browser at 390 and 1300: it starts the demo, presses every control inside the dummy app once at each of the eight steps, and fails on a non-GET request, a request outside the page and its assets, a navigation away from `/` (a public commander page excepted), a change to the cookies or storage, and a step whose controls mostly would not take a press. It writes nothing and touches no database. Its card phase has two parts. The modal phase (steps 1 and 4) opens one card, presses every control inside the dialog and closes it with the close button and Escape, checking focus goes back. **Every card-open control (5l-g):** at each step that draws them (1, 3, 4, 5, 6, 7, 8; at 7 and 8 on every tab, Mana Balance's sections opened first) it presses EVERY card-open control once (`CARD_OPENERS`: collection tiles, "View details for ..." buttons, Suggested changes' "Open ..." names, Look deeper's cut names, Top off's names, Which deck's combo partner), asserts a dialog opens (the first press of a step waits up to 4 s, for the step's chunk is fetched on idle after entering it or by that press; later ones 1.2 s), closes it with Escape, and fails listing the names of the controls that opened nothing. It has no allowlist, and a step in `MUST_FIND` whose selectors find no control fails, so a renamed control cannot pass the phase empty. A committed card details file with no data skips both. Each width takes a few minutes, mostly waiting out controls that open nothing.
- `pnpm demo:generate` (landing plan 2026-11-08, PR 3; `scripts/demo-generate.mjs`) stores the landing demo's tool
  outputs on the fictional fixture: each tool pressed ONCE through its real button, as Chandra Nalaar, in a real browser
  against `next start`. Model tools: Help me choose (a fixed fictional wish), Overview and Suggested changes v2 at 10 on
  the played deck, Look deeper on the over deck, Which deck needs it most? on Swords to Plowshares. Free tools: analysis
  on the played deck, Top off and Mana balance on the under deck (opened, NOT committed: a commit would change the deck
  the capture pass shoots). **It spends real money and real credits**, under a HARD $10 ledger
  (`docs/superpowers/eval/ledger-landing-demo.jsonl`, `LEDGER_LIMITS`, no ask line): one run at a time
  (`acquireRunLock`); before each model press it writes the feature's worst case (`featureWorstCaseMicroUsd`) as a
  pending entry and refuses if `spent + worst` would cross $10; after the result it settles at the new `model_calls`
  row's `cost_micro_usd`, or at the worst case when none was recorded. Credits go through the app's own reservation
  (the fixture's 10-credit gift lot; at least 6 required).
  **Database targeting:** `DEMO_DATABASE_URL`, from the SHELL only. The script refuses if `.env` sets it (or
  `DEMO_DB_BRANCH`), never uses `.env`'s `DATABASE_URL` for its own reads, and `assertScratchBranch` refuses
  production, staging and local-dev by `neon.branch_id`. It never targets those three (it cannot tell that the branch was cut from local-dev: that parent is a Neon API fact, and the
  script prints "its parent is not checked"): run `pnpm fixtures:about` on a
  scratch branch made from local-dev first, and point `DEMO_DATABASE_URL` at that branch. **DRY RUN is the default**:
  it prints the branch id, checks the five fixture decks (played 100, under 94, over 104, fresh and versioned 100), the
  shared card, the credit balance, the app-wide `MODEL_CALLS_ENABLED` row and the env the server will be given (every
  path live per `standInReport`, the v2 stub delay off, a real key), and prints the steps with each worst case, the
  running total and the ledger's spent and cap. It presses and starts nothing. `--spend` additionally requires
  `DEMO_DB_BRANCH` equal to the branch id the dry run printed, and a production build (`pnpm build`): the script starts
  `next start` ITSELF on `DEMO_PORT` (default 3391) with `DATABASE_URL=$DEMO_DATABASE_URL`, `NODE_ENV=production`,
  `SYNOPSIS_LIVE=1`, `INTAKE_LIVE=1`, `FITS_READ_LIVE=1` and both tuning stub delays emptied, checks its
  `/api/health` reports `modelCalls: "on"`, and stops it by the PID it holds. The fixture account must resolve
  `SUGGESTED_CHANGES_V2_ENABLED` on (a press that reserves any feature other than the step's stops the run). Nothing
  is deleted afterwards: the stored rows are the point. It writes `scripts/out/demo-generate-<timestamp>.json` (each
  step, the ids of the rows it stored, its settled cost; no Clerk id). `PROBE_SHOTS=<dir>` saves a shot per step.
  `--only=<ids>` or `--skip=<ids>` (comma-separated: `help-me-choose`, `overview`, `suggested-changes`, `look-deeper`,
  `which-deck`, `analysis`, `top-off`, `mana-balance`) selects steps, in the dry run too. Nothing checks whether a
  step's output is already stored: a rerun passes `--skip` for every finished step, or each is pressed (and paid for) again. A press's `model_calls` row is matched by id against the rows held just before
  it, never by time (`created_at` has no time zone, and a JS Date parameter lands off by the machine's offset).

    DEMO_DATABASE_URL='<scratch url>' pnpm demo:generate
    DEMO_DATABASE_URL='<scratch url>' DEMO_DB_BRANCH=br-... pnpm demo:generate --spend

- `pnpm capture:about` photographs About's two image sets and writes their manifests. (1) The tool and tour set, into
  `public/about/shots/<theme>/<id>.webp` and `src/lib/about/shots.generated.ts`: the 14 tool crops (3:2, 390 wide at 2x,
  centred on the control) with each tool's halo box as fractions of its crop, and the tour's pictures (`PICTURES`: Home's three, Friends' three and a friend's Wishlist; 3:2, from the
  top of the page's own content, or of the section a picture names), in all six themes, set by the `the99_theme` cookie. (The Reference's per-screen frames
  and `home-feed` were retired with the Reference tab, About deprecation PR 6.) (2) The pages set, `public/about/pages/`
  and `src/lib/about/page-shots.generated.ts`. A deck tool's control is the element its `?tool=` landing haloes,
  photographed once the halo is down; a route tool's is the control its moment anchors. WebP from quality 75, stepped
  down by 5 for an image over 90KB (the cap is never raised; `src/lib/about/shots.test.ts` holds 90KB an image and 18MB
  the set, and fails a tool or tour picture missing in any theme). Run `pnpm fixtures:about` first (the fictional fixture,
  `docs/agents/fictional-fixture.md`: the capture finds its decks by `ABOUT_DECK_IDS`). It needs `next start`
  (`PROBE_BASE`, loopback with a port) of a build on the same scratch branch, with EVERY reader-facing switch in
  `src/lib/flags/registry.ts` on (less the plumbing ones and the payments line, but for `PAYMENTS_ENABLED` itself), and
  `PAYMENTS_ENABLED` on. A page capture missing what it must draw inside its frame is refused (`REQUIRED_ON_FRAME`); the
  tool crops and tour pictures are not checked. It refuses any database but a scratch branch (`assertScratchBranch`)
  before its first write, and writes only `clearAboutSheet`'s seen marks, put back in a `finally`, the pending upload
  `tool-collection-sync`'s preview writes (the account's own collection, read as a file in memory so the Sync choice
  draws; never confirmed), deleted in the same `finally`, and `feed_seen_at` re-armed before the `p-home-feed` and
  `d-home-feed` captures (not restored). `CAPTURE_THEMES` and `CAPTURE_IDS` (comma lists) take a partial run, merged into
  the set (an id the run does not shoot is ignored); any image not captured is listed and exits 1. The script was last
  edited without a capture run (About deprecation PR 6, load-checked only): the next regeneration should diff clean
  against the committed manifests.

- `pnpm measure:sync` prints what a Sync would do for one account (`MEASURE_USER_ID`), against a stored upload
  (`MEASURE_UPLOAD_ID`) or the anchor's own file, under a pick (`MEASURE_PICK`, default `everything`): the
  buckets, the rows a confirm would write, staleness and the token rows it would change. READ-ONLY by
  construction: `default_transaction_read_only` on the session, every read in one `repeatable read read only`
  transaction that it checks is read-only and rolls back. Its URL is `MEASURE_SYNC_URL` through `scripts/lib/env.mjs`,
  never printed or written. Card names only with `--names`. It may read production (d9's SELECT-only rule): it is
  the acceptance check for Hugh's case before the flip (0 taken, 40 kept, 0 conflicts, `noNewer`).

- `pnpm measure:collection-revert` times the ledger's worst deck check and the score recompute a
  collection write costs, on the busiest account of a scratch branch off local-dev, which holds a `pull:staging` snapshot (it writes, so it
  refuses local-dev itself, `assertScratchBranch`). Measured 2026-10-09 on 3,393 rows and 23
  committed versions: reverting a Replace that raised every row lowers 2,926 cards, and its dry run
  takes about 2.1s, of which each of the check's two claim reads is about 140ms; a one-card edit
  takes about 0.5s, and the ranked list it leaves to recompute about 2.2s warm (14.1s on the
  script's first, cold run).

- `pnpm probe:arrivals` proves the collection confirm's own lock and its receipt against a real
  Postgres by calling the real `replaceCollection`. Two things live there that no unit test here
  can reach. THE LOCK: `confirmed_at` is stamped by a conditional update inside the replace
  transaction (`where confirmed_at is null returning id`), and the transaction is abandoned when
  it returns no row — whether that stops a second confirm is a question about what the database
  did, and a read-then-write guard passes every unit test while replacing the collection twice.
  Its third case starts two confirms of ONE upload together and asserts exactly one wins; with
  the stamp made unconditional, two of its checks fail. A separate case races two DIFFERENT
  uploads, because the conditional stamp does nothing there — both rows are unconfirmed and both
  pass it — and what serializes them is a per-user advisory lock taken inside the same
  transaction. What that protects is the collection: two interleaved delete-and-reinserts leave a
  MIXTURE of the two lists or raise 23505, so the check asserts the collection is exactly one of
  the two. With the lock removed it fails on every run.

  THE RECEIPT: the arrivals diff reads the collection either side of a write, and there is no
  collection to read either side of anything in jsdom. It calls `writeArrivalsReceipt` — the
  helper `confirmUpload` uses, extracted so a probe can reach it without a request — and reads
  the stored column back rather than trusting the return value, because persistence is half of
  what the case proves.

  Three of its cases exist because a mutation run measured nothing without them. **A receipt with
  no DECKS emits no rows**, so the frozen-name checks passed over an empty name map until the
  fixture grew a committed deck that owes the arriving card. **Contention needs demand above
  supply among committed decks**, so the claim read could be replaced by an empty map and every
  other check still passed until a second deck asked for two copies against the two that arrived.
  And the lock case above needed two uploads rather than one.

  What it does NOT cover, deliberately: the ORDER of the invalidations and the receipt write
  inside `confirmUpload`. That function needs a request and a signed-in reader, so the probe calls
  the helper beneath it — skipping the receipt write in the action is invisible here. The
  ordering's reason is in the code: the invalidations run first because the replace has already
  committed, and a failed receipt must not leave stale caches behind as well. It writes a fixture under a per-run
  `user_id` and deletes it in a `finally` — point it at `local-dev` or a scratch branch, **never
  production**, and note that this one is stricter than the other probes about that:
  `replaceCollection` DELETES every collection row for the user it is given.

- `pnpm probe:folders` proves deck folders against a real Postgres by calling the real
  queries — a deck files and unfiles, a cross-user move is refused from either side, and
  deleting a folder unfiles its decks without deleting any of them. That last rule is the
  foreign key's `on delete set null`, which no unit test in this repository can reach. It
  writes a fixture under a per-run `user_id` and deletes it in a `finally`; point it at
  `local-dev` or a scratch Neon branch, **never production**.

- `pnpm probe:folder-flash` answers a question about round trips rather than pixels: how many
  times one folder write refetches `/decks`, and whether the route's `loading.tsx` or a document
  load appears between the filters and the decks. It was written for a report of "a loader screen
  shows briefly" and found the cause — the round called `router.refresh()` on top of a Server
  Action that already calls `revalidatePath("/decks")`, so every write fetched an expensive route
  twice. **A Server Action that revalidates the route it was called from already returns the
  updated payload**; the client refresh was pure duplication, and removing it halved the traffic
  with no staleness, which the probe proves by asserting the segment's count, the renamed shelf
  and the deleted one. It files, unfiles, renames and deletes its own folder in a `finally`, and
  counts loads across twelve writes — a create, nine moves, a rename and a delete — rather than
  one, because the fault was intermittent. One caveat
  it taught: the FIRST create after a cold `pnpm dev` does reload the document, and that is Next
  compiling the route, not the app.

  **It walks Hugh's delete at 390 too** (2026-09-28): a folder made, a deck filed into it, that
  shelf selected, then deleted from it. His staging walk found the phone's sheet still listing the
  deleted shelf with its deck and `Unfiled` one short, until a reload. The stamp and the page cache
  were both right. The cause was the delete's callback writing the URL (`onShelf` →
  `replaceState`) as soon as the action's RETURN VALUE arrived, while its revalidated payload was
  still streaming: the router refetched mid-stream and settled on the old tree. **An action's
  promise resolves before its payload lands, so nothing that writes the URL belongs in its
  callback.** The fallback to All decks now comes from the payload (`shelfMissing` and the URL
  effect keyed on `folders`). The probe reads the sheet's rows, the `Unfiled` count against the
  database, and the same rows after a fresh load. It is a race, so the mutation (the URL write put
  back) was run three times and failed all three.

  Its round trips count the `/decks` page alone, never a prefetch. A revalidation re-prefetches
  every tile's `/decks/<id>` link (18 per write on a 20-deck staging copy), and an action posted
  from `?folder=` re-prefetches the bare `/decks` link (`next-router-prefetch: 1`). Counting either
  failed every write on a real account while measuring nothing. Point it at a staging-shaped
  scratch branch or `local-dev`, **never production**.

- `pnpm probe:stats` proves the deck-stats loader against a real Postgres by calling the
  real `loadDeckStats` — a deck the player does not own is refused, both commanders are
  folded into the curve and the spread despite not being `deck_cards` rows, a grouped game
  tally comes back as a record, and each deck's cost is its own. The pure half is unit
  tested; only a database can answer whether the loader assembles the right rows. Same
  fixture discipline as `probe:claims`: a per-run `user_id` deleted in a `finally`, pointed
  at `local-dev` or a scratch branch, **never production**.

- `pnpm probe:deck-printings` proves deck printings (always on) through the real callers: a deck's
  pick moves the art and the printing `getDeckDetail` draws, a commit records the card's and the
  commander's printing, and `loadVersionDiff` draws the printing a version recorded rather than
  today's, for an In row and an Out row; and `listDecksWithStats`' tiles draw each deck's own pick of
  a commander two decks share. Same fixture discipline as `probe:stats`: a per-run
  `user_id` deleted in a `finally`, refused on production and staging by branch id, pointed at
  `local-dev` or a scratch branch.

- `pnpm probe:writer-version` proves the `commander_scores` writer stamp against a real Postgres:
  a writer that announces `app.writer_version` keeps it, one that says nothing has every row it
  touches marked stale, and the announcement does not outlive its transaction. That last one is
  the point — the column exists so a reader can tell a set written before built commanders were
  scored (rows deleted out of it, otherwise indistinguishable from a whole one) from a current
  one, and an older deployment's UPDATE would otherwise leave its truncated set marked current.
  A trigger is unreachable from any unit test, so this script is the only proof it behaves. Same
  rules as `probe:claims`: per-run `user_id`, deleted in a `finally`, **never production**.

- `pnpm probe:score-lock` proves the advisory lock that coordinates score writes with a
  commander-index rebuild. `commander_scores` is scored against that index, so a rebuild
  invalidates every synergy figure in it: the build deletes the table, and `persistScores`
  re-reads `max(commander_support.computed_at)` inside its own transaction and abandons a write
  whose fingerprint has moved. **The comparison alone is not enough** — it proves the index had
  not moved when it ran, not at COMMIT, so the clear can land between that check and the inserts
  and leave the pre-rebuild rows it meant to delete behind, marked `writer_version`-current and
  indistinguishable from a fresh set.

  A lock is invisible in every value these functions return, so a unit test can only read back
  the statements a stubbed transaction executed. That says the right text was issued; it cannot
  say the lock was taken on the same connection as the delete, held across it, or that it blocks
  anything. Two connections can. Its second case is the COUNTERFACTUAL — the same interleaving
  with no lock, where the pre-rebuild row survives — and without it the first case proves only
  that a delete deletes.

  **Which side is real differs by case, deliberately.** Case 1 needs a writer that holds its
  transaction open across the clear and `persistScores` commits on its own, so there the CLEAR is
  the real function and the writer is the SQL it issues; case 3 is the mirror. Removing the
  exclusive lock fails both of case 1's checks, removing the shared one fails case 3's.

  Three defects in the probe itself, each found by running it, and each a trap for the next one
  of these: a cross-connection read **cannot see an uncommitted row**, so expecting the writer's
  own insert reads 0 on a working build and a COMMITTED sentinel is what proves a clear is
  blocked; a client released while its transaction is aborted **stays broken**, and the next
  caller to draw it from the pool was the cleanup, which then left the fixture behind; and
  `process.exit` in a `finally` **swallows the exception**, so the run printed "all checks
  passed" over a case that never ran a check.

  Same fixture discipline as `probe:claims`, and stricter about the target than most: the clear
  under test deletes `commander_scores` **wholesale, for every user** in the database it is
  given. `local-dev` or a scratch branch, **never production**.

- `pnpm probe:commander-row` measures the two figures on the shared commander row that cannot
  be derived, at 1300x900 and 390x844 on `/commanders` and `/discover`.

  **`labelAtPx`** tells the art wash where its ramp tops out. The two retired rows carried 56
  and 63, arrived at by adding up padding, glyph and gap heights — which is how the top of a
  rank ended up on a rising gradient once already. The probe asserts the PROPERTY instead: the
  scrim reaches full opacity above the tallest marked ink. Read off the painted gradient, never
  the constant — a first version printed both figures and asserted neither, and a second
  imported the constant, which only ever agrees with itself. Measured: full opacity at 152px,
  ink starts at 168px desktop and 176px phone.

  **The sentence clamp.** The longest stored sentence is 190 characters against a budget derived
  from a 190-character estimate, which is zero margin on a proxy — characters do not wrap, glyphs
  do. `innerText` reads back WHOLE on a clamped element, so every text assertion in the unit
  suite passes over a sentence the reader sees cut; only `scrollHeight` against `clientHeight`
  tells them apart. It draws 2 lines at 1300 and 4 at 390, with no overflow at either.

  **It searches the long sentence onto the screen, and fails if it did not.** The list is
  windowed, so the first screen is whatever ranked highest: the first version passed on a
  145-character worst case and proved nothing about the clamp it exists for. The assertion is
  ONCE PER WIDTH rather than per route, because the lanes are disjoint by construction —
  `/commanders` lists what the reader owns and `/discover` what they do not — so no commander
  appears on both, and the per-route form failed on the lane that cannot hold it. The search box
  is cleared again when a lane does not hold the commander, or the run is left with no rows.

  Three defects in the probe itself, each found by running it: `process.exit` in a `finally`
  **swallowed a throw** and reported "all checks passed" after one check — the THIRD time that
  trap has been written here, after `probe:score-lock` and `probe:payload`; matching the scrim on
  `"180deg"` found nothing across 50 nodes, because 180deg is CSS's default direction and
  computed style drops it; and a `*` sweep of the band's descendants found no gradient at all,
  because the wash mounts its own wrapper. It makes no writes. Point it at `local-dev`.
  Its last pair came from the CONTACT SHEET rather than from any assertion: the foot line
  wrapped as `1,179 decks tracked ·`, separator dangling at the line end with the price below.
  That is the same dangling separator review reported in round 1 of #708 — reachable by
  WRAPPING rather than by a null field, which is why the null-field reading of it was wrong and
  the fix was still owed. The separator now travels with the figure it precedes in one flex
  item, and the probe reads it by GEOMETRY: no separator may be the last box on its line.
  **Only `/discover` at 390 reaches that check**, because it is the only route and width where
  the line is long enough to wrap; the other three cells pass on a broken build.

- `pnpm probe:draft` proves the draft readers against a real Postgres by calling the real
  `loadDraftState` and `loadDraftRows` — a brew has no version rather than an empty change
  list, a draft identical to its version is clean, a basics-only edit is a NAMED row carrying
  the pair it moved between and costing nothing, `names` covers the changed cards only, an
  unowned add with a live price is quoted and one that has never been stocked is counted out
  of the coverage, and a row's `quantity` is the delta rather than the copy count.
  A basic is a row in both change lists and an absence in every money figure, and the probe
  asserts both halves: it buckets `free` before the availability map is consulted, is asked
  about by neither the claim read nor the price read, reads back `owned` so no buy tag is
  drawn, and leaves `unfreeCount`, `total` and `pullableCount` where they were.
  Those figures come out of a snapshot transaction, a diff, a claim read, a price join and a
  collection lookup, which no unit test here can assemble. Only the diff is transaction-bound:
  the claim, price and collection reads run after that transaction closes, deliberately, because
  a claim is point-in-time whatever boundary is drawn around it — another deck can commit between
  the read and the reader's click — and what makes a pull safe is the server action re-reading
  every claim in its own transaction and refusing with a named reason. The draft's figures may
  therefore mix times, which is the contract, not a gap in it. Its last step is a two-connection
  race rather than a figure: a card removal that starts while a discard holds the `deck_cards` row
  lock resumes to find its row deleted and writes nothing, where the single unconditional statement
  it replaced matched nothing and then deleted the freshly restored row. Same fixture discipline as
  `probe:claims`: a per-run `user_id` deleted in a `finally`, pointed at `local-dev` or a
  scratch branch, **never production**.

- `pnpm probe:touched` proves the deck touch stamp against a real Postgres — the column
  Home's resume block orders on. Two things live there that no unit test here can reach.
  The FIGURE: `lastCommittedSql` is a correlated subquery, and one written the obvious way
  returns null for every row with no error, so the `committed` verb would simply never print;
  `src/lib/decks/last-committed.test.ts` renders the SQL and this proves the answer against a
  fixture whose true value is known. The RULE: a commit must NOT move `last_edited_at` or that
  verb becomes unreachable, while a discard back to a version MUST move it — both are facts
  about what a transaction wrote. It also pins the migration's backfill, since a deck whose
  `last_edited_at` was stated must read back that instant rather than the default `now()`.
  The fixture's game is logged with the database's clock rather than a stated date, because
  commits are stamped by that same clock and the order is the one thing that needs them
  comparable. Same discipline as `probe:claims`: a per-run `user_id` deleted in a `finally`,
  pointed at `local-dev` or a scratch branch, **never production**.

- `pnpm probe:versions` walks the version rail and the game-log stamp in a real browser at
  390x844 and 1300x900, because five of their rulings are only answerable there: that the rail is
  reached by pressing the deck's `Versions` tab and draws below the deck's own head rather than in
  place of it — geometry, so a rail nested anywhere inside the shell cannot buy a green; that the
  retired `/decks/[id]/versions` is GONE and answers not-found rather than still forwarding; that
  the deck page refuses a deck the reader
  does not own — the not-found page, and no rail; the response itself is a 200 because the page
  streams behind `decks/[id]/loading.tsx`, so the status is flushed before the guard throws — that
  a row's diff is fetched when the row opens rather than shipped with the page, that nothing on
  either surface carries a
  transition or animation (READINESS 19 forbids motion outright, and a count of 0 is the only way
  to show it), and the stamp slot's width and ink. It signs in through Clerk's dev instance —
  see the local-auth note in memory — writes its own deck, three versions and two games under the
  account it signed in as, and deletes the deck in a `finally`; versions, version cards and games
  cascade. Point it at `local-dev`, **never production**. What it measured on the phone: the two
  stamps do not share a vertical, because the meta cell to their left sizes to its date text below
  `md:` — the game log's existing behaviour, not this surface's.

  It also writes three precon-linked decks from the first local precon whose every card is in the
  catalog , and reads each rail at both widths: a start
  committed as v0 draws ONE row, `v0`, with the precon's note, its card count the precon's 99 and,
  opened, the Open and Unlink line, and no virtual v0 or divider; a start from before v0 (a v1
  committed with its deck, holding exactly the box's list) draws its `v1` the same way; and a brew
  linked later (its v1 committed two minutes on, one card short) keeps its virtual v0 below the
  divider, counting the 99 without its commander.

- `pnpm probe:games-empty` walks the Games tab's empty state in a real browser at 1440x900
  and 390x844, because its three rulings are facts about laid-out geometry rather than
  markup: that the desktop group is centred, that the card-fan mark sits level with the top
  of the content column in BOTH the collapsed and expanded states, and that the scope note
  is absent. The expanded state is the one that matters — collapsed, the old
  `align-items: center` was 36px out; with the form open it was 442px out.

  Two of its checks exist because of what the other one cannot see. **Equal gaps either side
  do not prove centring**: with the content column unconstrained the group spans the section
  edge to edge, so both gaps read as the section's own padding and look perfectly symmetric
  while centring nothing. That check passes on the broken build, which is why the probe also
  asserts the column's 720px cap and that the free space either side clears 100px. Run with
  the fix reverted, 10 of its 18 checks fail and the symmetry one is among the 8 that do not.

  It writes one deck with no games under the account it signs in as and deletes it in a
  `finally`; point it at `local-dev` or a scratch Neon branch, **never production**.

- `pnpm probe:review` walks `/decks/[id]/changes` at 390x844 and 1300x900: the route's guard on
  a clean deck, `?commit=1` arriving as a URL, the phone's segmented column pair, the `Pull it`
  control against a real claim, the what-changed strip drawing all six cells at both widths,
  its type-move rows not clipping their own names, the discard confirm at both doors, the
  type of the availability marker on a diff row, and a held row keeping both of its lines and
  both of its names.

  That last one needs a fixture no other check does. An `in` row buys by default, so an add
  that is unowned or hard-claimed draws a buy tag; an `out` row excludes its own claim, so a
  cut with no spare copy is deliberately silent. The one row that reaches the marker is an add
  whose lone copy is held by a **brew** — a deck with no committed version claims softly, so
  the add keeps its free bucket and the label reads `1 in a brew`. The probe builds that brew
  itself, and refuses to run at all when the collection holds no card free to put in it.

  The marker checks name the row they expect — a `1 in a brew` label on the brew's own card —
  rather than counting markers, and assert the size by value at each width: 11px under 768px,
  11.5px above it. Each clause closes a way a run could report a pass while measuring nothing.
  With the marker's type reverted the label reads 16px sans against a 12.5px card name; with
  only the `md:` step dropped it reads 11px on desktop, which is still under the name and
  passes every other check; with the brew's card left out of the staged draft it reads
  `markers: 0`. All three fail the run.

  The clipping check needs a layout twice over. `text-overflow: ellipsis` leaves `innerText`
  whole, so a truncated `Enchantment` reads back intact and every assertion on the row's text
  passes while the reader sees `Enchantme...`; what tells them apart is `scrollWidth` against
  `clientWidth` on the name itself. An empty move list FAILS rather than passing quietly — the
  fixture is built to move a type group, so no row means the check lost its subject. So does a
  phone run whose widest moved name holds less text than the retired 74px slot: the draft cuts
  whatever cards the fixture picked, and a run that happened to move only `Lands` would pass
  against the old slot as readily as against the flexible one.

  The held row is read at the run's own width and then again at 820px, the narrowest desktop,
  because the shortfall relocates rather than resolving. A single line demands about 561px; a
  paired type column offers 574px at 1300px and 165px at 820px, so a wide viewport reports a
  healthy name on the build that erased it. Three clauses, each closing a failure the others
  cannot see: the two names sharing a vertical means the row collapsed back to one line, a card
  name under 40px means the name went to zero, and a deck name under 40px means the fix pushed
  the collapse onto the other name instead of curing it. That last one is the whole reason for
  the second width — reverting the deck name's floor reads `deck 0px` at 820px and `deck 91px`
  at 1300px.

  Its fixture card is deliberately **costless**. `markerDrawn` is `auto || !manaCost`, so only a
  costless card draws the 46px marker box that the card name and the 54px cost track then have to
  share a line with; on a costed card that line fits and every clause passes over the regression.
  With the card costless and the first line's `flex-wrap` reverted it reads `name 13px` at 820px.
  That one class is also the only one of three candidate fixes that measured anything — a `min-w`
  floor on the name and suppressing the invisible half of the marker box both passed the mutation
  and were dropped, because `flex-wrap` sizes items at their hypothetical width rather than their
  shrunk one and so wraps the line before any item reaches zero.

  Its basics block is the one that found a defect the component tests could not. The fixture
  sleeves two basic lands into the version at five copies each and moves both — one cut whole,
  one cut by a single copy — and reads each row for its `from → to` pair, its buy tag, its
  availability marker and its `Put back` control. What it caught: all three diff surfaces
  decided whether to print the pair with their own copy of `from > 0 && to > 0`, which was
  right for exactly as long as no row could lose more than one copy, so a whole cut of five
  Swamps printed a bare `Swamp`. The rule is now one shared `printsPair` — `from > 1 || to > 1`
  — and `1 → 0` still prints bare, because the column heading has already said it. `Put back`
  is read as a QUANTITY test rather than a rule about basics: the `5 → 4` row keeps the control
  and the `5 → 0` row must not offer it, because a put-back adds one copy while the model
  beside it credits the whole row. A direct visit with no `?commit=1` is expected to be
  ADMITTED — the refusal is what left the edit undescribed in the first place.

  The fixture's THIRD basic, an add of five, is what makes the buy-tag and marker readings
  mean anything: a tag is an `in`-row treatment and an `out` row excludes its own claim, so
  a fixture of cuts alone reports both absent while measuring nothing. That add is also the
  one place this script touches the COLLECTION. `AvailabilitySlot` draws the tag on `!owned`,
  `owned` comes off a collection read, and the fixture account owns every basic in the
  catalog — so an added basic reads as owned whether or not the model forces it, and the
  reading passes over a build with the rule taken out. The block lifts that one basic's
  `collection_items` rows with `delete ... returning *`, puts them back inline and again in
  the run's `finally`, and prints how many it moved. Two rules the fixture follows because
  the alternative is permanent data loss: the cleanup handle is populated BEFORE each write
  it covers rather than returned at the end, so a throw part-way through cannot strand a
  player's collection; and every version row the fixture overwrites is captured first and put
  back, because the template is a real 99-card deck that may already sleeve any of these
  basics. The add is also chosen from basics the version does NOT hold — one it does would
  be a recount rather than an add, or no change at all. Four mutations were run against it and
  all four fail: reverting `printsPair`, dropping the `Put back` quantity gate, restoring the
  basics filter in `readDraft`, and taking the `owned` override off a basic row.

  It writes three decks under the account it signs in as and deletes them in a `finally`;
  point it at `local-dev` or a scratch Neon branch, **never production**.

- `pnpm probe:verdict-block` walks the Analysis tab's verdict at 1300x900 and 390x844 and
  proves how the bracket mark is DRAWN, which is the one thing every unit test here is blind to:
  each wrong way to draw it renders plausible markup and errors nowhere.

  `<img src="/brackets/…svg">` renders every mark **black** — the ten files ink every path with
  `currentColor`, and an external SVG resolves that against its OWN root, so the page's
  `--bracket-N` never reaches it. A CSS mask fixes the ink and leaves the numeral wrong: the
  files carry it as `<text font-family="Cinzel,serif">`, and an external SVG cannot load the
  page's webfont, so inside a mask it is the platform serif. Invisible at the 22px chip, which
  `ASSETS.md` calls decorative there, and plainly wrong at 26 / 36 / 44 where it is the thing
  being read. So the component masks the art, subtracts the file's own numeral with a second
  mask layer, and draws the numeral as real HTML text — and this probe reads the **resolved**
  font-family, the **painted** ink, and the bytes the mask URL actually serves.

  It also re-measures the contrast GROUND rather than inheriting one. `contract.test.ts` held a
  provisional list while nothing drew a mark; this block is the first mount and it draws on its
  own `--surface`, so the domain is one token. That retires the deferred rank-1 question: the
  handoff's claim is true as written — its twelve grounds are `--surface-inset` and
  `--surface-sunken` across six themes, and rank 1 clears 4.5:1 on all twelve — while `--surface`
  is a THIRTEENTH ground this component introduces, where rank 1 reads **4.4768**. The probe
  asserts 4.4 rather than 4.5, because asserting the stated bar would fail a build that is
  exactly as drawn; what it catches is a mark landing on a darker ground, where kaldheim
  `--elevated` reads 3.6857.

  **It clears the About gate before asking for any route**, by seeding `user_prefs` and calling
  `clearAboutSheet`. From #658 until About visual PR 6b `proxy.ts` redirected a reader below `ABOUT_VERSION` to
  `/about?next=…` (or drew the one-time sheet over the page), and the About page's own specimen deck links then read as the account's decks — the first run of this file reported
  "no Analysis tab" about `/decks/about-resume-edited`, a routing problem wearing a flag
  problem's clothes. **And it reaches the surface by a PRESS**: `BuilderTabs` is client state and
  produces no address, which is how the card mark shipped broken into a view a URL sweep
  photographed.

  **It also walks the tab around the box** (Analysis tab handoff §2). Before a reading the tab
  is one empty state: a 150px ring of five 44px marks, 1 at twelve o'clock and running
  clockwise on a 50px radius, then the heading in the display face, then Analyze with the
  provenance opener under it. It is read while the note's read is HELD: the probe keeps the first
  `fetchSynopsis` reply from the page (`page.route`, the action named from the dev manifest by
  `lib/action-names.mjs`) and releases it after the walk, so a fast read cannot stand in for the frame.
  While held, the note's frame (`press-note-slot`, #1844) must be drawn, visible, with height and
  empty, with no note yet, and with a frame in the row the opener takes its own line under the pair at
  1300 as at 390 (frame 7a, #916). With the frame removed from the page the frame check fails at both
  widths, and with the opener's row break undone the opener check fails at 1300. Its Analyze press
  writes the overview when the note says so (#916), and that row is deleted with its ledger unit after
  each width and in a `finally` (`lib/overview-drop.mjs`). With
  a reading the overview slot is drawn too (#912), and its grid places the three: at 1300 the
  overview tops the left column (2fr) with the climb 26px under it, and the box spans both rows on
  the right (1fr) from the overview's top; at 390 they stack overview, box, climb. With the gap
  expected at 0, the box expected before the overview, or the note's frame unseen, each of those
  checks fails. The gutters are 16px and 30px.
  The Recommended mix is NOT in the tab: since #1310 the strip has one mount, at Your deck on the
  spine above the tab row, Analysis on or off, so the probe asserts the panel holds no strip and
  the spine holds one above the tabs (with either read pointed at the wrong place, both fail at
  both widths). To reach the empty state it DELETES the walked
  deck's `deck_profiles` row before each width, and puts the row back as captured in a
  `finally`. With the gutters and the grid reverted it reads `0px` and `ratio 1.00`.

  **The captured row is held ON DISK**, by `scripts/lib/profile-hold.mjs`, which
  `probe:analysis-tab` and `probe:bracket-chip` share. A restore held in memory is lost when the
  run dies or its one statement fails, and the reader's saved analysis goes with it. So the row is
  written to a file before the first delete, the restore is retried, and a restore that still
  fails keeps the file. The next run of any of the three puts the ORIGINAL back before it
  captures anything.

  **It walks 2i, the stale reading** (the lifecycle rulings, 2026-09-23). It marks the pressed
  row `dirty` (exactly what an edit's `touchDeck` does) instead of editing a card, and reloads.
  The reading must come back WHOLE under the banner. At 1300 the banner is one row, above the
  grid, with a 36px button at its end. At 390 it is a column with a full-width 44px button. The
  date line reads `before your changes`, and the header's chip holds. With the banner's stale
  condition removed, both widths read `no banner`.

  **The probe account's fixture decks are WHOLE since C1**, padded to 99 (98 for a pair) with a
  single Wastes row. Analysis runs only on a whole deck (ruling 1), so every probe that presses
  Analyze on a 4-card fixture is refused, and a pre-0054 row on an illegal deck reads as
  nothing. Wastes rather than Plains: a basic's type gives it a colour identity, and Plains in a
  non-white deck is an off-identity card that the legality notice (sub-project 9) will flag.
  Wastes is colourless and moves no bracket or colour fact. A script that rebuilds these
  fixtures has to build them whole.

  **The box's mark is found INSIDE the box.** It used to be the first mark on the page, which
  since #877 is the deck header's chip on the hidden desktop copy. That read `chip at 0x0` and
  failed a correct build.

  Five mutations were run against it and all
  five fail; the counts are in its header. Besides the `deck_profiles` row above, it writes only
  that one `user_prefs` row. Point it at `local-dev`, **never production**.

- `pnpm probe:analysis-tab` walks the Analysis tab at 1300x900 and 390x844. The tab is always on, so a
  page that does not draw it fails, never read as another layout: the tab second in the
  row, the row inside the viewport, the action calls the tab and its Analyze press make, the
  overview slot, and the Recommended mix strip. **Each action call is NAMED** from the dev server's
  own manifest (`.next/dev/server/server-reference-manifest.json`, id to export), so PROBE_BASE must
  be a `next dev` started in this worktree. The counts were set with the Tuning switches off, which no server
  reaches any more, so Suggested changes' own reads show as extra named calls. What ships: opening the tab
  calls `fetchStoredDeckProfile` (#874) and `fetchSynopsis` (#912); the Analyze press calls
  `fetchDeckProfile` once and `fetchSynopsis` again, because the overview's read is keyed on the
  reading's `analyzedAt` and freshness (#912; its `wouldSpend` reads false before the reading and true
  after); leaving the tab and returning calls `fetchSynopsis` alone (a new visit reads afresh), never
  the profile. **What the press writes is decided before it is made**: a press writes the overview
  exactly when its credit note said so (#916), so the probe waits for the note and classifies it by its
  words (`noteVariant`). A credit or free note adds `writeSynopsis` once, through the overview's stand-in,
  and one more `fetchSynopsis` when the write settles; any other note writes nothing. Over a reading the
  overview slot is drawn in the panel (#912) and offers View full overview when this press wrote one or
  one was SHOWN before (`readShownSynopsis`'s predicate: done, with at least one section accepted), and
  nothing to view otherwise. On the local-dev fixture the note is the credit
  note, so the writing branch is the one exercised; each overview the press writes is deleted again with
  its ledger unit, in ONE statement (`lib/overview-drop.mjs`, so a failure rolls both back and stays
  retryable), after each width and in a `finally`. **Drawn means a visible box**, in this probe and in
  `probe:verdict-block`: width and height over zero, not `visibility: hidden`, and no `display: none` up
  the tree (`checkVisibility`), never DOM presence; a hidden slot, or a hidden button in it, offers
  nothing, and a wait for one fails rather than being swallowed. **Every window closes on STATE, never
  on a sleep**: `probe:analysis-tab` counts the opening once the empty state is up and the note's read
  has answered, and each window once its calls have stopped for 1.5s (bounded at 20s); the return waits,
  bounded, for the overview to show again. `probe:verdict-block` walks the empty state only once the
  note's read has been INTERCEPTED (it can queue behind the stored peek), always reopens the gate, and
  then waits for the note's frame to give way, which covers a list that already has its overview (no
  note at all). With the stored peek slowed by 3s both probes still pass; with the gate kept shut the
  settle check fails, and with the View full overview filter misspelt the overview's wait fails. With the overview given `display: none`
  or `visibility: hidden`, the slot checks fail in both probes at both widths. With the press expected to write nothing, or
  each window widened or narrowed by one call, or the slot read in the wrong place, those checks fail. Since #1310 the strip has ONE mount, at Your deck on the spine above the
  tab row, Analysis on or off: the probe asserts exactly one strip, above the tabs, before and after
  the tab is opened, and none inside `#panel-analysis` (pointed at the whole page instead, the panel
  check reads 1; expecting the strip below the tabs, the spine check fails). It clears the walked
  deck's reading before each width and restores it in a `finally` (`profile-hold.mjs`). Point it at
  `local-dev`, **never production**.

- `pnpm probe:loading-states` presses the first Analyze on a never-analyzed whole deck at 390x844 (motion
  on and reduced) and 1300x900 (loading-states handoff A4 and F1-F4). A per-frame sampler installed before
  the press records the page's scroll, the tab row's top, whether `analysis-skeleton` or `analysis-empty` is
  drawn and whether the tab panel holds focus. It asserts the skeleton is drawn at once and never beside the
  empty state, that a phone press with the tab row scrolled off brings the row back to 8px clear of the top and
  only upward, that focus lands on the panel, that reduced motion lands in one jump, and that a press with the row
  already on screen moves nothing. `assertModelStandIn` refuses a live model; the reading the press writes is deleted
  after each walk. `local-dev` or a scratch branch, **never staging or production**.

- `pnpm probe:analysis-load-order` reads the Analysis tab's FIRST PAINT at 1300x900 and 390x844,
  on a deck with versions, a stored analysis and a written overview (Hugh's staging walk,
  2026-09-25). A sampler installed before the tab is pressed reads every part in one
  requestAnimationFrame pass, with the frame's own timestamp and a frame counter, and stamps each
  part's first visible frame and its top, so two parts share a frame only when they were drawn in
  the same painted frame: the verdict, the overview, Suggested changes, and before any reading
  the empty state with the credit note beside Analyze. They must all paint in ONE frame when the
  loader lets go, and nothing may paint at or above a part already on screen. The one exception is
  a deck never analyzed: since #1465 its empty state draws at once and the credit note follows when
  its own read (`fetchSynopsis`) lands, about 0.7 to 2s (1.1 to 1.9s measured on 2026-10-15). Two
  loads prove it. An unheld load asserts the BOUND (the note within 2.5s of the empty state) and
  names the synopsis read: the server action whose reply carries `wouldSpend`, by its `next-action`
  id. A second load HOLDS that read's reply (`page.route`) and asserts the ORDER: the empty state
  paints while it is held, the note does not, and the note arrives once it is released. A frame
  comparison cannot prove the order, since a fast reply lands in the empty state's own frame on a
  correct build. With the empty state hidden in the probe's own page until the note exists, the
  order check fails at both widths; with a 0.5s bound, the bound check does. On the held load it also
  samples the Tuning hub's top every frame from its first through the note's landing (Hugh,
  2026-10-15). The empty state holds two of the note's own lines while its read is out, so a note of up
  to two lines (the credit, free and check notes) must move the hub by no more than 1px. A longer note
  (used up, owner share) still grows past the frame, so it may move the hub by its lines past
  two and no more, and the line names the variant. The variant is read from the note's words
  (`scripts/lib/note-variant.mjs`, pinned against the shipped copy by its test), and a note it does not
  recognise fails. The held read makes the landing ~3s late, so a move cannot hide in one frame. The Tuning hub is
  always on, so the check always runs. Measured 2026-10-15: 0px at both widths; with the reservation
  removed it fails with 56px at 1300 and 35.4px at 390. It also reads the
  tab row: one line with Analysis selected, and where five tabs are wider than a phone the ROW
  scrolls rather than the page.

  The rule it proves is `holdsOpening` in `use-opening-gate.ts`: the opening waits on the stored
  reading, the overview's first read (which prices the credit notes) and, over a reading,
  Suggested changes' first read. Each had arrived on its own clock, so an overview landed above a
  bracket already drawn and a credit line popped in after the rest. Suggested changes mounts
  HIDDEN behind the loader so its read can run, and `useOpenOnce` latches per visit so a press or
  refetch never brings the loader back. Two browser mutations fail it: the gate on the peek alone
  reproduces the overview landing above the verdict at both widths, and dropping the overview wait
  delays the credit note ~700ms. Its fixture WRITES the overview through "Write one": an Analyze press writes one only when its note said it would, and the slot draws the "write one" row otherwise, which the first version of the check read as written. Measure it on a staging-shaped deck set: `pull:staging` into a
  scratch branch, and name the account with `PROBE_EMAIL` and the deck with `PROBE_DECK`. It
  writes only what the walked deck lacked (a reading, an overview: stub, free) and deletes both again in a `finally`, reading what the deck had BEFORE any press, since an Analyze press may write the overview too; the About row is left set.
  Point `PROBE_TARGET_URL` at a scratch branch or `local-dev`, **never production**.

- `pnpm probe:overview-hold` walks a FIRST Analyze that also writes the overview, at 1300x900
  and 390x844 (Hugh's ruling, 2026-09-26; the overview-loading addendum). Such a press holds the
  empty state's ring through the write, its heading stepping from `Working out your bracket…` to
  `Writing the overview…`, and lets go ONCE: the verdict, the written overview and Suggested
  changes paint in one frame, nothing moves afterwards, and the verdict and the overview are
  announced together. Past `OVERVIEW_HOLD_MS` (25s) it lets go onto the verdict with the slot's
  status line, and the overview lands later in its slot.

  **The server decides which path is walked**, by how long its stub takes: run `pnpm dev` with
  `SYNOPSIS_STUB_DELAY_MS=3000` and `PROBE_HOLD=held`, then with `SYNOPSIS_STUB_DELAY_MS=30000`
  and `PROBE_HOLD=fallback`. The delay only slows the stub, which spends nothing. The limit was
  tuned from five live writes on Hugh's pulled decks (`probe:synopsis --live`): every write made
  one model call and took 17.0 to 18.3s, so 15s would have made every first press fall back.

  Its first run found that Suggested changes painted ~740ms after the rest, because it mounted
  only at release; the reading now mounts HIDDEN behind the loader while the overview is written.
  With the panel's hold removed it fails four checks. It writes a reading and an overview onto a
  deck that had neither and deletes both, with the overview's ledger unit, in a `finally`. Point
  it at `local-dev` or a scratch branch, **never production**.

  **The Tuning hub is always on.** Mana Balance is what lets the hub draw on a deck with no reading yet
  (`drawn` in `builder-shell.tsx`), so the hub stands on the unread deck this probe opens. The hub
  stands from the tab's first frame (#1809), so the check is: the hub is drawn from the tab's
  first frame, is one node never missing (a whole panel gone counts as a missing hub), keeps its top within 1px from the press to the frame the
  verdict lands, and after that moves only on a landing frame: the verdict's (the reading draws
  above it, as #1809's own probe asserts) and, on the fallback, the overview's, which grows in
  place. The hub and every part are sampled together in requestAnimationFrame with a shared frame
  counter, and the landings are compared by FRAME, not by time; only the announcements are also read
  on mutations. Measured 2026-10-15: `held` green with the hub on and off, `fallback` green with it
  on. With the landing frame counted in the hold, a hub that waits for the reading, a landing one
  frame off, or the panel taken out of the page for 200ms, the hub checks fail at both widths. **And
  BEFORE the press, from the hub's first frame** (Hugh, 2026-10-15): the credit note lands under the
  empty state 0.7 to 2s after it (#1465), and until the empty state reserved the note's frame the hub
  dropped once on the note's own frame, 56px at 1300 (1027.5 to 1083.5) and 35.4px at 390 (1440 to
  1475.4). That move was printed; it now fails for a note of up to two lines (credit, free, check: two
  lines are reserved). A longer note (used up, owner share) may move it by its lines past two,
  named in the line, and an unrecognised note fails (`scripts/lib/note-variant.mjs`). The probe already
  stops on a note that does not write the overview, so in practice it walks the credit and free notes. Measured 2026-10-15 on local-dev, `held`, hub on: 0px
  at both widths; with the reservation removed, that check fails at both widths with the same 56 and
  35.4px. **It walks five widths by default** (`PROBE_WIDTHS`, default `1300,1024,900,800,390`; PR
  #1844 round 1): the reserved frame also takes the note's width, 340px from md up, because an empty
  frame with no width fit beside Analyze where the note itself did not. At 800 the row is 440px, under
  the button, the 20px gap and 340px, so the note wraps to a row of its own, and before the width was
  reserved the hub dropped 46.1px there (1196.9 to 1243) while 1024 and 900 held. Measured 2026-10-15:
  0px at all five; with the width reservation removed, 800 fails with that 46.1px and 1024 and 900 pass.

- `pnpm probe:verdict-findings` walks the Analysis tab's findings and their receipt at
  1300x900 and 390x844 — thirty-four checks, and every one is a fact about layout or about two
  dialogs at once, which jsdom has neither of.

  **The five findings are one list restyled at `md:`**, tiles in a row on desktop and rows in a
  column on the phone, so a class that did not compile leaves identical markup and the wrong
  layout; the probe groups them by MEASURED top and left edge. **A card opened from a receipt
  STACKS** (verdict addendum, ruling 1): the receipt stays, steps down to `--surface-sunken`,
  and on the phone the card sheet starts at 96px so the receipt's header row is whole above it.
  That last clause is asserted as the header's rect against the sheet's top, and it is the one
  that found a defect: the header measured 46px against a 43px strip and was cut along its
  bottom edge by the sheet that exists to show it. **Two Escapes land in the order the sheets
  opened** — `useDialogA11y` ignores a key pressed inside another dialog, and only a real focus
  model says it did.

  **It also walks the tab's other sheets** (Analysis tab handoff §3). The receipt is 760px with
  four tiles across. On desktop a stacked card's close becomes a `← {sheet}` way back, and the
  card's name row keeps clear of it by a MEASURED reserve: with the reserve pinned back to 46px,
  the name row's ink reads 981px against a pill starting at 900. How we make these decisions opens
  as a 560px sheet. What would have to go opens from the climb's lower rung as a 700px sheet: the
  target's mark in the header, no chips, and a candidate whose way back names the sheet itself
  (`What would have to go`, one wording at both widths since 2026-10-05 — the bracket name alone
  read as a place in the climb, not a way back here).
  On the phone that header is 43px, and its 14px sentence must be WHOLE. An ellipsized title
  reads `scrollWidth` only 1px over `clientWidth`, so the width test carries no tolerance. With
  a pixel of tolerance it passed a truncated build.

  It finds its own fixture by pressing the account's decks until one draws a finding with cards
  behind it, and FAILS when none of the first twelve does, because a run over a deck with nothing
  in it reports every receipt check as passing about nothing. Two mutations fail it: the stacked
  offset removed (`top 0`) and the desktop grid removed (`5 distinct tops`). It writes only the
  `user_prefs` About row `probe:verdict-block` writes. Point it at `local-dev`, **never
  production**.

- `pnpm probe:verdict-lean` walks the lean and the reasoning modal at 1300x900 and 390x844,
  against every deck the account owns that draws a lean — both readings where it has both. The
  reasoning is the receipt's chrome with a third body, so what it proves is layout and stacking:
  two 100×140 plates side by side at 700px and stacked at 390, the plates painted with the deck's
  own art, the heading unclipped, and the qualifier drawn ONCE — in the header on desktop and
  opening the body on the phone, because the phone's 43px header cannot hold both. The contact
  sheet found that one before the probe existed, both halves truncated. A tutor opened from the
  reasoning stacks on it with the reasoning's header whole above the card sheet, and Escape lands
  back on the reasoning.

  It reads the header through `innerText`, never `textContent` or rects: the aside's wrapper is
  always mounted, and its first run read the phone's hidden qualifier as drawn and failed a build
  the screenshot showed correct. Reverting the qualifier's move fails two checks per walked deck
  at 390 — the heading clipped and the qualifier drawn twice — and the local-dev fixture walks
  two decks, so the run reads four. Its 43px check reads whether the header's mark, heading and
  qualifier END INSIDE it, not the header's height: a class pins the height, so a height check
  passes on any build. The 44px close control is excluded, since it overhangs by a pixel by design. It FAILS when
  no deck among the first twelve draws a lean; `deck-lean.json` names the two local-dev decks
  built for it. Writes only the `user_prefs` About row. Point it at `local-dev`, **never
  production**.

- `pnpm probe:commander-availability` walks the two panels on `/commanders/[slug]` that
  draw a card's claim — Role Coverage and the synergy panel — at 1300x900 and 390x844,
  because their rulings are resolved styles rather than markup: the chip's 28px against a
  name that must not wrap, each marker's resolved size and family, the dot key's 6px pip
  on the key's first line, and the synergy slot's fixed 88px.

  Its fixture is the point. The slot's marker only draws for a card that is owned with no
  free copy, and on the dev account every claim is SOFT — brews claim softly by design —
  so no row ever reached a marker, the check counted zero, printed a note and passed. It
  had measured nothing for its whole life. The probe now reads an owned synergy card's
  name OFF THE PAGE, sleeves every copy into a committed deck, and deletes that deck in a
  `finally`. By name rather than by re-deriving the commander from its slug: slug
  resolution spans three rankings, and a second copy of it in SQL drifts from the real one
  a round at a time, which is what `probe:build-from` took three rounds to stop doing. The
  deck is led by any owned legend, deliberately neither the card under test nor the page's
  own commander — the deck exists only to hold a claim, and either of those would change
  what is being measured.

  Zero markers is a FAILURE once the fixture has built the claim, and a `note` only when
  the account owns no claimable support for that commander. The run says which.

  One rule it learned the hard way, and the reason `report()` counts its own failures:
  the count used to live at each call site, so a check that forgot it printed ` FAIL ` and
  then `All checks passed.` over the top, with the exit code agreeing with the wrong half.
  A probe whose own output cannot be read is worse than no probe. Point it at `local-dev`
  or a scratch Neon branch, **never production** — and confirm the port you pass is
  serving YOUR worktree, since a mutation run against another one reports a pass.

- `pnpm probe:colour-box` measures the colour control's box on `/commanders` and `/discover` at
  1300x900 — the gap between the box's border and its outermost contents, either side. The pips
  and the `Any` / `Exactly` modifier share one wrapper whose `px-[10px]` pays both sides, and the
  modifier's group had a `pr-[6px]` of its own on top: 11px in on the left against 17px on the
  right, on both lanes. jsdom lays nothing out and the two paddings live on different elements, so
  a class-list assertion cannot see it. It walks OUT from the `radiogroup` to whatever draws the
  border rather than matching a composed class list, and it makes no writes. The control is
  reached through `onPage` and its own `aria-label` — the scope alone is not enough here,
  because a lane's rack mounts more than one `radiogroup` and "the first visible one" would
  be a coin toss between this control and the order control beside it. It evaluates THROUGH
  that locator rather than against a selector string of its own, so `onPage` keeps owning
  what "the page" means.

- `pnpm probe:pip-gap` measures the horizontal gap between every neighbouring pair of mana
  pips on `/decks/[id]`, `/decks/[id]/changes` and `/collection`, at 1300 and 390. The pips
  used to overlap by 5px each past the second — a 40px track cannot hold three 12px pips at a
  3px gap — and two black pips overlapping read as one, which on these rows is the difference
  between a two-drop and a four-drop. jsdom lays nothing out, so a unit test can assert the
  absence of a negative margin and nothing more; whether two discs cover each other is a
  question for a layout engine. `/collection` is visited as `?view=rows` on purpose: its
  desktop default is the grid, which draws no pips, and a run that took the default would
  sweep nothing clean at the width the defect was reported on. Point it at `local-dev`.

- `pnpm probe:collection-tabs` walks the collection's place head (`CollectionPlaceHead`,
  collection surfaces Call 4 and R2) on `/collection`, `/collection/sets` and
  `/collection/proxies` at 1300, 768, 390 and 360. The head is ONE component mounted on three
  pages, so the property worth proving is that pressing one of its own tabs never moves it: the
  strip's top and its first tab's TEXT edge (read through a Range, since the link carries 10px of
  padding) must be equal on all three routes at every width, at y 109 and x 34 at 1300; on the
  phone the strip is first in `<main>`, carries Replace, and `/collection`'s h1 is not drawn. It
  also reads `aria-current` and the strip's border-box height (40, 48).

  **Sets and Proxies center their content column under the head instead of anchoring it left**
  (Hugh's ruling, #1222 follow-up — reverses R2's left anchor, which started each route's h1 under
  its own tab). At 1300 and 768 the probe asserts each column's own midpoint (its h1's parent
  element, not the h1 itself, whose text only fills part of the column) sits on `<main>`'s
  midpoint. A mutation that re-anchors either route left fails this, even though every
  strip/tab-position check above it stays green — those compare the three routes to each other,
  not the content to `<main>`, so all three could drift together and still pass.

  Its first run failed on its own arithmetic, expecting the 1px rule outside the 40: the canvas
  is border-box. Makes no writes; point it at `local-dev`.

- `pnpm probe:skew-nav-target` proves a skew reload lands on the page the reader pressed for (issue #3657): at 1300 (mouse) and 390 (touch) it holds the Home RSC request, presses Home from Friends, dispatches the `Loading chunk 77 failed.` error event while the press is pending, and asserts the tab ends on `/` and stays there; a second case asserts a skew error with no press still reloads in place. Needs a dev server started with `VERCEL_DEPLOYMENT_ID` set (the guard mounts no listeners without one): `VERCEL_DEPLOYMENT_ID=probe-skew pnpm dev --port 3622`, then `PROBE_BASE=http://localhost:3622`. Hides the dev indicator, which covers the first tab slot at 390. Mutation: `reloadForSkew` calling `window.location.reload()` unconditionally fails both press checks (the tab reads `/friends`). Makes no writes beyond signing in.
- `node scripts/probe-build-skew.mjs` proves the deploy-mismatch reload rules of `SkewGuard` (Hugh's report: a deploy reset a deck's filter and sheets mid-page). `/api/live` is stubbed and the page is /sign-in signed out, so nothing is written. Needs `VERCEL_DEPLOYMENT_ID=dpl_probeA pnpm dev --port <n>` and `PROBE_BASE`. At 390 and 1300 it asserts: a mismatch while Skew Protection covers the tab (under 11h from load) does not reload it mid-page, and reloads on the next route change; a tab past the window reloads once at detection and not again; a dirty field holds the reload; a `ChunkLoadError` reloads at any age. Mutation: delete the `cause === "mismatch" && covered` line in `mayReloadNow` and the two `covered mismatch: no reload mid-page` checks fail (2 document loads).
- `pnpm probe:nav-labels` walks the desktop rail by input (desktop nav labels handoff): 1300x900
  with a pointer, where it is today's 62px rail with no visible label and no native `title`, and
  the name tag (R2, T2) is walked with a real mouse: nothing at 200ms, open by 500ms, 28px at
  12.5px / 500, 8px off the rail, centred on its slot and painted over the page; it follows to the
  next slot at once, holds while the pointer rests on it, closes once the pointer leaves, waits the
  full delay again after the grace, and closes on Escape, a press and blur, while keyboard focus
  opens it at once. With the gap set to 0 and the close timer removed, three of those fail. The
  timers themselves are pinned with fake timers in `rail-tag.test.tsx`; 768x1024 and 852x393 under
  `(hover: none)`, where it is 88px and every slot is the tab bar's 72 x 52 slot with its label at
  9px on a 12px line (72 x 44 on the short screen, V1); and 390x844, where the tab bar must carry
  none of the rail's touch classes. Every rule is a media query and jsdom applies none, so the unit
  tests read classes and this reads geometry. `(hover: none)` comes from a `hasTouch` context: CDP's
  `Emulation.setEmulatedMedia` does NOT emulate `hover` (its first version read false under it and
  measured the pointer rail as touch), and `isMobile` turns 768 into a 980px layout viewport. Each
  touch context first asserts the query MATCHES, so that failure cannot recur silently, and 768
  asserts no name tag is mounted under it.
  On the short screen it reads the account control whole in the viewport and outside the nav (the
  nav is the one scroll region), and the first slot's focus ring 4px clear of the region's edges
  (audit V-E2). First run needs an account with no cards, which neither fixture account is:
  `PROBE_LOCKED_EMAIL` names a `+clerk_test` one, and adds the 80px well and an open lock note
  following the nav as it scrolls (V-E3); unset, that row FAILS as not measured rather than passing.
  `PROBE_TOUCH=1 pnpm probe:home` is the other half (audit E6): the 88px rail takes 26px from
  `main`, so Home's 1180 split is re-measured under `(hover: none)` by its existing stamp-clip
  check, at 1190 as well. A width in a contact-sheet inventory takes `"touch": true` for the
  same emulation (`docs/superpowers/inventories/desktop-nav-labels.json`). Makes no writes beyond
  signing in; point it at `local-dev`.

- `pnpm probe:catalog-stamp` proves the WRITE half of the catalog generation against a real
  Postgres: two stamps leave one row and move the value, the key the reader derives changes
  with it, and the check constraint refuses any id but the canonical one. `cacheForUser`'s
  key is unit-tested with the generation mocked, which proves the reader and nothing about
  the writer — a broken `ON CONFLICT` or a lost single-row invariant would pass the whole
  suite while every catalog refresh left readers on stale lists for the hour ceiling, which
  is the failure #705 exists to end. Unlike the other probes it cannot scope itself to a
  fixture user: the table holds exactly one row, and the run leaves the stamp set to now,
  which is what any ingest would have done. Point it at `local-dev`, **never production**.

- `pnpm probe:commander-art` proves a deck's commander is drawn from the copy the player owns,
  against a real Postgres, by calling the real `getDeckDetail` and `listDecksWithStats`.

  `cards.image_uri` and `cards.art_crop_uri` are ORACLE-LEVEL — one arbitrary printing per card
  — and the commander is the one card on the deck surfaces that never went through the
  collection reader, because it is a column on `decks` rather than a `deck_cards` row. The
  decklist beneath it had resolved every other card to the owned printing for months.

  Its five sections cover the page, the tile through its OWN query (the two loaders could
  drift at any time), the `/decks/new` picker's own loader, the `includeCommanderArt` gate — `/decks/[id]` calls the same loader
  for a deck-name list and must not pay a collection aggregation per deck — and the
  fallback: a commander the player does not own keeps the oracle
  art, unchanged. That last one is what says the fix costs nothing on a database whose
  `printings.art_crop_uri` is still null everywhere — which is every database until the next
  catalog refresh, and therefore the state it ships in.

  It writes the one sentinel this repository's probes allow into the shared catalog: an
  `art_crop_uri` on ONE printing, because a column that is null everywhere cannot tell a
  resolved crop from a fallback. The previous value is read BEFORE the write and restored in
  the same `finally` as the fixture user's rows.

  Three mutations were run against it. Reverting `getDeckDetail`'s override fails 3 of its 13
  checks and `listDecksWithStats`'s fails 2 — 5 with both reverted — while all four fallback
  checks pass in every case, which is the shape a correct probe has. Making
  `aggregateCollection` take `cards.art_crop_uri` directly fails the two crop checks — that one
  is the reason the probe reaches through the resolver rather than asserting the join. The third
  measured NOTHING and corrected a comment instead: the `?? row.artCropUri` in the loader is
  unreachable for an owned card, because the oracle-level fallback already lives in
  `resolveArtCropUri`, and the code said otherwise until the run proved it. Same fixture
  discipline as `probe:claims`: a per-run `user_id` deleted in a `finally`, pointed at
  `local-dev` or a scratch branch, **never production**.

  **What it does NOT cover, deliberately: `/commanders` and Home's hero.** Both read
  `getRankedList`, whose cold path is the EDHREC fanout — a probe fixture user has no
  stored scores, so calling it would make a network-dependent ranking run to assert a URL.
  The override is pinned instead by `src/lib/recs/ranked-list.test.ts` on BOTH paths (the
  stored one and the recompute), plus that the built-commander filter runs first so no
  printing is resolved for a row nobody draws. The rendered half is
  `commander-row.test.tsx` and `commanders-view.test.tsx`. The 2026-09-19 build was walked
  in a browser at 1300px against a seeded alternate printing and drew the owned crop; that
  reading is a one-off, not a check.

- `pnpm probe:printing-pick` presses a printing pick on `/collection` and answers two
  questions no component test can. THE ART MOVED: the patch is a client-side state write, so
  what proves it is a painted `background-image` on the tile, read after the modal is gone.
  AND NOTHING WAS REFETCHED: a `router.refresh()` here would look identical on screen while
  re-reading the largest payload in the app, so the probe reads the SIZE of the write's own
  reply rather than counting navigations.

  That size is the whole finding. A Server Action that revalidates during its own run
  re-renders the route it was called from into its response: picking a printing returned
  **1,665,949 bytes** against **122** with the revalidation deferred into `after()`. Cutting
  only `revalidatePath("/collection")` and keeping the other two measured the same 1.6 MB —
  ONE revalidation of any path re-renders the current route — so the fix is the timing and
  never the path list. `after` is also the only option that keeps `updateTag`: a route
  handler throws on it, and `revalidateTag` serves one stale read of the very list the write
  just changed.

  Navigations are deliberately NOT the measure: the modal mirrors the open card into the URL
  with `history.replaceState`, which fires `framenavigated` three times over one press and
  fetches nothing.

  It finds its own fixture by ASKING THE MODAL — the picker's trigger is drawn only for a
  card owned in more than one printing — and fails rather than passing when the account has
  none among the first 25 tiles. It picks a printing that is NOT the one on screen, since
  picking the one already shown writes a preference and moves no art, which would pass every
  check here while proving nothing.

  It WRITES an art preference for the account it signs in as and clears it in a `finally`,
  through the region's own `Use the default again`. That control is ASSERTED rather than
  attempted, and the reset is read back afterwards: the first version guarded the click with
  a `count()` and named a control that does not exist, so it left a pick on the fixture
  account and printed "restored" over it. A card that ALREADY carries a pick is refused as a
  fixture for the same reason — this cleanup clears, and clearing is not restoring. Point it
  at `local-dev`, **never production**.

- `pnpm probe:build-from` proves that `/commanders` free mode LISTS from the free pool, not
  just scores against it. The rule is decided in `rankFree` and unit-tested there; what only a
  browser can answer is whether a commander the reader can see actually leaves the list once a
  finished deck has sleeved its card, and whether the result line accounts for the row it
  removed. It checks both widths, because the rack draws inline from `CHASSIS_WIDE_MIN_PX`
  (1000px) up and inside a sheet
  below it.

  It exists because the contact sheet cannot cover this. On the dev account every claim is
  soft — brews claim softly by design — so `?a=free` photographs the same list as `All my
  cards` with no aside, and that picture reads as coverage while proving nothing. The state has
  to be BUILT, so the probe writes one deck with a committed version holding every copy the
  account owns of one commander candidate. `hard` is `sleeved` rather than full (the JSON key
  is still called `mature`, but it is `cd.sleeved`), so the deck claims without needing a
  99-row body.

  Its fixture picks TWO candidates, and the second one is the point: the deck's own commander
  leaves both lists through `notBuiltBy`, in either mode, so using the card under test to lead
  the deck would prove nothing about this feature. It picks them by ASKING THE PAGE which
  owned legends the free list holds, rather than by writing a claim predicate of its own.
  Three consecutive review rounds landed on the version that tried: it excluded `deck_cards`
  rows the application does not treat as claims, then every historical version's commander
  columns rather than only the newest. A second copy of `loadAvailability` written from memory
  drifts from it, one round at a time; the rendered list cannot, because it is the thing under
  test. It also asserts the row is
  still on `All my cards` and that the aside does NOT print there — a fix that hid the
  commander everywhere would pass a check that only looked at free mode. It searches for the
  name rather than scanning the list, because the list is windowed and a commander ranked past
  the first batch is absent from the document while being perfectly present in the list. Run
  with the membership filter reverted, 4 of its 8 checks fail. It deletes the deck in a
  `finally`; point it at `local-dev` or a scratch Neon branch, **never production**.

- `pnpm probe:commit-offer` measures the desktop deck header in the one state that collapsed
  it: a versionless deck at a full body, where `Commit as v1` and its note join the action
  column. That note is a single ~318px mono line, the column sized to its content and was
  `flex-none`, and the deficit came out of the title column, which resolved to **0px** — the
  deck's name, its commander line and its progress track each measured zero while every one
  of them sat in the DOM with its text intact, and the actions drew 283px past the band's
  right edge. jsdom lays nothing out, so every component test on this header passed over it.

  No fixture account happened to own a deck in that state, which is why no probe saw it
  either, so this one writes it: a brew with 99 `deck_cards` rows and no version, which is
  the exact gate `builder-shell.tsx` reads. The deck's name is deliberately LONG, because a
  short one leaves slack in the title column and slack is what hid this — the column has to
  be asked for more than it can have before it can be seen giving way. It asserts resolved
  widths against floors rather than asserting a class list, the defect having been a resolved
  width and not a missing rule, and it fails when the fixture draws no offer at all rather
  than quietly measuring the header every other check already covers. Its last block presses
  the rename control at 820 and reads §B14's own row; that one is an INVARIANCE rather than a
  mutation-proved case — the controls end inside the band whether or not the column is
  shrinkable there — so it earns nothing today and catches a future widening of that row. It waits for the title
  `attached` rather than `visible`: a collapsed title is zero-width, which Playwright calls
  hidden, so waiting on visibility turns the defect into a 30s timeout that abandons every
  width after the first. Run with the fix reverted, 15 of its checks fail across four widths.
  It deletes its deck in a `finally`; point it at `local-dev` or a scratch Neon branch,
  **never production**.

- `pnpm probe:pip-preload` proves the sprite ends the pop, in Chromium AND WebKit at 390x844 and
  1300x900, each on an empty HTTP cache: on `/commanders` the sprite has arrived before the first
  pip is drawn (stamped by a MutationObserver installed before the document parses), every pip
  draws from it, each pip's window PAINTS its symbol (redrawn to a canvas from its own computed size
  and position, and required to cover half its box: the fragment build covered none of it), no
  per-symbol file is fetched, and the card modal's cost reuses the sprite. It also reads the deck
  page's commander art as a `link`-initiated request, which the page's high-priority preload makes it
  (~700ms against ~1,700ms when style finds it). Every request is held 150ms by `page.route`,
  because on localhost everything lands before the first paint preloaded or not, and the phone waits
  for `networkidle` before pressing the filter sheet open, since `load` fires before hydration on a
  held connection. Three mutations fail it: the sprite preload removed, the window sized with
  `contain`, and the art preload removed. Writes only the About row, captured and restored. Point it
  at `local-dev`.

- `pnpm probe:mana-symbols` proves the two pip rulings in a real browser at 1300x900 and
  390x844: that the card modal's cost draws printed symbols at its 26/22px box, and that the
  deck's card view draws none. Both are facts about painted pixels — the unit tests can say
  which sprite cell a pip ASKS for and that a tile renders no run, and neither of those says the art
  RESOLVED. A sheet that failed to load leaves markup identical to the working build's, so the
  probe reads back the served bytes and requires a 200 with an SVG body for the sprite, and a
  window on each pip that lands on a WHOLE cell of it (a window half a cell out fails it). It reads the pips
  as the children of the run inside `[data-testid="modal-mana-cost"]`, never every span in
  that slot — the slot also holds the run's container and the sr-only cost, and a sweep of
  all three reads a 57px box and a lettered string belonging to neither pip, which is a probe
  reporting its own markup as a defect. The card-view check reads pips over art by GEOMETRY — any
  drawn round box whose centre lies inside the art's own rect — and takes its liveness from the
  count of tiles actually drawing art. Both halves were paid for. It first counted the ownership
  dots beside the pips, which went stale the moment that dot moved into the caption, and then
  reported every tile unmarked and failed a build that was correct. Its replacement keyed on the
  no-art pips' `data-testid`, which the component renders in the NO-ART branch alone — so
  `pipsOverArt` could never fire for an arted tile, and a regression drawing pips over art under
  any other wrapper would have reported a clean run. A wrapper is what the component happens to
  use today; the rect is what the rule is about.

  Its last two checks are a card printing TWO costs — `split`, `adventure` and `prepare` put two
  real castable costs on one piece of stock, and this surface and `/collection/proxies` draw both. The
  load-bearing clause is the SEPARATOR rather than the pip count: a build drawing the front half
  alone paints the right pips for the wrong card, and every other check here passes over it. A
  run with no separator therefore FAILS rather than passing quietly — the fixture is a two-cost
  card, so a missing mark means the reading lost its subject. The mark is also read for its TYPE,
  because it comes out of the same list as the pips: a pip carries art and no text, the separator
  text and no art, and a classifier that lumped them would see a separator as a pip that fell
  back to a letter.

  Its last check is the header's own geometry: **no cost squeezes the name onto a second line.**
  An INVARIANT rather than an outcome — a cost sharing the name's line means the name was not
  squeezed by it — because demanding the cost be on its own line would be a fact about one card,
  and `PROBE_SPLIT_CARD` is meant to take any two-cost card the account holds. `Fire // Ice` is
  narrow enough to sit beside its own four pips and should. Read at BOTH widths: the name block is
  in that row on a phone too, since the art header takes it only in the collapsed state, which
  wants the printing picker expanded.

  Seven mutations were run against it and all seven fail: the tile's pips restored, the symbol art
  suppressed, a typo in the slug (written for the per-file build, where it passed every DOM
  assertion while serving 404s; since the sprite a bad slug falls back to a letter, and the pip's
  window is read for a whole cell instead, which a window half a cell out fails), the front half
  drawn alone, a background put on the separator,
  `flex-wrap` dropped from the header row, and a `flex-1` put on the name block, which leaves the
  class list reading correctly while the row shrinks the name instead of wrapping. It makes no
  writes. Point it at `local-dev`.

- `pnpm probe:deck-grid` measures the decks grid at 1300x900 and 390x844 — two rulings that
  are facts about laid-out geometry, which jsdom cannot produce.

  **Tiles in a row end level.** A tile's footer draws a detail line only where there is a
  figure or a real last-played date to put in it, so one tile carries `13 to buy · $14.84`
  and the two beside it carry nothing — and the two beside it stopped short, because the
  `<li>` stretched to the grid row and the tile inside it sat at its own content height.
  Rows are grouped by MEASURED top edge rather than by index: the column count is a function
  of the viewport, and a probe that divided the list into threes would compare tiles from two
  different rows the moment the grid reflowed. A run where no row holds two tiles FAILS
  rather than passing quietly — the ruling is about tiles beside each other.

  **The last tile clears the tab bar.** The shell reserves exactly `--tabbar-h` under
  `<main>`, so a list with no bottom padding of its own ends flush against the phone's bar.
  It scrolls to the foot first, because the gap is only measurable once the list is actually
  at it.

  Its own fix taught the trap the phone check exists to catch: `h-full` on the `<li>` is a
  percentage height resolved against a container the item is sizing, and below `sm` this list
  is a flex COLUMN with no height of its own — 34 tiles took the phone's document to
  **357,576px**. Every unit test passed, and the gap check read -73.5px. Both fixes were
  reverted against it and both fail: the tile's `sm:h-full` (24.75px spread) and the list's
  bottom padding (0.5px to the bar). Makes no writes; point it at `local-dev`.

- `pnpm probe:commanders-added` proves the owned lane's Date added order on `/commanders` at 1300x900, 390x844 and 360x740: picking Date added · Newest writes `o=added`, every dated row draws its figure in the foot line (Fit draws none), undated rows come last, opening a row and pressing Back keeps the order, the figures and the first row, and Oldest first writes `o=added-asc` and reorders the figures. With `PROBE_SHOTS` set it saves the phone and desktop photographs. Makes no writes; point it at `local-dev` or a scratch branch.
- `pnpm probe:commanders-back` proves that on `/commanders` and `/commanders/discover`, at 1300x900, 390x844 and 360x740, revealing to 50 rows, opening the 40th and pressing Back returns 50 rows with row 40 within 2px of where it was, a fresh arrival (a different address first) starts at 25, and a first visit starts at 25. The window and scroll ride the history entry's state (`useWindowRestore`, `mirrorState`). With the hook returning early it fails 12 checks (25 rows after Back, row 40 gone) and with it passes all 24. Makes no writes; point it at `local-dev` or a scratch branch.

- `pnpm probe:discover-window` proves that at 1300x900 and 390x844 with the fields route HELD, so
  nothing arrives in the background while it looks: five URLs, each with its own order, colour
  and search, draw 25 rows on arrival and are not busy; `Show more` stays busy until the route is
  released, then draws its rows. Two mutations fail it: the page cutting the DEFAULT window
  whatever the URL asks for (3 checks, `?o=name` drawing 2 rows), and the fields fetch never
  sent (the released rows never draw, at both widths). Makes no writes; point it at `local-dev` or a
  scratch branch.

- `pnpm probe:collection-window` proves that at 1300x900 and 390x844 with the fields route HELD:
  six URLs, each with its own view, sort, direction, search and availability, arrive drawn (200
  cards, or what a search or a filter leaves) and not busy; `Show more` draws nothing new, stays busy, ignores a second
  press, and draws 200 more once the route is released. Two mutations fail it: the browser
  parsing its first render from the defaults rather than the URL (six checks, `?q=the` drawing 14
  cards), and the fields fetch never sent (the released cards never draw, both widths). A card is
  counted by its own button's `aria-busy="false"`. Makes no writes; point it at `local-dev` or a
  scratch branch.

- `pnpm probe:list-scroll` presses every expandable list on `/commanders/[slug]` at both
  widths and proves each one reopens at its top.

  A collapse does not discard a scroll position. The element is the same DOM node across
  every open and close, so the offset survives while the box is unscrollable and the browser
  hands it back the moment `maxHeight`/`overflowY` return — measured at **offset 1752 either
  side of a close**, with `scrollTop` reading 0 in between, which is the box being
  unscrollable rather than the offset being gone. `useDiscardedScroll`
  (`src/components/ui/scroll-reset.ts`) is the one rule; jsdom stores `scrollTop` as a plain
  number with no layout behind it, so the unit tests prove the write happens and only this
  proves the box returns.

  **EVERY visible disclosure, selected by STRUCTURE and never by its words.** The page draws
  Role Coverage's four role lists beside the synergy panel's own; they have the same rule, and
  the first version took the first match and measured one of them while naming the other. Both
  had the defect. Three clauses were each paid for by a run:

  - A closed `aria-expanded` button naming a list in the document is the selector. Matching
    `/Show all/` on the text is the PHONE's wording — the desktop role disclosure reads
    `+N more` (`coverage-chip.tsx`) — so the 1300px run pressed the synergy panel alone,
    claimed to sweep every list, and passed a revert of `RolePanelDesktop`'s hook.
  - The sweep filters on VISIBILITY: the width the probe is not running at keeps its copy of
    every disclosure in the DOM, and a hidden button spends thirty seconds failing to be
    clicked.
  - A list is collapsed by pressing its OWN toggle, never `[aria-expanded="true"]`, whose
    first match at 390 belonged to another section — the list never collapsed, the state never
    moved, and the check failed on a working build.

  A list that opens without scrolling is reported as measuring nothing rather than passing.

  **The counterpart rule is checked too, and it is the one a careless dependency breaks:** a
  list the reader is READING holds its place while the section around it re-renders.
  `sortRoleCards` returns a fresh array for every order but the default, so keying the discard
  on the array rather than on the JOINED IDS fires the effect on every render, and pressing any
  other role's disclosure yanks the open one to its top. Only reachable with the order changed
  to `Availability` — the default hands back the same array and the fault cannot appear there
  — which is why the probe presses the order control before measuring it. The joined ids are
  what the key has to be rather than the sort key, because the degraded RETRY replaces
  `roleCards` wholesale while neither `expanded` nor the sort moves, and an offset into rows
  that no longer exist can sit past the new end.

  **A run where no list scrolls fails.** One shallow role is reported as measuring nothing and
  is not a failure — a role with 12 cards has no 320px of them — but a run where every list is
  like that has proved nothing, and printing `All checks passed` over it is this probe's own
  "not a pass" rule broken by the probe.

  Its last check is the path as REPORTED: scrolled to the foot, a different facet pill
  pressed, then `Show all` on that facet. It also asserts the commander's identity is NAMED
  (`Temur`) and that no bare WUBRG run is on the page. Four mutations fail it — the hook's
  write removed (every list), `RolePanelDesktop`'s hook alone reverted (the three desktop role
  lists, and nothing else), the array dependency restored (both hold-its-place checks), and
  `colorLabel` reverted to `join("")` (`found GRW`). Makes no writes; point it at `local-dev`.

- `pnpm probe:last-slots` walks the Last 31 list at 1300x900 and 390x844 — six rulings that
  are facts about laid-out geometry or about a pointer, and jsdom has neither.

  **The desktop list is bounded; the phone's is not.** `LONG-LIST-thirty-one-rows.md` refuses
  an inner scroller on four grounds and is right about every one AT 390px, so the phone keeps
  what it drew: one scroll surface, the commit pinned in the quick-add dock's slot. But it
  costs the decision as "a player scrolls past up to 38 rows", because "the list can never be
  longer than 99 − built" — and `listLastSlotsCandidates` returns the whole ranked pool.
  Measured on the shipped index: **262 candidates for the average commander, 423 at the
  widest, and 3,264 of 3,279 commanders carry more than 100** even after the negative tail is
  cut. Desktop therefore shipped the one option that note refused by name, an unpinned commit
  at the end of the list. Run with the box removed, the probe reads the defect exactly: the
  commit's top at **18,877px on a 900px viewport**.

  **The row lights under a pointer**, which needed the fill to leave the inline `style` — an
  inline background outranks every utility, so no hover could exist at all, and a class-list
  assertion cannot see that. **The name opens the card and does not tick the row**, and **a
  press on the row opens the card at both widths and ticks nothing**: only the box ticks
  (Hugh's ruling of 2026-10-21). **The type word is drawn on
  desktop and absent on the phone**, whose row is two lines by design with no room for it.

  **The card itself appears under the pointer.** The row borrows the shared
  `HoverPreviewProvider` rather than drawing its own, so one instance owns the image, the
  geometry and the two delays rather than one per row — 262 candidates for the average
  commander, 423 at the widest, and more again for a PAIR, whose two support lists merge
  (the fixture deck this probe runs against draws 480). The probe reads a PAINTED
  252x352 background image after the 240ms open delay, because the markup is identical
  whether or not the catalog had a picture for the card — and `usePreviewRow` no-ops on a null
  `imageUri` rather than drawing an empty frame.

  **The header and the rows share one content width**, which is why the column header sits
  INSIDE the scroll box, sticky, rather than above it. A classic scrollbar takes its width out
  of the scroll container's content box, so a header outside reads about 15px wider than the
  rows and every heading after the flex-auto name column sits that far right of the data it
  names — the same failure this component's own header comment records at 32px, arriving from
  the other direction. macOS draws OVERLAY scrollbars, so the width delta reads 0 either way
  on the machine the probe runs on; the check therefore asserts the structural fact — the
  header is inside the box — which is what makes the delta 0 on Windows and Linux too.

  **A slot has to be FREED before the hover can be measured, and that is the fixture rather
  than a workaround.** On open the seed fills every slot, which leaves no row able to light: a
  ticked row already carries the hovered colour (a hover rule there would be a no-op dressed
  as a state), and every unticked row is INERT at the cap, where a fill would promise a tick
  the row cannot take. The probe unticks one row first, which is what a reader does before
  choosing a different card.

  Two defects in the probe itself, each found by running a mutation against it. The trigger
  check was scoped with `onPage` and nothing more — but the DECKLIST behind the strip is
  inside `<main>` too and every one of its rows carries a `View details for …` trigger, so
  removing this list's trigger entirely still opened a dialog and still reported a pass: the
  probe was proving the decklist works. It is scoped to the row group now. And the phone's
  pinned bar was read through `commit.closest("div")`, which is an inner flex wrapper and
  static at both widths — it walks up to whatever is actually positioned instead.

  Makes no writes. Point it at `local-dev`, **never production**.

- `pnpm probe:hover-preview` walks the surfaces that draw a card preview that it can reach on a read-only account — the decklist,
  the top-off list, the deck's card view, the Consider tab and the review page (`/decks/[id]/changes`) — at 1300x900, and proves the box
  follows the pointer. The review page needs a deck with a draft: `PROBE_CHANGES_DECK` names one,
  or the probe tries the first twelve decks' review pages and FAILS when none lists a row.

  It used to be placed against the ROW it belonged to. That works while a row is about as wide
  as the box and fails completely when it is not: a top-off row spans the whole list, so
  "beside the row" could only resolve to "past its far edge" — flush right, over TYPE, COST,
  the availability, SYNERGY and DECKS, which are exactly the figures a reader hovers a row to
  compare, with several hundred pixels of empty row going unused. Following the pointer answers
  that without any surface having to describe its own columns, and cannot cover what the reader
  is pointing at.

  **Both surfaces are walked rather than one, because the rule is shared.** That is precisely
  why it is worth checking: a change to the provider reaches every consumer, and inheritance is
  the thing to verify rather than assume.

  Asserted as a RELATION to the cursor and never against a column's position — a
  column-relative assertion would be a fact about one list's widths at one viewport. **The
  pointer must stay inside a row throughout**, since leaving one closes the box, so "move to
  the window's edge" is not available and the ROW's own right edge is what the flip is measured
  at. That matters: with the pointer mid-row a box that never flips passes every other check,
  and the mutation removing the flip was invisible until the pointer went somewhere it
  mattered. The flip is asserted only where the geometry demands one — the decklist's rows are
  narrow enough not to need it and the probe says so rather than failing a working build.

  **The vertical clamp is deliberately NOT measured here.** Reaching it needs the pointer near
  the window's foot and still inside a row, and both surfaces have furniture there — the commit
  bar on one, the quick-add dock on the other — so the pointer lands on that and the box
  closes. `hover-preview.test.tsx` pins the arithmetic instead, deterministically. A fragile
  browser check over a solid unit one is the worse trade.

  **It finds a PREVIEWABLE row by hovering until one opens the box.** `imageUri` is nullable on
  both a deck row and a `SynergyCard`, and `usePreviewRow` no-ops on null by design — so a fixed
  nth row lands on a card the catalog has no picture for and reports "no preview" about a build
  that is working. Nothing in the DOM says which rows have art, so the box opening IS the test;
  it tries the first eight and fails with which of the two it could not tell apart.

  Two mutations fail it: the rows reporting no movement, and the edge flip removed. Makes no
  writes; point it at `local-dev`.

- `pnpm probe:card-prefetch` proves the card modal reads ahead on INTENT, never through the
  server-action queue, and that a press is never slower for it — at 1300x900 and 390x844 on a
  deck page, by reading the network. A pointer passing over names reads nothing and the one it
  rests on is read, and it is THAT card; a resting pointer (focus at 390, as a keyboard reader)
  reads a card ONCE, as `GET /api/card-detail`, and the press after it paints from that read; no
  prefetch is ever a server action (the check that catches a prefetch turned back into one); and
  a server action pressed while a prefetch GET is provably still reading (the probe holds card
  reads for 4s) starts at once.

  **Two reads, and each is where it is for a reason.** A prefetch reads the ROUTE because Next
  runs a page's server actions one at a time: a prefetch that was an action would sit in the same
  queue as the reader's writes, so hovering a few rows and pressing Add would wait behind reads
  nobody asked for. A press reads the ACTION because on Vercel a route handler runs in a
  different function from the page — the staging build groups `decks/[id]` and `api/health` into
  different functions — so the route's first request pays a cold start and fresh database
  connections, where the action runs in the function that just drew the page. Measured locally,
  a separate pool alone took the first press from 358ms to 881ms. A press whose card is still
  being prefetched WAITS on it for at most `PREFETCH_WAIT_MS`, then reads through the action and
  shows only the action's answer. It does not race the two: an earlier build did, and a prefetch
  painting while the press's action was still pending made the NEXT action on the page run
  ~800ms client-side, so another card opened 400ms after closing one took 815ms (315ms before) —
  and with 2.5s between presses the effect vanished. The probe holds card reads 900ms and asserts
  the press costs at most the wait over the action alone.

  **A press never starts a prefetch of its own**, neither on pointerdown nor on the focus a press
  brings (only keyboard focus, `:focus-visible`, counts as intent). A read the press starts has no
  head start on the press's own action, so it can only add the wait: measured at 390, where a tap
  is all there is, the route (~190ms) missed the 180ms wait often enough that the medians went from
  354 to 408ms for a first press and 336 to 828ms for the next card. A tap now reads through the
  action, exactly as before this feature.

  The route's payload carries `Date`s (a price fact's `asOf`), which plain JSON turns into
  strings: the first build of the route took the page down on the first press, at
  `asOf.getTime()`, with every unit test green. `card-detail-wire.ts` tags a `Date` on the wire
  and brings it back one, at any depth, and `route.test.ts` asserts the route and the action
  answer the same card.

  Its deck is the account's largest with two or more versions. It writes only the About row, captured first and put back in a `finally`.
  Point it at `next start` on `local-dev` or a scratch branch, **never production**.

- `pnpm probe:card-note` measures the card note on all three of the deck page's add surfaces —
  the Consider tile, the top-off row and the quick-add result row — at 1300x900 and 390x844.
  Seventy-one checks.

  Four of its rulings are facts about laid-out geometry and jsdom produces none of them. **The
  note is INSIDE the row's box**: drawn after the box instead, the markup is identical element
  for element while the reader sees a sentence hanging under a bordered row, and what tells them
  apart is whether the note's rect lies inside the box's. **The row reserves no height for a note
  it is not drawing** — measured as a difference between a noted host and an un-noted one, since
  most of a 480-candidate pool carries no fact and a reserved slot would be the commonest
  rendering on the surface. **The type is read RESOLVED** (12.5px on a row, 11.5px on a tile, a
  9px mono uppercase label), because a Tailwind arbitrary value that does not compile leaves the
  class string reading correctly and the text at its inherited size. And **the note starts at the
  row's own laid-out NAME**, never at a constant: the handoff's `27px` is derived from a tick this
  row does not have, so the shipped indents (49px at 390, 46px above `md`) live in the code and
  the probe asserts the property they came from — the `labelAtPx` rule from `probe:commander-row`.
  The desktop figure is also why they are measured rather than derived: its parts sum to 45 and
  the laid-out name is at 46.

  **Its Adds check caught this feature's own regression.** A tile is a grid item and stretches to
  its row, so before the note every tile's content ended level; the note is ~30px on one tile in
  six, and the six Add buttons in a row went **90 to 91px** out of line while the tiles around
  them still ended level. Rows are grouped by MEASURED top edge rather than by index — the column
  count is a function of the viewport — and a run where no row mixes a noted tile with an
  un-noted one FAILS rather than passing, because every tile carrying a note, or none, lines up
  on any build. Same rule everywhere here: a run that finds no note at all is reported as having
  measured nothing.

  **It measures §C2's MARKS too**, the slot's other half: the three glyphs at 16px, on their own
  line above the tile's name and inline after the row's, plus the key that glosses all four —
  including the lemniscate `ComboClause` had been drawing unglossed on both surfaces since
  sub-project 3. **A marked tile is only reachable with the shelves EXPANDED**: at the default
  cap every tile on the fixture deck is a tutor, which carries no glyph by Round 2's design, so
  a run taking the first screen reports the mount missing on a build that draws it. It presses
  every `Show all` first, and `Mystical Tutor` is what it finds.

  **The row's mark is measured against the name's TEXT, via a Range, and never its element.**
  Two defects came out of that one reading. Mounted once outside the tick's label, the glyph
  landed on the phone's SECOND line — 73px from the row's left against a name ending at 251px;
  it is mounted once per width now, guarded by `isDesktop`, which is the pattern the name beside
  it already uses. And the name GROWS to fill its cell, so a `flex-none` mark after it sat at
  the far right of the column beside the buy tag: **535px past the end of `Mu Yanling` at 1300
  and 87px at 390**, while the first version of this check read the element's rect and reported
  a healthy 10px for every row. A gap measured against a grown box is satisfied by construction
  for any mark placed after it. The name and its marks are one `flex-auto` group now, and the
  grow lives on the group — left on the name inside it, the fix measured as no fix.

  Eleven mutations were run against it and all eleven fail: the indent removed, the tile drawn at
  row density, the rule above the note removed, the note left un-hidden on the row, the note's
  sentences dropped from `rowLabel`, the empty-note guard removed (which draws a reserved box),
  the note moved outside the row's box, the row's marks mounted once outside the label (which
  reproduces the phone defect exactly), the key unmounted, and the tile's mark made `silent`.
  `mt-auto` reverted on the tile's Add reads the 91px spread.

  **The quick-add row is searched into existence.** It types `tutor` with `Owned only` turned
  OFF — through the hidden input with `force`, since the drawn switch intercepts a pointer —
  because a search restricted to what the account owns can return nothing the note has anything
  to say about. It is measured BEFORE the top-off list opens, because at 390 an open list takes
  the dock's slot and hides the bar. Its note is FLUSH with the row's content edge — §C gives the
  name-column indent to the top-off row alone — and the first build got that wrong by analogy
  with the host beside it. Two more mutations fail it: that indent put back (label at 53px
  against a row line at 11px), and `grow` put on the name inside its line, which puts the mark
  121px past the end of `Mystical Tutor`. Its last check hovers the FIRST row's mark and reads the
  tooltip against the results scroller, because the results are their own `overflow-y-auto` box and
  a bubble above the first row would hang over the search input — `FactTooltip` opens below when
  the room above is short. The bubble itself is portalled to the body since 2026-09-23, so no box
  clips it and it takes the page's face rather than its host's; `probe:card-mark` asserts both on
  every surface, after the /collection tile cut it off at the tile's edges in its caption's mono. The first row is reached by SEARCHING it there (`mystical tutor`), never by scrolling:
  the `tutor` list is too short to scroll, and the first version read a bubble 117px clear of the
  edge and passed a build that clips. With the flip removed it reads -2px. A first try at that second one measured nothing
  and passed, because the mutation was written as a `style` prop on an element that already had
  one — the later prop wins in JSX, so the build under test was the working one. It makes no
  writes; point it at `local-dev`.

- `pnpm probe:about` walks About's ways in (About visual PR 6a), at 390 and 1300 (`--ways-in` is accepted and means
  the same). It writes nothing itself, but it is NOT read-only: opening an About page records the visit
  (`RecordPageVisit`, PR 6b) in the audit account's `user_prefs` About columns, through the server. So it reads both
  columns (`captureAboutSeen`) after the first sign-in and before the first About page, puts them back exactly in its
  `finally` (`restoreAboutSeen`) and reads them back as a check, and refuses production and staging by `neon.branch_id`
  (`assertNotSharedBranch`, `scripts/lib/scratch-branch.mjs`) before anything loads. `.env`'s `DATABASE_URL` must be the
  database the server writes: local-dev or a scratch branch. The walk: the index's tiles open their pages (W1); `?tab=tools` draws the index, no Tools tab
  (W2); the ? pressed on Upload a file lands on `/about/collection#upload` with `from`, its back bar names the screen,
  stays at the top while the page scrolls, and goes back (W3); the ? on History lights the Replace and Add rule card
  with no New tag, `lit` stripped and `from` kept (W4); the ? on New deck lights the New deck label (W5); and the ? on
  an About page opens the index (W6). About Addendum R4 adds W7 at 390 on `/about/decks#your-deck`: pin 3 (Lock
  cards) pressed docks its label, `window.scrollY` unchanged, the dock 12px above the tab bar and clear of the lit
  region's halo; pin 1 swaps it; ✕ (`Close`) takes it away with focus on the label's line. And W8 at both widths on
  `/about/decks#tuning`: a press on a tool card's picture and on its body leaves the URL unchanged, each card has at
  most one `[data-tool-card-press]`, and at 1300 the row's buttons share one `getBoundingClientRect().bottom`. Every
  check presses the control and reads the URL and the lit state. Its R6 walks (the one-time sheet, the legacy `about_v` cookie, a forged
  `x-about-sheet` header) and its `--flip` walk retired with the sheet and the gate in About visual PR 6b; the banner
  carries every launch now, and `pnpm probe:about-banner` presses it.

  **Every probe that clears About calls `clearAboutSheet`** (`scripts/lib/about-clear.mjs`) as well as writing
  `about_version_seen` (audit E5): it raises the version floor (never lowering it) and adds every legacy id the About
  pages' units name (61, variants `entry@SWITCH` included, read from `about-pages.ts`) to `about_seen_ids`, and every
  unit's own key with each switched sentence's (`unitKeys()`: a label's `region`, a rule's `rule/<id>`, plus
  `<key>@<SWITCH>`), all of them because a probe cannot read the server's switches, so no launch line sits on Home's
  banner over what a probe measures. The unit keys matter: a switched unit with no legacy entry (the cart's Decks,
  views, Ask and buy, new at version 16) is seen by its own key alone (`unitSeen` in `pages-visible.ts`), and until
  they were written Home kept four "New on Shopping" lines and `probe:tour`'s step 6 lit them. The entry catalog this
  once read is deleted. The name is the retired sheet's, kept for its callers; since
  About visual PR 6b it sets no cookie and follows no gate redirect, because neither exists. It does not put the row
  back, which says no more than the version write already says. A probe that puts the About columns back captures
  them with `captureAboutSeen` before its first write and restores them with `restoreAboutSeen`, which writes both
  columns (or deletes a row that was not there). `probe:help-me-choose-doors` is the one exception, and a sound one:
  it snapshots the WHOLE `user_prefs` row and restores it in its own transaction. `about-clear.test.mts` sweeps every
  probe that writes the column and fails one that does not call it, and pins `legacyIds()` against the legacy arrays of
  `ABOUT_SECTIONS` and `ABOUT_RULES`, and `unitKeys()` against the keys `labelKey`, `ruleKey` and `sentenceKey` name. About 30 probes read `src/lib/copy/about.version.json` (`{ "version": 16 }`, pinned
  to `ABOUT_VERSION` by `about-version.test.ts`) for the floor they raise `about_version_seen` to: keep that file.
  Its writes go to `.env`'s `DATABASE_URL`, the database each probe's own guard checks, and it prints the branch
  first. Point the worktree's `.env` at a scratch branch for a walk, never `.env.local`, or the dev server reads one
  database and the About write lands on another.

- `pnpm probe:scroll-lock` presses every overlay the app draws over a scrim — the filter
  sheets on `/collection`, `/commanders`, `/discover`, `/decks` and a set page, the
  `FilterPanel` sort sheet, and the card modal — and proves the page behind each one does
  not move under 900px of wheel and comes back to the same offset when it closes. The lock
  is `document.body.style.overflow`, and whether that stops a wheel is a question about the
  viewport's overflow propagation rather than about the property, so jsdom reports every
  route as passing. A surface whose trigger is not on the page FAILS rather than being
  skipped. Point it at `local-dev`. One row is exempt from the offset half and says so: the
  sort panel returns focus to its trigger, which scrolls it back into view.

- `pnpm probe:bracket` proves the bracket verdict against a real Postgres by calling the real
  `loadDeckProfile`. Every rule the verdict applies is a pure function and every one is unit
  tested; what no unit test here can reach is the GATHER — a deck row, `deck_cards`, a flags
  read, a four-rung composition chain, a staples join and a Spellbook combo join with three
  rules in its SQL.

  Forty-five checks. The draft IS the deck, so a card staged into `deck_cards` moves the slot
  with no commit. The combo join's three §4.3b rules get one case each, and the
  most consequential is the false-NEGATIVE half: a `mustBeCommander` piece AS the commander
  must slot. A Game Changer COMMANDER counts against every limit — the commanders-are-cards
  rule end to end, on the one card that is a column rather than a row.

  **The basis chain needs SENTINELS**, and that is why this probe writes to the catalog at all:
  local-dev carries neither an `identity_composition` row, a `commander_pair_support` row, nor
  a non-null `commander_support.avg_*`, so without them the chain has exactly ONE reachable
  state and three of its four rungs are asserted by nobody. All four are covered. Order
  matters and the code says why: rung 3 is read BEFORE rung 2 is written, because with a
  commander row present the identity rung is unreachable by construction; and the PAIR rung is
  read against its own two-commander deck, because reading it from the same fixture would make
  it and rung 2 mutually unreachable and one would silently stop being asserted.

  The pair sentinel is also what makes the POPULATION assertable — `of: "pair"`, its
  declared total, and the deck count beside it, which is the pair the design exists to keep
  together: a reader shown "200 decks" who believes it is out of 1,200 has been misled.

  **Two cleanup shapes, kept distinct because confusing them loses data.** A commander's
  `avg_*` is an UPDATE to a row that exists, so it is capture-before-write and RESTORED; the
  identity row is new, so it is DELETED. Every handle is populated before the write it covers,
  and every cleanup step runs even when an earlier one throws — a cleanup that stops at the
  first failure poisons the next run of itself.

  **`comboReach` is read through the real loader**, not only through hand-built
  `CandidateFacts`. The loader classifies every card's oracle text and hands the builder a
  predicate, and a regression there makes the [3,4] lean wrong while every other check passes.
  BOTH SIDES of the relation are asserted — the piece the tutor can find and the one it cannot
  — because a reach-only check passes on a build where the predicate always returns true,
  which is exactly what "every tutor reaches every piece" looks like.

  It refuses to start over empty tables, finds every fixture BY QUERY rather than by a name
  that rots with the catalog, and FAILS rather than skipping when a fixture it needs is
  unreachable. Six mutations, all six fail; the counts are in its header. Point it at
  `local-dev` or a scratch Neon branch, **never production**.

- `pnpm probe:role-targets` proves `deriveAndWriteRoleTargets` against a real Postgres — the
  four measured role targets, per commander and per pair.

  It exists because every one of `seed-index.test.ts`'s 22 cases INJECTS this pass. That is the
  right trade for those tests — a default reaching the database would make each of them need a
  real Postgres — and it leaves the writer's whole SQL surface asserted by nobody: the support
  read, the per-commander UPDATE, the pair key split, the clearing of a row the derivation no
  longer reaches, and the refusal. The derivation itself is pure and unit tested; none of that
  is. The cost of the gap is on record in the PR that added it — a comment written with `//`
  INSIDE a SQL template shipped in `build-staples.ts` and would have failed every run of the
  derivation, past typecheck, past lint, past 7,456 tests. Running the thing is what caught it,
  and then caught the first FIX too, which quoted `//` in backticks and closed the template.

  Nineteen checks in five sections. Its refusal case turns on OWNERSHIP: a refused publish
  clears the roles on exactly the rows that run replaced — the ids it recorded as it replaced
  them — and leaves every other commander's standing. Ids rather than a `computed_at` range,
  which looks like the same rule and is weaker: a range also covers a CONCURRENT build's rows,
  so a refusal keyed on time would clear that build's freshly derived roles and leave its
  support lists without targets. The probe plants a sentinel on each side, because one on the
  owned side alone cannot tell a correct clear from a blanket one. Two of them need a state no database here carries, so the
  probe BUILDS it: a header that is not `ok` while still carrying support cards. The derivation
  reads `commander_support_cards`, and the index loop leaves a degraded header and its previous
  cards in place — so without a restriction those stale commanders count toward a floor whose
  denominator is `ok` alone, and a run reaching well under 90% of the current `ok` commanders
  passes it. Every row on staging and local-dev is `ok` and `degraded` is never written, so
  nothing would assert that rule otherwise; with the restriction reverted the run reads
  `written: 3280` against 3,279.

  It reaches the refusal by RAISING the denominator rather than
  lowering coverage: rows with `synergy_state = 'ok'` and no support cards count in `ok` and
  derive nothing, so enough of them tips the floor.

  **It stamps every commander row it inserts and sweeps its own debris on the way in**, because
  a mutation run behind it was killed part-way through and its `finally` never ran, leaving a
  fixture row that inflated the next run's `ok` count. A STAMP rather than a shape: "an ok
  commander with no support cards" is exactly what section 2 has to create, so sweeping on that
  would be a script that deletes a real row the day the catalog produces one. The pair sentinel
  carries no stamp — `commander_pair_support` has no prose column — so it is ANCHORED on a
  stamped commander id and swept by key, which is the same rule rather than an exception to it.

  Like `probe:catalog-stamp` it cannot scope itself to a fixture user: the pass operates on the
  whole table by design. So the four role columns on every commander and pair row are captured
  first and restored wholesale — restored, never re-derived, since re-running the pass would
  leave the table holding this script's output rather than what it found. Point it at
  `local-dev` or a scratch Neon branch, **never production**.

- `pnpm probe:pair-index` proves the Commander index's partner-pair sweep against a real
  Postgres, by driving the real `loadPairs` and the real `buildCommanderIndex`. **It sends no
  EDHREC traffic and makes no writes**: the pair fetch, the pair write, the role pass and the
  score clear are all injected, and the commander walk is handed no commanders. The only reads
  are the catalog and `decks`.

  The index used to fetch only pairs someone had built — one pair row on staging against 3,380
  single commanders — so Change commander's "Change pair" offered nothing. It now sweeps every
  legal pair: `canPair` over `partnerAbility`, among cards that pass `isCommanderCandidate`,
  which was 1,717 pairs as of 2026-09-25 (1,653 of them generic `Partner` × `Partner`) and 2,159
  on staging once Doctor's companion joined (2026-10-11), plus every pair a deck holds. Backgrounds
  are out, because `canPair` does not form them. The probe checks that the sweep holds a Doctor
  and companion pair, because only the loader's SQL prefilter (the companion's text, the Doctor's
  type line) can drop them.

  The unit suites prove the rules over hand-built cards and the pass over an injected list.
  What only a database answers is the join between them: whether the loader's SQL prefilter
  hands `legalPairs` every partner card, whether that clears `LEGAL_PAIR_FLOOR` (1,500) on the
  real catalog, and whether the pass over ~1,700 real pairs skips a resumed pair and trips
  the 5% attempted-pair floor where the unit cases say. Every kind is found by reading each
  pair's own text rather than by name, so a rotated card does not rot the check.

  **One half measures nothing on local-dev, and the probe says so.** A refused sweep must
  still return the pairs decks hold; local-dev holds none, so "kept exactly the built pairs"
  is true of an empty list either way. The probe prints `n/a` there and counts nothing, and
  that half is pinned by `choosePairs` in `pair-enumerate.test.ts`, which fails when a refusal
  drops the built pairs.

  Mutations: narrowing the prefilter to `Partner with` fails the floor and the kinds check; removing
  the enumeration floor fails the refusal check. Point it at `local-dev` or a scratch branch.

- `pnpm probe:printed-in` proves that `Printed in`'s two readers are one rule, against the real
  catalog. The rule is decision 9's: a card is printed in a set when ANY of its printings is.
  Help me choose asks it in SQL through `printedIn(oracleId, codes)`, and the commander lanes
  test rows they already hold against an index, `loadCommanderPrintings`, that each page crosses
  with the rows it ships. The unit suite proves the emitted SQL and the index's shaping over
  hand-built rows. Only a database answers whether they AGREE, so the probe counts up to twenty
  sets both ways (the ten busiest and the ten newest, less any on both lists), plus a card printed in two sets matching
  either, two sets taken as the union, case, and an unknown code. Every fixture is found by query.

  The index covers the commander candidates by the ranking's own `isCommanderCandidate`, and the
  probe checks that too: a legendary type-line shortcut leaves out the cards that only SAY they
  can be your commander, and a Printed in selection then hides them whatever their printings.
  With the read narrowed back to that shortcut, three checks fail (`index 3860, catalog 3866`).
  With the predicate's correlation broken to `pi.oracle_id = pi.oracle_id` it reads every
  candidate in every set and fails three more. It makes no writes, so it can point at staging.

- `pnpm probe:themes-filter` presses `Themes ▾` on `/commanders/discover` (or, with `PROBE_LANE=owned`, on For you at `/commanders`) at 390x844 and 1300x900
  (#159, build T2). At 1300 it opens the rack's popover; at 390 it presses a pill in the filter
  sheet, reads the six-pill cap and the `All N themes` row, and opens the whole list as a second
  layer that must leave the sheet inert and close alone on `Back to filters`. It picks the enabled
  theme with the most rows by ASKING THE PANEL. It then asserts `?t=`, the chip, that the result line
  holds exactly the count the option promised, that every row on screen carries the theme in
  `commander_support.tags` at the floor (the DATABASE, never the index the page shipped), that the
  row's sentence leads with the pick, and that removing the chip gives the rows back. Two themes
  with All must write `tm=all`, and every row must then carry both. With the control omitted (the
  `themeOptions` prop dropped), it fails at 390 (`0 pills`) and at 1300 (no trigger). It writes only
  the account's About row, captured and restored. Point it at `local-dev`, **never production**.
  A cold webpack dev server compiles slowly, so its first goto waits up to 120 s.
- `pnpm probe:printed-in-lanes` presses `Printed in ▾` on `/commanders` and `/discover` at
  390x844 and 1300x900 (filter-chassis decision 9). At 1300 it opens the rack's popover. At 390 it
  opens the filter sheet, then the set list as a SECOND layer over it (decision 23), and asserts the
  sheet goes inert under that layer and that Done closes the layer alone. It picks the enabled set
  with the most rows by ASKING THE PANEL, so the fixture follows the account rather than a set name.
  Then it asserts `?p=`, the chip, that the result line holds exactly the count the option promised,
  and that every row on screen is printed in that set. That last one is checked against the
  DATABASE (card names and flavor names), never against the index the page shipped, which would
  only prove the index agrees with itself. Removing the chip must give the rows back.

  Its last walk is the owned lane's one fix, with Printed in as one candidate beside the pips. It
  tries color sets until the lane empties with the set lit, then asserts that pressing the named
  `Drop …` returns what the sentence promised. With the owned lane's set filter taken out of the
  view, three checks fail at 390 (`194 shown, option said 39`). It writes only the account's About
  row, captured and restored. Point it at `local-dev`, **never production**.

- `pnpm probe:edhrec-snapshot` proves How it works §5.2 against a real Postgres: the live half of
  the app and the commander index read ONE EDHREC snapshot per commander. The index scores a
  commander from its own fetch, and the live readers read `edhrec_cache` under a 30-day TTL, so
  before this one commander could show figures from two snapshots a month apart. A cached page
  fetched before the index fetched that commander is now RETIRED: `readEdhrecCache` joins
  `commander_support` in its one SELECT and hands back the index's stamp (`computed_at`) beside
  each row, and `resolveEdhrecData` refetches a retired page even inside the TTL (`cacheRowRetired`).

  **The marker is per commander and already on both databases.** The index build stamps
  `computed_at` when it writes a commander, and `db:copy:index` carries the column to production
  exactly, so production needs no ledger row of its own to know when its index changed. **A retired
  row is never deleted**: it stays the stale-on-error fallback when EDHREC cannot be reached.

  It calls the real `readEdhrecCache` and `resolveEdhrecData` with `fetch` stubbed (a counter that
  serves a fixture page, or fails), over two real indexed commanders and one card the index does
  not hold: a current page served from the cache, a retired one refetched and stored past the
  stamp, the TTL alone for an unindexed commander, a retired page served when EDHREC is down, a
  copy landing (the stamp moved past a current page), and a retired page EDHREC confirms is gone,
  which answers absent rather than the older snapshot while a throttle still serves it. A cleanup
  step that fails counts as a failure, so a run that left the branch changed never passes. Five mutations fail it: the cutoff dropped,
  an unindexed commander treated as indexed just now, a retired row treated as gone, and the stamp read off the wrong
  table, and the confirmed-missing branch removed. It writes those rows' timestamps and puts back the exact text it read, in a `finally`;
  through a `Date` they would come back shifted by this machine's zone, because both columns are
  `timestamp` without one and Drizzle stores UTC. **Scratch branches only**: the database must
  report `PROBE_SNAPSHOT_BRANCH`, and staging, production and local-dev are refused by id.

- `pnpm probe:fill` proves `planFill` against a real Postgres and the real catalog — fourteen
  checks in seven sections, one per rule the fill gained when it stopped building to four
  asserted constants.

  Every rule is unit tested against a hand-built pool, and a hand-built pool is exactly what
  cannot answer these. Four checks turn on facts only the CATALOG holds — which cards are
  `modal_dfc` against `transform`, which land-backed spells exist at all — and two more on a
  skeleton assembled from five reads down a four-rung chain. A fixture stating those facts
  would be asserting the answer it was built to check.

  **It writes a composition sentinel and restores it**, for the reason `probe:bracket` writes
  its own: local-dev carries no composition columns at all, so without one the skeleton has a
  single reachable state and six of the seven sections are asserted by nobody. The sentinel's
  land count is deliberately NOT 37 — the whole of check 1 is that the measured figure replaced
  the asserted constant, and a sentinel of 37 passes on a build that never read the skeleton.

  **Three defects in the probe itself, each found by running it, and each the same shape — a
  fixture chosen by what a query matched rather than by what the code under test would say.**
  Its ramp creature came from `oracle_text ilike '%search your library for a%land%'` and drew
  `Spider-Bot`, which `classifyRoles` gives NO role, so the tie-break case measured an artifact
  beating an ineligible card. Its `limit 1` queries carried no `order by`, so the fixture
  changed between runs. And a fixture left at the pool's own inclusion sorts wherever it sorts
  — the body is 99 slots and the card was never reached, reporting "never placed" about a build
  that was working. Fixtures are picked THROUGH `classifyRoles` now, ordered, and weighted.

  **Check 6 tested nothing for its first three runs.** It passed `skeleton: null`, which
  bypasses the flat fallback rather than exercising it, so removing that fallback failed
  nothing. It nulls the sentinel's four role columns and reloads instead — the state of every
  commander on a database indexed before the role pass — and asserts the TYPE chain still
  serves beside it, since a fallback dragging both would pass a check watching only the roles.

  Seven mutations for seven sections, all seven fail: `landTarget` back to the flat 37, the
  type tie-break removed, `playableAsLand` reduced to a type-line test, `castFaceText` out of
  the fill, the residual ignoring its ranking, the flat fallback removed from the skeleton, and
  `layout` dropped where the land-capable count reads it. Point it at `local-dev` or a scratch
  Neon branch, **never production**.

  **Sections 9 to 14 are the staples step and the inclusion band** (H25, Hugh's rulings of
  2026-10-03). The fill seeds the deck's `format_staples` staples before its role pass: universal
  first, then the identity condition's rows at `avg_inclusion` 50 or more, at most 10 nonland, never a
  Game Changer, and only universal ones for a colorless, four- or five-color deck. A land staple
  goes to the land sweep, which takes it first. The tie-break may no longer hand a slot to a card
  more than 10 inclusion points below the one under the cursor, or with no figure at all: that is
  what built every ramp slot for Omnath, Locus of Creation out of zero-inclusion dual-role cards. The
  staples are read from the real table through `loadFillStaples`. Two states no database here
  carries are BUILT: no Game Changer reaches the bar today (the highest reads 30.4), so section 12
  raises one past it as a sentinel and restores it in the `finally`; and no offered staple costs
  $20, so the budget is set just under the dearer staple's own price. The three-color identity is
  derived from the `count:3` row it checks, since that bucket pools every three-color identity.
  Nine more mutations fail it: the band removed, the step removed, the condition ignored, the
  `count:3` fallback dropped, staples placed past the gate, the Game Changer exclusion removed, land
  staples placed by the step, the slot limit ignored, and the allow-list ignored. The last one
  passed until section 14 put Sol Ring IN the scoped pool: left out, it dropped for want of a
  candidate whether or not the list was read.

- `pnpm probe:view-flash` proves a cold desktop `/collection` draws its real view from the
  server: at 1300x900 on the slow profile (Slow 4G and a 4x CPU throttle, `measure:load`'s), rows
  are never laid out before the grid. The server could not see a reader's width or stored view, so
  it drew rows and the grid replaced them at hydration, on every cold desktop visit. Two cookies
  now carry those facts (`src/components/ui/view-cookie.ts`, parsed to a closed set, anything else
  absent), and a visit with neither draws both views split by CSS until hydration picks one. An
  init script stamps the first LAID-OUT frame of each view, so the CSS split's hidden rows never
  count. Three cases, each from exactly the cookies it names: `bare`, `stored`
  (`collection_view=grid`) and `hinted` (`collection_wide=1`). The selectors are the two views'
  root classes, and a case where the grid never lays out FAILS rather than passing about nothing.
  Run against main, all three fail (rows on screen 4.1s to 7.8s before the grid, under load). It
  prints each case's median hydration, read on a quiet machine, for the before/after. Makes no
  writes; point it at a server for the worktree under test.

- `pnpm probe:grid-art` proves the `/collection` grid asks only for the art it can show, at
  1300x900 and at 390x844 with `?view=grid`. The tile's art was a CSS background, which a browser
  fetches for every rendered element on screen or not, so the grid asked for all 200 windowed
  tiles' `normal` images at once. It became a native `loading="lazy"` img, which still starts on
  the HTML parse, and once the server drew the grid (`?view=grid`) ~2.4MB of art landed before
  hydration on the slow profile and held the page at ~20s. Since the list payload plan's PR 4 the
  /collection tile draws `HydratedImg` (`ui/hydrated-art`): the first `GRID_EAGER_TILES` (4)
  ask for their art in the server HTML and the rest wait until they come within 600px of the
  viewport, which they can only learn after hydration. The deck page's tiles are still native
  lazy imgs. The probe counts the Scryfall requests the page made, never an attribute, and holds
  them under half the window.
  It also reads the first tile's art as painted, `cover` and centred, under the 1px inner edge,
  which moved onto an overlay because an inset shadow on the art box would paint under its img.
  And every tile brought into view must paint. `probe:printing-pick` and `probe:card-art-corners`
  read the grid's art through the img since, scrolled in and loaded first.

  **The deck page's Card view and its Consider shelves are walked too**, and their tiles draw
  art the same way since the follow-up: a 99-card deck asked for every card's `normal` art at
  once, and an expanded shelf for every candidate's. The Card view is counted from the press,
  because the chosen view lives in localStorage and a fresh context opens on the List view, which
  asks for card images of its own; the shelves from their `Show all` presses. Only the tiles' own
  images count, since the deck page also asks for its commander's art. The limit is three
  quarters of the tiles with art rather than half: at 1300 the tiles are small enough that the
  lazy distance reaches 51 of 88. With the background build put back, all ten Card view checks
  fail (88 of 88 asked). The shelves skip the request count: a shelf's first tiles load before its
  `Show all` starts the count, so it reads 14 for the background build against the lazy build's
  20 and would pass over it; their eight img checks are what fail. Every surface's last check is
  that every tile brought into view PAINTS, read off the imgs rather than counted as requests. The deck walked is the account's first on `/decks`, or `PROBE_DECK`.
  `probe:mana-symbols` and `probe:printed-name` read a tile's art as either form. Makes no
  writes.

- `pnpm probe:payload` holds the big list payloads to budgets, over EVERY account in the database
  it is pointed at: `/discover` and the `/commanders` owned lane against 1.6MB of the data cache's
  2MB per-entry ceiling (an entry over it is silently never stored), and since the list payload
  plan's PR 2, `/collection` twice. Its CACHE ENTRY (`packCollection`, the list `cacheForUser` stores: columns under brotli; 1.83MB at 24k cards, where gzipped rows were 2.92MB) is held to the
  same 1.6MB. Its SHIPPED WIRE (`encodeCollection`: columns, each deck a claim names crosses once, each image
  as its Scryfall id and stamp) is held to 1.25MB, a little over the 1.129MB (228.8KB gzipped) the
  staging-shaped account measured when it landed. The wire budget fails on the pre-trim shape
  (1.439MB with each card's full availability). Makes no writes.

- `pnpm probe:cuts-state` proves Proposed cuts' state read and verdicts against a real Postgres,
  with NO model call: a run is written the way `runProposedCuts` writes it once the model has
  answered. It clones the first over-100 deck it finds (or `PROBE_CUTS_DECK`) under a per-run
  user id and deletes the clone in a `finally`; `local-dev` or a scratch branch only, never
  staging (it writes). It asserts `readCutsState` (newest run, newest ok run and its items as one
  instant, a failed re-run leaving the last ok cuts standing), that Cut removes one copy and stores
  the undo snapshot, that Undo restores exactly and refuses over a moved deck, that a card locked
  after the run is refused at Cut and the commander is refused, the re-offer rule (a cut from a
  result re-chains the run's fingerprint; an unchained edit leaves it stale), that a second cuts
  run on a deck is refused and a failed run refunds (it proved Stop's refund until Stop was
  removed, 2026-10-12). It also proves History's re-review: a run named by
  id is read with its own cuts while a newer ok run stands, never for another reader; each cut
  reads `inDeck` and `locked` live; in review a cut over a moved list is taken and undone, while a
  locked card and a card that has left are still refused, and a review Undo whose card has since
  become the commander refuses. It preloads `scripts/lib/no-next-cache.cjs`, because
  `readProposedCuts` reads through `unstable_cache`, which raises outside a request.

- `pnpm probe:tuning-v2` proves Suggested changes v2's run and its one apply against a real Postgres migrated to 0185,
  with no browser and no model: `TUNING_V2_STUB_DELAY_MS` turns on the staged stub, which streams canned lines a call
  at a time. Per-run users and colorless fixture decks, deleted in a `finally`; `local-dev` or a scratch branch only (it
  refuses production, staging and an unknown branch by `neon.branch_id`). It asserts that a deck at 99 or 101 is refused
  with no unit held; that the additions are saved and readable while the run is pending, before any cut, and that the
  run settles ok and spent with each list at its ask; that the same request asks to confirm that run; that apply 3 + 3
  keeps the deck at 100, a repeat of the same press writes nothing, and undo returns the exact list with the lines open
  and still picked; that unequal counts are refused; that a second set from the same pool undoes on its own; that per-card apply and dismiss refuse a v2 line; that a pick
  is saved only for its own reader; and that an owned-only run saves no addition the player does not own. Every charge
  and refund row of spec §9 and plan P4 is `charge.test.ts`'s and `engine.test.ts`'s, because the stub cannot fail a
  call. It preloads `scripts/lib/no-next-cache.cjs`. Its first run caught the stub answering N lines where each call
  asks ceil(1.5N).

- `pnpm probe:mana-trade` proves Improve my mana's trade write and its Undo (`src/lib/tuning/mana-trade.ts`)
  against a real Postgres migrated to 0098, with no browser: a white-green fixture deck under a per-run user,
  deleted in a `finally`; `local-dev` or a scratch branch only (it writes, and refuses production, staging and
  an unknown branch by `neon.branch_id`). It asserts that a list keyed before the lock and moved since is
  refused with nothing written, that another player's deck is refused, that an apply takes one Plains out and
  one Forest in with one snapshot, that another player cannot undo it, that Undo restores exactly and a
  second Undo refuses, that Undo refuses over a deck that moved since the apply and succeeds once it is back,
  and that an apply prunes the player's day-old snapshots. Its failure path was run: dropping the under-lock
  list check fails the first three checks.

- `pnpm probe:fits-read-state` proves Find a deck read's store and press against a real Postgres,
  with NO model call: the read runs on its stub (`FITS_READ_LIVE` unset), which the ledger prices at
  nothing. It asserts that a press reserves one unit with its pending row, that a second press for
  the same reader and card is `in_flight` and reserves nothing (the partial unique index), that a
  read that held up spends its unit and a failure refunds it, that a write to a settled read
  changes nothing, and that a pending read past `FITS_READ_REAP_MS` is reaped and refunded. Then,
  end to end on a real reader's decks (`PROBE_FITS_USER`, default the local fixture account), that
  the stub's read is stored as current and a second press is refused as `current`. It deletes every
  read and unit it wrote in a `finally`, and refuses staging and production by `neon.branch_id`:
  point `.env`'s `DATABASE_URL` at local-dev or a scratch branch. Run 2026-10-12 on a scratch copy of
  staging's decks: every check passed.

- `pnpm probe:tuning-optimistic` proves that a Tuning row's answer flips the row BEFORE its server
  action answers (Hugh, 2026-10-12), at 1300x900 and 390x844. It holds every `next-action` POST once
  a row is pressed and asserts what the row draws while held: a Cut on a reopened Proposed cuts run
  reads `cut`, stays cut once released, and its Undo puts the card back; a Reject on a reopened
  Suggested changes run reads `rejected`, and a FAILED action rolls it back with its refusal. Needs a
  running server signed in as `E2E_AUDIT_USER_EMAIL`, and `OPTIMISTIC_CUTS_DECK` /
  `OPTIMISTIC_SUGGESTED_DECK`, two of that account's decks with an ok deeper Proposed cuts run and an
  ok Suggested changes run in History. It writes one cut and undoes it in a `finally`, and it FAILS CLOSED:
  `PROBE_BASE` must be a server on this machine, and the database the worktree's `.env` names must not
  report the production or staging branch by `neon.branch_id` (exit 2 before signing in).

- `pnpm probe:tuning-settings` proves that a "Kept for this deck" choice in Suggested changes holds
  from the press, through its save and after it (Hugh, 2026-10-12: "Cards to add" flipped back to
  "Any card" for a moment, because the save's ack cleared the field's hold before the page's facts
  caught up). At 1300x900 and 390x844 it presses "Only cards I own" with every `next-action` POST
  held, asserts the choice reads at once, releases the save and samples the toggle every 50ms for
  8s, failing on any frame that reads "Any card"; then it checks the deck stored the choice and
  presses back the same way. Needs a running server signed in as `E2E_AUDIT_USER_EMAIL` and
  `SETTINGS_DECK`, one of that account's decks with Suggested changes offered. It writes the deck's
  owned-only limit and restores the stored value and `last_edited_at` in a `finally`, and it FAILS CLOSED the same way
  as `probe:tuning-optimistic`.

- `pnpm probe:cuts-panel` draws Proposed cuts in a real browser at 1300x900 and 390x844 against a
  running server (`PROBE_BASE`, `next start` preferred; `PROBE_WIDTH=390` runs one width,
  `PROBE_SHOTS=<dir>` saves the panel). It clones an over-100 deck under the audit account (a
  persistent Clerk dev user), writes one ok run with three cuts through the real run store, and
  deletes the clone, its runs and ONLY the ledger rows it created in a `finally`. `local-dev` or a
  scratch branch, never staging (it writes). It proves what jsdom cannot lay out: no overflow, `Look
  deeper` and `Cut`/`Keep` 44px tall on a phone, the count rows drawn, the Suggestion tag on every
  line, and that a Cut collapses its row without the offer returning. The same flags must be given
  to the server and the probe (locks are in the fingerprint).

- `pnpm probe:tuning-tab` (tool discovery B2) presses the deck page's tab row at 390x844, 820x1180 and
  1300x900 on the audit account's first deck: a Tuning tab and no Consider tab; pressing Tuning draws the
  hub in `#panel-tuning` with Consider as its first tile; pressing Consider draws its list in the hub;
  Analysis carries no hub; and the retired `?tab=consider` arrives on Tuning with Consider open. Read
  only, loopback `PROBE_BASE` only. On main the first check fails: there is no Tuning tab.

- `pnpm probe:tuning-about` (tool discovery B3) presses the Tuning tab and then the ? at 390x844 (the
  header's) and 1300x900 (the rail's): About opens on `/about/decks#tuning`, a section named Tuning that draws
  the Suggested changes, Proposed cuts and Mana Balance labels (still keyed `decks/analysis/*`), and the
  Analysis section draws none of them; the ? on Analysis still opens `#analysis`. Read only, loopback
  `PROBE_BASE` only. On main the first check fails: Tuning read as Analysis, so the ? landed on `#analysis`.

- `probe:tuning-hub-stays-put` (retired with tool discovery B2): it held the Tuning hub still on the
  Analysis tab through an Analyze press. The hub now has its own tab, so the two never share a screen.

- `pnpm probe:refused-log` proves the refused-call log (`docs/agents/payments.md`, "The refused-call log") against a real
  database. It spends a made-up player's free allowance, then refuses a run inside a transaction the caller rolls back,
  and checks that exactly one `refused_model_calls` row survives, that a second refusal within five minutes for the
  same feature adds none, that another feature adds one, and that the table holds no column beyond the player, feature,
  source, cause, limit and times. It WRITES, so `PROBE_DB_BRANCH` must name the scratch branch `DATABASE_URL` reports
  (never staging, production or local-dev), the scratch branch must already have migration 0295, and it removes its own
  rows in a finally. Run it on a scratch branch at 0.25 CU and delete the branch after.

- `pnpm probe:purge` proves the account purge (`purgeAccount`, run by the Clerk `user.deleted` webhook) against a real
  database. It builds an account with friends (as inviter and as redeemer), a pod it owns with two members, a
  membership of a friend's pod, spare grants, a folder, a deck with cards, a version, a game and a note, a
  collection, a wishlist line, preferences, a model call with a row pointing at it, an admin event about it, an invite stock, a
  waiting invite, and the invite tree on both sides of it (invited by a friend, inviting another); purges it; and then
  searches every text column of every table (read from `information_schema`) for the account's id BY VALUE, with
  no list of account columns, so a table the schema scan missed would still show. It proves no column names the account afterwards, the deck's children went by cascade, the owned pod
  passed to the longest-standing member, the invite tree stands with the account's side of each edge set null, a friend's pod, friendship and collection stand, the friend's stamp
  moved, the account's own stamp row did not come back at commit, a purge racing a friend's unfriend over shared
  pods settles five times out of five, a purge racing a redemption of its own invite (held mid-way) waits and
  leaves nothing, a purge racing the account's own write (a held collection row) waits and leaves
  nothing, a purge racing a friend adding it to a pod created after the friendship (the pod and
  the friendship row held mid-add, as `addMember` holds them) waits and leaves nothing, and a second purge deletes nothing
  anywhere (rows, social counts and the stamp all zero). It WRITES and
  DELETES, so it fails closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging,
  production and local-dev are refused by id. Mutation-checked: without `set constraints all immediate` the stamp
  row comes back and two checks fail. It then proves the TOMBSTONE and the sweep: `recordDeletion` (called before the purge, as the webhook does) wrote the id's hash
  (never the id as its key), the raw id and the time; a write landing after the purge is erased by
  `sweepTombstones`, and the young tombstone keeps its raw id and its time; backdated past its day, the next sweep
  re-purges once more and sets the raw id null, after which no column holds the id. `probe:purge`'s
  column search skips `account_tombstones.clerk_id` for the day it is held, and checks it by name instead.
  It also proves the purge UNLINKS the account from a friend's game log (a seat naming it as an opponent): the row
  stands with its snapshot, and its friend and deck links go null. Mutation-checked: without the unlink the
  by-value search finds `deck_game_opponents.friend_user_id`.
- `pnpm probe:payments-ledger` proves paid credits in the allowance ledger (payments plan, PR L) against a real
  database, through the real `reserveModelCall`, `settleModelCall`, `readAllowance` and `purgeAccount`: with no lot a
  player reserves exactly as before payments; the free allowance is spent first, then plan lots, then pack lots; a
  refunded run and a reservation stranded past its TTL give the credit back to the lot that funded it, and a late
  success on the stranded run is refunded; an expired plan lot and revoked units fund nothing; two concurrent presses
  at a balance of one reserve exactly once; a paid run never counts toward the free window; every press gate
  (`hasCredit`, intake's `closedBy`, the synopsis's `wouldSpend`) reads a lot through the real `readAllowance`, open
  while it holds a credit and shut once it does not; a group's paid limit (admin plan A1) refuses the run past it,
  `readAllowance` names it, a limit lowered below today's count stays shut with a time back, and a member moved
  mid-day to a group without one takes the default 20; an admin's gift through the real `grantGift` writes one lot and
  one `credits_granted` event for a double submit, is counted by `readAllowance` and `heldCredits`, is spent after the
  plan lot and before the pack, is no purchase history row, cannot carry an expiry, and is purged; and the purge takes
  the lots and the runs naming them. It WRITES (case n also its own `flag_groups`, case o `admin_events` it deletes), so it fails closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL`
  reports, and staging and production are refused by id. Mutation-checked seven ways (the window's lot filter, the
  per-player lock, the plan-before-pack order, a refunded run read as spend, `hasCredit` reduced to the free
  allowance, `readAllowance` ignoring the group's paid limit, a gift ranked before plan lots); each fails it.
- `pnpm probe:precon-add` proves adding a precon to a collection against a real database, through the real
  `addPreconForUser`, `applyCollectionChange` (revert) and `preconAddedOn`, on Multiverse Reforged:
  - one add writes the box's 100 copies at its own printings, Jace and Nissa as foil, as one `precon:<file>` History
    entry, and marks the precon's tokens owned under that entry;
  - a token already held by hand stays a hand mark and is not counted as marked;
  - a retry with the same action id writes nothing more;
  - a second add adds a second box and marks no token;
  - reverting the second keeps the first's tokens, and reverting the first clears them, keeps the hand mark and empties
    the collection;
  - `preconAddedOn` reads the add, and null once it is reverted.

  It WRITES under a per-run account it purges, so it fails closed: `PROBE_DB_BRANCH` must name the branch
  `DATABASE_URL` reports, and staging and production are refused by id. It needs a branch migrated to 0117 and
  holding precons ingested after 0116. Mutation-checked: with the revert's `syncPreconTokens` removed it fails f, g and h, and with `standingIds` ignoring revert chains it fails g.
- `pnpm probe:precon-start` proves starting a deck from a precon against a real database, through the real
  `startPreconDeck` and `loadOpenPrecon`:
  - the edition switch's lists differ where the editions' printings do (Avengers Tower is MSH 260 in Regular and
    MSH 452 in the Collector's Edition), and where a Collector's Edition shares its plain printing (Final Fantasy's
    Cid, FIC 13) it reads that printing with every copy foil;
  - a started deck is committed as v0, the precon's own, holding the 99, whose list is the live one (no draft left
    over), and v0 records the pinned printing of a card held in two printings (Chromatic Lantern at FRC 54, never the MBC 73 the
    player prefers), which only a read inside the start's own transaction can see;
  - every card the box prints, commanders included, is pinned in `deck_printings` to the box's printing (Brainstorm
    and Arcane Signet at Multiverse Reforged's);
  - a Collector's Edition start pins the Collector's Edition's printings and records the plain edition.

  It WRITES decks under a per-run account it purges, after the same branch guard as `probe:precon-add`.
  Mutation-checked: without the pins it fails d and e, without the commit it fails c, and with the commit's
  printing read on the shared pool rather than its transaction it fails c.
- `pnpm probe:precon-unowned-pins` proves a precon started without "I own this precon" draws one printing on every surface,
  against a real database (`PRECON_PINS_PROBE_URL` and `PRECON_PINS_PROBE_BRANCH`, a scratch branch: it writes decks under a
  per-run user and purges them). Goblin Storm and Wretched Ranks: the deck page's commander art and printing equal the tile
  reader's and the box's pin, every pinned list card draws its pinned printing, and the box's foil (Wretched Ranks'
  commander, a Collector's Edition's cards) carries the film, and the `printingPicks` payload card details open on names the pin for every pinned card
  (check e; red on main in a scratch-branch run: 79 of 79 missing for Goblin Storm; the UI path is not probed). Red on main (the page drew the oracle printing and no film).
  The scratch fixture needs those precons' `scryfall_id` and `foil_quantity` rows, which `local-dev` lacks for newer sets.
- `pnpm probe:precon-start-owned` proves "Start with this precon" with "I own this precon" selected, against a real
  database, through the real `startPreconOwned`, `loadDeckBuyRows` and `applyCollectionChange` (revert), on Hugh's own
  overlap: two older committed decks list Arcane Signet, Command Tower, Sol Ring and Swords to Plowshares and hold none,
  then Multiverse Reforged is started with the box:
  - one transaction writes the box's 100 copies, the deck (committed as v0, linked to the add) and one History entry;
  - the new deck owes nothing, and the older decks stay short of all four: the box's copies are reserved to the new
    deck, a copy each, so seniority never hands them to an older deck;
  - History's "Went to" for each of the four names the new deck alone;
  - a retry under the same action id lands on the same deck and writes nothing more, and an id another add used is
    refused;
  - each token the box holds and the deck makes shows the box's own printing (`deck_token_printings`, through
    `writeDeckTokenPrintingIn`), and is held; a plain start pins a box's tokens only once they are held;
  - reverting the add (after its short warning is confirmed) releases the reservations, and the older decks are
    still short.
  - production's shape (2026-10-14), under a second account that already holds one copy of each, which the senior
    older deck holds while the junior one is short: "Went to" still names the new deck alone, and the revert's short
    warning names the new deck alone, since the junior deck was short before the start and stays as short.

  It WRITES under a per-run account it purges, after the same branch guard as `probe:precon-add`, on a branch
  migrated to 0119. Mutation-checked: without the reservations the new deck owes 16 cards and "Went to" names the
  older decks (Hugh's symptom), failing b to e; without the revert's release it fails h; with "Went to" granted
  against the reservations the start itself wrote it fails l, and with the reservations dropped before the revert reads
  its "before" it fails m (both Hugh's symptoms on production, 2026-10-14). Case i needs `precon_tokens`, which a
  branch whose precons were ingested before the token columns lacks.
- `pnpm probe:draft-wants` proves card details' "In your decks" names every deck that WANTS a card, drafts
  included (Hugh, 2026-10-20), by calling the real `loadCardDetail` and `loadDraftWants`. A committed deck with the card
  only in its draft is a draft want (`in the draft`), never a claim; a card in the version stays a claim and is never
  named twice; a proxied draft add, a basic land and another player's deck are never draft wants; a draft's moved
  commander is one. A card the reader owns NONE of still names every deck that wants it (`unownedAvailability`
  beside `draftWants`, with `availability` left unset), and one nobody wants reads as wanted by nobody (2026-10-21;
  dropping the unowned read or its `unownedAsZero` fails it). An unowned basic land is never read for wants (dropping the
  `isBasicLand` guard fails it). It writes under two per-run user ids and purges both, after the branch guard (`PROBE_DB_BRANCH`,
  staging and production refused by id). Run on a scratch branch from local-dev. Its first run (2026-10-21) passed,
  and three mutations of `loadDraftWants` each failed it: the version anti-join dropped (b), the user scope dropped (a,
  b, c, e, g), the proxy anti-join dropped (d).
- `pnpm probe:deck-own` proves the import's `I own these cards. Add them to my collection.` (no-collection entry plan,
  PR 1) against a real database, through the real `buildDeckImport`, `readDeckOwnLines`, `importDeckOwned`,
  `listHistory` and `applyCollectionChange` (revert), the steps `importDeck` takes with the box ticked:
  - one add writes the deck (its lines and its unresolved line) and the copies, as one History entry;
  - every line is added at the deck's count, at the list's named printing or else the card's default, the commander
    included and the unresolved line adding nothing; a card already held gains a copy;
  - History lists it as a Deck add titled `Added from <deck>`, by the deck's current name;
  - a retry under the same action id lands on the same deck and writes nothing more, and an id another add used is
    refused;
  - a deck write that fails inside the add (a commander the catalog lacks) leaves neither the deck, the cards nor an
    entry;
  - reverting the add takes back exactly its copies and leaves the deck standing.

  It WRITES under a per-run account it purges, after the same branch guard as `probe:precon-add`, on a scratch branch
  made from local-dev and migrated to 0128. Its mutation checks (the commander lines dropped, the deck written outside
  the add's transaction, the source left off) are listed in its header and are to be run on its first run.
- `pnpm probe:payments-webhook` proves the Stripe webhook's grant transaction (payments K1a) against a real database,
  through the real `fulfilCheckoutSession`, `readAllowance` and `purgeAccount`, with Stripe a stand-in whose
  `checkout.sessions.retrieve` serves a crafted Session and counts its calls: a paid Session for its own account
  grants one 40-credit pack lot and a `granted` payment record; a replayed event asks Stripe nothing and grants
  nothing; a second event for one Session and two concurrent deliveries of one event each grant once; a Session
  naming another account is refused with nothing written; a customer with no account is kept `unattributed`; a grant
  arriving while a purge holds the account's mapping waits and is kept `unattributed`, leaving no lot; and the purge
  takes the mapping and the lot and keeps the payment record. The signature half is the route's own test.
  It WRITES, so it fails closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging and
  production are refused by id. Mutation-checked five ways (the event row's conflict, the lot's conflict target,
  the attribution check, the mapping read without `FOR SHARE`, a payment-record conflict let through to the grant).
- `pnpm probe:admin-payments` proves the admin Payments tab (admin plan A2b) in a real browser at 1300 and 390,
  signed in as the audit account (the server's `ADMIN_USER_IDS` must name it and `ADMIN_ENV_LABEL` be set): the
  month bar, the four tiles (Paid, Tax, Net, Model spend) and the tab in the strip at both widths; then, at 1300,
  Grant credits gives the audit account 3 credits through the form, and the database holds exactly one new
  never-expiring gift lot of 3 and one `credits_granted` event with the probe's note, which a reload draws in Gifts
  and Credits granted. Then (A3), with a half-refunded pack payment, an open dispute on it and the account's buying
  paused all seeded, Paid says what was refunded, Disputes names the payment, and Let them buy names the open dispute,
  clears the block in the database and records one `purchase_block_cleared` event. The fixture and the account's own
  `stripe_customers` row are put back in the `finally`. It WRITES that lot and event, so it refuses anything but a scratch branch
  (`assertScratchBranch`) and deletes both in a `finally`.
  `PROBE_BASE=… PROBE_DATABASE_URL=… pnpm probe:admin-payments`, the server reading the same database.
- `pnpm probe:payments-reduced` proves `/credits` blocked and off (buying-credits U4, B1 and O4) in a real browser,
  signed in as the audit account, over every case of the payments switch (an account `flag_overrides` row, then a
  31-second wait for the switch memo), something held (a gift lot), something bought (a pack lot, fully revoked when
  nothing is held) and buying paused (`stripe_customers.purchase_blocked_at`): with the switch off and nothing held or
  bought the page is the not-found page (judged by what is drawn: the route streams, so its status is 200); otherwise
  the balances and Purchase history are drawn, the offers and every Buy only with the switch on and buying not paused,
  and the pause band only with the switch on and buying paused. The paused cases and the switch-off case are also
  checked at 390. It WRITES the account's lots (its own parked, every unit revoked and its paid lots standing as gifts
  for a never-bought case), its switch override and its customer row, so it refuses anything but a scratch branch
  (`assertScratchBranch`) and puts all three back, every column, in a `finally`. `PROBE_SHOTS=<dir>` saves the paused
  and switch-off pages at both widths.
  `PROBE_BASE=… PROBE_DATABASE_URL=… pnpm probe:payments-reduced`, the server reading the same database.
- `pnpm probe:credits-return` proves the Checkout return's read and the purchase history (buying-credits E1, E8, G5)
  against a real database, through the real `readReturn`, `listCreditHistory` and `fulfilCheckoutSession`, with Stripe a
  stand-in whose `checkout.sessions.retrieve` serves a crafted Session or throws: a paid pack Session of the viewer with no
  grant reads `processing` at the pack's size, and `added` at the GRANT's units once the grant lands; another viewer reading
  that Session id reads `none`, and a Session naming them under that id finds no grant of theirs; a Session with no or
  another `metadata.app`, an unknown pack, an unpaid status or a non-`cs_` id (Stripe never asked) reads `none`; a Session
  Stripe does not know reads `none` and any other error throws; the history is the viewer's lots newest first and none of
  anyone else's. It WRITES, so it fails closed: `PROBE_DB_BRANCH` must name the branch the database reports, and staging,
  production and local-dev are refused by id. `.env` overrides an exported `DATABASE_URL`, so the target is
  `PROBE_DATABASE_URL`. Mutation-checked twice (the `user_id` condition dropped from the grant lookup, the
  `metadata.user_id` check dropped from `decideReturn`).
- `pnpm probe:token-printings` proves which token printings a player holds (token printings TP1) against a real database,
  through the real `writeUploadTokens`, `syncPreconTokens` and `purgeAccount`, on fixtures of its own (two tokens and three
  printings under per-run ids, since local-dev holds no token catalog): a Replace upload writes each printing it read as an
  `upload` row beside the token's ownership row, an Add accumulates and adds, a later Replace removes every printing it does
  not read, a standing precon add's printing lands as a `precon` row and its revert takes it away, a deck keeps one pick per
  token, and the purge leaves neither. For a deck's pick (TP2) it proves the writer refuses another token's printing (held)
  and an unheld one, that `loadDeckTokens` pictures a held pick, that a row naming another token's printing written past
  the writer reads as no pick, that a pick the player stops holding is ignored and kept, and the action's two reads: the
  deck makes a token only through its own cards, and a set and number shared with an unheld sibling variant names the held
  printing. It WRITES, so
  it fails closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging and production are refused by
  id. Mutation-checked four ways (the Replace's delete of upload printings, the precon re-derive, the writer's
  printing-of-token check, the reader's join on the token).
- `pnpm probe:token-printing-persists` (`PROBE_TOKEN_FIXTURE`, `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server
  pointed at a SCRATCH branch made from local-dev) proves a deck's token printing pick survives the ways a player leaves
  the page (#3439), at 1300x900 and 390x844: open a token's details from the deck's Tokens group, pick another held
  printing, and the row repaints; after a reload the row and the details still show the pick, and so do they after a
  link out of the deck and Back, and after a fresh in-app navigation back. The fixture is a deck token the audit account
  holds two printings of, with distinct sets and numbers (`{ deckId, tokenId, name, def, alt }`, see the header). It
  WRITES the one token's pick and puts the default back through the picker in a `finally`, asserting the cleanup.
- `pnpm probe:token-peek-pick` (`PROBE_TOKEN_PEEK_FIXTURE`, the same environment) proves the token details carousel's
  neighbor peeks draw the deck's pick for that token (#3439), at 1300x900 (the desktop neighbor plates) and 390x844 (the
  phone peeks), by the Scryfall id in the art each peek paints: from one token's details, the next token's peek draws its
  deck pick, not the printing it falls back to unpicked; a pick made in the sheet repaints the row behind it without a
  reload; and from the neighbor's details, the first token's peek draws the new pick. Needs an engine: the peek's art is
  swapped once the carousel reads the neighbor, after the sheet opens. The fixture is a deck making two tokens, each with
  two held printings, the second already picked at its lesser one (`{ deckId, tokens: [...] }`, see the header). It
  WRITES the first token's pick and puts the default back in a `finally`. The mutation that fails it: build the neighbor's
  pick in `card-detail-provider.tsx`'s `plate()` from the deck's card picks alone
  (`deckPickFor(deckPrintingPicks, deckId, deckOracleIds, s.oracleId)`, the code before the fix); both peek checks then
  fail at both widths.
- `pnpm probe:clerk-ui-routes` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a local dev server) proves Clerk's prebuilt UI is
  fetched only by the documents that draw Clerk's challenge for suspicious sign-ups (`lib/auth/clerk-ui.ts`, Hugh
  2026-11-28), at 1300x900 and 390x844, from a network trace of each document load (requests to `/npm/@clerk/ui@`, the UI
  preload link and script tag, Clerk's UI constructor): signed out, `/` and `/sign-in` load none of it; signed in, `/`,
  `/decks` and `/collection` load none of it and keep the session, also across a reload; `/sign-up` and `/sso-callback`
  fetch it, and a Clerk UI component mounts on `/sign-up`. A real challenge cannot be forced on the development instance,
  so the bundle that draws it being loaded and working is what it proves. Needs an engine: the UI is fetched by Clerk's
  script after the document loads. Read-only (a Clerk session, no app write). The mutations that fail it: the layout's
  `prefetchUI` left off (the code before, so every route fetches the UI and the no-UI checks fail), and `prefetchUI={false}`
  (the `/sign-up` and `/sso-callback` checks fail).
- `pnpm probe:card-search` proves card search's reads (plan `2026-10-16-card-search.md`, PR A) against a real
  database: the ranked search puts a name starting with the query first, then a word starting with it, then any
  match, ties by name, at most 20; and the reader's signals are right for every case a row draws (owned summed
  across printings, a deck holding the card as commander, partner or list card, decks by name, an unmet wish marked
  and a met one not), while another account's copies, decks and wishes never reach them. It prints the ranked
  search's round trip and its database execution time for a 2-, 3- and 5-letter query (45 to 49ms on a
  branch of local-dev, 2026-10-16, under the plan's ~50ms bar, so no trigram index). It writes, so `PROBE_DB_BRANCH` must name the branch `DATABASE_URL`
  reports, never staging, production or local-dev, and it removes its two made-up accounts' rows in a finally.
- `pnpm probe:card-search-ui` proves card search's phone sheet (PR C) in a browser at 390 (`PROBE_BASE`; `PROBE_QUERY`, default `sol`): the header icon opens the sheet with the
  field focused, a result opens card details with Find a deck (the details are folded back, since "All details" is a
  rung of its own), and Back returns to the search with the query standing and focus on the row that opened it, then
  closes the search on the page, then reaches the route before. It walks that on `/collection`, again with two
  handovers before the Backs, and on a deck page, and checks Escape (clears the query, then closes, focus back on the
  icon). It writes nothing but
  the browser's own recent cards. `PROBE_SHOT` names a file for a screenshot when it stops.
- `pnpm probe:card-search-art` proves a card search result and the card details it opens draw the same printing (`PROBE_BASE`; `PROBE_QUERY`, default `Farseek`), at 390 and at 1300: the row's thumbnail and the sheet's art carry the same Scryfall id. The search read `cards.image_uri` while the sheet opened on `chainArt`'s printing; it fails on main. It writes no row.
- `pnpm probe:search-fixes` proves a press on each tool row (a suggested-changes row, the Stats row) lands off Home from Home's popover at 1300 and the phone sheet at 390, and that "No card names match." never draws under tool rows, against a server at `PROBE_BASE`. It writes no row (the About gate is marked seen and put back) and fails on main.
- `pnpm probe:search-opening` proves a tool row's mark and Opening state (tool discovery R12 Q19, Q20) at 390 from the sheet and 1300 from Home's popover, against a server at `PROBE_BASE`. The tile is 48px with a 28px wrench on the phone and 40px with 24px at 1300. With the navigation's RSC request held, a press keeps the search up: the row carries `data-ask-pending`, its tile is a spinner, its foot reads `Opening {name}…`, the other rows sit at 45% opacity, the listbox is `aria-busy` and the progress bar runs. Esc then closes the search while the page still arrives once the request is released; and with the request held past eight seconds the row comes back to rest and the `Couldn’t open` alert appears. It writes no row (the About gate is marked seen and put back). On main the tile is 40/30px and a press closes the search at once, so no row ever reads `Opening`.
- `pnpm probe:deck-picker` proves the deck picker (tool discovery R12 Q21, G28) at 390 from the sheet and 1300 from Home's popover, against a server at `PROBE_BASE` and the local-dev fixture account (needs a tool that two or more of its decks fit): an answer reads `Pick a deck · n can use it`, a press swaps the listbox for the picker (`Which deck? n of yours can use it.`, `Your decks, last touched first`, rows 64px on the phone and 54px in the dropdown), the field keeps focus, ArrowDown/ArrowUp walk the decks, Backspace and `‹ Answers` go back, and a deck press leaves that row Opening and lands on `/decks/{id}?tool=`. Writes no row. Fails on main: no answer offers a picker.
- `pnpm probe:home-search` proves Home's search panel (tool discovery E1) at 390 and at 1300, against a server at `PROBE_BASE`.
  It checks the panel, its 52px field and its starters; at 1300 that a press on the field opens the answers in place
  (the rail draws no second field), that a question is answered by a tool there, that Esc (twice: clear, then close)
  returns to the panel and that a starter types into the panel's field; at 390 that a press opens the sheet and a starter
  arrives typed. It writes no row (the About gate is marked seen and put back). Fails on main: Home has no panel there.
- `pnpm probe:home-fan` proves Finding the tools R13 at 390, 820x1180, 1180x820 and 1300x900: with three recent cards seeded in the browser's storage, the fan is one node, 28px from the panel's right edge and centred on it from `md`, the field starts right under the title and clears the fan, and the phone keeps the fan in the title row. `PROBE_SHOTS=<dir>` also writes one viewport PNG per size. Fails on main. Writes no database row beyond the About gate (put back).
- `pnpm probe:ask` proves Ask in the card search (tool discovery D) at 390 and at 1300, against a server at `PROBE_BASE`.
  It checks the field's placeholder, the starters' heights (44px phone, 34px dropdown) and that a press types its
  question, that a question about spare cards draws Find a deck under `Tools for this` in the one listbox, that ↓ ↵
  lands it, that a card name (`sol`) draws no tool, and that a question nothing answers draws the nothing-matches
  state with `Every tool, in About` linking `/about`. It writes no row (the About gate is marked seen and put back); a
  server on main fails it at the first starter check.
- `pnpm probe:card-search-followups` proves card search's three staging follow-ups at 390 and at 1300, against a server
  at `PROBE_BASE` (`PROBE_QUERY`, default `sol`). It presses Close (or a press outside, on the desktop), Escape and Back with a query
  typed and checks each opens empty; it adds a card to the wishlist from card details opened from the search, on
  Collection › Wishlist, and counts the tiles behind before, after and after Remove; and it samples every animation
  frame from the press on a result until the card is up (the card's read slowed by 700ms) and fails on any frame that
  draws neither the search's frame nor a dialog. It marks the About gate seen and puts it back, and the wishlist leg
  writes one line for the audit account and removes it: run it on a scratch branch of local-dev, never staging. Each
  leg was seen to fail with its fix reverted.
- `pnpm probe:wishlist` proves the wishlist backend against a real database: the owner's lines with their owned
  count (summed across printings), that a write moves the owner's data stamp, that an unknown card and a quantity
  outside 1 to 99 write nothing, that a friend reads the lines with the card and the wanted count and no owned count
  or got, that a stranger, a forged or malformed public id and a former friend read nothing, that a line the
  collection reaches is hidden from every read (the friend's included) and deleted by the write that reached it
  (Social R2 G5), and that clearing and re-quantifying work. It WRITES, so it fails closed: `PROBE_DB_BRANCH` must name the
  branch `DATABASE_URL` reports, and staging, production and local-dev are refused by id. Mutation-checked:
  dropping the viewer predicate from the friendship join makes the stranger see the list.
- `pnpm probe:wishlist-long-name` proves a Wishlist deck box keeps its card count and "Open deck" whole beside a
  deck name too long for the band (#3440), at 390 and 1300: for a 120-character phrase and a 111-character single
  word, the count ends before the link, the link stays inside the band, the count sits on the link's line, the name is
  one line ending in an ellipsis, and the heading still carries the whole name. It renames one of the audit account's
  decks (`PROBE_DECK_ID`, with cards it does not own) and turns its wishlist sync on, then puts back the name, the
  deck's off-wishlist mark and the sync setting. It WRITES, so it fails closed: `PROBE_BRANCH` must name the branch
  `DATABASE_URL` reports, and `assertScratchBranch` refuses staging, production and local-dev; the dev server at
  `PROBE_BASE` runs on the same branch. Seen to fail with the fix reverted (6 checks: the name wraps and the count
  leaves the link's line).
- `pnpm probe:feed-store` proves the news feed's store (menu and Home PR 4, `src/lib/feed/`,
  `src/lib/social/feed-items.ts`) against a real schema: `setFeedKinds` stamps a kind's `enabledAt`, keeps it while the
  kind stays on, drops it when off and writes nothing (no stamp move) on an unchanged save; `recordFeedItem` writes only
  a kind that is on, once per dedupe key, and refuses a row naming the reader as the friend; `loadFeed` reads newest
  first inside 14 days, honors each kind's `enabledAt` (a kind turned off and on again does not bring back its old
  rows), reads a set arrival and never a BASELINE stamp, and drops a trade match the moment the friend stops sharing
  spares with the pod; both badges, with `markFeedSeen` and `markFriendsSeen` each writing only while an unseen item
  exists, moving only their own cursor and no stamp on a repeat; the purge deletes every row naming the deleted friend;
  and it prints the EXPLAIN of the read and the count. It WRITES, so it fails closed: the URL comes from
  `FEED_PROBE_URL` (never `DATABASE_URL`, which `env.mjs` overrides), `FEED_PROBE_BRANCH` (default the feed lane's
  scratch branch) must equal the branch the database reports, and staging, production and local-dev are refused by id.
  Two per-run accounts, purged in a finally, plus two `catalog_first_seen` set stamps it deletes by key. Its first run
  found the union refusing `uuid` against `text` (`friend_public_id`), which every unit test had rendered and passed.
- `pnpm probe:feed-writers` proves the news feed's three writers (menu and Home PR 5) against a real schema and the real
  catalog. PRICE DROP: the real wishlist write records `price_at_add_cents` as today's cheapest (the buy tag's figure) and
  a quantity change keeps it; `noticePriceDrops` backfills a line with no baseline (and does not tell it that run), tells a
  fallen line once under the card and ISO week with `price_noticed_at` set, tells nothing on a second run that week, tells
  it again a week on, and never tells a line whose kind is off, whose reader has the wishlist switched off, or which the
  collection reached. COMBO: a real counted two-card variant, card A then card B through `applyCollectionChange`, is told
  once, keyed on the variant and naming the card added; another copy tells nothing; combo off tells nothing; a
  `replaceCollection` that adds a pair tells it and not a pair it kept; a first fill of an empty collection tells nothing.
  TRADE MATCH: `noticeTradeMatches` tells a friend's spare of a wished card once (card and friend), writes nothing on a
  repeat or a cold instance's full read, and the feed names the friend by public id. Same target rules as
  `probe:feed-store` (`FEED_PROBE_URL`, `FEED_PROBE_BRANCH`, protected branches refused by id); two per-run accounts purged
  in a finally. The price job it runs reads every reader on the branch whose price-drop kind is on.
- `pnpm probe:answer-seen` proves an answer to the reader's own spare request is seen ONE BY ONE (small items item 3,
  `spare_requests.asker_seen_at`): two friends answer two asks, both are unseen on Your requests, the Friends badge and
  Home's count; opening one by its Home key (`loadAnsweredRequest`, then `markAnswerSeen`) leaves the other's diamond and
  takes exactly one off each count; a repeat writes nothing, a stranger's key names nothing, and the purge leaves none.
  Its accounts are per-run ids, purged in a `finally`. Point `ANSWER_SEEN_PROBE_URL`/`ANSWER_SEEN_PROBE_BRANCH` at a
  scratch branch of local-dev migrated to 0180; it refuses staging, production and local-dev by id. First run
  2026-10-28: 18 checks passed.

- `pnpm probe:trade-accepted-marks` proves an accepted trade commits its cards as a Yes does (`committedByTradeQuery`,
  `readCommitted` and `loadOfferMarks` in `src/lib/social/`). Per-run accounts: a viewer, a holder friend of the viewer, and
  a third friend of the holder's only. Checks the viewer's modal read (`loadCommittedCopies`), the Spares view
  (`loadFriendSpareList`: `committed` and `committedToReader`) and the Wishlist mark (Accepted, no request id), for a trade to a
  third friend (counted, never named in the payload), a trade to the viewer, and a trade from the viewer read as the friend;
  and that `open`, `rescinded`, `declined`, `withdrawn`, `traded` and `expired` each release the card and an unfriended viewer
  reads nothing. WRITES, so it needs `TRADE_ACCEPTED_PROBE_URL` and `TRADE_ACCEPTED_PROBE_BRANCH` of a scratch branch (staging,
  production and local-dev are refused by id); its rows are purged in a finally. Red on main: 7 checks fail.
- `pnpm probe:spare-requests` proves spare requests (G5, `src/lib/social/spare-requests.ts`) against a real schema and
  the real catalog: an ask is refused with the switch or friends off, for a stranger and for a card the friend holds no
  spare of, writing nothing; a landed ask is one open row and tells a holder whose kind is on (keyed on the request, naming
  the asker), and not one whose kind is off; a second ask for the card, to the same friend or another, is `asked`; only
  the holder answers, once; after a No that friend is `declined` and the next is asked at once; an ask fifteen days old
  leaves the holder's list, cannot be answered, reads expired on the asker's list and frees the card (the stale row
  written `expired`); two asks at once let one through; with the feed the holder's feed and Home badge carry a
  new ask and drop it once answered, the waiting count rises, survives a `/friends` visit and falls on the answer, and the
  asker's unseen answers equal what her list shows, clear on a visit (through the upsert, with no prefs row) and stay
  clear; an unfriend empties both lists and refuses every answer; the
  asker's purge deletes every ask on either side and the feed items naming them. PR 3a: a withdraw drops the ask from
  the holder's list, badge and feed and lets the asker ask again at once, a cleared No leaves the asker's list and still
  answers `declined`; Ask instead refused (no spare, a stranger, the same friend, the new friend's No inside the
  transaction) leaves the first ask open, and landed withdraws it; copies cap at the spare count and a deck that is not
  the asker's is stored null; a card kept back leaves the holder's list and badge together and reads `unavailable` to
  the asker, `stillNeeded` reads `unneeded`; a holder with no prefs row is told, marks Home seen through the upsert,
  turning the kind off writes `feed_kinds_declined` and stops new items, and turning it on again backfills nothing;
  `loadAskStates` serves exactly the payload's fields and never a Clerk id. It WRITES: `SPARE_PROBE_URL` and
  `SPARE_PROBE_BRANCH` are never defaulted, the branch must match `neon.branch_id`, and staging, production and
  local-dev are refused by id. Run it on a scratch branch off local-dev. Three per-run accounts, purged in a finally.
- `pnpm probe:invites` proves the sender's invite writes (plan `2026-10-16-invites.md` PR 2) against a real database,
  with Clerk STUBBED (no real invitation): every count, the invariant after every write, a press made while another
  write holds the sender's lock waiting and then finding none left (mutation-checked: drop the lock and it over-holds),
  Clerk asked with `notify: false` and the app's own invite mailed once (to the address, naming the sender, with Clerk's
  link), a Clerk refusal answered ok and kept holding, an indeterminate send answered `failed` (kept holding when its
  invitation cannot be ended, returned when it can), a Resend failure revoking the invitation and returning its invite,
  an unconfigured send refused before anything is held, a live QR re-shown with the same token and
  read by nobody else, a lapsed QR returning its invite, an unconfigured QR writing nothing, an admin Set, a group
  top-up that lowers nobody, a revoke and the history lines. It WRITES its own per-run ids only, and fails closed:
  `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging, production and local-dev are refused by id.
  The claim-cookie pre-bind: a well-shaped presented secret is bound as is (its hash stored), a retry after a lost first
  answer is a `wait`, and a malformed secret is replaced by a minted one (mutation-checked: always mint and it fails).
  PR 3 (the newcomer's backend) adds, with Resend and Clerk stubbed: Send code refused before anything is claimed when
  mail is unconfigured, a claim holding the SAME invite the QR held for 7 days, the 60-second resend cooldown, another
  browser refused, five wrong tries ending the row with its invite back, a proven claim handed over with
  `notify: false, ignoreExisting: true` (a reopen revoking the stored invitation and making a fresh one), an address
  with an account drawing N9 and still holding, the spend (one edge, one friendship, `held` down once, run twice
  writing nothing more, in both orders with the first `/friends` and exactly one receipt), a lapsed, revoked, spent or
  unknown reservation spending and forming nothing, the sweep (returns after the invitation is ended, a failed revoke
  kept with its id and returned next run, an indeterminate send reconciled) and the purge's Clerk half with the tree
  kept. Mutation-checked: drop the `held` decrement, the receipt's null check or the sweep's keep-on-failed-revoke and
  the matching checks fail. Every sweep call is scoped to the probe's own sender ids (`sweepInvites`' `senderIds`),
  so a populated database's other rows are never returned or erased, and a check pins it with a lapsed row of an
  outside sender. Clerk is passed as the stub on every call that can reach it (address-changing resends, the fifth wrong try, hand-overs, sweeps and the purge).
- `pnpm probe:invites-join` walks the newcomer's pages (invites R1 PR 5) in Chromium, SIGNED OUT, at 390 and 1300, because
  the contact sheet signs in and a signed-in reader is sent Home from `/join`. It seeds one sender and one QR reservation
  per state (open, expired, revoked, claimed with a code, claimed and proven; its own per-run ids, deleted afterwards),
  stands in for the claiming browser with the claim cookie, and checks: `/join/<token>` and `/sign-up` public, the sender
  named only on a live invite, a shape error sending nothing, R14's toast with Try again and the field kept (mail
  unconfigured on the server), a reopened claim redrawn at the code step (N3) and the hand-over (N6) for its own browser
  and ended for any other, N11 and N12 naming nobody, an unknown token ended, no sideways scroll, and photographs into
  `contact-sheets/invites-join/`. Needs a server on the SAME database with no `INVITE_CODE_SECRET`; it WRITES, so `PROBE_DB_BRANCH` must name the branch
  `DATABASE_URL` reports, and staging, production and local-dev are refused by id.
- `pnpm probe:mail-refusals` proves the join page says what our own mail limits did, in Chromium, SIGNED OUT, at 390 and 1300.
  It seeds one sender and two QR reservations (per-run ids), fills a made-up recipient's `mail-recipient` window (3 an
  hour) and the day's `mail-all-day` counter to the cap, then types an address on `/join/<token>` and checks: a limited
  recipient reads "No code was sent: too many emails to that address. Try again in N minutes." (N in 1..60), is not the
  resend countdown ("Send a new code in"), keeps the email step and the draft; a spent daily cap reads the capped line and
  not the failed toast; no sideways scroll; photographs into `contact-sheets/mail-refusals/`. Fails on main (the limited
  refusal drew the countdown, the cap the failed toast). Its second half signs the Clerk dev fixture
  (`alpha-test+clerk_test@the99.app`, code 424242; `PROBE_SIGNED_IN_EMAIL` overrides) in, gives it 5 invites and the About
  gate's seen version for the run (both put back), and presses Send invitation on `/friends?invite=new` once per refusal: a
  recipient over its hour (limited), the day's cap (capped), the account's own 30 `invite-email` hits (paced). Each toast
  carries its line, no "We couldn't send that invitation" and no Try again button; photographs `{phone,desktop}-invite-*.png`.
  Needs the dev Clerk keys. It WRITES, so `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports (staging,
  production and local-dev refused by id) and the server must run on the SAME database with `RESEND_API_KEY`,
  `INVITE_EMAIL_FROM`, a 64-hex `INVITE_CODE_SECRET`, `APP_ORIGIN` and the same `RESEND_DAILY_SEND_CAP=5` as the probe;
  no mail is sent (the refusals come first). Every rate row it writes is deleted in a finally.
- `pnpm probe:collection-sort-memory` proves `/collection` remembers the reader's sort in a browser at 390 and 1300 (cookie
  `collection_sort`, `<key>.<direction>`, written by the Sort control's press and read by the page): pick Quantity, leave,
  and a bare visit restores it, with the address mirroring `?sort=` through `mirrorUrl`, the server's own HTML already in
  that order and the first window of 200 arriving whole with no busy list (so nothing reorders after hydration), and an
  explicit `?sort=` still winning. Mutation-checked: cut the page's window by the URL alone and the restored-order and
  whole-window checks fail at both widths. It writes no database row (the About gate is marked seen and restored, as the card-search probe does); put the reader's own order back at the end. Needs a server at `PROBE_BASE`.
- `pnpm probe:scan-auto` proves Auto's optimistic add in Chromium at 390 and 1300, with the fake camera and a stubbed
  match: the panel says Added (and the phone's tray, or the desktop's list, already holds the card) while the sheet's
  printings action is still held in flight; the scanner never says it is adding; a failed printings read takes the card
  back off the list with the `view.removed` toast and is not taken again while it stays in view. Mutation-checked:
  drop the sheet's rollback and both widths fail. It writes nothing (the list is never saved). Needs a server at `PROBE_BASE`.
- `pnpm probe:scan-token-pick` proves the token scan pick in Chromium at 390 and 1300, in Auto and Normal, with the fake
  camera and a stubbed match whose only guess is a token: the panel asks "Which token is it?", nothing is on the list
  while the camera holds the token in view, nothing says "came off the list" or "couldn't load printings", and one tap
  on the token's tile puts exactly one copy on the list. Mutation-checked: drop the `kind === "token"` branch in
  `scanScreen` and Auto adds the token by itself, so the nothing-added check fails. It writes nothing (the list is never
  saved). Needs a server at `PROBE_BASE`.
- `pnpm probe:scan-foil` proves the Add sheet's foil picker (card-scan finish addendum, F1-F8) in Chromium at 390 and 1300: a
  line of three copies draws its Foil chip as a dropdown offering 1 to 3 (a popover on desktop, the full-width "How many
  are foil?" sheet on phone); Escape closes the picker without the Add sheet's discard question, and Back does the same on
  phone; picking 1 of 3 leaves a nonfoil x2 line with a foil x1 line directly under it that draws the glint, and focus lands
  on that foil line's Foil chip; picking all of a line folds it into its foil twin; Escape with no picker open still reaches
  the discard question; Edit copies keeps its all-or-nothing buttons (no popup, no glint). Mutation-checked: drop the
  panel's Escape `stopPropagation` and the discard-question check fails at both widths; drop the add sheet's focus handoff
  and the focus check fails; revert the feature and the first picker open times out. It writes nothing (the list is never
  saved) and needs a signed-in account that owns Sol Ring. Needs a server at `PROBE_BASE`; `ONLY=phone|desktop` runs one width.
- `pnpm probe:scan-index-delta` proves the scan index's delta append (`pnpm db:scan-index:delta`) on a scratch branch: a
  synthetic 100,000-row index publishes with its HNSW index; the CLI exits 2 on a misnamed branch; a 200-row delta appends,
  moves the meta row to `<base>+d<stamp>`, keeps the HNSW index and leaves the 100,000 existing rows' md5 unchanged; the
  nearest row to a delta row's fingerprint is itself; the same delta again writes nothing; another model refuses and writes
  nothing; a second writer waits on the publish lock. It REPLACES `scan_index`, so `assertScratchBranch` refuses production,
  staging and local-dev. Mutation: take the lock out of `publishScanIndexDeltaIn` and check g fails.
- `pnpm probe:card-scan-match` proves card scanning's server match (plan `2026-10-16-card-scan.md` PR 1) against the
  real every-printing index: the file checks refuse a wrong model, a row off unit length and a short file; the ingest
  CLI exits 2 on a target that is not the branch it names; `publishScanIndex` replaces the rows and the meta row in one
  transaction; `lookupGuesses` over pgvector's HNSW names the same first card as an exact fp32 scan of the same rows,
  on rows nudged off themselves and on blends of two cards (ambiguous fingerprints), with scores within 2e-3, margins
  under 0.1 within 4e-3, and never the other side of the scanner's 0.02 gate; the most-printed card still gets three distinct guesses;
  and a request naming another model is refused. It REPLACES `scan_index`, so `assertScratchBranch` refuses
  production, staging and local-dev. Point the worktree's `.env` DATABASE_URL at a scratch branch made from local-dev,
  migrated to 0137, and `SCAN_ROWS_DIR` at `export_index.py all --server`'s output; `--reuse` skips the 3-minute
  publish when this probe already published the same index there. Mutation-checked: `EF_SEARCH` 100 fails the blends
  (3 of 40 wrong first cards).
- `pnpm probe:upcoming-precons` proves the upcoming-precons backend against a real database: that a non-digital
  Commander set released after today is upcoming, but not one released on or before today (a set leaves Announced from the
  start of its release day, whether or not a precon lists it), a digital one or an expansion, soonest first, with its parent set's name; that the first-seen stamp writes a kind's first run as a
  BASELINE (arrival unknown, never claimed) and later runs as arrivals, never moving a stamp already written; and
  that the per-reader seen marker accumulates each code once and belongs to one reader. It prints the shapes the
  Announced group and the banner receive and checks them: a set's revealed commanders (one printed at 78 and 300
  is one entry at 78; a set with none has no key), the precons listed since the baseline (no twin), the banner's
  lines (an announced set later listed, unseen, is ONE lists line), the keys ✕ and a visit write, an empty banner
  after ✕ for that reader alone, and that a repeat of keys already held updates no row. It writes inside ONE
  transaction it rolls back, so nothing survives, and still fails closed: `PROBE_DB_BRANCH` must name the branch
  `DATABASE_URL` reports, and staging and production are refused by id. Mutation-checked five ways (the date
  bound, the code tiebreak between two sets on one date, the baseline flag in the stamp, the baseline null in the read, the seen union's dedupe).
- `pnpm probe:admin-switches` proves the admin's override writes (admin plan 8c) against a real database: the
  switch constraint takes every registry name and refuses another; a set writes one row and one `override_set`, and
  a second set on the same target updates it and records the old value; a no-op records nothing; a clear deletes the
  row and records `override_cleared` with its old value; a set under a kill, a plumbing account override and a group
  that does not exist are refused with nothing written; a snapshot read after the commit carries the change; and
  clearing an app-wide `off` over an env var that is `true` returns a confirm and writes nothing until the confirmed
  count comes back. It also proves All features (2026-10-15): the reserved `ALL_FEATURES` row written at account
  scope through the same write, with its event, raising every feature and model switch for that account alone while
  the account's own Off still wins, an Off row and an app-wide row refused, and a clear removing it. It WRITES, so it fails closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and
  staging, production and local-dev are refused by id. It writes as made-up accounts and removes every row in a
  `finally`.
- `pnpm probe:admin-groups` proves the admin's group writes (admin plan 9a) against a real database: a create
  records `group_created` with the name and a `member_added` per member; a name another group holds is refused with
  nothing written; a rename, a description and daily credits in one save record `group_renamed`, `group_described`
  and `group_allowance_set`, and clearing the credits records `group_allowance_set` from the old value to null; a
  save that changes nothing records nothing; moving an account from another group records `member_removed` on that
  group and then `member_added` here, and leaves it one membership row; a removal records `member_removed` and
  deletes the row; and adding an account to a group whose override turns a model feature on returns a confirm and
  writes nothing until the confirmed count comes back. It also proves the Accounts page's move (admin plan 9b,
  `moveAccount`): a move to no group deletes the row and records `member_removed`; a move into a group writes one row
  and records `member_added`; a move into a group whose override turns a model feature on returns a confirm and
  writes nothing, and the confirmed count then records `member_removed` on the old group and `member_added` on the
  new, over one membership row; and a move to where the account already is records nothing. It WRITES, so it fails
  closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging, production and local-dev are
  refused by id. It writes as made-up accounts and removes every row in a `finally`.
- `pnpm probe:admin-pii` proves admin PII masking (Admin R3, rulings 1 and 4; plan
  `docs/superpowers/plans/2026-10-17-admin-pii-masking.md`): no admin page sends a whole name or email before a Show.
  Signed in as `E2E_AUDIT_USER_EMAIL` against a `next start` whose `ADMIN_USER_IDS` names that account (and with
  `ADMIN_ENV_LABEL` set), it loads every admin route, EVERY account page, a saved group and a new one, and the switch
  carrying an account override with Add an account override opened and Check an account picked, and keeps every
  same-origin response, each route's RSC flight fetched as a client navigation would, and the drawn DOM. It fails when
  any of them holds a Clerk user's whole email or last name (three letters or more), or a waiting invite's address;
  the shell's own `Account: <email>` menu label names the reader to themself and is the one exemption. It also fails
  when a route answers non-2xx or a picker does not open. Then it presses Show once on the first account page that
  offers one (D5 to D8): the whole email must reach the browser in the Show action's POST response and in no other, one
  `account_revealed` event must be written, History must draw the line at once, Hide must mask the head, and a reload
  must draw the line and no email. Last it aborts one Show's request on `/admin/accounts` (A6, D13): the toast with Try
  again, no row revealed, nothing logged. Then the exact-email lookup on `/admin/accounts` (D10 to D13): an address
  typed waits for Enter with the list whole (A8); Enter on that account's address in capitals narrows the list to its
  one masked row with Show, and no response carries a name or an email (A3); an unheld address draws no card (A4); an
  aborted lookup keeps the field and the list and raises the toast (A5); and the lookups write no `admin_events` row
  (D11). Every admin body is read before a check counts it, and one still streaming is reported. `PROBE_SHOTS=<dir>`
  photographs the failed Show's toast and A3 to A5 at both widths. The Shows are its
  only writes, so it refuses any branch but a scratch one (`assertScratchBranch`) before the first. Seed the rows it
  reads first, on a SCRATCH branch only (`assertScratchBranch`): `OWNER_ID=<admin id> pnpm
  seed:admin-pii-fixture` writes group `pii-probe` holding every Clerk account, an account override on
  `FLYER_TRIAL_ENABLED` with its history, and a waiting email invite at `@pii-probe.example` and one player run this month (so Costs draws its per-account table), replacing its own rows on
  a re-run. On origin/main before the masking it fails 8 checks; the inventory is
  `docs/superpowers/inventories/admin-masking.json`.
- `pnpm probe:group-allowance` proves the per-group daily allowance (payments scope Q16) against a real database:
  with `MODEL_DAILY_ALLOWANCE` unset, a player in no group keeps five and the owner keeps ten, and a group with no
  allowance changes nothing; a member takes their group's allowance, through the same read a reservation makes and
  in the limit a panel reads; with the default at 1, a player in no group takes 1 while the owner keeps their own,
  until placed in a group; and the column refuses 0. It WRITES, so it fails closed: `PROBE_DB_BRANCH` must name the
  branch `DATABASE_URL` reports, and staging, production and local-dev are refused by id.
- `pnpm probe:tracker-reseat` proves the life tracker's ruling (b) (2026-11-20) against a real database: a table
  reseated mid-game and then saved logs from the seats it was played at. The tracker page's roster is sealed (no account
  id in it) and only a seated player gets one; after a reseat a Start player still at the table saves, while a player
  seated since, a roster for another table, an altered roster and placements for a seat the roster lacks all refuse;
  the result stores the Start seats, accounts and decks; a later reseat keeps it; the prefill names the Start players at
  their Start seats with their Start decks and the win at the winner's Start seat, and the save resolves those same
  seats; a Start player who has left the table gets no prefill; and once the viewer logs a game from the table their
  prefill reads the live seats with no result. It fails on main, where the reseat drops the result and the save refuses
  the pre-reseat roster. It WRITES, so it refuses staging, production and local-dev by `neon.branch_id`; without
  `INVITE_CODE_SECRET` set it seals under a per-run key.
- `pnpm probe:tracker-undo` proves Undo of a table result (life tracker addendum, Undo a mistaken ending, 2026-11-21)
  against a real database: a player not seated, an altered roster and a roster for another table cannot Undo; an older
  game's Undo leaves a newer game's result and the newer game's own Undo removes it; once anyone seated logs the game,
  Undo answers `logged` and the result stands; the U3 read (`gameLogged`) names the first logger at their seat, by
  name and public id with no account id, reads "You" for the logger, and reads nothing to a player not seated; and an
  Undo started while a log's transaction is open waits for it and answers `logged`. With the log's share lock on the
  table row removed (`resolveTableSeatsIn`) the race check fails: the Undo deletes the result under the log. It WRITES,
  so it refuses staging, production and local-dev by `neon.branch_id`; pass the scratch branch as `PROBE_DATABASE_URL`.
- `pnpm probe:tracker-undo-ui` presses Undo on the tracker's Result screen (addendum U1 and U2) at phone (390x844) and
  tablet (1180x820) width, against a real table. It starts a game on the fixture's T5 (you and Colin), appends one lethal
  change to the game the device holds and reloads, so the Result saves the table result through the shipped action. It
  then checks that the Undo row sits under the winner and names the change, that the result rows exist, and that
  pressing Undo closes the Result, raises "Game back on" with "Undid ...", focuses Colin's panel, removes the result rows
  and leaves the device's game running without the change. On main there is no Undo row, so it fails at the first
  check. It WRITES, so it refuses staging, production and local-dev by `neon.branch_id`: run the dev server and the
  probe with the env file naming a scratch branch made from local-dev, seeded by `scripts/seed-rule-zero-fixture.mts`
  for the audit account. `UNDO_TABLE` picks another table, and `PROBE_SHOTS=<dir>` keeps a photograph of each state.
- `pnpm probe:tracker-panel` presses the tracker's in-game panel (gap T4) at phone (390x844) and desktop (1300x900)
  width, against the fixture's four-seat S4 (`PANEL_TABLE` picks another). It starts a game and checks pane W on the
  phone (name row on top, End turn in it) and pane F on the tablet grid (name on the outer edge, a 52px foot holding End
  turn and the sheet button): the 16px or 18px corners with no real border, the life number in Cinzel 700 sized from its
  cell, the − and + glyphs and their named labels, the pending delta hanging off the number without moving it, the round
  sheet button (44px or 52px) opening the sheet, End turn's height and arrow, the name no longer a button, and the wash
  over the art. On main the halves draw no glyph and there is no sheet button, so it fails. It only reads and taps (the
  game lives in the device's localStorage), so it may run against local-dev. `PROBE_SHOTS=<dir>` keeps a photograph of each state.
- `pnpm probe:tracker-sheet` presses the tracker's in-game player sheet (gap T6) at phone (390x844) and desktop (1300x900)
  width, against a real table. It starts a game on the fixture's T5 (you and Colin), opens the sheet from the first
  panel's round sheet button and checks the header (the name in Cinzel, never "Your sheet", life shown and the name not cut short), the
  damage card's Cinzel count and 44px stepper with the commander art, the sheet sitting above the turn strip (the
  stepper's centre hits the stepper), the Counters tab's count, the tax figure in Cinzel, the mana grid three across with
  its steppers inside their cards, and Concede and End game drawn in the red. On main the header reads "Your sheet" in
  the body face, so it fails at the first check. It only reads and taps (the game lives in the device's localStorage),
  but the fixture table needs a scratch branch seeded by `scripts/seed-rule-zero-fixture.mts`, and the account's other
  fixture tables throw seat notices over the lower edge (the probe removes them from the page). `SHEET_TABLE` picks
  another table, `SHEET_EXPECT=partner` (two steppers, two art halves, a rule between) or `noart` (no image) names what the
  table's one opponent plays instead of the default single commander with art (a probe-local fixture: on a scratch branch,
  give the opponent's deck a partner, or clear the seat's deck), and `PROBE_SHOTS=<dir>` keeps a photograph of each state.
- `pnpm probe:tracker-setup` presses the tracker's setup screen (F02, F02b, F02c) at phone (390x844) and desktop
  (1300x820) width, on a four-seat table (the fixture's S4). It checks the header ("Set up the game" and a 44px ✕ linking
  back to the table), the lead line naming the device, the Table row (84px, 64x72 tiles; on a phone two long
  sides first and checked, then one on each side), the 56px Starting life row with its hairline and 44px stepper, that
  I'll pick starts on the viewer's own seat with Start enabled, that Start is 52px and pinned in the viewport, and that
  Start opens the board on the chosen table. On main the header and the two-long-sides table are missing, so it fails at
  the first checks. It writes nothing, but needs `INVITE_CODE_SECRET` (any 64 hex characters) on the dev server so the
  roster seals, and refuses staging, production and local-dev: run the dev server with the env file naming a scratch
  branch made from local-dev, seeded by `scripts/seed-rule-zero-fixture.mts` for the audit account. The fixture's
  "seated you" notices are hidden for the walk. `SETUP_TABLE` picks another table, `PROBE_SHOTS=<dir>` keeps photographs.
- `pnpm probe:play-entry` presses `/play`, the tracker with no Rule 0 table (life tracker entry addendum, B1), at phone
  (390x844) and desktop (1300x820) width. It checks Who's playing opens with the viewer seated alone, Next held and
  "Seat one more player." showing; the guest row opens a name field with focus in it; Enter on an empty field seats
  nobody; Seat them (and Enter) seats an initials tile tagged guest, clears the field and keeps focus, and Next lets go;
  a pressed guest tile unseats them and the next guest stands apart; six seated stands the guest row down. Then the
  decks step gives a guest No deck, Done opens setup with a Players row naming everyone (guests tagged), Change goes back
  to the sheet with the same seats, Start opens the board, the game is kept under `the99.tracker.play.<16 hex>` and a
  reload opens it rather than the sheet; no request body carries a guest's name. Then (B1b) it ends the game by sending
  every guest to 0 in the held log, and the result's Log this game links the viewer's deck's Games tab with
  `players=4&result=win`; pressing it opens the log form with Win and 4 checked, and the two parameters leave the
  address. Logging against the viewer's deck needs the account to have played a deck before. On main `/play` does not exist, so it
  fails at the first check; removing the field's focus, the six-seat stand-down or the account-keyed read each fails its
  own check. That walk writes only localStorage. Then (B2) a friends walk at each width seats Peter, a friend with no
  decks seeded by `scripts/seed-play-friends.mts` through the app's own invite path, beside a guest: Peter's tile reads
  "no decks yet"; the first Done is refused (the probe answers the server action's POST with a 500) and the sheet stays
  open with Rule 0's "We couldn't set the table" alert; before that (fork B), Home's Start with Peter seated and no
  deck on your seat holds the decks step's Next with "Pick your deck to play with friends." until you pick one, a
  guests-only table is not held, and a viewer with no decks is not held (the seed's `park` moves the account's decks
  off for that check and `unpark` puts them back); the second Done opens setup naming you, Peter and the guest; the
  held game keeps its friends table; ending it saves the result there (Log this game links `&table=<id>` and the result
  does not say it didn't save); and no request body carries the guest's name. The friends walk WRITES (Peter, the
  friendship, a table and its result), so it needs `PLAY_FRIENDS_BRANCH=<scratch branch id>` made from local-dev, with
  the worktree's env file and the dev server both pointed at it, and `INVITE_CODE_SECRET` (any 64 hex characters) on
  the dev server so the table's roster seals; the seed refuses any other branch
  (`assertScratchBranch`), and without the variable those checks fail as not run. `PROBE_SHOTS=<dir>` keeps a
  photograph of each width.
  Game start PR 2: Start a new game on an ended game raises "Your last game is in Game to log on Home." as Who's playing opens and sets the device's game aside (the game's result was saved when it ended, so the walk now writes the player's own tracker game row).
  Game start PR 3: the kept game then draws Home's Game to log card; Log carries the game's id (`tracked=`), the ✕ hides it with an Undo that survives a reload, and saving the log takes the card away. The walk writes the player's tracker row, its hide and its log, so run it on a scratch branch.
- `pnpm probe:tracker-full-screen` proves the tracker's /play route draws full screen (T1b, orchestrator ruling
  2026-11-21) at phone (390x844) and desktop (1300x820) width, on the fixture's four-seat table S4. It first checks the
  control: the table page draws the shell's nav (the phone header and tab bar, or the desktop rail). Then on /play, no
  shell nav is visible, setup starts at the top of the viewport, and on desktop no rail column holds the left edge.
  Browser Back returns to the table with its nav, and setup's ✕ does the same. On main the nav is visible on /play, so
  it fails at the second check. It writes nothing, but needs `INVITE_CODE_SECRET` on the dev server and the fixture
  from `scripts/seed-rule-zero-fixture.mts` on a scratch branch. `PROBE_SHOTS=<dir>` keeps a photograph of each width.
- `pnpm probe:tracker-scroll-lock` proves the tracker's /play does not scroll during a game (Hugh's ruling, 2026-11-22)
  at phone (390x844) and tablet (1180x820) width on the fixture's S4 table. It starts a game, scrolls as far as the page
  allows and reloads, then checks scrollY is 0, the page is exactly one screen tall, the Fan Content notice is gone, and a
  mouse wheel, a touch swipe (CDP's synthesized scroll gesture) and `window.scrollTo` all leave scrollY at 0. Controls: the
  table page and setup still draw the notice, and the table draws it again after the game. On main the page is 147px
  (phone) or 129px (tablet) taller than the screen, so the reload lands scrolled. Writes only localStorage; needs the
  fixture from `scripts/seed-rule-zero-fixture.mts` on a scratch branch and `INVITE_CODE_SECRET` on the dev server.
  `PROBE_SHOTS=<dir>` keeps a photograph of each width.
- `pnpm probe:tracker-seat-map` presses setup's seat map (F02, F02b, F02c) at phone (390x844) and desktop (1300x820)
  width, on a four-seat table (the fixture's S4). It checks the device outline (150x290 on a phone, 290x202 on a tablet)
  and four 64px round faces, each labeled with where it sits; on a phone, F02's faces at 214, 46, 46, 214 and flush
  left. It drags one face onto another and checks they swap (and that the dragged face is lifted), presses an arrow key
  on a face and checks it swaps with its neighbor that way, keeps focus and announces the move. Under I'll pick it checks
  the lead, then taps a face and checks it is pressed, ringed 3px and captioned "Goes first". Start must lay the panels
  out in the map's order, with the picked face's panel active. On a phone it then picks one player on each side (F02b)
  and checks the 150x170 outline in a 378 map (F02b's 362, plus a caption line under the bottom face), with faces at the top end and the bottom end. On main there is no seat
  map, so it fails at the first check. It writes nothing; it needs the same dev server and scratch branch as
  `probe:tracker-setup`, and hides the fixture's "seated you" notices. `SETUP_TABLE` picks another table,
  `PROBE_SHOTS=<dir>` keeps photographs.
- `pnpm probe:tracker-first-roll` presses Start under Random (T3) at phone (390x844) and desktop (1300x820) width, on
  the fixture's four-seat table S4. It checks one d20 per seat, each 1 to 20, centered on its own panel and turned the
  way that panel faces; the highest roll's ring reads "Goes first", every other ring dims, the winner's panel is the
  active one and the live region names who goes first. A tap on the veil clears the dice and the game plays on from the
  winner. At 1300 it also measures F18's tablet 2+2 board: four 575-wide panels, columns at 10 and 595 of the 1180
  canvas. A tie rerolls among the tied seats only; `src/lib/tracker/first-roll.test.ts` pins that, since the probe cannot
  choose the numbers. On main Start throws no dice, so it fails at the second check. It writes nothing, but needs
  `INVITE_CODE_SECRET` on the dev server and the fixture from `scripts/seed-rule-zero-fixture.mts` on a scratch branch.
  `PROBE_SHOTS=<dir>` keeps photographs.
- `pnpm probe:back-label` opens a card from the Game changers receipt on a deck's Analysis tab at phone (390x844) and desktop (1300x900) and reads the stacked card's back pill: it must read `← Back to findings` while its aria-label still names the sheet (`Back to Game changers`). Picks the first deck of the signed-in `+clerk_test` account whose reading shows the button (or `FINDINGS_DECK`); writes nothing; local dev server only; `PROBE_SHOTS=<dir>` saves both screenshots.
- `pnpm probe:card-partner-back` signs in, opens a Collection card with a combo partner at phone (390x844) and desktop (1300x900), holds a pointer press on its combo line (the line must draw no outline; only keyboard `:focus-visible` does), then opens the combo sheet and a partner card and presses Back until it lands on `/collection`. Read-only; run by hand against a dev server (`PROBE_BASE`). It fails with the `active:` outline restored.
- `pnpm probe:card-deck-link-ring` signs in, opens a Collection card whose combo partner is already slotted in another deck at phone (390x844) and desktop (1300x900), holds a pointer press (mouse down, no release) on the deck-name link in the combo line and measures the link's outline and shadow and the combo line's (none may draw), then Tabs onto the link and expects the keyboard ring (`:focus-visible`). Read-only; run by hand against a dev server (`PROBE_BASE`). It fails with the `active:` outline restored on the link in `combo-where-line.tsx`.
- `pnpm probe:focus-rule` signs in and, at phone (390x844) and desktop (1300x900), holds a pointer press (mouse down, no release) on a Collection quick-filter chip, a precon tile link, card details' deck-name link, the feed ✕ and its Show all / Clear all text buttons, a Commanders hide, a friend's Spares tile and a Combos sheet row, and measures that no ring draws on the control or its ring host; then Tabs onto each and expects the keyboard ring on what is drawn (the chip's pill, the precon tile's edge with none on the name, the deck name's words rather than its 44px hit, the ✕'s 32px square, the hide's glyph square). A surface the audit account has no data for (a feed with Show all, a friend with spares) prints `skip`, never `ok`. Read-only; run by hand against a dev server (`PROBE_BASE`). It fails with the proposal's changes reverted (the chip rings its 44px box, the tile rings only the name, the deck name rings its padded hit). The static half of the rule is `ui/focus-rule.test.ts`.
- `pnpm probe:combo-root` selects the first pair on the Collection's Two-card combos view at phone (390x844) and desktop (1300x900): only the combo sheet may open (no card under it, no back pill), then it presses each card in the combo and asserts two layers and a pill reading `← Back to combo`, and that the pill returns to the combo. Writes nothing; local dev server only; `PROBE_BASE` and a `+clerk_test` `E2E_AUDIT_USER_EMAIL`.
- `pnpm probe:dice-bounds` (walkthrough dice PR) seats two players on `/play` at 390x844, 820x1180 and 1300x820, lets the turn-choosing roll settle, then rolls the d6 and the d20 `DICE_REPS` times each (default 12) from the strip's dice menu. Every animation frame the dice layer is shown, the scene's canvas is read back and the frame fails if an opaque die pixel sits on the outermost row or column of the viewport (a die cut by an edge, in the air or at rest); each kind needs more than 20 sampled frames and 0 cut. The turn-choosing die's radius must equal the d20's at the same width. Red on the tree before the viewport walls (`keepOnScreen` in `dice.ts`): cut frames at every width and a turn-choosing radius of 109px and 110px against 55px. Browser-only (guests, no database write), so it may run on local-dev. `PROBE_SHEETS=<dir>` keeps a photograph of each width's last roll. It also checks the result readout is centred on the screen after every d6 and d20 roll (not at the bottom edge), and that the coin's readout sits below the coin and its landing ring, and on screen.
- `pnpm probe:tracker-dice-throw` presses Start under Random on `/play` (#3568, #3569) at phone (390x844) and desktop
  (1300x820), with 2, 3 and 4 players (you plus guests seated by name; `DICE_REPS` throws per case, default 3). It samples
  every frame and checks that no panel carries `data-active` while the first-roll layer is up and not yet `data-done`
  (the mark follows the settle, not the draw), that exactly one is marked once it is done, and that the dice that rest
  (`data-die-points` on `#tracker-dice`, one per seat) never come within two die radii (`data-die-radius`) of each
  other. No die is moved after it settles; a throw that would have ended in a touch is simulated again before anything
  is drawn, and `data-throw-tries` (printed per throw) says how many simulations that took, so the probe records that no
  nudge fired. Reduced motion shows the result directly and is not driven here. On main every frame is marked and no
  dice rest is read, so it fails. It writes nothing (guests never leave the browser), so it may run against local-dev with
  `E2E_AUDIT_USER_EMAIL` set to a `+clerk_test` account whose About gate is acknowledged. `PROBE_SHOTS=<dir>` keeps a
  photograph of the settled dice and of each result. `CPU_THROTTLE=4` throttles the page's CPU and every throw prints
  the time from pressing Start to the first die drawn (info line, not a check).
- `pnpm probe:tracker-sheet-seats` opens and closes the tracker's player sheet from every seat of the fixture's S4 at
  phone (390x844) and both tablet orientations (1024x768, 820x1180). Before any sheet opens it hit-tests a grid across
  each seat's panel: every point must land on that seat, since a sideways seat's unturned box once lay across the next
  seat and swallowed its End turn. Then for each seat it reads the sheet's rotation (summed over its ancestors) on the
  first painted frame, mid-slide and at rest, against the seat's; checks the sheet and its close × are inside the
  viewport and the × is what a press there hits; and checks the tracker's rect and every scroll offset above it are
  unchanged while the sheet is open and after it closes. On main the phone sheet opens 227px off screen with the table
  scrolled under it, a 180° seat's sheet rises upright, and seat 3's box covers seat 2. It writes nothing, needs
  `INVITE_CODE_SECRET` on the dev server and the fixture on a scratch branch. `PROBE_SHOTS=<dir>` keeps photographs.
- `pnpm probe:tracker-life-tap` presses a tracker panel's − and + halves at phone (390x844) and desktop (1300x900) width on
  the fixture's S4 and samples every 40 ms what the half draws (its own ground or its `half-fill` layer, alpha scaled by
  opacity), any panel tint (an animating layer, outside the halves, covering most of the panel) and the pending figure. It
  checks ADDENDUM-life-press ("Nudge"): a 10% accent wash only while a finger is down, gone within 250 ms of release, the
  glyph staying muted, the number's `life-nudge` animation on each tap, the pending figure in the theme's `--success` or
  `--danger` ink and fading out at the commit (`life-pending-fade`), no wash and no panel tint through the 2 s window, a
  hold that steps by ten only after 480 ms, and a slid-off press that ends its wash and hands nothing to the other half.
  On main the wash is 18% and held through the window, the glyph turns accent, the number does not nudge and the figure
  has the accent ink, so most checks fail. It writes nothing, needs `INVITE_CODE_SECRET` on the dev server and the
  fixture on a scratch branch.
- `pnpm probe:tracker-layout-parity` opens the life tracker's setup for the fixture's four-seat table S4 at phone
  (390x844) and both tablet widths (1024x768, 820x1180) and reads the Table radio group's arrangement names. Every width
  must offer what the phone offers, by the same names and in the same order, and every width must offer addendum R2's
  "Two and two" then "One on each side" (Hugh ruling 11-22: layouts are the same on every device). On main the tablet
  offers one arrangement and the phone the old names: 5 failures. The fixture seats four, so five and six seats are
  pinned by `layouts.test.ts` (setup draws `layoutsFor` directly). It only reads (setup writes nothing until Start) and
  needs the fixture on a scratch branch.
- `pnpm probe:tracker-spine` opens the fixture's S4 game at phone (390x844) and tablet (1024x768) width and presses
  the centre strip. It checks addendum R2's strip: each strip button held down (a real mouse press) is pushed to
  `scale(.92)` with its ground, ink and ring unchanged, the push over 80 ms and the colour over 200 ms (addendum
  press-parity, which replaced R2's accent flash; before it, the held fill fails at each button); each day/night toggle runs `dn-out` on
  the old icon and `dn-in` on the new one, 320 ms each, and under reduced motion only the new icon is drawn; Menu is
  drawn over the spine, so a press lands on it at every sampled point; a real press on End turn passes the turn; the
  dice menu sits over the strip, inside the viewport. On #3139's merge the press draws nothing, the toggle runs no
  animation, the phone's Menu sits under the spine and the dice menu opens beside the strip: 23 failures. Bugs 9 and 10
  (the dice PR) added: a coin flip draws a coin that animates; a tap on the coin, and on a thrown d20 where it lies
  (`dice-die`, projected from the 3D scene), rolls again, with the roll's `data-k` stepping; a tap off them closes. The
  d20 check needs WebGL: with no canvas in `#tracker-dice` it says so and skips, but with one and no tap target it
  fails. Before the dice PR the coin is not drawn and no landed die takes a tap: 6 failures (3 at each width). It writes nothing, needs
  `INVITE_CODE_SECRET` on the dev server and the fixture on a scratch branch.
- `pnpm probe:tracker-badges` opens the fixture's S4 game at phone (390x844), desktop (1300x900) and phone under
  reduced motion, and writes four entries into the device's saved game (localStorage, nothing reaches the database):
  seat B's commander deals seat A 6, seat A casts its commander once, seat A takes 2 poison, and seat B's commander
  deals seat C 21. It checks gap T5 (F10, F12, F14): the badge pills in order (damage with the commander's art and
  name, the counter, `Tax +2`), 24px on the phone and 28px on the desktop, both in the controls row, mono, translucent,
  inside their row; each badge opens the sheet on its tab; the Out face (`Out` in Cinzel 26 bold, the cause naming the
  commander and round, the art at .22 and grey, the front inert, a 44px Undo); the 0.45s rotateY flip, turning back
  on Undo, and no flip under reduced motion. On main the badges are counters only and the probe stops at the first
  badge it cannot find, after 4 failures. It writes nothing to the database; needs the fixture on a scratch branch.
- `pnpm probe:tracker-badge-fit` (fit addendum) starts the fixture's S4 game at 390x844, 1300x900 and iPad 1180x820 and 820x1180, pushes eleven badges onto one seat's saved log (damage from every other seat, tax, poison, energy, experience, rad, tickets, monarch, initiative; localStorage only), and measures the row: no chip cut at the row's edge, chips drawn plus the +N figure equal eleven, the badges sit in the controls row (`panel-foot`), chips show a figure and never the words. Where the row overflows it presses +N: the quick look ("Every badge") opens with all eleven rows, +N turns into a close control, the card stays on screen with nothing drawn over it, and the close control, Escape and a tap off it each close it. The first turn is random, so a seat without End turn may hold all eleven; then the probe checks the ruler agrees there is no +N. On main the chips carry words, sit in the name row and the quick look does not exist, so it fails. `SHOTS=<dir>` writes the contact-sheet frames. Needs the fixture on a scratch branch and `INVITE_CODE_SECRET` (any 64 hex characters) in the dev server's env, or the tracker answers not found.
- `pnpm probe:tracker-glyph-inset` (entry glyph) loads Home signed in as a `+clerk_test` account (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a local dev server; read-only, writes nothing) at 390 and 1300 and measures the idle Life tracker card's glyph from its drawn rects: two columns, the left inset equal to the right, the column gap the mock's (about 5.5 in the 32x56 mini) and the glyph 56 tall. On main the glyph is the 32x44 PaneGlyph (insets 5 and 6, gap 1, 44 tall) so it fails. A held game draws the same `TableGlyph` with `live`; it is not measured. `PROBE_SHOTS=<dir>` writes the glyph shots.
- `pnpm probe:tracker-shelf-art` (shelf art addendum) starts the fixture's S4 game, opens the sheet's Damage tab at phone 390x844 and 360x740, desktop 1300x900 and iPad 1180x820 and 820x1180, and measures each opponent's card: the art covers the whole card, a phone card is at least 176px tall, the player's name sits over the art's head, every stepper stays inside the card, and the phone card carries no `damage-card` tag (the tablet and desktop cards do). It writes only the device's saved game, so it may run against local-dev. On main the phone card draws a 56px art strip, so the art-covers-the-card check fails.
- `pnpm probe:tracker-tablet-sheet` presses seat 0's panel on a saved six-seat game with a partner pair (fixture S4, "Three and three") and measures the tablet sheet (tablet addendum, boards Sheet and Damage) at 1180x820, 820x1180 (turned), 1300x900 and 390x844: on a tablet or desktop a veil, the sheet half the table deep (380px floor), five damage art cards across, every card's stepper inside its card, both partner steppers inside their half and every damage button at least 44px, and End game opening inside the half sheet; on every screen the Table tab right after Mana; on a phone the full-height sheet unchanged. Fails on main. Writes only localStorage; needs the fixture on a scratch branch and `INVITE_CODE_SECRET` on the dev server. `SHOTS=<dir>` saves screenshots.
- `pnpm probe:tracker-tablet` presses the tracker's undrawn-tablet layouts and its upright turn (addendum #3115, gap
  T7a) on a 1180x820 screen. Setup on the fixture's two-seat T5 must offer "Face to face" and on the three-seat T10 "One
  at the end" then "Along one side", each mini drawn 56x40, and each game's panels must sit on the drawn cells. Mid-game
  on S4 it turns the viewport upright and stubs `screen.orientation.angle` (Chromium's emulation never turns it): at 90
  the board redraws as the landscape board turned a quarter counter-clockwise, at 270 clockwise, the same seats in the
  same cells, with a 0.2s fade; setup's minis then draw 40x56. Last it rewrites a saved game to the old fallback's
  layouts: phone-2 must draw as tablet-2 and phone-3-end as before, with no seat moving. On main the tablet offers the
  phone's layouts, the board never turns and phone-2 draws portrait. The device class reads the screen's short side
  (600px or more is a tablet), so the probe sets Playwright's `screen` as well as the viewport. It writes only
  localStorage and needs the fixture on a scratch branch.
- `pnpm probe:tracker-art-crop` checks the seat art crop (Hugh, 2026-11-22: faces cut off on an iPad). It plays a saved
  four-seat game on S4 with Dogmeat, The Borg Queen, Clavileño and Black Panther on "One on each side", so every seat
  turn draws, at 1180x820, 820x1180 (turned, `screen.orientation.angle` stubbed and asserted) and 390x844, and asserts
  every panel image computes `object-position: 50% 0%`. With `SHOTS=<dir>` it writes each board as drawn, with the old
  centered crop and with `center 25%`, for the contact sheet. On main every image computes `50% 50%`. It writes only
  localStorage and needs the fixture on a scratch branch, with `INVITE_CODE_SECRET` set on the dev server (the roster
  cannot seal without it, and the play route answers not found).
- `pnpm probe:tracker-coin` presses the strip's dice button and "Flip a coin" (tablet addendum, board Coin) on a saved
  four-seat game on S4 at 1180x820, 820x1180, 1300x900 and 390x844. Mid-toss (~380 ms) it asserts the coin turns about
  its width (the matrix's `m13` stays 0, `m33` leaves 1) and the arc has lifted it (scale over 1.3, up off its rest); it
  asserts seven `.coin-rim` discs, a shadow, 120px on a tablet and 72px on a phone; by 1150 ms the result shows with the
  coin flat; a tap on the coin tosses again; under reduced motion nothing tosses and the result shows at once. On main
  the coin spins flat about its height with no rim, arc or shadow, and 16 checks fail. `SHOTS=<dir>` writes each screen
  mid-toss and at rest. Writes only localStorage; needs the fixture on a scratch branch and `INVITE_CODE_SECRET` set on
  the dev server.
- `pnpm probe:tracker-menu` presses the tracker strip's Menu (addendum #3115, gap T7b, board M1) at 390x844 and
  1180x820 on the fixture's S4. Menu must be the strip's last button, after Undo: the ⋯ icon with no text, named Menu,
  `aria-haspopup="menu"`. A press lights it with the accent and opens a 300px `role="menu"` above it, centred on it or
  clamped 8px inside the screen, with one 64px row linking to the table: "Back to the table" and its line naming this
  phone or tablet. Focus moves to the row, and Esc, a tap outside and Menu again each close it with focus back on Menu;
  no bottom-bar dialog remains. Opening it ends a monarch pick. A tap on a panel's plus, then Back to the table, must land
  that +1 in the saved game before the table page loads and offers "Back to the game". On the tablet's T10 "Along one
  side" (a strip on the top edge) the menu opens below the button. On main Menu is a text pill opening a bottom-bar
  dialog. It writes only localStorage and needs the fixture on a scratch branch.
- `pnpm probe:rule-zero` proves Rule 0's data (plan `docs/superpowers/plans/2026-10-16-rule-zero.md` §PR 2a) against a
  real database. One player is everyone's friend and nobody else is anybody's, so two pod-mates are not friends. It proves
  setup's member kinds (`you`, `hasDecks`, `noDecks`, `picksOwn`); every refusal (a viewer or a seat outside the pod, a
  setup the viewer does not sit in, a non-friend's deck, another player's deck on the viewer's seat, a friend's deck on
  the wrong seat) writes nothing; one open table per pod, answered `open` to a seated player and `occupied` to anyone
  else, and under three concurrent setups; what a seated non-friend, an unseated member, a player reseated off and a
  member who left the pod read, with no account or deck id in the payload; a friend in no shared pod is granted for their deck's art (`ownedDeckArt`; Tonight's decks draws the owner's printing), a seat's own deck (`unchanged` writes
  nothing); `markSeen` keeping a swap that landed after its snapshot, never moving back; `on delete set null`; the
  setter's reseat keeping a staying seat's deck and change time; Home's read listing a table expiring in 2 seconds and
  dropping it after, with no write between; the next setup deleting the pod's expired table; and the account purge
  removing all three tables' rows, deleting a table it set and closing a table it leaves with one seat. Since PR 2b it
  also proves the table read (`loadTable`): a seated player reads every seat, a non-friend's seat by deck name with no
  `publicId`, only the viewer's own seat carrying a deck id, no other account or deck id anywhere in the payload; an
  unseated member, a stranger, a member who left and an expired table read null; one read seat is `notEnough` and two
  make a read. And `readOnTheSpot`: a legal unread deck is computed once and stored as its OWNER's, a second call, a
  stale reading and an unreadable older-version row all skip, an unseated member is refused, and two polls at once
  compute once. Mutation-checked: dropping the grant's pod join lets a member who left read the table, and dropping
  the advisory lock lets two polls both compute. It refuses
  staging, production and local-dev (`assertScratchBranch`): run it on a scratch branch made from local-dev. Mutation-
  checked: dropping the pod row's `FOR UPDATE` writes three tables under the concurrent setups, and dropping `greatest`
  lets an older acknowledgement move `seen_at` back.
- `pnpm probe:game-opponents` proves opponents in the game log (social Feature C) against a real database. It builds a
  player, a friend with two decks and a pod, and a stranger to the player who is the friend's friend (so a read that lost
  its viewer predicate would find the stranger through the friend). It proves that a friend's decks are offered by
  name and commander only to a friend, and a pod seats only its members who are friends; that a log seats a friend's
  deck and a stranger by commander, snapshotting the friend's name and the deck's name and commanders; that a
  stranger, a forged id, someone else's deck, a non-commander, a winner on a win and too many opponents each refuse the
  whole log and leave no game; that the snapshot outlives a deck rename, a deck delete (whose link goes null) and a
  friend's rename; that an unfriend racing a log waits until the log commits; that a former friend can no longer be
  seated and every past seat stands; the matchup cells over the real read; the table's checks; and the cascade with
  the game. It drives `resolveOpponentsIn` then `insertOpponentsIn`, in the order `logGame` runs them in its transaction. It WRITES, so it fails closed:
  `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging, production and local-dev are refused by
  id. Mutation-checked: dropping the FOR SHARE on the friendship fails the race check, and dropping the viewer
  predicate from either friend read fails the stranger checks.
  Since Social R3 PR 1 it also proves the reads the log form's picker and the deck page's Games tab take: the "anyone" seat's
  commander search (`searchOpponentCommanders`: the whole catalog with no owned filter, commander-legal and able to lead a
  deck, a one-letter query, a non-string and a LIKE wildcard offering nothing, the page capped at 8), and `loadDeckOpponents`
  (the seats and matchups of a deck's games; another player's deck id reads no seats; the switch off reads nothing; a failing
  read answers null instead of throwing). Mutation-checked: dropping `isCommanderCandidate` from the search fails the
  legendary-land check (a land the SQL narrowing lets through and only that rule refuses; an Instant would not, the SQL
  already drops it), and dropping the SQL narrowing fails the "goblin" broad-query check (0 commanders in the window).
- `scripts/seed-r3-picker-fixture.mts` seeds the audit account's friends for the seat picker's contact sheet (Social R3 PR 3):
  Dave (two decks), Jo (none), Samantha Rivers (one) and a pod, Thursday. It names its target (`R3_FIXTURE_BRANCH`, `R3_FIXTURE_USER`),
  checks it against `neon.branch_id`, and refuses production, staging and local-dev: run it on a scratch branch made from local-dev,
  then photograph `docs/superpowers/inventories/social-r3-picker.json` (`GAMES_DECK`, both switches on).
- `pnpm probe:face-printing` proves a player's face can be ANY game card in any printing (Hugh, 2026-10-27), against a real database: a basic land is accepted and a token or art card refused (G1); a pick stamps `user_prefs.face_prompt_done_at` once and a later pick or a second Skip leaves it where it was (G4); a printing is stored only when it is OF that card; the own read returns the pick and calls it gone when its crop is (P8); the any-card search finds a land with its type line and printing count and never a non-game card, and the printings screen leads with the usual art and lists every printing with art, newest set first (G3); the deck row saves the printing its deck holds, drawn in that printing's own crop, and no printing when a variant shares its set, code and number; the friend's read, the player's own read and both raw-SQL spare-request reads draw the chosen printing's art and fall back to the card's own; changing the card drops the pick; a printing deleted from the catalog sets the pick null. Two made-up accounts and one fixture printing, all removed in a `finally`. Fails closed: `PROBE_DB_BRANCH` must equal the branch `DATABASE_URL` reports and may not be staging, production or local-dev. Run it on a scratch branch off local-dev migrated to 0176 (0.25 CU compute), then delete the branch. Mutations: drop the `printings.oracleId` condition in `setCommander` and "a printing of ANOTHER card is refused" fails; drop `isGameCard` and "a card that is not a game card is refused" fails; drop the flag write's `setWhere` and "a second pick leaves the stamp as it was" fails; draw the deck row in the deck's own art and "the deck row saves the printing its deck holds" fails (a printing with no full image falls back to another's art).
- `pnpm probe:social` proves the social foundation's queries (plan `boards/plan-social-foundation-2026-10-12.md`,
  PR 1): three made-up accounts plus a fourth, where the stranger gets nothing from any read or write; a token that
  is spent, declined, revoked or expired cannot be accepted, and two accepts at once let exactly one through; the
  10-invite cap; pods are friends-only with owner-only writes; unfriending takes each out of the other's pods; an
  owner leaving hands the pod to the longest-standing member; and befriending moves both readers' data stamps, with
  concurrent befriend and unfriend from both sides committing without a deadlock. It WRITES and removes every row it
  wrote, so it fails closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging, production
  and local-dev are refused by id. Run it on a scratch branch after `pnpm db:migrate`, then delete the branch.
  Since PR 2 it also proves spares: shared per pod and seen only by a friend in that pod, `owned − hard − soft`
  (a copy only a draft wants is not spare), no owned count or deck in the row, a grant to a pod its owner left (even
  a stale row) shows nothing, leaving, removal and unfriending each delete the grant ROW (counted in the table, since
  the read alone would hide a missed cleanup), rejoining does not restore it, and `friendGeneration` moves when a
  friend starts sharing, when their collection moves and when they rename.
- `pnpm probe:friend-decks` proves friend decks' data half (G1, G2) through `loadFriendDecks` and `loadFriendDeck`: on
  the defaults a friend sees no Draft and its page reads as nothing; drafts included, both decks show; a deck hidden on
  its own leaves the tab and its page reads as nothing; Friends can see my decks off empties both; the page marks the
  VIEWER's ownership, not the owner's; a stranger reads nothing and cannot hide the owner's deck; and both writes move
  the owner's data stamp only when they change something, hiding leaving `last_edited_at` alone. It writes per-run
  accounts only, on a NAMED scratch branch (`FRIEND_DECKS_PROBE_URL`, `PROBE_DB_BRANCH`), refusing staging, production
  and local-dev, and removes every row it wrote.
- `pnpm probe:spare-settings` proves Settings' Spares (menu and Home plan PR 3, G3) through `loadFriendSpares`: a
  friend's `spare_min` (absent row and a row holding 1 offer every spare; 3 drops a 1-spare card; 4 drops a 3-spare
  one) and `spare_keep` (a kept card is not offered at any count) are the GRANTOR's alone, so a second friend on
  defaults and the viewer's own settings never filter what the viewer sees; a keep or a release moves the keeper's
  data stamp and not the viewer's or another friend's; and `searchSpareCards` (the lib call behind the settings
  action, which needs a Clerk session and is unit-tested) answers only the reader's own cards and counts and drops a
  kept card. It WRITES three per-run made-up accounts and removes every row by those ids in a finally, so its target
  is NAMED rather than `.env`'s (env.mjs would put local-dev back over a prefix): `SPARES_PROBE_URL` is the database
  and `PROBE_DB_BRANCH` must equal the `neon.branch_id` it reports through the app's own `db`, with staging,
  production and local-dev refused by id. Run it on a scratch branch migrated to this schema. First run 2026-10-22 on
  a scratch branch: every check passed, and a wrong `PROBE_DB_BRANCH` refused before any write.
- `pnpm probe:owned-support` proves `/discover`'s stored owned-support counts (`owned_support_counts`,
  `owned_support_stamps`; `storedOwnedSupport` in `discovery/candidates.ts`) against a real database. A miss and a
  hit both answer exactly what the live aggregate answers, the store holds every commander with owned support rather
  than only today's candidates, and a changed owned set recomputes. It WRITES that account's two tables and clears
  them after, so it fails closed: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports, and staging and
  production are refused by id. Run it on a scratch branch of staging after `pnpm db:migrate`, with `PROBE_USER_ID`
  an account holding a collection, then delete the branch. First run (2026-10-12, a 2,926-card collection): 3,193
  candidates, 3,467 stored rows; the read took 1.7–1.8s live and 0.36–0.51s on a hit, timed from a laptop.
- `pnpm probe:deck-tokens` proves the deck-tokens seams (`loadDeckTokens`, the join and hand-mark writes) against a real
  database that holds a published token catalog. It WRITES (joins, hand marks, a read marker for the account) and
  cleans up after itself, so it fails closed: `PROBE_DB_BRANCH` must name the Neon branch `DATABASE_URL` reports, and
  staging and production are refused by id. Run it on a scratch branch of staging after `pnpm db:migrate`,
  `db:seed:printings` and `db:seed:prices` with `CATALOG_FETCH_DIR` set, `PROBE_USER_ID` the account owning the
  decks, then delete the branch. It checks Aang (four tokens, six makers, the commander counted) and Omnath (14,
  `Copy` among them), the three states, that an unrelated token is refused, that `I have one` takes the token
  off every deck's list (a token joined on two decks leaves both, and unmarking restores neither), that an upload which
  reads a joined token does the same, that a joined token no card of the deck makes stays with no maker and leaves once
  taken off, and that a hand mark leaves every other token not known. Measured 2026-10-12 on a scratch branch of
  staging (PR 5): every check passed, and the account's own rows were put back exactly.
- `pnpm probe:basic-quantity` proves the basics stepper's one write (`setBasicQuantityFor`, plan
  `2026-10-14-basic-lands-stepper.md`, PR 1) against a real database. It WRITES, so it fails closed: `PROBE_DB_BRANCH`
  must name the branch `DATABASE_URL` reports, and staging, production and local-dev are refused by id. It picks a deck
  holding a basic beside another card from the branch itself, so it needs no account id. It checks that a set writes
  the figure, clears `auto` and stamps the deck; that the same figure again writes and stamps nothing; that a
  non-basic, a figure past the bound and another player's deck are refused with nothing written; that 0 deletes the
  row and leaves the slot's lock DORMANT (Undo revives it, a commit clears it); and that a row already gone is
  refused. The row, its proxy, its printing pick and lock, the deck's stamp and its analysis's `dirty` flag are put back in a `finally`.
  It runs one writer at a time, so it does not prove the row locks. First run 2026-10-14 on a
  scratch branch of staging: every check passed.

- `pnpm probe:tokens` reproduces the tokens brief's Fixtures
  (`docs/superpowers/design-briefs/2026-10-11-tokens-for-my-deck.md`) against the real bytes. It builds
  the token catalog in memory exactly as the printings ingest does, from `CATALOG_FETCH_DIR=<dir>`
  (a `pnpm catalog:fetch <dir>`), then joins it to one account's decks on STAGING (`PROBE_USER_ID`).
  READ-ONLY: `connectStaging` refuses a writable connection or any other branch, and nothing is
  written, so it runs before a single token table exists. It prints the catalog's stats, a per-deck
  table (tokens, tokens without `Copy`, making cards) and the totals beside the brief's snapshot
  (21 decks, 121 deck-token pairs, 80 distinct tokens, 61 names). Decks move, so a drift is printed
  and only `--strict` fails on it (totals, every deck's row of the brief's table, and Aang's four
  tokens, so offsetting moves between decks cannot hide); a token floor always fails. Measured 2026-10-11 against the bytes
  fetched that day: all four figures and every per-deck count matched the brief, and the same join
  run in SQL on a scratch branch of staging after the ingest (migration applied, `seed-printings`
  run twice) gave the same 121 / 80 / 61 and Aang's Ally, Food, Monk and Soldier.

- `pnpm probe:manapool-token-link` proves, in a real browser against the public `manapool.com/add-deck`
  page, that ONE link can carry name-only card lines and token lines naming Mana Pool's own set and
  number, and that each token lands on the product it names. It builds the lines exactly as the app
  will (`TokenCatalogBuilder`, `compareTokenOffers`, `tokenManapoolLine`) from `CATALOG_FETCH_DIR=<dir>`,
  loads the page, and reads `Any Printing: (n/m in stock)` and `Exact: (n/m in stock)` back. Clean means
  every line placed, Any = Exact = the line count, and no `Card not found`; a CONTROL line naming a
  printing that does not exist must pull Exact below Any, so the probe is shown able to fail. It reads a
  public page and completes no cart. Measured 2026-10-11 (46 token lines: the brief's eight names, every
  token under them, three double-faced): with SCRYFALL's set and number 44 of 48 were exact, and 8 of the
  46 chosen printings name a Mana Pool number that is not Scryfall's; with Mana Pool's own, 48 of 48. It
  also prints the length of an Omnath-sized cart (67 card lines and 14 token lines): 3,083 characters
  against the 32,000 a link may be.

- `pnpm probe:hover-printing` proves a card's hover preview and its card details draw ONE printing, in a
  real browser at 1300 (hover, then the dialog) and 390 (the dialog; a phone has no hover). Set
  `PROBE_DECK` and `PROBE_CARDS` (comma-separated names) to a deck and cards the signed-in account owns in
  a printing other than the catalog's default; a run over default printings proves nothing. READ-ONLY, so
  it may read any database the server names. It measures the decklist row and Review changes, which already agreed, so it guards
  those and does not fail with the `chainArt` overlays removed; it fails when a surface measured no card. The Suggested changes lines, Proposed cuts and stand-ins draw through
  `chainArt` and are covered by its unit tests; Suggested changes needs a paid run to appear in a
  browser, since its panel is fresh each visit. Measured 2026-10-11 on a scratch branch holding Hugh's
  staging deck (Soldiers): the probe passed on the decklist (Elite Scaleguard, Get Lost, Intangible Virtue,
  Cosmogrand Zenith) and on Review changes; the Overview's card mentions and a live Suggested changes run
  were walked by hand the same way and agreed (Austere Command, Skullclamp, Marble Diamond, Topple, Coordinated Maneuver),
  and the 390 dialogs drew the same printings.

- `pnpm probe:deck-notes-actions` proves Deck notes' queries against a real Postgres by calling the real
  store and read functions (`notes-store.ts`, `notes-read.ts`): add, read, edit (the creation date stays,
  `updated_at` is stamped), select and unselect, delete; another player's id and another deck's id match
  nothing; a tag reads held, not held or unresolvable; the 100-per-deck cap holds under TWO CONCURRENT ADDS at
  99 (exactly one lands, the deck holds 100) and done notes count (49 of the 100 are done); selecting a note already done leaves its date alone; the check constraint refuses an
  empty and a 1,001-character body and allows 1,000; the picker lookup returns a card Commander does not allow
  and says so; deleting the deck deletes its notes. It writes a fixture under per-run user ids and deletes it
  in a `finally`: local-dev or a scratch branch, never production. Measured 2026-10-11 on local-dev: all
  checks pass, and with the row lock on the deck removed from `insertNote` the race check fails on every run
  (both adds land, the deck holds 101).

- `pnpm probe:hmc-retry-answers` proves a failed Help me choose create's retry fills as Help me choose
  when no answer was gated (no budget, no bracket, no build-around card, "Any cards"). It writes the
  empty deck the create's fallback writes, reads `answer_asked` back, runs `retryAnswersOf` (what
  `fillDeck` calls) and checks the retry's plan equals the create's and differs from the plain build.
  One deck row, deleted in a `finally`; no model call. Scratch branch only (`assertScratchBranch`),
  named by `PROBE_DB_URL`. Measured 2026-10-27 on a scratch branch of local-dev with Atraxa: all checks
  pass, 21 cards apart from the plain build; with the marker dropped from `retryAnswersOf` (the rule
  before it) the retry reads null and its plan IS the plain build, failing three checks.

- `pnpm probe:precon-overview-build` runs `db:build:precon-overviews --stub` for real on a scratch branch and reads
  `precon_synopses` back: under `--max-usd 0` nothing is written; two precons' rows land at contract 13, current, every
  section passed, each with the list fingerprint of the deck a start of it writes; a second run leaves them as written;
  a row whose stored hash no longer matches is rewritten, one held back by `--limit` is still marked
  not current, and so is a row for a precon whose request cannot be built. It deletes every stub row it wrote. No model call. Scratch
  branch only (`assertScratchBranch`), named by `PROBE_DB_URL`. Measured 2026-10-27 on a scratch branch of local-dev
  migrated to 0179: all pass; with the build's skip removed, the second-run check fails. It writes `labels` rows, the
  only role basis since `LABEL_ROLE_COUNTS_ENABLED` retired.

- `pnpm probe:precon-overview-carry` starts real precon decks (`startPreconDeck`) after the build's stub has written two
  precons' Overviews, and runs the carry-over: the deck gets a fresh bracket reading with its permits and the carried
  Overview as its shown synopsis (`precon_file` set, no allowance unit), `readSynopsisState` calls it fresh, v0 names it,
  a second carry-over attaches nothing, and one card added through `touchDeck` makes the same read call it stale. A precon
  whose row is not current gets the reading and no Overview (its Analysis-tab-off check went when that switch retired,
  2026-11-01). The stub writes,
  and the probe reads, `labels` rows, the only role basis since `LABEL_ROLE_COUNTS_ENABLED` retired (its other-basis check
  went with it, 2026-11-01). It deletes its
  decks, its data stamp and its precon rows. No model call. Scratch branch only (`assertScratchBranch`), `PROBE_DB_URL`.
  Measured 2026-10-27 on a scratch branch of local-dev migrated to 0181: all ten pass.

- `pnpm probe:precon-overview-copy` runs `db:copy:precon-overviews` for real between two scratch branches
  (`PROBE_SOURCE_URL`, `PROBE_TARGET_URL`, both `assertScratchBranch`). The source's rows come from the build's stub,
  relabelled as a real model's, because the copy never carries a stub's row. On the target: both rows are installed,
  current, with the source's hash; a target row whose inputs moved is replaced, current, by the source's fitting row; a row neither side's hash fits any more is marked not current and NOT overwritten by
  the source's misfit; and once it fits again the next copy re-stamps it current. It deletes its rows on both branches.
  No model call. Its rows are `labels`, the only role basis since `LABEL_ROLE_COUNTS_ENABLED` retired. Measured
  2026-10-27 between two scratch branches of local-dev migrated to 0179: all six pass.

- `pnpm probe:precon-overview-ledger` proves a carried-over precon overview (`deck_synopses.precon_file`
  set, `model_call_id` null) counts toward nothing that counts model calls. It starts a real precon
  deck, writes the carry-over's row, and reads the figures before and after: `readAllowance`,
  `freeRunsFor`, the admin Costs page's day figures and run rows, and the whole `model_calls` count. All
  must be unchanged while the deck's shown overview IS the carried row. It also checks the schema
  refuses a run with neither a call nor a precon. One deck under a per-run user id, deleted with
  that user's data stamp in a `finally`; no model call. Scratch branch only (`assertScratchBranch`), named by `PROBE_DB_URL`.
  Measured 2026-10-27 on a scratch branch of local-dev migrated to 0179: all seven checks pass.

- `pnpm probe:help-me-choose-screens` walks Help me choose's results at 1300x900 and 390x844:
  the first page's candidates, every trial settling, the separators, overflow and animation, the
  three presses (Find commanders, Change answers, Start over), the row's box, the five-color drop
  and the searching screen. **Plain words never become chips** (#1469): words naming a card and
  two themes land on the results with no answer chip, quoted whole under You wrote (with a color
  preset on the form, the chip check reads `colorsGreen` and fails). The `[[ ]]` tag box is not
  walked for a chip, because none exists: a tagged card goes to the read, and the live route drops
  every card answer (`parseLiveParams`). Its presses begin reads, which write `intake_reads` rows
  and reserve a credit under the signed-in account; run it against `next dev` with a dummy key
  (the spend guard checks), on `local-dev`, and delete the reads and their `model_calls` rows
  afterwards. **Never production.**

- `pnpm probe:results-note-gap` opens a settled run as a past run (`h=1`) on Help me choose's results
  at 1300x900 and 390x844 and measures two gaps from the DOM boxes: the "Your answers" card to the
  dashed "A past run, read-only" note, and the note to the order line below it. They must match
  (within 1px). The note and the results are siblings in `DimWhileReading`, whose wrapper once drew no
  gap, so the note touched the heading; the wrapper now takes `RESULTS_GAP`, the column's own gap.
  It makes one read on the stub model (the spend guard refuses a real one) and deletes it: run it
  against `next dev` with a dummy key, on `local-dev` or a scratch branch. **Never production or staging.**
- `pnpm probe:help-me-choose-one-loading` presses Help me choose's credit press in a real browser at
  1300x900 and 390x844, down BOTH entry paths, sampling the page every 40ms.
  **The press answers at once.** On Chrome's Slow 4G with a 4x slower CPU, the form's press must
  change (its words, or greyed with `aria-disabled`) within 250ms of the click, before the Server
  Action's round trip, which Slow 4G's 562ms latency makes the soonest any server answer can arrive
  (Hugh, 2026-10-12: the press had a delay with no sign anything was happening). It also checks the
  press keeps its width and height and the credit line beside it does not move (without the width
  lock the line jumps 55px at 1300), and that it keeps the focus it was pressed with, which is why it
  is greyed with `aria-disabled` and not `disabled`. Measured against
  `next dev` 2026-10-12: 125ms at 1300 and 128ms at 390, to "1 credit Reading…"; a production build
  has not been measured. With the pending press removed the check fails at both widths ("no change
  in 4s"); a class or attribute that moves for another reason does not count as an answer.
  **From the form** the free list was never on screen, so while the read is pending the results'
  loading state stands in for it: the probe fails when the list draws while the panel reads, when
  step 1 never names the commanders it scans (the held state still reports the pool), or when
  the loading state is dimmed (Hugh, 2026-10-12: a list replaced moments later "felt buggy"). The
  form's submit marks its address `rf=1` (`FORM_PARAM`); a hand-written mark changes only that.
  **From the results** (a read that didn't finish, then Try again, which submits from the results
  with no mark) the free list stays, dimmed, under the reading panel (7d), and no Stop is offered.
  With Stop removed, the probe lets its first read settle and marks that row failed itself. On both paths, once the list has drawn
  the results' skeleton may not return: `ReadScope` was once keyed on the server's state, so the
  refresh that found the read settled remounted the results' Suspense (measured 2026-10-12 on a
  scratch copy of staging's decks: with that key restored the skeleton came back for ~3.3s as the
  read settled). The retry's new `r` is not part of the results' Suspense key (`resultsKey`), so its free list
  must never give way to the loading state, even for a moment: the probe fails on any skeleton sample
  in the retry's timeline (Hugh, 2026-10-12: no sudden visual jumps). It records a video of each press to `PROBE_VIDEO_DIR` when it is set.
  Run it against a dev server with `INTAKE_STUB_DELAY_MS=5000`;
  it writes reads (three per width, one of them then marked failed), so
  `PROBE_TARGET_URL` must be local-dev or a scratch branch (it refuses staging and production by
  `neon.branch_id`), and it deletes the reads it made. A killed run leaves its reads behind. The
  SERVER writes those reads through its own `DATABASE_URL`, which the probe cannot read, so before
  anything is pressed it writes a marker deck to `PROBE_TARGET_URL` and requires the server to draw
  it: a server on any other database draws nothing and the run stops having written nothing there.
  That failure path was run. The entry-path checks were measured 2026-10-12 on local-dev: with the
  hold switched off the form path's no-list and not-dimmed checks fail at both widths (the dimmed
  list draws ~3s into the read), with the pool report removed the step-1 check fails at both, and
  every check passes on the change.

- `pnpm probe:search-dismiss` presses the one rule for a search field that picks from a list (DECK INPUT UX,
  `useSearchDismiss`) at 1300x900 and 390x844, on the deck page's Quick add and Help me choose's Theme picker:
  one Escape clears the text and closes the list; a real pointer press outside the field clears it too; a
  press inside (Quick add's owned toggle) keeps it; and a theme pick adds the chip, keeps the text and keeps
  the list open with focus in the field. On /collection's Set filter (the popover at 1300, the filter sheet's set
  list at 390) the first Escape clears a typed search and keeps the surface open, a pick keeps it with the
  surface still open (and is pressed again to put the filter back), and Escape on an empty field closes it. On
  /decks/new a commander picked from a filtered list clears the search and is left pressed, in view and painted
  on top (the phone dock covers the foot of the window), and Escape clears the search. Quick add's clear after an add is pinned by its unit test instead,
  since an add writes a card. It writes the account's About row and puts it back; run it against a dev
  server on local-dev. It refuses staging and production by
  `neon.branch_id` and a non-localhost `PROBE_BASE`. `PROBE_DECK` names the deck, otherwise the account's
  newest. In Chromium a `type="search"` field also clears on Escape natively, so the Escape check cannot
  fail on its own there; the unit tests hold it.
- `pnpm probe:card-tag-box` types `[[Sol Ri` into Help me choose's "Anything else?" box at 1300x900 and
  390x844 and checks the three facts jsdom cannot: the picker's list opens with a card to pick; the list
  does not overlap the phone's fixed dock (the box is first scrolled to the dock's edge, so a list opening
  downward would sit under it) and the option painted at its centre is the list's own, inside the window;
  and pressing Find commanders sends the picked card as `[[<oracle id>|Name]]` in the server action's
  request, which the probe ABORTS in the browser, so no read runs and no credit is spent. It writes the
  account's About row through `clearAboutSheet` and nothing else, and puts it back in its `finally` (`captureAboutSeen`, `restoreAboutSeen`); run it against a dev server
  on local-dev. It refuses staging and production by `neon.branch_id` of its
  `DATABASE_URL` before the first write, and refuses a `PROBE_BASE` that is not localhost. It also grows the box a few pixels
  under the open list and requires the list's max height to follow (a resize handle emits no scroll or resize event). At 390 it also opens the list in a 480px-tall window, where the room between the box and the dock is
  short, and requires the list to end above the dock's top (the list is held to that room and scrolls
  inside it; `listMax` in `intake-form.tsx`). Without that hold the list is its 220px height and runs
  under the dock there.
  A 300px window checks the same clearance with almost no room, where the list keeps a floor of 96px (a row or two,
  scrolling) rather than opening above the box: that flip was cut after three review rounds on its geometry.
  Measured 2026-10-12 on local-dev: all fifteen checks pass.
- `pnpm probe:help-me-choose-gap` measures the space under Help me choose's "Anything else?" box against the Read round's board (B2) at 1300x900 and 390x844. At 390, scrolled to the end, the panel ends 18px under the box's caption, the form adds nothing under its panel (the dock's height is the Fan Content notice's to clear through `useDockClearance`, so a form that also reserves it leaves a dock-high blank), and the notice's last line ends above the dock. At 1300 the press row's rule sits 22px under the caption and the panel ends 25px under the press. It writes the account's About row through `clearAboutSheet` and puts it back in its `finally`; run it against a dev server on local-dev or a scratch branch. It refuses staging and production by `neon.branch_id`, and a `PROBE_BASE` that is not localhost.

- `pnpm probe:tag-insert-scroll` presses the `[[ ]]` button of deck Notes, the deck's description box on Analysis and
  Help me choose's "Anything else?" at 1300x900 and 390x844 (a tap, with touch), once with the caret in the box and once
  from outside it, and checks the field is still in view with nothing painted over it, and that the page did not move
  when the open list had its room (`LIST_ROOM_PX`) under the field, or left the field centered in the visible band
  (visual viewport above any foot bar) when it did not, not pinned to the top (Hugh, 2026-10-22). `TAG_SCROLL_ROOM=1` adds 2000px under `<main>` so a short page's end cannot hide a jump;
  `TAG_SCROLL_DECK` names the deck (else the first on `/decks`). It submits nothing; the description box saves on blur,
  so it puts back the words the box held, and it refuses a `PROBE_BASE` that is not localhost. Measured 2026-10-21
  on local-dev: all checks pass in both modes; on the previous picker four failed (the page moved 374 to 482px with the
  list's room to spare).

- `pnpm probe:description-tag-box` types `Rocks: [[Sol Ri` into a deck's description box (the Suggested changes
  panel's "Describe your deck" editor or the empty-state field, and the header pencil's editor) at 1300x900 and 390x844, picks Sol Ring and saves, and
  checks what jsdom cannot: the list opens with Sol Ring painted on top, inside the window; the box draws the name and
  never the stored `[[<id>|` form; and the deck's `intent` column then holds `Rocks: Sol Ring`, plain words, with no
  `[[`. It needs `DESCRIPTION_DECK` (a deck owned by `E2E_AUDIT_USER_EMAIL`'s account; it refuses another account's)
  and a dev server. It WRITES that deck's `intent`, `intent_seeded`
  and `last_edited_at` and puts them back in its `finally`; it refuses staging and production by `neon.branch_id` of its
  `DATABASE_URL` and a `PROBE_BASE` that is not localhost. `PROBE_SHOTS=<dir>` leaves a picture of the open list at each width.
  It also drives the header pencil's editor (which commits on blur and Enter), at 768 too, the desktop layout's floor. The
  band the editor sits in clips what overflows it, so its list floats in a portal on `<body>` (`CardTagList`'s `anchor`):
  the probe finds it there, requires it inside the window on every side with its first and a LATER option painted on top
  (a list clipped to its first row fails the later one), then Enter picks the first option with nothing saved and Save stores
  that card's plain name. Removing `anchor` makes the probe fail (it no longer finds the list under `<body>`).
  Measured 2026-10-13 on local-dev (the Card mark probe fixture deck): all eighteen checks pass.

- `pnpm probe:game-note-tag-box` types `[[Sol` into the log-a-game form's note (the Games tab's "Log your first game" or
  "Log a game") at 1300x900, 768x900 and 390x844, and checks what jsdom cannot: the list, which floats in a portal on
  `<body>` (the form sits low on the tab, where a list in the flow ends below the fold), is inside the window on every side
  with its first and a LATER option painted on top; Enter picks the first option and the note draws its name, never the stored
  `[[<id>|` form; and the saved game's `note` column holds that card's plain name. Needs `GAME_NOTE_DECK` (a deck owned by
  `E2E_AUDIT_USER_EMAIL`'s account). It WRITES one game on that deck, marked `probe-game-note-tag-box` in its note, and deletes
  every game so marked before and after (a `finally`); it refuses staging and production by `neon.branch_id` of its
  `DATABASE_URL` and a `PROBE_BASE` that is not localhost. `PROBE_SHOTS=<dir>` leaves a picture of the open list at each width.
  Measured 2026-10-13 on local-dev (the Card mark probe fixture deck): all nine checks pass.

- `pnpm probe:opening-printing` proves that a card the reader does not own previews the printing card details opens
  it on. A hover preview drew `cards.image_uri` (one arbitrary printing per card) while the modal opens an unowned
  card on `openingScryfallId`'s pick: the oracle's own printing when the shop carries it, else the cheapest live one
  with art. For a card whose oracle default is not stocked those are two pictures, so the press changed the art the
  tile had just shown. `loadOpeningPrintings` (`lib/cards/opening-printing.ts`) is now the one resolver every
  previewing loader takes its art from, through `chainArt`'s fallback, and card details applies the same rule. The
  probe samples 30 cards whose oracle default has no live price but another printing does, and 30 typical cards, and
  asserts for every card the rule resolves that the preview's art equals `loadCardDetail`'s. READ-ONLY, so it may
  point at staging as well as local-dev or a scratch branch. On local-dev the old read was wrong for 30 of 30
  stranded-default cards and 1 of 30 typical ones. Its first run FAILED 4 of 30: two equally cheap printings tie, the
  rule takes the first, and the modal's order is `comparePrintings` (set code, then collector number) where the
  loader had no order; the loader now sorts the same way. `hover-art.test.ts` pins who may import the primitives.

- `pnpm probe:hover-rows` walks where the hover preview is and is not (Hugh, 2026-10-12), in a real browser at 1300x900
  and 390x844. A TILE draws no preview (the art on it is about the size of one): the deck's Card view, the collection
  grid, a set's grid and an open precon's Card view are each hovered and must open nothing, and each is paired with a
  control that does preview (a decklist row, a collection row, an open precon's list row), so "nothing opened" cannot
  come from a probe that never hovered. A token row previews on its image and its name, with the token's normal-size
  image, and not on the rules text, the makers line or the row's empty space. Card details opened from a token pages
  through the deck's tokens: Next reaches the second token and Previous comes back. The box is `md:block`, so the hover
  checks run at 1300 and the phone walk is the paging and no overflow. A proposed cut's reason is `probe:cuts-panel`'s,
  which hovers the reason (nothing) and the name (the card). Its one write is `clearAboutSheet`, which marks every About
  entry seen on the account (`user_prefs`) and is not put back, so it runs on a scratch branch. It needs a server with
  a database holding the token catalog, the precons (`PROBE_PRECON`,
  default `CallingAllAngels_FDC`, whose card names the row control uses) and a deck that makes two or
  more tokens: a `pull:staging` copy on a scratch branch of staging, with the account's About row cleared
  (`markEveryEntrySeen`). Mutation-checked 2026-10-12: putting the hover back on a deck tile fails "no tile previews",
  and dropping the siblings from the token rows fails "Next is offered" at both widths. The contact sheet
  (`docs/superpowers/inventories/hover-rows.json`, `HOVER_ROWS_DECK`) photographs the same surfaces at rest.

- `pnpm probe:intake-settle` settles a Help me choose read by every path it can end by, for real, and reads the two
  records back: `ok` (call spent, no reason), `failed`, `nothing_valid`, `late_success` (a read that answered `ok` after
  its reservation went stale: the read stays `ok`, the call is refunded with that reason, and the loud
  `[intake] read ... settled ok but its call ... was refunded` log fires) and `reaped` (the reaper's `interrupted`), each
  with `intake_reads.settled_at` set; and that the table refuses a reason outside the four and a reason on a call that
  was not refunded. Built after two staging reads on 2026-10-12 ended `ok` with their credit `refunded` and nothing
  recorded why. `PROBE_TARGET_URL` names the database and is required; the probe refuses the production and staging
  branches, writes only rows under a per-run `user_id` and deletes them in a `finally`, so `local-dev` is fine.
  The five reapers write `reaped` and `late_success` comes from the shared `settleModelCall` for every feature; `failed` and
  `nothing_valid` are named by the intake paths alone, because tuning, fits and synopsis refund for mixed causes. This probe
  settles the intake paths only.
  Mutation-checked 2026-10-13: dropping `"reaped"` from the intake reaper, the loud log, or the `late_success` write each
  fails exactly its own check.

- `pnpm probe:deck-hero-wash` proves the phone deck header's ramp follows its label block
  (`BlockScrim`), on a real page at 390: the ramp holds at the block's top within a pixel, starts
  1.48 blocks from the foot and no higher, reaches the band's edges and foot, and the band paints no
  ramp of its own. It opens the rename editor, the tallest block the header draws, and measures
  again. At 1300 it checks the desktop header draws no block ramp. `PROBE_BASE`, `PROBE_DECK_IDS`
  (pass one deck with an intent line: the case the old 224px ceiling broke) and optionally
  `PROBE_SHOTS`, a directory for the phone band's screenshot. It writes only the probe account's
  About row and restores it. Moving the block's foot back to a 12px inset fails it four ways.

- `pnpm probe:commander-art-press` proves a press anywhere on the phone deck header's commander art
  opens the commander's card details, at 390. It presses the art across the band above the label block
  (both sides and the middle, near the top and just above the block) and behind and beside the block's
  words (the title, the art right of a short title, the block's foot: the block is `press-through`).
  Each point is chosen clear of the corner door and the rename pencil, and each must open the commander
  the header's own door opens. The pencil must still open the editor, and there must be no art press
  while editing. At 1300 the desktop header must carry no art press, as before. `PROBE_BASE` (a local
  server; it refuses any other host) and `PROBE_DECK_ID`, a deck with commander art. It writes only the
  probe account's About row, restores it, and refuses a `DATABASE_URL` reporting the production or
  staging branch. Removing `press-through` from the block fails it.

- `pnpm probe:commander-carousel` proves the deck header's commander card details page on into the deck,
  at 390 and 1300: opened from the header's card-details control, the counter reads `1 of N` where N is
  the decklist's own total plus each commander it does not already hold (Shopping can list one), Next past the commanders lands on the card the
  decklist's first row opens, and Prev returns to the commander. `PROBE_BASE` (a local server; it
  refuses any other host) and `PROBE_DECK_ID`, a deck the probe account owns. It writes only the probe
  account's About row, restores it, and refuses a `DATABASE_URL` reporting the production or staging
  branch. Dropping the list from the phone header's door fails it at 390 and leaves 1300 green.

- `pnpm probe:pwa-install` proves the install slot in the phone header against a local server (`PROBE_BASE`). At
  390, a synthetic `beforeinstallprompt` must put the slot in the header, and a press must show the held prompt and
  take the slot away; an offer dispatched before hydration (the app's scripts held back) must be kept by the head
  script and shown by the slot once it mounts; with an iPhone Safari user agent the slot must show with no event, open the how-to sheet, close
  it on Got it, and stay away after its ✕ across a reload. At 1300 no slot is drawn. Read-only (it writes only the
  browser's own localStorage).
- `pnpm probe:stuck-overlay` presses real links (`/credits` to `/about#credits`, Home to a deck, `/decks` to
  `/collection`) at 1300 and 390 and samples the page every 500ms for 15s: the pathname, the pending overlay and its
  `data-leaving`, `<main>` inert, nav-stall beacons, and whether the page still answers. The overlay must show and
  then leave; one left up is the stuck loader, and an up overlay with no beacon is the unwatched half of it. Options
  (`PROBE_QUICK`, `PROBE_SLOW`, `PROBE_REFRESH`, `PROBE_CHECKOUT`, `PROBE_HIDDEN`) put the app's own background work
  in flight first; they are listed in the script's header. Needs `next start` with `PAYMENTS_ENABLED`
  on, on local-dev or a scratch branch (it writes the audit account's About
  row and puts it back). When it was written it did NOT reproduce the staging report in any variant (70s sit, Slow 4G,
  `router.refresh()` while pending, a Checkout return, a backgrounded tab): it is the instrument for the next one.
- `pnpm probe:pwa-offline` proves the service worker's offline fallback and the offline pill, at 390 and 1300,
  against a local `next start` (`PROBE_BASE`; the worker registers in production builds only). Signed in, it checks
  that the worker controls the page and keeps `/offline`, and that the kept page names nothing of the reader's (their
  email, id or first name) and draws no shell. Then, with the browser offline, the header pill (390) or the rail
  pill (1300) must show, a page load must show `/offline` at the address asked for, and back online `Try again`
  must load that page. Read-only.
- `pnpm probe:card-swipe` proves the phone card swipe is one motion (Hugh, 2026-10-28) at 390. Halfway through a held
  horizontal drag the card has shrunk to 1 - 0.2625/2 at .75 and the neighbor has grown to meet it; a drag back undoes
  both before the lift, and a short release eases both home without paging. A committed swipe is sampled every frame
  under 4x CPU throttling: the drag causes no layout, the arriving card's first frame is the size and place the swipe
  left its peek, it only grows from there, and the card left behind shrinks on from where it was let go. Reduced motion
  slides with no scale, and at 1300 the details draw no phone band and ArrowRight pages. It prints the frame rate.
  `PROBE_BASE` (a local server; it refuses any other host), `PROBE_DECK_ID` (a deck of three or more cards), and
  `PROBE_SHOTS` for frames and a video. It writes only the probe account's About row, restores it, and refuses
  production and staging by `neon.branch_id`.
- `pnpm probe:card-swipe-stacking` (Hugh, 2026-11-15) proves the phone card swipe stacks right at 390: after a committed swipe in each direction, every `ll`-style animation is frozen at 0, 20, 40, 60, 100, 140 and 180 ms and, wherever the arriving card (`modal-art-mobile`) overlaps the far peek (the arriving card's own neighbor, which it enters over), the topmost element at the overlap's centre must be the arriving card. Before the fix the NEXT peek (later in DOM order) was drawn over the arriving card on a swipe LEFT (a translucent strip across it; 7 of 7 frames); a swipe right was correct. The card left and the arriving card keep a 12px gap through the swap, so they never overlap and nothing is asserted between them. A run that never sees the far-peek overlap fails (it would measure nothing). Needs `PROBE_DECK_ID` (a deck of three or more cards the audit user owns; the deck page's first link on `/decks`), `E2E_AUDIT_USER_EMAIL` and `CLERK_SECRET_KEY`; local server only; writes nothing. `PROBE_SHOTS=<dir>` saves each frame; `PROBE_DEBUG=1` prints the boxes. Mutation: remove the two `zIndex` lines in `card-modal-art-side.tsx` (the card's 1, `PhonePeek`'s 0) and the swipe-left far-peek check fails. Split from `probe:card-swipe`, whose own open-a-card step was flaky against the dev database.
- `pnpm probe:precon-foil` proves a precon's box foils animate in its card details (Hugh, 2026-10-28) at 1300 and 390:
  every List row the box marks foil opens with the large foil film, and a plain row opens with none. `PROBE_BASE` (a
  local server; it refuses any other host) and `PROBE_PRECON` (default `MiracleWorker_DSC`).
  It needs a database whose `precon_cards` mark at least one all-foil card in that file. It writes only the probe
  account's About row, restores it, and refuses production and staging by `neon.branch_id`.
- `pnpm probe:card-sheet-min` proves the phone card sheet's min snap (Hugh, 2026-10-13) at 390. It opens a
  card from the deck page's list and swipes down on the card from the teaser. Mid-drag, the card must have grown as
  far toward its min size as the sheet has moved toward min (within 5 points), and on a drag back up it must shrink
  the same way. Writing no drag size fails both checks. The sheet must reach min
  (the shelf 72 tall, its title in view), and the card must grow to the band's width less 16px each side
  without leaving the band. A horizontal swipe must still page, with the next card opening at min, and a
  tap on the card must restore the teaser and the card's teaser size. At 1300 the desktop draws no phone
  band. `PROBE_BASE` (a local server; it refuses any other host) and `PROBE_DECK_ID`, a deck of two or
  more cards. It writes only the probe account's About row, restores it, and refuses a `DATABASE_URL`
  reporting the production or staging branch.
- `pnpm probe:card-swipe-steady` proves paging the phone's card details holds the shelf still. At 390, with a
  touch pointer (CDP touch events), it swipes to the next card, back, and four times quickly, sampling the
  sheet's top and the card's laid-out width every frame; both must hold the teaser's values on every frame. A
  press on the grip must still ease the sheet to full, with frames between. At 1300 ArrowRight pages with the
  dialog's box unmoved. `PROBE_SHOPPING=1` opens from the Shopping tab, where the stand-ins door draws:
  that is the case that failed, a 45px dip and the card growing and shrinking on
  every page, because the strip's height is measured after each remount. `PROBE_MIN=1`, `PROBE_HEIGHT` (664 for a
  phone browser with its bars showing), `PROBE_ENGINE=webkit` with `PROBE_MOUSE=1`, and `PROBE_DECK_ID` vary it.
  Local servers only; it refuses the production and staging branches and writes only the About row, restored.
- `pnpm probe:carousel-preload` proves a swipe through the phone's card details lands on art already loaded
  (#3450). At 390, with a touch pointer, it opens a card from the collection's rows view (which draws no card
  art) and swipes forward eight cards 700ms apart, past the window the open fetched, with every card image held back 2500ms as on a slow phone
  connection. On the frame each card becomes current, a new Image at the face's exact URL must report
  `complete` at once. With the art fetched only for the cards either side (the peeks), every card from the
  second swipe on fails. `PROBE_SWIPES`, `PROBE_GAP` and `PROBE_DELAY` vary it. Local servers only; it refuses
  the production and staging branches and writes only the About row, restored.
- `pnpm probe:carousel-pace` proves the shared card details open and page at the pace of the finger (Hugh,
  2026-11-28: a pause on every swipe, and fast swipes that did not register). It runs Collection > Cards rows and
  grid and a deck's list at 390 with a touch pointer, and Collection rows at 1300 with ArrowRight. For each it times,
  in the page, the press to the details title (bar 400ms), six reading-pace pages from the finger's lift or the key
  to the next title (bar 90ms each), and ten pages 60ms apart, which must carry the card ten places down the list.
  It fails with the fix reverted: every page re-rendered the whole list (about 95ms a page) and a swipe begun while
  the previous card was still arriving was dropped (2 to 7 of 10). `PROBE_ONLY`, `PROBE_SWIPES`, `PROBE_RAPID`,
  `PROBE_RAPID_GAP` and the two bars vary it; `PROBE_CPU=4` slows the page's CPU for measurement only (the bars are
  set for an unthrottled run). Local servers only; it refuses the production and staging branches and writes only
  the About row, restored.
- `pnpm probe:near-combos` proves the near-combos reads (plan `2026-10-22-near-combos-backend.md`) against a real
  database, READ-ONLY. For every deck of one account (`PROBE_USER_ID`, default the account with the most decks) it
  prints how many combos `loadNearCombos` finds the deck one piece away from and where the top three's missing pieces
  are, and checks that each listed combo misses exactly its named piece, that piece is inside the deck's identity, the
  list runs bucket by bucket (spare, in another deck, priced buy, unpriced buy), the cap holds with `total` covering
  it, and the switch off reads nothing. `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports; production is
  refused. On local-dev's headless account, 19 of 20 decks are one piece from a combo. For `loadCardCombos` it
  reads the card in the most variants and the first deck's commander with that deck in scope, timed, and checks the
  cap, that the card is never its own piece, fewest unowned pieces first, and in-deck pieces when a deck is in scope.
- `pnpm probe:arrivals-banner` presses the upcoming-precons banner on Home (plan `2026-10-14-upcoming-precons.md`, PR 3)
  at 390x844 and 1300x900: several arrivals draw the count heading, one line each (soonest first), one link and one ✕
  (44 at 390, 32 at 1300), the link on the heading line at 1300 and last at 390; one arrival draws a sentence and its
  link; the link and ✕ take the 2px `--accent` ring at a 2px offset; each link lands on `/decks/precons?sort=newest`
  with its hash, with Most owned SAVED in the browser first, and its target is drawn (`#announced` with the Announced
  group open, `#precons-<year>` the year's head); that visit marks the arrivals seen (rule 6, the page's `after()`
  write, polled in `user_prefs`) and the next Home load draws no banner, nor does Back to Home (`page.goBack()`, the
  router's held payload), whether Precons was reached by the banner's link or by Home → Decks → Commander precons and
  Back twice (the page tells the client its visit acknowledged the arrivals); ✕, by click and by Enter,
  closes it, writes the seen keys (read back from `user_prefs`) and focuses Home's `h1`, and a reload draws none with
  `LIST_CACHE_ENABLED=true` (the stamp retiring cached Home, E5); a fresh first-run account gets no arrival line (About's own first-run line may draw there) and no seen
  key (H7); the About entry `upcoming-precons` draws. FIXTURES on local-dev
  only (production and staging refused by branch id): two `commander` sets `pqaset` and `pqalist`, a precon listing
  `pqalist`, a day-old non-baseline `catalog_first_seen` stamp per arrival, and a temporary Clerk test
  user on the DEVELOPMENT instance (its key must be `sk_test_`), all removed in its `finally` with the account's seen
  keys; the account's `user_prefs` row (its seen keys and About fields, or its absence) is read before any page and put
  back exactly, then re-read as a check. `PROBE_BASE` must be loopback with a port. Needs a `next start` on `PROBE_BASE` over the same database with `LIST_CACHE_ENABLED=true`; stop it by its own PID.
- `pnpm probe:welcome-strip` presses Home's welcome-credits strip (plan `2026-10-21-welcome-credits.md`, PR 2) at
  390x844 and 1300x900, through `lib/surface.mjs`: the strip is above the fold on the first-run Home and on the
  dashboard (under the page head); `Where they work` opens `Where credits work` in the shipped SocialModal, before a
  collection with the lock line once, no Try it, five rows and the teaser, and with cards and no deck with Help me choose
  first carrying Try it and the reason line once; Escape closes it; the /credits Welcome cell reads `expire <date>` once
  hydrated and opens the same sheet with no teaser; ✕ hides the strip, writes `user_prefs.welcome_strip_dismissed_at`
  (polled) and a reload draws none. FIXTURES: a fresh Clerk test user on the DEVELOPMENT instance (`sk_test_` refused
  otherwise), a welcome lot inserted for it (15, expiring in 30 days) and twelve collection rows for the dashboard; no
  other account is read or written, and the user and every row it holds are removed in its `finally`.
  `WELCOME_PROBE_KEEP=1` keeps the account for a contact sheet (`WELCOME_PROBE_STAGE=first-run` stops before the
  collection rows) and prints its address; `WELCOME_PROBE_CLEAN=<address>` removes a kept one. The database is the
  worktree's `.env` (local-dev or a scratch branch; production and staging refused by branch id). Needs a server on
  `PROBE_BASE` (loopback with a port) with `PAYMENTS_ENABLED=true`; stop it by its own PID.
- `pnpm probe:tour-credits` presses the first-run tour's Credits stop (welcome credits addendum onboarding, PR 2) at 390x844
  and 1300x900. With a live welcome lot and the strip drawn the tour is seven stops and the fifth, `5 of 7 · Credits`, lights
  the strip (the ring is its box plus 8px), lists six rows and, at 390, brings the strip to 14px under the top with the docked
  card under it. With `welcome_strip_dismissed_at` set the same tour is six stops, with no stop count in its foot and no Credits stop.
  `TOUR_CREDITS_DASHBOARD_EMAIL` adds the dashboard replay leg for an account with cards and a live lot. FIXTURES: a kept
  `probe:welcome-strip` account (`WELCOME_PROBE_KEEP=1 WELCOME_PROBE_STAGE=first-run`) named in `TOUR_CREDITS_EMAIL`; the one
  write is that account's `welcome_strip_dismissed_at`, set for the closed leg and put back in a `finally`. The database is
  the worktree's env file (local-dev or a scratch branch; production and staging refused by branch id); the server needs
  `WELCOME_CREDITS_ENABLED`, `PAYMENTS_ENABLED` and `PRECON_UPGRADE_ENABLED` (the sixth row) on. `probe:tour`'s dashboard leg expects six stops: run it on an account
  with no live lot. `PROBE_SHOTS=<dir>` keeps a screenshot per width.
- `pnpm probe:deck-tile-export` proves Export from a `/decks` tile's ⋯ menu, in a browser at 1300x900 and 390x844: the
  first tile's menu, then Export, opens the deck page's own export dialog (`Export deck`) over `/decks`, its preview
  naming the deck and counting its cards, drawn above the tiles (what is painted at the dialog's own title belongs to
  it), with no navigation away; Escape closes it and focus returns to the tile's ⋯ button. The dialog's data is read on
  the press (`readDeckExport`), never from `/decks`' cached payload. A run that finds no tile fails. Its one write is the
  About row `clearAboutSheet` sets, read before and put back in a `finally`. Point it at `local-dev` through a server you started (`PROBE_BASE`), and stop that
  server by its own PID; `PROBE_SHOTS=<dir>` keeps a screenshot per width.
- `pnpm probe:about-banner` presses About's launches on Home's banner (About visual plan `2026-10-27-about-visual.md`,
  PR 6b; handoff `design_handoff_the99_about_visual`, call 7, Ways-In "Banner") at 390x844 and 1300x900. On the
  Dashboard: one launch (`New on Decks: Lock cards …`, a crop in the mark's place, 64x48 cut from the phone capture at
  390 and 56x38 from the desktop capture at 1300, Show me to `/about/decks?lit=…#your-deck`, ✕ 44 at 390 and 32 at
  1300, one line and no heading); `/decks` and `/collection` draw no line and redirect nowhere for a reader who is
  behind; ✕ closes it, focuses Home's `h1`, writes the launch's ack and raises the floor (polled in `user_prefs`), and a
  reload draws none with `LIST_CACHE_ENABLED=true`; ✕, a client navigation to `/decks` and Back draws no line; Show me
  lands on `/about/decks` with Lock cards marked New, the visit writes its key and keeps the floor, and Back to Home
  draws no line (the client acknowledgement); two launches (the `New in the app` band, a line each in page order, a
  44x32 crop on the label's line and the diamond on the rule's, a Show me each, one ✕ writing both acks); A2 (a launch
  and an arrival fixture: `New in the app`, About's line first, each line its own link, one ✕ writing both halves); and
  the first-run line on the Dashboard for an account with cards and no About history, Show me to the `/about` index,
  whose ✕ writes the floor and every drawn unit's key. On the first-run checklist, a fresh Clerk test user: the
  first-run line with no ✕, one launch with no ✕, and nothing for a current reader. The sign-in account's About state is
  its `user_prefs` row alone ("current" is the floor, every catalog id and every unit key; one launch drops Lock
  cards' key and `locked-cards`; two drop the lock rule's key too), read before any page and put back exactly in
  `finally`, then re-read as a check. FIXTURES on local-dev only (production and staging refused by branch id): a
  `commander` set `pqbset` with a day-old non-baseline `catalog_first_seen` stamp, and the temporary user (its key must
  be `sk_test_`), all removed in its `finally` with every row the user wrote. `PROBE_BASE` must be loopback with a
  port. Needs a `next start` on `PROBE_BASE` over the same database with `LIST_CACHE_ENABLED=true` (Never cut is always on); stop it by its own PID.

## probe:store-show-me

- `pnpm probe:store-show-me` (`E2E_AUDIT_USER_EMAIL=alpha-test+clerk_test@the99.app PROBE_BASE=http://localhost:<port>`, local dev server only) presses the store choice announcement's Show me on Home's banner at 390x844 and 1300x900. With `STORE_PREFERENCE_ENABLED` on for the account (a per-user `flag_overrides` row marked `probe:store-show-me`, removed in `finally`) and every other About unit seen, the one launch is the sentence on Shopping's total; the probe asserts Show me's href is `/settings#settings-store`, the press lands there with the store section in the viewport, the press writes the sentence's key to `user_prefs.about_seen_ids`, and Home then draws no line. A launch names its own destination with `sentenceDestinations` on its About label; every other launch still opens About and is answered by the About visit. The account's `user_prefs` row is read first and put back exactly; production and staging are refused by branch id.

## probe:lock-shift

Locking the first card, and unlocking the last, move nothing on the deck page. With Lock cards on it presses the first
lock and then the unlock on a real deck at 1300x900 and 390x844 and asserts the key line, the group headings, the first
rows and the document's own size (so a scrollbar appearing) are where they were, to half a pixel. The first version found
the cause of Hugh's 2026-10-15 report: the first lock adds a `locked` entry to the mark key, and its 14px inline-flex
sample sat on an inline wrapper's baseline, so the key's (hidden) slot grew 2.8px and pushed the list down. Fixed by
making the wrapper a flex box and holding the room for the `locked` entry in the slot. Never cut is always on, so it needs
a deck with no locked card (`PROBE_DECK`); it locks one card and unlocks it. Writes to `local-dev` or a
scratch branch only, and refuses staging and production by `neon.branch_id`.

- **A contact-sheet width takes a `"camera"`** (card scanning, the card's outline, 2026-10-16), for a surface that reads the camera.
  `"camera": { "w", "h", "card"?, "share", "cx", "cy", "angle" }` on a width makes the runner start that width's own Chromium
  with a fake camera (`scripts/lib/fake-camera.mjs`) playing one still scene, written as an MJPEG clip: an empty playmat, or the named
  card (Scryfall's image) covering `share` of the picture, centred at (`cx`, `cy`) and turned `angle` degrees. The scanner then
  reads a real frame through the real detector and embedder, so `docs/superpowers/inventories/card-scan-outline.json` photographs
  the outline following a card held off-centre (phone-card, desktop-card) and the empty table with its one-line hint (phone-empty,
  desktop-empty). It needs a network (the card image, the
  models and onnxruntime-web). The first request to a cold `next dev` can pass the sign-in's 30s, so warm the server first.
  It adds nothing: an add would write a ledger entry. The smallest card the detector reads, measured 2026-10-16 on the real
  models over a 1280x720 frame (two cards, flat and tilted 15 degrees, off-centre): the sharpness gate holds down to a card
  covering 4% of the frame and fails at 3%; `MIN_CARD_AREA` (5%) is the tighter of the two, and the embedding stays within 0.9 of
  the card seen at 30% only from about 12% of the frame (about 8% reads 0.74 to 0.81, 5% reads 0.52 to 0.57).

## probe:deck-scroll

Opening a deck lands at the top of its page. Hugh saw Deck Details land at the bottom once, near the tokens, after a scroll
to the bottom of /decks (Android, production, 2026-10-17). It is **parked as can't-reproduce**. Every path landed at y=0 in
Chromium and WebKit at 390x844, at full speed and under Slow 4G with a 4x CPU throttle. The paths: /decks, Home and a
folder, each scrolled to the bottom; Back to the restored list, then another deck; and the deck a phone prefetches in full,
which commits with no loading screen. On deployed staging, READ-ONLY: it signs in with a minted Clerk ticket and only loads
pages, scrolls and presses links. Exits 1 if any landing settles anywhere but 0. Run it first if the report comes back, with
`PROBE_STARTS`, `PROBE_SIZE`, `PROBE_ENGINES` and `PROBE_SLOW=1` to match the reader's device and the page they came from.


## probe:deck-bar-gap

On a phone, Deck details' pinned "Your deck" bar and the app header move together on a scroll back up, so no frame shows the
page between them. Hugh saw the header snap back and cards flash in the gap (staging, 2026-12-09). `PROBE_BASE=http://localhost:<port>
pnpm probe:deck-bar-gap` (local dev only, development Clerk, read-only): at 390x844 and 1300x900 it opens the first deck on /decks,
scrolls down until the bar is stuck, then scrolls up in wheel steps (the header comes back) and down again (it leaves) while a rAF
loop records, every frame, the header's bottom edge and the bar's top edge. The phone runs twice, at full speed and with the CPU
throttled 4x (CDP `Emulation.setCPUThrottlingRate`): a `top` transition runs on the main thread and starts a frame or more after the
header's compositor slide, and the gap it opens grows with the throttle (shell motion handoff H3). Checks: the deck scrolls far enough,
the bar is stuck with the header away, the header is drawn, and the widest gap (bar top minus header bottom) over the stuck frames is
at most 1px on each leg. `PROBE_SHOTS=<dir>` saves a frame per width, `PROBE_TRACE=1` (or `bad`) prints the frames and the riders'
`animate` calls. Mutation that fails it: `useQuickReturn` not handing the riders their translate (the `el.animate(...)` loop in
`use-quick-return.ts` emptied): the bar's `top` lands on the header's room at once and the gap reads the header's whole height (79px)
at both speeds on the scroll up. Publishing `--header-offset` in the scroll tick, before the header's slide starts, fails it by a smaller gap.
Needs a deck on the signed-in account that is long enough to scroll about 1200px.


## probe:anthropic-cost

`pnpm probe:anthropic-cost [YYYY-MM ...]` reads The 99 workspace's month from Anthropic's Usage and Cost Admin API
through the shipped, uncached `readWorkspaceCost` (`src/lib/admin/anthropic-cost.ts`), the read behind the admin Costs
page's workspace row. It touches no database and writes nothing. With no month it reads the current month and the one
before, which settles whether a current month clamped to now is accepted and how far back the report serves; its output,
figures only, goes in the PR body before the first PR merges. It prints the month, `ok` or the unread kind (`refused`,
`rejected`, `upstream`, `shape`, `no_workspace`, `ambiguous_workspace`), the match count, the window it sent (and whether
`ending_at` was sent or omitted), the workspace, other-workspaces and org figures in dollars, and the keys on The 99 as
a count with how many are active (or the key list's unread kind): never an id, a key's name or hint, a header or a body.
Exits 1 with no key or when any month is unread; a key list that fails alone does not.

**The key is read from the shell only.** `ANTHROPIC_ADMIN_KEY` is never put in `.env`: `scripts/lib/env.mjs` loads `.env`
with `override: true`, so a value there would silently win over the shell's, and a file is a place a key leaks from. The
probe does not load `.env` at all. The key is Sensitive in Vercel, so `vercel env pull` cannot fetch it: type it for the
one command, `read -s ANTHROPIC_ADMIN_KEY && ANTHROPIC_ADMIN_KEY="$ANTHROPIC_ADMIN_KEY" pnpm probe:anthropic-cost; unset
ANTHROPIC_ADMIN_KEY`. With no key it prints `no_key: ANTHROPIC_ADMIN_KEY is not set in this shell` and exits 1.

- `pnpm probe:public-loaders` (launch epic F3 groundwork) runs the public card and commander loaders against a real catalog,
  READ-ONLY (it only selects; point it at staging with `PROBE_READ_URL=<url>`, otherwise it reads `.env`'s `DATABASE_URL`).
  It proves no two cards share a 12-hex address prefix (and prints how many 8 hex would have collided: 0 of 35,630 on
  staging, 2026-10-18), that twenty cards and twenty commanders load by their own address, that a wrong name part still
  resolves to the canonical address, that a prefix no card has is `not-found`, and prints the per-load read time. Its
  landing case (public landing PR 1) runs the landing loaders UNCACHED (the cached readers need a request): every
  `loadLandingStats` count reads (it prints them; a missing key is a failed count), `loadPreconsWithOverview` lists the precons
  whose Overview is current and written for their list now (the `preconOverviews` count is its length), and the first reads back its own Overview by file name while an unknown
  file reads as none. A branch where no Overview was built or copied prints that and skips the read-back.

- `pnpm probe:public-pages` (launch epic F3 PRs 2b and 3b) requests the public card and commander pages over HTTP, SIGNED
  OUT (no cookie, no browser), against a running server: `PROBE_BASE=http://localhost:3110 pnpm probe:public-pages`, served
  with `PUBLIC_PAGES_ENABLED=true`. Read-only, and it refuses the production host. For each id in `PROBE_CARDS` (12 hex,
  comma-separated; default the boards' four: A1 Rootha `348c67ef9ccc`, A2 Valki `907ae51722d5`, A3 Ghalta `b0b6be0c41cf`,
  A4 Sol Ring `6ad8011d3471`) and in `PROBE_COMMANDERS` (default the seven rows of `f3-commander-page.json`, under
  `/commander/`, whose `og:title` must end ` · Commander · The 99`) it proves the bare id and a wrong name part both 308 to one canonical address, that address
  answers 200 with the page's marker, `og:title`, `og:description`, `og:image` and `twitter:card` `summary_large_image`,
  and the `og:image` answers 200 `image/png`. An unknown id (`PROBE_UNKNOWN`, default `000000000000`) answers 404 with the
  public not-found (C3) in its payload with no card or commander page, under both prefixes, and no `View decks` in the drawn markup (the 404 is an empty shell the browser draws, so `Back home` itself is proved by the contact sheet's C3 row in a real browser, not here), and its image a bare 404. No response may carry
  `Set-Cookie`. Exits 1 on any failure, after a summary.

- `pnpm probe:fan-content-notice` (launch epic A1) reads the Fan Content notice's RESOLVED geometry at 390 and 1300: on `/`, `/sign-up`, `/join/<token>`, `/friend/<token>` and `/offline` signed out, and, when `E2E_AUDIT_USER_EMAIL` names the read-only audit account on Clerk's development instance, on `/`, `/decks` and `/collection` signed in. Read-only. Point it at a server serving THIS worktree. Signed in it also opens the pages with a `fixed` bottom dock (the deck picker, the Help me choose form, a precon, About's gate bar; a deck's top-off bar through `PROBE_TOPOFF_PATH`, opened by pressing the strip's door) and checks the notice's last line clears the topmost dock at the scroll end (A1b, `useDockClearance`). A page that draws no dock at that width reports SKIP, never PASS; the gate bar needs a reader behind on About with the sheet switch off.


- `pnpm probe:r3-addendum` closes out three R3 addendum changes in a real browser at 390 and 1300: the support link's `--fg` words and `--accent` underline on `/credits` (item 4, computed values against the resolved properties), Help me choose's phone dock for a spent reader (item 10: the dock 92px with no `Get more credits` in it, the link 44px under the `Anything else?` caption on the field's left edge, the dock clear of the Sets field, and at 1300 the credit line's link with the phone copy not displayed), and the Find a deck landing (item 12: `/collection?avail=free&tool=find-a-deck` opens the first card at `data-sheet="full"` at 390 with the door in the viewport and `data-target-halo` held about 2.4s, the next card at the teaser; at 1300 the door is haloed with no snap change). It runs as ONE per-run Clerk development-instance user (`+clerk_test`, code 424242) with its own spent `model_calls`, three owned cards and a deck, and removes every row keyed to that id by schema (each `user_id` table, retried for foreign keys; `purgeAccount` reads tables a migration-behind local-dev lacks) and deletes the Clerk user in a `finally`. It never signs in as the audit account. `PROBE_DB_BRANCH` must name the reported branch and is refused on production and staging. Serve THIS worktree from the same `.env` with `PAYMENTS_ENABLED=true`, and set `PROBE_BASE`; screenshots go to `PROBE_SHOTS`.

- `pnpm probe:push-subscriptions` (push PR 2) proves push's device rows and choices against a real database: one row per endpoint and a re-subscribe refreshes it; a browser that signs in as another account takes the row over; a reader keeps at most 10 devices and the oldest go; a removal deletes only the reader's own row; the push choice follows the feed's rule (spare-request on by default, a tick stamps it, an unchanged save writes nothing, the feed's own choice untouched); the account purge takes every row. It WRITES: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports and never staging, production or local-dev; its accounts are made-up ids and it removes every row it wrote.

## probe:strategy-focus

A deck's strategy focus is picked from the strategy block's legend on the Tuning landing and cleared by Clear focus, in a real
browser at 390 and 1300, and each press survives a reload: the write landed, not only the optimistic draw. Needs
`SF_DECK` naming an analyzed deck of the signed-in account
with a strategy. It WRITES that deck's `strategy_focus` and puts back what it found in a `finally`, verified. It refuses
before the first press unless the checkout's `DATABASE_URL` (the database a server started from the same worktree
reads) is a scratch branch (`assertScratchBranch`): run the server from that worktree. Mutation-checked: an action that answers without writing fails the reload.

- `pnpm probe:push-flush` (push PR 3b) proves the flush against a real database with a FAKE sender, so nothing leaves the machine: a live push goes once with the feed's own words and its row is settled; a second flush sends nothing twice; a device inside its held hours gets nothing and the row waits, then the morning release sends ONE push per kind; a 410 deletes the device; a transient failure leaves the row for the next run (and a good device is not blocked by a bad one); a reader with no device, the switch off, or a row that no longer resolves is abandoned, never sent; a device that subscribed after an event never gets it; a row a week old is pruned. It WRITES: `PROBE_DB_BRANCH` must name the branch `DATABASE_URL` reports and never staging, production or local-dev; its accounts are made-up ids and it removes every row it wrote.

- `pnpm probe:launch-landing` (app loader, desktop addendum) proves where the cold-start loader's flying mark LANDS: it signs in as the audit user, stands in for the installed app (`(display-mode: standalone)` answered true before the head script runs), freezes every animation at 1500 ms (past the 1472 ms landing) and compares the flyer's centre diamond with the shell's own crown (its position and its size) at 1280x800 and 1920x1080 (the 62px rail), 768x560 (the narrowest rail window), a 1180x820 touch tablet (the 88px rail), an 844x390 short touch window (the rail, 16px down) and a 390x844 phone (the header, the regression). `PROBE_BROWSER=webkit|firefox` runs it in that engine and `PROBE_SHOTS=<dir>` saves each window's frozen frame for a contact sheet. Turbopack's file watcher can fail on a crowded machine (FSEvent): serve with `next dev --webpack` then, and add `WS_NO_BUFFER_UTIL=1 WS_NO_UTF_8_VALIDATE=1` if the server throws `bufferUtil.mask is not a function` (that is the `ws` package's optional native addon under webpack, not the watcher). Firefox has no `isMobile`, so its touch windows run as touch-enabled desktop ones: its tablet result is not a tablet result. A negative control forces the old phone landing at the desktop window and must miss. Run it against a dev server on a free port with `PROBE_BASE`; needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.
- `pnpm probe:launch-scrollbar` (app loader) proves the page cannot scroll, so draws no scrollbar or indicator, while the cold-start loader plays: it stands in for the installed app, freezes every `ll-` animation at 500 ms (`<main>` held at its 10px `ll-page` lift), wheels the page and reads `scrollY` at 390x844 and 1280x800. Programmatic `scrollTo` ignores `overflow`, and macOS Chromium draws overlay scrollbars with no gutter, so the wheel is the measure. Mutation: `html[data-launch]:has(.launch-loader) { overflow: visible }` fails both widths. A control per window un-clips the root and must scroll; each window also asserts there is a scroll area (the page is taller than the window), so the check cannot pass vacuously. Run it against a dev server on a free port with `PROBE_BASE`; needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.
- `pnpm probe:tab-navs` (Hugh, 2026-11-15) measures two tab navs. Commanders (`/commanders`): at 390 the four tabs share the strip (equal widths, the last tab's right edge within 6px of the strip's, no sideways scroll), and no tab at either width carries a count. Deck Details (the audit user's first deck): at 390 the five builder tabs fill the row with no scroll, and at both widths only Your deck carries a count. Scoped to the builder's own tablist (`:has(#tab-deck)`), since the Your deck panel holds a second tablist (All, Shopping). Mutation: reverting `place-strip.tsx`, `commanders-place-head.tsx`, `builder-tab-specs.ts` and `builder-tabs.tsx` fails the Commanders reach check, the Deck Details count, scroll and (at 1280) count checks. The Hidden-count check only bites for an account with something hidden. Read-only; needs `E2E_AUDIT_USER_*` with a deck and `CLERK_SECRET_KEY`; never production.
- `pnpm probe:history-local-time` (#2986) puts the browser in Pacific/Auckland (UTC+13 in November, so a ledger entry written 13:29Z reads 02:29 the next day) and loads `/collection/history` at 390 and 1280. For every entry older than an hour it asserts the `<time>` text is the clock in that zone computed from its own `datetime`, its `title` is the full stamp in that zone, and the day heading above it names that zone's date. A run with no entry older than an hour fails (it would measure nothing). Mutation: forcing the clock's zone to UTC in `useHistoryClock` fails the clock, title and heading checks at both widths (`4:24 PM` under `Oct 15` for an entry that is `5:24 AM` on `Oct 16`). Read-only; needs the audit user's ledger to hold an entry (local-dev has ten), `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production. Unit tests pin America/Denver, a DST change and another year (`history-view.test.ts`).
- `pnpm probe:draft-hidden` (#2988) opens each tile's ⋯ menu on `/decks` (390 and 1280) until it finds a deck the owner's Settings rules hide, and asserts: no checkbox in that menu; the why block names the reason; the Settings way out links to `/settings#settings-decks-unfinished` (`-see` when the master switch is off); `Commit as v1`, where offered, links to `/decks/<id>/changes?commit=1`. Then it presses the Settings link and asserts the named row carries `data-washed` and sits inside the viewport (the page streams in after mount and the router scrolls on its own, so the row is re-centred at 300 and 900 ms unless the reader scrolled; `PROBE_DEBUG=1` prints scrollY over time). A run that finds no hidden-by-rule deck fails. Mutation: `hideLocked` forced false (the old ticked row) fails the first check at both widths. Read-only; needs an unfinished deck for the audit user (local-dev has Drafts), `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.
- `pnpm probe:combo-presses` (three Collection presses, small items 3.4a, 3.4b and 3.12b; the Save step also holds every Server Action 2.5s and asserts the card is back inside 800ms of Save, 3.12) at 390x844 and 1300x900: Own one opens only the combo sheet and a frame sampler asserts no card's details shows on the way (main opens the card first); a card pressed inside an Own both combo pages through the pair ("1 of 2"), not the collection ("837 of 2,926", the list's `OpenCardSync` re-filing the open card's siblings); and Edit copies > More > Save, from a card pressed in the list, leaves no frame with neither the sheet nor the card on screen (433ms on main, 0ms fixed). It WRITES one copy: run it on a scratch branch from local-dev with the dev server's `DATABASE_URL` pointed at it, never local-dev itself. `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>`. Fails on main at both widths for the second and third checks, and at 390 for the first. Needs `E2E_AUDIT_USER_*` (a `+clerk_test` account) and `CLERK_SECRET_KEY`.
- `pnpm probe:consider-add` (walkthrough 8.3b) at 390x844 and 1300x900: adds an owned card from an open role shelf in Tuning > Consider and samples every frame for 12 s. The added card must stay in its shelf, the shelf must never close, and the tile count must never drop (main: the revalidation after the add returns suggestions without the card, so it showed "In deck" and then vanished). It WRITES one card to a deck: run it on a scratch branch with the dev server's `DATABASE_URL` pointed at it. `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>`, optional `PROBE_DECK=<deck id>`. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`.
- `pnpm probe:tour-ask-delay` (walkthrough 3.13b) at 390x844 and 1300x900: presses `Take the tour` in the account menu on Home and times the press to the first tour card (a first press warms the route; the second is measured). Budget 450 ms; main waits out the 600 ms arrival hush (about 660 ms), fixed about 50 ms. Read-only. `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>`. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`.
- `pnpm probe:b12b` (walkthrough 12.12, 8.12a, 7.5b) at 390x844 and 1300x900: presses a token's `I have one` with the server action held and asserts the button draws the busy edge (`aria-busy` plus the `busy-edge-sweep` background strip), then that the Undo receipt shows and Undo unmarks the token; opportunistically asserts the Mana Balance `Trade 1 X for it` label is centered in its button (SKIP when no deck offers a trade). It WRITES (marks one token, then undoes it): run it on a scratch Neon branch from local-dev. `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>`. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`.
- `pnpm probe:combo-landing` (a combo notification opens the combo's sheet) lands a push tap's address (`push-card`, `push-combo=1`, `push-variant`) on Home at 390x844 and 1280x800 and asserts the combo's sheet (`[data-card-combo=<variant>]`) is on screen with no press and the address is stripped. The card is the one in the most two-card variants and the variant is read off its own combo block (a control load without `push-variant` opens the card with its block and no sheet). The landing mounts only with the reader's `PUSH_ENABLED` on, so the probe writes one user-scoped `flag_overrides` row for the signed-in account (`probe-combo-landing`, deleted in its `finally`; production and staging refused by `neon.branch_id`), and waits out the 30 s switch snapshot (`SNAPSHOT_TTL_MS`) before each landing, so it takes about two minutes. Mutation: `if (combo && false) openComboSheet(...)` in the provider's `comboVariantRef` effect fails both widths. The feed's See the combo opens through the same provider call (`comboVariantId`), pinned by `card-detail-combo-sheet.test.tsx` and `feed-item.test.tsx`. Needs `E2E_AUDIT_USER_*`, `CLERK_SECRET_KEY`, `DATABASE_URL`; never production.
- `pnpm probe:combo-feed-link` (a new-combo feed item links to the Collection combos view) signs in, loads Home at 390x844, 820x1180, 1180x820 and 1300x900 with the marked item `scripts/seed-combo-feed-fixture.mts seed` inserts (`remove` deletes only that row and its sentinel `combo` stamp; production and staging refused by `neon.branch_id`), and asserts See your combos is drawn (the lead card's ghost press or the row's second press), links to `/collection?combos=both&new=<variant>`, is not nested in another press and is at least 28px tall; then presses it and expects `[data-combos-view]` with a `[data-combo-new]` tag, and checks See the combo still opens its sheet. `PROBE_BASE=<dev url>`. Fails on main, where the item has no such link. Needs `E2E_AUDIT_USER_*`, `CLERK_SECRET_KEY`, `DATABASE_URL`; never production.
- `pnpm probe:combo-tilt` (the combo sheet's pair leans as drawn, small items 12) lands the same push address as `probe:combo-landing` at 390x844 and 1300x800 and reads each plate's computed card-art transform: the first plate must read -2.5deg (counter-clockwise), the second +2.5deg, each plate must turn about its inner bottom corner (first bottom right, second bottom left), and no plate text may sit in a rotated box. It writes one user-scoped `PUSH_ENABLED` override marked `probe-combo-tilt` and deletes it in its `finally`; it refuses shared branches. `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>` keeps the two frames. Fails with the `transformOrigin` removed (the origin check, both windows). On a machine where Turbopack cannot start, run the dev server as `WS_NO_BUFFER_UTIL=1 WATCHPACK_POLLING=true pnpm dev --webpack`.

- `node scripts/probe-deck-flip.mjs` (deck flip strip, #2999 PR 2; `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>` keeps the two frames) signs in, opens a deck directly (left link reads All decks), then from the Decks list's second tile (strip reads `2 of N`), measures the squares (44px phone, 36px desktop), the key hint in the desktop label only, Next opening the third tile's deck and the place moving, scroll at the top, and on desktop an arrow in a field, a Shift+arrow and a bare ← (previous deck). Read-only; needs an account with 3+ decks. Fails with the field guard in `arrowFlips` removed (three desktop checks).

- `node scripts/probe-search-printings.mjs` (the printings strip in card details opened from search, alternate printings R2; `PROBE_BASE=<dev url>`, `PROBE_QUERY=<a card with 6+ printings the account owns none of>`, default Black Lotus, `PROBE_SHOTS=<dir>` keeps the frames) signs in, opens the card from card search, and at phone and desktop checks the strip lists the printings with one thumb shown and no printings disclosure on the Set field; on the phone a real CDP touch swipe scrolls the strip and neither pages the card nor moves the sheet; on desktop the ▸ paddle scrolls it and ◂ appears, and ArrowLeft moves focus; selecting a thumb shows it (pressed thumb, number in the title area, the live line), Add to collection opens Edit copies at that printing, and a fresh open has forgotten the view. Read-only (the staged line is discarded). Fails on main, where the card has no strip (every check after the first). The owned-card half (owned first, then the rest) is covered by `card-modal-strip.test.tsx`; the R1 owned probe was retired with the in-field browse.
- `node scripts/probe-deck-drag-order.mjs` (Arrange mode on /decks, the custom order drag; `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>` keeps a mid-drag frame; needs an account with 3+ decks, the fixture has 25) drags the ⠿ handle with real pointer events (a mouse, and CDP touch events) at 390 and 1300, mid-list by 1, 2 and 5 slots each way, from the ends and past them, and checks the row lands in the slot it was dropped on, the drag is never cancelled mid-way (no `lostpointercapture`), the order DRAWN mid-drag is the order after the drop (nothing snaps back), no row moves when the handle is pressed, the lifted row stays under the pointer through a 360px drag, and held at the bottom edge the first deck autoscrolls to the last slots. Read-only (Done is never pressed). Fails on the pre-fix `arrange-decks.tsx`, which reordered the DOM mid-drag: a row dragged down lost pointer capture and snapped back.
- `node scripts/probe-start-a-deck.mjs` (the new-deck screen's `How we build it` choice, guided build PR B; `PROBE_BASE=<dev url>`; read-only, needs the local-dev fixture account, which has The Wise Mothman scored. At 390 and 1300, with and without three `?select=` picks, it asserts two radios with Free build pre-marked, rows at least 44px tall, the mark moving on a press, the Your picks block with one thumb per pick and the unowned tag, and no sideways scroll. Fails when the default build is changed from `free`.)
- `pnpm probe:guided-direction` (the guided sheet's typed direction, 5.6 PR 2; `PROBE_BASE=<dev url>`; read-only, never presses the confirm. Needs the fixture account with the Guided row on: the `PRECON_UPGRADE_ENABLED` override (`node scripts/probe-guided-run.mjs seed` sets it, `clear` removes it), at least 2 credits, and migration 0294 applied on the branch. At 390 and 1300 it asserts the words box on the Strategy step marked optional, `[[` opening the card list and a pick landing as a tag, the box stopping at 800 characters, the Cards step's *You wrote* quoting the words, Edit returning to the box with them intact, and the words surviving a close and reopen. Fails with `guided-sheet.tsx` reverted to main.)
- `pnpm probe:choose-colour-scope` (Help me choose's colour answers stay in that run, #3738; `PROBE_BASE=<local dev url>`, a signed-in `+clerk_test` user via `E2E_AUDIT_USER_EMAIL`). Presses a pip, runs the form, then opens For you and Discover: no `c=` in either address, no pip lit; the reverse (a For you colour does not pre-fill Help me choose). Phone and desktop. It submits the form, so it spends the account's daily free run; local server only.
- `pnpm probe:choose-first-loader` (Help me choose's first press, `PROBE_BASE=<local dev url>`, a signed-in `+clerk_test` user via `E2E_AUDIT_USER_EMAIL`; read-only, local server only). Holds the route's navigation request for 3s (never a prefetch), presses the real Help me choose tab at 390 and 1300, and checks the loading screen (`pending-overlay`) is up within 100ms of the press while the page is still For you's and the form has not arrived, the strip stays above it, and the screen clears when the form lands. Red with `pendingRouteFor`'s `atPress` rule reverted (the tab highlight moved and nothing else did). A kept route draws no overlay, and its own `loading.tsx` commits only from a live prefetch entry or the server's first byte; production prefetches, so this probe proves the press-time screen does not depend on that. `src/lib/shell/pending-routes.ts`.

- `pnpm probe:collection-finish-correction` (`PROBE_BASE=<dev url>`, `PROBE_USER_EMAIL=<a +clerk_test address>`, `--branch=<scratch branch id>`) seeds one unowned card as a 2-copy nonfoil holding with an old added date (2026-01-15) for the audit account, then at 390 and 1300 searches it, opens details, presses Foil in Edit copies and Save. It asserts one foil holding stands with the OLD added date and the nonfoil one is gone, that the ledger holds one `edit` entry of two rows with `raised` and `lowered` both 0, that `/collection/history` draws the "Finish changed" tag, and that Undo then Revert puts the nonfoil holding back with its date. Mutation: with `inheritDate` off in `planEdit` the foil row takes the save's own date and the history list reads the edit as a removal plus an add, so the date and tag checks fail. Writes the account's rows for one card and removes them in `finally`, so it calls `assertScratchBranch` and runs only on a scratch branch off local-dev (`DATABASE_URL` points at it, `--branch` repeats its id). Needs `E2E_AUDIT_USER_EMAIL` and `CLERK_SECRET_KEY`.
- `pnpm probe:undo-revert-inert` (`PROBE_BASE=<dev url>`, `PROBE_OWNED_QUERY=<a card the account owns>`, default Sol Ring) opens an owned card's details at 390 and 1300, adds one copy, presses Undo on the Edit copies toast and asserts the Revert dialog has no `[inert]` ancestor, that a hit-test at the Revert button's centre lands on it, and that pressing Revert closes the dialog (it closes only on a committed revert). It waits out the dry run (the button is disabled while it reads). The toast lives in the shell beside `<main>`, and a card modal makes everything beside its path inert, so a dialog drawn inside the toast's wrapper was dead; `RevertConfirm` now portals to `document.body` with `inertExemptProps`. Mutation: restoring the inline return fails all three checks at both widths. Writes one copy then reverts it on the audit account; a run that fails after the save takes the copy back in its `finally` (it presses Undo and Revert with `el.click()`, which goes around `inert`; the ledger keeps the edit and revert pair); local-dev or a scratch branch only, never production or staging. Needs `E2E_AUDIT_USER_EMAIL` and `CLERK_SECRET_KEY`.

- `node scripts/synthetic-probe.mjs` (hourly in Actions, `docs/agents/ops.md` "Synthetic probe") loads production's landing, sign-in and a join page and exits 1 if one fails. It is the one probe that points at production, because it is read-only: it never signs in, writes, sends mail or presses Send code. `PROBE_BASE` points it elsewhere; `SYNTHETIC_JOIN_CODE` gives the join step a live flyer code (the email field is filled, never submitted).

## probe:pending-width

`pnpm probe:pending-width` proves a button that swaps to a shorter label while it works holds its width (`SteadyLabel`, `src/components/ui/steady-label.tsx`). It signs in as the audit user and loads `/preview/landing` (the admin-only copy of the signed-out landing, so no landing switch is needed), holds the launch panel's server-action POST open, presses the button and compares its width before and while pending at 390 and 1300; it exits 1 if the width moves more than 0.5px, and a negative control that strips the held words (what main draws) must shrink at desktop; the panel's button is full width on a phone, so there it can only hold. Run it against a dev server with `PROBE_BASE`; needs a browser and the audit user (`E2E_AUDIT_USER_*`, `CLERK_SECRET_KEY`), and a local dev server whose `ADMIN_USER_IDS` holds that user and `ADMIN_ENV_LABEL=staging` (a webpack dev server also needs `WS_NO_BUFFER_UTIL=1 WS_NO_UTF_8_VALIDATE=1`); never production.

## probe:precons-pip-row

`pnpm probe:precons-pip-row` proves the precon colour row draws the Filters sheets' pips below 768px and the wide pips from 768px. It signs in as the audit user, opens the list (`/decks/precons`) and the pick view (`/decks/precons?pick=own`) at 320, 360, 390, 768 and 1300, and measures six pips (W U B R G and Colorless), each pip's box and the gaps between them (44px at 10px from 390 to 767, 40px at 8px under 390, 22px at 10px from 768), that a pressed pip lights a 2px ring held 4px off its box plus the ✓ tick at four-thirty (and presses it off again), horizontal overflow, the pips starting 16px in, and on the list that the sort trigger sits on the search line above the pips, inside the right gutter, with the pips ending inside the gutter (six 40px pips at 8px are 280px, which fits the 288px row at 320); on the pick view that the pips sit on their own line under the search. On main the phone row draws 22px pips and the lit pip draws a shadow ring with no tick, so those checks miss and it exits 1. `PROBE_BASE=http://localhost:3231 pnpm probe:precons-pip-row` against a webpack dev server (`pnpm dev --webpack`). `PROBE_SHOTS=<dir>` keeps each screen as a PNG. Read-only: a pip press is a client filter that only mirrors the address bar, and the probe presses it back off. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.

## probe:precons-pick-overflow

`pnpm probe:precons-pick-overflow` proves "Precons I own" (`/decks/precons?pick=own`) never scrolls sideways and keeps a 16px gutter on its right wherever the 900px column fills the page. It signs in as the audit user and measures, at 360, 390, 768 and 1300, the page's horizontal overflow and, below 1024px, the right gap of the last colour pip, the list and the Add boxes button. On main the column drew edge to edge at 768, so the last pip's touch target overflowed the page by 3px and all three gaps read 0; the probe fails those four checks there. `PROBE_BASE=http://localhost:3238 pnpm probe:precons-pick-overflow` against a dev server. Read-only. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.

## probe:precons-skeleton

`pnpm probe:precons-skeleton` proves "Precons I own" (`/decks/precons?pick=own`) loads behind its own frame, not the list's. It signs in as the audit user, opens `/decks`, pushes the pick route client-side and measures the loading screen the frame it appears (a MutationObserver: the response carries both the skeleton and the page, so the probe cannot hold it open), then measures the same blocks on the loaded page, at 390 and 1300: the title, the first row's position, the shortest of the first eight rows' height (a long name wraps and makes one row taller) and the sticky foot. Each must agree within 4px; on main's list skeleton all eight comparisons miss. `PROBE_BASE=http://localhost:3231 pnpm probe:precons-skeleton` against a webpack dev server (`pnpm dev --webpack`; Turbopack's FSEvent stream fails to start on some machines). Read-only: it writes nothing. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.

## probe:log-reminder

`pnpm probe:log-reminder` (`E2E_AUDIT_USER_EMAIL`, `E2E_AUDIT_USER_PASSWORD`, `CLERK_SECRET_KEY`, `PROBE_BASE=...`, local dev server) presses the closed table page's `Log this game` link at 390 and 1300 and asserts it lands on the deck's Games tab with `table=` and `game=<epoch ms>` and a prefilled Log form (C1), that a logged game draws its note and no button (L1), and that a table past its keep window says nothing is filled in and `Log it by hand` opens the blank Log form (C2). PR 2b adds Home's Game to log card (H): two games draw as rows (`home-log-row`), the ✕ hides a row at once and Undo brings it back, a row lands on the prefilled Log form, and at 1300 a hide is read back after a reload (stored, not client state) and the then lone one-game card's `Log this game` lands on the prefilled form. `PROBE_SHOTS=<dir>` saves the card's screenshots. It fails on main: the closed page there draws no game and Home draws no card.

Fixture: `scripts/seed-log-reminder-fixture.mts` (needs `RZ_FIXTURE_BRANCH` and `RZ_FIXTURE_USER`, and `seed-rule-zero-fixture.mts` run first on a migrated scratch branch made from local-dev; writes only its four tables `7a0e0000-0000-4000-8000-0000000000c1`, `...a1`, `...c2`, `...c3`; a rerun deletes them, which cascades away any `rule_zero_log_hidden` row the probe left, so reseed between runs). Every seat of a game shares one `started_at`, truncated to the millisecond: a game id is whole milliseconds (`gameMsOf`), so a microsecond tail never matches. Point the worktree's `DATABASE_URL` at the scratch branch for the run: `scripts/lib/env.mjs` loads the env file with `override: true`. Under `pnpm dev --webpack`, set `WS_NO_BUFFER_UTIL=1` or the database socket drops with `bufferUtil.mask is not a function`.

## probe:home-section-heads

`pnpm probe:home-section-heads` (`E2E_AUDIT_USER_EMAIL`, `E2E_AUDIT_USER_PASSWORD`, `CLERK_SECRET_KEY`, `PROBE_BASE=...`, local dev server) proves Home's tool-discovery E2 changes at 390 and 1300: the single-game Game to log card's ✕ sits in the card's top right corner (within 14px of the top and right edges) and does not overlap `Log this game` (G19), and the Home section heads that are drawn (What's new, the resume decks, Friends, Commitments) are 17px with no uppercase (G18). It hides one of the two fixture games first, so the card is the one-game card. `PROBE_SHOTS=<dir>` saves the card. It fails on main: there the ✕ is at the row's end at 1300 and the heads are small caps.

Fixture: the same as `probe:log-reminder` (`seed-rule-zero-fixture.mts`, then `seed-log-reminder-fixture.mts`, on a migrated scratch branch made from local-dev). The hide it presses is stored, so reseed between runs.

## probe:quiet-home

`pnpm probe:quiet-home` (`E2E_AUDIT_USER_EMAIL`, `E2E_AUDIT_USER_PASSWORD`, `CLERK_SECRET_KEY`, `PROBE_BASE=...`, local dev server) proves Quiet Home (tool-discovery addendum R1, design PR #3269) at 390x844, 1300x900, 1180x820 and 820x1180. From 1180 What's new sits in the main column, not the rail, under Pick up where you left off and aligned with it; from 768 its rows draw wide (three grid tracks: art, text, actions), and the phone's two below; below 1180 it stays above the decks; one What's new on the page and nothing overflows. It counts the Home's heading cards first and refuses a busy Home (two or more) rather than measuring the wrong state. `PROBE_SHOTS=<dir>` saves each page. It fails on `main`, where What's new tops the rail from 1180 in compact two-track rows.

Fixture: the audit account with no open table, no game to log and at most a lead story, and at least one What's new row: on a migrated scratch branch made from local-dev, stamp `price-drop` on in its `user_prefs.feed_kinds` and insert one or two `price-drop` `feed_items` (`data` `{fromCents, toCents}`). Read-only once seeded.

## probe:flag-snapshot-swr

`pnpm probe:flag-snapshot-swr` proves the first request past the switch snapshot's 30-second window does not wait on the snapshot read (`src/lib/flags/snapshot.ts`, stale-while-revalidate). It loads the signed-out landing (`GET /`, where render's `resolveFlags(null)` is the only snapshot reader) in rounds: one request just past the window, then one inside the fresh window, and exits 1 when the median gap exceeds `STALE_BUDGET_MS` (60). On main's memo the gap is the read (2026-11-22, local-dev: 113ms; with the fix 2ms). `PROBE_BASE=http://localhost:3396 pnpm probe:flag-snapshot-swr` against a webpack dev server; it sends no `accept: text/html`, since Clerk's dev instance answers a document request with no dev-browser cookie by a 307 to its handshake. About three minutes for five rounds (`ROUNDS`). Read-only; never production.

## probe:spares-search

`pnpm probe:spares-search` (`SPARES_FRIEND`, the friend's public id; `E2E_AUDIT_USER_EMAIL`; `PROBE_BASE=...`, local dev server) proves a friend's Spares tab (`/friends/<id>/spares`) searches, filters and sorts at 390x844 and 1300x900. It types a name word and a type word into the search box and counts the cards, reloads to check the `?q=` round trip, draws the zero state and presses Clear all, presses a Type filter (the sheet's switch on the phone, the panel's option on desktop), and loads `?sort=name` and `?sort=most` to compare the order of the tiles. It fails on `main`, where the tab has no search box.

Fixture: the friend must share spares and hold at least 16 distinct cards across Creature (a Zombie among them), Saga, Artifact, Instant and Land. `scripts/tmp-seed-spares-9b.mts` made one on a scratch branch (never committed). Mutate on a scratch branch made from local-dev, never on local-dev, staging or production.

## probe:spares-wishlist

`pnpm probe:spares-wishlist` (`E2E_AUDIT_USER_EMAIL`; `PROBE_BASE=...`, local dev server) proves the Wishlist's friend-spare press (`/collection/wishlist`), at 390 and 1300: a tile a friend holds a spare of draws the press after the one read lands, a tile with none draws none, the meta row names `friend has a spare`, pressing opens the Friends-with-a-spare modal with the kicker `on your wishlist` and the press reports `aria-expanded`, and on desktop the Sort gains `Friends' spares` and puts a press first (the phone has no Sort). It fails on `main`, where no tile draws a press.

Fixture: the account's wishlist must hold a card a friend shares a spare of and one they do not. Read-only; seed on a scratch branch from local-dev, never staging or production.

## probe:you-have-it-3a

`pnpm probe:you-have-it-3a` (`YHI_PROBE_URL` and `YHI_PROBE_BRANCH`, a scratch branch made from local-dev; `E2E_AUDIT_USER_EMAIL`; `PROBE_BASE=...`, local dev server; optional `PROBE_SHOTS=<dir>`) proves the wanter's side of an Offer at 390 and 1300: `/friends` draws the Waiting on you row for an offer (`data-offer`, kind `Spare offer`, title, `has N spare. You want M.`), the per-friend chip (`[data-spare-chip]`, link to the friend's wishlist, aria) with no horizontal overflow and clear of the row's other controls, Home's lead story for the offer, and pressing Yes answers it (receipt `You said yes to <card> from <friend>`, accepted in the database). It writes a made-up per-run offerer, a friendship and a wishlist row, purged in a `finally`; it refuses production, staging and local-dev by `neon.branch_id`. It fails on `main`, where the row has no `data-offer`.

## probe:you-have-it-3b

`pnpm probe:you-have-it-3b` (same environment as 3a: `YHI_PROBE_URL` and `YHI_PROBE_BRANCH` for a scratch branch made from local-dev, `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_SHOTS`) proves the offerer's side at 390 and 1300. A friend's Wishlist tab draws the call-out (`You have 1 to spare`), the key and a press on the one spare tile; the `You can spare` filter narrows the tiles; the press opens `You have this`; Offer turns the row to `Offered`, the press's aria gains `, offered`, and a holder-initiated `spare_requests` row exists. It writes the per-run wanter (purged in a finally), the friendship and two wishlist rows, so it is refused on production, staging and local-dev. It fails on main, where the tab has no call-out.

## probe:you-have-it-r2a

`pnpm probe:you-have-it-r2a` (same environment as 3a and 3b: `YHI_PROBE_URL` and `YHI_PROBE_BRANCH` for a scratch branch made from local-dev, `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_SHOTS`) proves offers in Request history (You have it R2, PR 1) at 390 and 1300. `/friends/requests`, tab From you, draws the reader's offers (`Offered` while open, `You offered <card> to <friend>`, `<friend> said yes to`, `<friend> passed on`, `You withdrew your offer of`) and not the friend's offer to the reader; tab To you draws `<friend> offered you <card>` under `Waiting on you` and neither the reader's own offers nor the withdrawn one; no horizontal overflow. It writes a made-up per-run friend (purged in a `finally`), the friendship and five `spare_requests` rows, so it is refused on production, staging and local-dev. It fails on `main`, where the history reads asks only.

## probe:you-have-it-r2b

`pnpm probe:you-have-it-r2b` (same environment as r2a: `YHI_PROBE_URL` and `YHI_PROBE_BRANCH` for a scratch branch made from local-dev, `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_SHOTS` and `YHI_KEEP=1`) proves the below-threshold hint (You have it R2, PR 2) at 390 and 1300. It raises the signed-in reader's Offer threshold to 2 (restored in a `finally`), makes a per-run friend who wants a card the reader can offer, one they hold a single spare of and one they hold none of, and checks: the dashed under tile with its own aria, the key and call-out words, the filter counting offerable tiles only, the under sheet (no Offer, the foot, `Change it in Settings` linking to `/settings#settings-spares`), Settings carrying the pointer sentence with the Spares heading in view, and the only-under call-out with no filter. Fails on `main` (an under spare draws nothing). Scratch branch only: `assertScratchBranch`-style `neon.branch_id` check, refused on production, staging and local-dev.

## probe:find-a-deck

`pnpm probe:find-a-deck` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_SHOTS`; read-only, so it needs no scratch branch) proves the collection's Find a deck buttons (tool discovery PR A; the call-out above the list was removed 2026-11-25, the In no deck quick chip does its job). The signed-in account needs a deck with a commander and cards in no deck, which local-dev's snapshot has. At 390 and 1300 it checks that `/collection?view=rows&avail=free` draws no call-out, that each row carries the phone strip at 390 and the side button at 1300 (the other one hidden), that the row's button opens the card window on the Find a deck view with Back and Escape behaving, that a grid tile's button opens the same view, and that nothing overflows.

## probe:choose-intro

`pnpm probe:choose-intro` (`HMC_INTRO_PROBE_URL` and `HMC_INTRO_PROBE_BRANCH` for a scratch branch made from local-dev with every migration through 0271 applied, `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_SHOTS`) proves Help me choose's intro panel. At 390, 1300, 1180x820 and 820x1180 it checks that `/commanders/choose` draws the intro open, titled, above the form, with the example's art loaded and shown (the lead crop, plus ranks 2 and 3 from 768 up), that `Go to Anything else?` is at least 44px tall and lands focus on the box with the box in view, that nothing overflows, that Hide folds the panel to a line at least 44px tall and writes `user_prefs.choose_intro_seen_at`, that a reload draws it folded, and that pressing the folded line opens it again without clearing the mark. Writes only the reader's own `choose_intro_seen_at`, reset to null before each width and in a `finally`. Scratch branch only (refused on production, staging and local-dev by `neon.branch_id`). Fails on main, where no `[data-choose-intro]` draws.

## probe:tuning-intro

`pnpm probe:tuning-intro` (`TUNING_INTRO_PROBE_URL` and `TUNING_INTRO_PROBE_BRANCH` for a scratch branch made from local-dev with every migration through 0279 applied, `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_DECK` and `PROBE_SHOTS`) proves the Tuning intro on `/decks/[id]?tab=tuning` (handoff `design_handoff_the99_tuning_hub/addendum-intro`, R5c). At 390 (touch) and 1300 it checks that the landing draws the intro open, above the deck's strategy, with four steps and at most one Next; that `Choose ↓`/`Change ↓` and `Tools ↓` are at least 44px tall and land focus on their headings, in view and clear of the phone's tab bar; that nothing overflows; that Hide folds the panel to a line at least 44px tall naming a step, and writes `user_prefs.tuning_intro_seen_at`; that a reload draws it folded and the folded press opens it again without clearing the mark; and that `Log a game ›` opens the Games tab with its log form open. Needs an engine because focus, scroll position against a fixed tab bar and the cross-tab open are layout and event behaviour jsdom cannot show. Writes only the reader's own `tuning_intro_seen_at`, reset to null before each width and in a `finally`. Scratch branch only (refused on production, staging and local-dev by `neon.branch_id`). Fails on main, where no `[data-tuning-intro]` draws; mutation: drop `setOpenLog(true)` from the `Log a game` press in `builder-shell.tsx` and the Games check fails.

## probe:account-menu-tour

`pnpm probe:account-menu-tour` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, `PROBE_DECK_ID`) proves the account menu's `Take the tour` starts the tour of the page the reader is on (Hugh, 2026-11-30). At 1300x900 and 390x844 it opens the account menu and presses the row, one real click each, on `/collection` (Collection's tour opens on `cards` and the route stays); on `/collection/wishlist`, a sub-route whose tour the Collection layout mounts (the tour opens there on `cards`, its control drawn and wholly in view, and `?tour=1` stripped); on that page again after Esc (a same-route press restarts the tour); on `/decks/<PROBE_DECK_ID>` (the deck's tour opens on `next`); and on `/settings`, which has no tour (it lands on `/` with Home's tour open). Each route first checks that no tour is open before the press. Needs an engine because the press goes through the shell's real navigation and each tour arms on the drawn targets. Needs an account with a deck and its tours already spent, so a tour that opens can only have come from the press. Writes nothing itself; a tour's spend stamps its `user_prefs` column only while null. Run it on a scratch branch made from local-dev. Mutation: point `tourHref` and `onTour` in `account-menu.tsx` back at `/?tour=1` and 12 checks fail (every tour route lands on Home).

## probe:collection-tour

`pnpm probe:collection-tour` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, `PROBE_DATABASE_URL`) proves Collection's tour (walkthroughs plan, PR C; handoff `design_handoff_the99_collection/addendum-tour`). At 1300x900 and 390x844 it opens About › Collection, presses its tour press, and checks that it lands on `/collection` with stop 1 open and `?tour=1` stripped; then it walks all six stops with Next and, at each, checks that the ring sits on the lit control (its box plus the slot's 5px, within 2px), that the control is wholly in the viewport, and that the card covers none of it; at 1300 that the card sits 18px under the ring and keeps 14px from the frame, at 390 that it docks below the strip; and that Finish removes the scrim. Needs an engine because the ring, the card's placement and the strip's reveal are layout and scroll geometry jsdom cannot show. Needs an account with cards in. Its only write is the retake's spend, which stamps `user_prefs.collection_tour_seen_at` only while it is null; run it on a scratch branch made from local-dev, which `PROBE_DATABASE_URL` (the dev server's database) must name: production, staging and local-dev are refused by `neon.branch_id`. Fails on main, where About › Collection draws no press; mutation: place the stops `beside` in `collection-tour.tsx` and the 18px check fails on every desktop stop, with stop 6's card over `Add +`.

## probe:deck-tour

`pnpm probe:deck-tour` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, `PROBE_DATABASE_URL`) proves the deck page's tour (walkthroughs plan, PR D; handoff `design_handoff_the99_deck_details_refresh/addendum-tour`). At 1300x900 and 390x844 it opens About › Decks, presses its tour press, and checks that it lands on the reader's latest deck with the tour open and `?tour=1` stripped; then it walks every stop with Next and, at each, checks that the ring sits on the lit control (its box plus the slot's 5px, within 2px), that the control is in view, and that the card covers none of it; at 1300 that the card sits 18px under the ring where there is room and keeps 14px from the frame, at 390 that it docks below the control; that the stops run in page order (next step, Recommended mix, then the four tabs; a finished deck draws no next step) with all four tabs among them; and that Finish removes the scrim. Needs an engine because the ring, the card's placement and the reveal are layout and scroll geometry jsdom cannot show. Needs an account with a deck. Its only write is the retake's spend, which stamps `user_prefs.deck_tour_seen_at` only while it is null; run it on a scratch branch made from local-dev, which `PROBE_DATABASE_URL` (the dev server's database) must name: production, staging and local-dev are refused by `neon.branch_id`. Fails on main, where About › Decks draws no press; mutation: drop `targets={DECK_TOUR_TARGETS}` from `BuilderTabs` in `builder-shell.tsx` and the four-tabs check fails at both widths.

## probe:friends-tour

`pnpm probe:friends-tour` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, `PROBE_DATABASE_URL`) proves the Friends page's tour and its Pods catch-up (walkthroughs plan, PR E; handoff `design_handoff_the99_social_r3/addendum-tour`). At 1300x900 and 390x844 it resets the account's marks, and checks that the first `/friends` visit opens the tour and reads `Step 1 of N` (five where Pods is drawn, four on an account with no friend and no pod); walks every stop with Next, in page order (head, Add a friend, requests, friends, Pods), and at each checks that the target's top is in the viewport and the card is clear of it (at 390 the target's top sits above the docked card); at 1300 that the head, Add a friend and Pods cards sit 18px under the ring and the requests and friends cards sit beside their section (left edge at least 22px past the section's right, top within 2px of the section's); that ✕ ends the tour and a reload does not reopen it; that About › Friends' `Take the tour →` lands on `/friends` with the tour open and `?tour=1` stripped, and `/friends?tour=1` replays it; and, on an account with a friend or pod, that the Pods catch-up plays one lone card (`New · Friends`) over Pods and does not reopen on reload. Needs an engine because the ring, the card's placement beside or under a section and the phone's reveal band are layout and scroll geometry jsdom cannot show. Needs two runs for full cover: an account with no friend and no pod (four stops), then one with a friend (five stops and the catch-up, which is otherwise skipped with a TODO note; seed with `scripts/seed-trade-sheet-fixture.mts`). Its writes are `friends_tour_seen_at` and `pods_stop_seen_at` on its own `user_prefs` row; run it on a scratch branch made from local-dev, which `PROBE_DATABASE_URL` (the dev server's database) must name: production, staging and local-dev are refused by `neon.branch_id`. Fails on main, where About › Friends draws no press; mutation: set the requests stop's `place` to `"under"` in `friends-tour.tsx` and the beside checks fail for the requests and friends stops at 1300.
## probe:friend-page-tour

`pnpm probe:friend-page-tour` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, `PROBE_DATABASE_URL`) proves a friend's page tour and its Decks and Spares catch-ups (walkthroughs plan, PR F; handoff `design_handoff_the99_social_r3/addendum-tour`, boards P1 to P6 and Q1 to Q6, and `CATCH-UP.md`). The account needs a friend: `PROBE_FRIEND_PUBLIC_ID` names one (the About fixture's cart-stage Torin shares a deck, a wishlist and spares, so his page walks every stop and plays both catch-ups), else the probe takes the first of the account's own friend links. At 1300x900 and 390x844, with the account's three marks reset, the first visit to the friend's page opens the tour; it walks every stop with Next and checks that the stops run in strip order (Decks, Spares, Wishlist), that Wishlist is always one, that `Step 1 of N` counts the stops walked, that each lit tab is in view and the card covers none of it, and at 1300 that each card sits 18px under its ring. Then ✕ ends the tour and a reload does not reopen it; About › Friends' `Tour a friend's page →` press lands on a friend's page with the tour open and `?tour=1` stripped, and a direct `?tour=1` replays it. Last, with the tour spent and both catch-up marks null, each open plays at most one lone card, Decks before Spares (decision 24), each only when that tab was a stop, with its Finish alone at the right (`CATCH-UP.md`), and the next open plays nothing. It writes only its own account's `user_prefs` marks, through `PROBE_DATABASE_URL`, and leaves them spent at exit (rerun it freely: each width resets them first). The write is refused on production, staging and local-dev by `neon.branch_id` (`assertScratchBranch`): run it on a scratch branch made from local-dev. Fails with a stop's `place` set to `beside-start` in `friend-page-tour.tsx`, with the layout's catch-up pick owing both on one open, and with `ml-auto` dropped from the presses in `tour-card.tsx` (the lone card's sr-only label leaves the flow, so Finish lands at the left).

## probe:commanders-tour

`pnpm probe:commanders-tour` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, `PROBE_DATABASE_URL`) proves Commanders' page tour (discovery r4; handoff `design_handoff_the99_discovery_onboarding/r4`, the Commanders board). The account needs cards: the tour is gated on `uniqueCards > 0`. At 1300x900 and 390x844, with the account's `commanders_tour_seen_at` reset, the first open of For you (a tab that is not a stop: the `(list)` layout mounts the tour, so it plays on whichever Commanders tab opens first) opens the tour on Discover, `Step 1 of 2`. It walks Discover then Help me choose with Next and ends on Finish, checking that each lit tab is in view and the card covers none of it, at 1300 that each card sits 18px under its ring, and at 390 that the card docks below the tab inside the viewport. Then the mark is stamped and a reload opens nothing, ✕ ends a fresh run, and About › Commanders' `Take the tour →` lands on `/commanders/discover` with the tour open and `?tour=1` stripped. It writes only its own account's `user_prefs.commanders_tour_seen_at`, through `PROBE_DATABASE_URL`, refused on production, staging and local-dev by `neon.branch_id` (`assertScratchBranch`): run it on a scratch branch made from local-dev. Fails with a stop's `place` set to `beside-start` in `commanders-tour.tsx` (both 1300 gaps read -44), and with `<CommandersTour>` dropped from `src/app/commanders/(list)/layout.tsx` (For you opens nothing at either width).

## probe:you-have-it-r2c

`pnpm probe:you-have-it-r2c` (same environment as r2a and r2b: `YHI_PROBE_URL` and `YHI_PROBE_BRANCH` for a scratch branch made from local-dev, `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_SHOTS` and `YHI_KEEP=1`) proves the offerer's answer sheet (You have it R2, PR 3). The signed-in account is the offerer; a per-run friend answers two of their offers, one Yes and one No, through `answerOffer`, so the offerer's feed items are the real ones. On Home at 390 and 1300 it checks that each answer item reads `Your offer` (never `Your request`) and starts unseen, that pressing `Your offer ›` opens a sheet titled `Your offer` with the row (Accepted or Declined, the friend's words, the hand-over line or `Nothing else changes.`, `Offered <date> · N copies`), no Clear, and the foot `Request history ›` linking to `/friends/requests`, that the item's diamond goes on open, that Close hands focus back to the press, that the foot lands on `/friends/requests`, and that nothing overflows. Writes the friend and two offers, purged in a `finally`. Scratch branch only (refused on production, staging and local-dev by `neon.branch_id`). Fails on main, where the answer item has no press.

## Store choice probes (store-paste, store-stats, store-cards, store-deck-links, store-sets, store-collection, store-discover, store-change)

Each proves one slice of the store choice handoff (`design/design_handoff_the99_store_choice`) at 390x844 and 1300x900 for a reader whose chosen store is not Mana Pool, and each fails on `main`, where that slice still speaks Mana Pool. Every one takes `E2E_AUDIT_USER_EMAIL` and `PROBE_BASE=...` (a loopback dev server only) and is read-only except `store-change`.

- `pnpm probe:store-paste`: the deck's Shopping strip and the all-decks cart offer "Copy the list" and the store's paste page in place of the Mana Pool cart link.
- `pnpm probe:store-stats`: every money figure on `/decks` and Home is the store's.
- `pnpm probe:store-cards`: a card's details buy at the store.
- `pnpm probe:store-deck-links`: a deck's Export dialog draws no whole-list link for a store with no cart.
- `pnpm probe:store-commander-change`: Change commander's to-buy candidates are priced at the reader's store, not Mana Pool's. A loader probe, read only; needs a scratch branch with store prices, `PROBE_USER` and `PROBE_DECKS`.
- `pnpm probe:store-draft`: the review-changes page prices a draft's adds at the reader's store, never Mana Pool's. Read only; needs a scratch branch with store prices, `PROBE_DECK` (an audit-account deck with draft adds) and `PROBE_USER`; it keeps its own `DATABASE_URL` over the worktree's env file.
- `pnpm probe:store-sets`: a set page and `/collection/proxies` are priced at the store (`PROBE_PROXY_TCG`, `PROBE_PROXY_MP`: the proxied card's per-printing figures in cents); the set page's strip names the store with the Change store door, draws the paste foot (Copy the list, the store's paste page, no Send), Copy writes `N Name` lines of the shown cards and follows the filters (`PROBE_STORE=tcgplayer|cardkingdom|manapool` picks the store the fixture holds, `PROBE_SKIP_PROXY=1` skips the proxy step), a refused clipboard raises the page toast, and the door lands on `/settings#settings-store`. Fails with `cost-strip.tsx`'s store line or foot removed.
- `pnpm probe:store-collection`: `/collection` sorted by price, in rows and in the grid, speaks every priced card at the store and none at Mana Pool, and a pressed card's details buy there.
- `pnpm probe:store-discover`: `/commanders/discover` stamps and speaks every priced row at the store and none at Mana Pool, in the first window and in the rows a press of "Show 25 more commanders" fetches from `/api/discovery-fields`.
- `pnpm probe:store-change`: Change store trails the provenance line on a deck's Shopping strip and the all-decks cart, and lands on `/settings#settings-store`, Settings' first section, washed; a pressed store survives a reload. The one store probe that writes: it saves the audit account's store through the page (needs `PROBE_DECK`) and puts the starting store back.
- `pnpm probe:store-first-run` (`PROBE_USER_ID` = the audit account's Clerk id): Home's first-run setup group carries the "Where do you buy cards?" row above step 1, after the signature row (when drawn) and before Choose your news, the kicker still Step 1 of 3, the reader's store chosen and the switch fitting its box at 390 and 1300; a pressed store shows by the next frame, never draws the pending pip or `aria-busy` while it saves, survives a reload and shows in Settings. Choose your news lands on `/settings#settings-notifications` with the Notifications heading in view, the section washed on arrival and the wash cleared after its two seconds. Mutations that fail it: restore `busy: saving && id === on` in `first-run-store.tsx` (the pip checks fail), or point the news row back at plain `/settings` (the landing and wash checks fail). It writes: it parks the account's `collection_items` and `decks` under another user id for the run (first run needs neither) and puts them back in a `finally`, saves the store through the page and puts the starting store back, and closes the account's news offer (`feed_offer_closed_at`) so Choose your news is the Settings link, putting the column back after. It calls `assertScratchBranch` first, so it runs on a scratch branch off local-dev only. Fails on main: the checklist is drawn and the row is not.
- `pnpm probe:onboarding-news-pick` (`PROBE_BASE` = a local dev server): first-run Home's Choose your news row, for a reader who never chose, draws What's new's own Pick control and no link; Pick opens the kind boxes inside the row with focus on the first box, the address still `/` and no sideways scroll; ticking a box and pressing Show these saves with no failure alert, stays on `/`, and the row redraws as the Settings link, with the pick in `user_prefs.feed_kinds`. At 390 and 1300. Mutation that fails it: return the link for every reader in `FirstRunNewsRow` (`first-run-news.tsx`), and "the row draws Pick and no link" fails at both widths. It signs in as the dedicated empty `onboard-probe` account (first run by construction, nothing parked) and writes only that account's feed columns (`feed_kinds`, `feed_kinds_declined`, `feed_offer_closed_at`), its `tour_seen_at` and its About row: all captured before the first write, the feed columns cleared to "never chose" before each width, and everything put back as found in `finally`. `assertDisposableAccount` refuses any other account, so it runs on local-dev. `probe:store-first-run` closes its account's news offer for the run, so its Settings landing always runs, and fails if the row is the picker.

Fixture: a scratch branch made from local-dev, which the dev server reads, where the audit account has a user `STORE_PREFERENCE_ENABLED` override `on`, `user_prefs.preferred_store = 'tcgplayer'` and `printing_store_prices` rows for tcgplayer. Never staging or production.

## probe:phone-tabs

`pnpm probe:phone-tabs` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`) proves that the tab rows at the top of a page or panel fill a phone's width in equal tabs (Hugh, 2026-11-24). At 390 it loads `/collection`, `/commanders`, `/decks/import`, the reader's first deck's `/decks/<id>/import`, `/decks/shopping` and the first friend's page, and for each tab row it checks that the row's children span its container's content box (within 1px), that the tabs share the free width equally (every tab is the narrowest tab's width, within 1px, or exactly its label's width when the label needs more; Collection's `Add +` counts toward the span, not as a tab), that no gap beside the tabs is wider than the row's own gap, and that the page does not overflow; at 1300 it checks only for overflow. A row the reader's data does not draw is reported SKIP. Read-only: it signs in and loads pages. Fails on main, where the tabs keep their content widths (five FAILs on the audit account).

## probe:friend-trades-sheet

`pnpm probe:friend-trades-sheet` (`TRADES_PROBE_DATABASE_URL` and `TRADES_PROBE_BRANCH` naming a scratch branch made from local-dev with migrations through 0277, seeded by `scripts/seed-trade-sheet-fixture.mts` for the `+clerk_test` reader with its printed `*_PUBLIC_ID` and `TRADE_*` lines exported; `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at that branch) proves every press friend trades PR 5 adds to a friend's Spares tab, at 390 (touch taps) and 1300. Reads, at both widths: `?trade=` opens its sheet once and leaves the address, and a reload does not reopen it; a Trades row opens its sheet and Close closes it; the spares sheet's Trade press closes that sheet and opens the trade sheet with the card already in the trade; a held friend (Q10) draws the cap line, holds Propose another trade (disabled) and says Offer waiting on the spares sheet; the Offered popover sits inside the sheet; Propose opens the picker, Your spares lists the friend's wants first, the Offered chip (Q9) opens its popover and Escape closes only the popover; Counter opens the picker holding the offer and Keep theirs goes back to Yes / No; Counter on the reader's own offer that needs a look opens the picker (Revise); Propose a new trade on an ended trade opens an empty picker; nothing overflows with the sheet open. Writes, once each: at 390, Send offer, See the trade, Withdraw, and the sheet's Mark traded; at 1300, a row's Mark traded, Yes and Rescind trade. Reseed before each run. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. The mutation that fails it: pin the Offered popover to `right-0` (the placement before its side flip); the popover check then fails at both widths.

## probe:trade-picker-wanted

`pnpm probe:trade-picker-wanted` (a scratch branch made from local-dev and seeded by `scripts/seed-trade-sheet-fixture.mts`, plus, for the reader, a wishlist row for two of Rin's spares and a deck holding one of those and one more of Rin's spares the reader does not own; env `TRADES_PROBE_DATABASE_URL`, `TRADES_PROBE_BRANCH`, `PROBE_BASE`, `E2E_AUDIT_USER_EMAIL`, `RIN_PUBLIC_ID`, and the card names `WISH_ONLY`, `WISH_AND_DECK`, `DECK_ONLY`; `PROBE_SHOTS=<dir>` keeps a picture of each picker) proves wanted cards in the trade picker at 390 (touch) and 1300, entered two ways: Propose a trade on the friend's Spares tab, and Trade from All shopping (the server read of the reader's deck need). On the friend's side: wanted spares come first (wishlist, then deck); two Wishlist chips and one A deck chip, the wishlist card a deck also needs keeping its deck dot; the line reads `N cards you want, listed first` with the key under it; the chip is the tile's full width, 6px under the press, `aria-hidden`, and the press's label carries the reason; nothing is wider than the page. It refuses any database but the named scratch branch. Mutation that fails it: make `loadTradeSheet` skip `loadDeckNeed` (every All shopping deck leg fails at both widths).

## probe:trade-cards

`pnpm probe:trade-cards` (`TRADES_PROBE_DATABASE_URL` and `TRADES_PROBE_BRANCH` naming a scratch branch made from local-dev, seeded by `scripts/seed-trade-many-cards-fixture.mts`, its `WEN_PUBLIC_ID` and `TRADE_THEIRS` lines exported; `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at that branch; `PROBE_SHOTS=<dir>` photographs each opened card) proves every card on the trade sheet opens its details over the sheet at 390 (touch) and 1300. It presses a thumbnail in each column, a row of the "+N" expanded list and, in the counter, the art of a picker tile; each opens the card with the sheet still under it and the pill reading `← Back to trade`, the pill closes the card, the sheet is back, the expanded list is still open with all its rows, and a card ticked in the counter stays ticked (the tick itself still toggles). Writes nothing. On main no card on the sheet is a press, so every leg fails there.

## probe:trade-many-cards

`pnpm probe:trade-many-cards` (`TRADES_PROBE_DATABASE_URL` and `TRADES_PROBE_BRANCH` naming a scratch branch made from local-dev, seeded by `scripts/seed-trade-many-cards-fixture.mts` with `MANY_FIXTURE_DATABASE_URL`, `MANY_FIXTURE_BRANCH` and `MANY_FIXTURE_USER`, its `WEN_PUBLIC_ID`, `XIA_PUBLIC_ID`, `TRADE_THEIRS` and `TRADE_TRADED` lines exported; `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at that branch) proves many cards on one side of the trade box (friend trades addendum many-cards) at 320 and 390 (touch taps) and 1300. For Wen's open offer (15 and 9 cards), its Counter, and Xia's traded trade (12 and 6): every card in a row has the same width (64px under 768 where two fit, 78px at 1300, at least 50px at 320), drawn cards plus the `+N` tile add up to the side's count, the row never scrolls sideways; the tile opens one list holding every card and reads expanded; the other side's tile swaps the list rather than adding one; Show fewer closes it; a read state draws no ×, the composing box draws one per row, and pressing it lowers the side's price total and the × count by one (the card stays in the list as Taken out); nothing is wider than the page. Needs an engine: widths, scroll overflow and presses are layout. Writes nothing (Counter sends nothing); it refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. Mutation that fails it: draw `slots` cards instead of `slots - 1` in `CardRow` (the row overflows and the tile is gone at every width), and pass no `onRemove` from `trade-sheet.tsx` (the × legs fail). After a take-out, focus lands on another ×, never on the page.

## probe:spare-sheet

`pnpm probe:spare-sheet` (`SHEET_PROBE_DATABASE_URL` and `SHEET_PROBE_BRANCH` naming a scratch branch made from local-dev, seeded by `scripts/seed-spare-sheet-fixture.mts` with `SHEET_FIXTURE_DATABASE_URL`, `SHEET_FIXTURE_BRANCH` and `SHEET_FIXTURE_USER`, its `COLIN_PUBLIC_ID` and `ANA_PUBLIC_ID` lines exported; `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at that branch) proves the spares sheet's deck line and Trade on every friend's row (spare sheet decks R1) at 390 (touch taps) and 1300. On Colin's Spares tab the tile's sheet draws the deck line naming a deck of the reader's that needs the card; Ana's row (a friend other than the page's) draws Trade, and pressing it closes the spares sheet, opens the trade sheet with focus inside it, and the trade sheet's back reopens the spares sheet with focus inside it again; Colin's own Trade still opens the tab's sheet. Needs an engine: focus and presses are layout. Writes nothing; it refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. Mutation that fails it: drop the `TradeFromList` wrapper (or its `skip`) in `friend-spares-tab.tsx` (Ana's row loses Trade), and drop the outer-context fall-through in `TradePressBridge` (Trade does nothing).

## probe:trade-picker-sticky

`pnpm probe:trade-picker-sticky` (a scratch branch made from local-dev and seeded by `scripts/seed-trade-sheet-fixture.mts`; env `TRADES_PROBE_DATABASE_URL`, `TRADES_PROBE_BRANCH`, `PROBE_BASE`, `E2E_AUDIT_USER_EMAIL`, `RIN_PUBLIC_ID`; `PROBE_SHOTS=<dir>` keeps a picture of each measure) proves the trade picker's sticky switch and search field cover the card grid as it scrolls under them, at 390 (touch) and 1300. On each side of the picker it scrolls the sheet until a priced tile's price plate sits under the search field, then under the tabs, and asks `elementFromPoint` what paints at the plate's centre: the search input, or the switch, never the plate. The plate is `pointer-events: none`, so the probe turns pointer events on for that one plate before it asks; that changes what a point hits, never the paint order. A side too short to scroll a plate up to the stack is skipped and named, and each width must measure both the field and the tabs at least once. Read-only, so it reruns on the same seed. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. Mutation that fails it: drop `isolate` from `TILE_BOX` in `trade-sheet.tsx` (the plate's `z-10` climbs over the stack's `z-[5]`; all four paint checks fail at both widths).

## probe:friend-trades-picker

`pnpm probe:friend-trades-picker` (the scratch branch, seed and environment of `probe:friend-trades-sheet`, with `VEE_PUBLIC_ID` exported: the seed gives Vee 70 spares) proves the trade picker's search, steady box and tile prices at 390 (touch) and 1300. At both widths: Propose a trade opens the picker with the search field under the switch; 60 tiles, then Show more adds the rest and goes away; a priced tile draws its price 17px tall, 6px in from the left and bottom; typing a card's name narrows the list and the result line reads `N of 70 spares`; a picked card the query hides is named under the result line while a no-match query draws no tiles; each side keeps its own query across the switch; picking a card leaves the switch at the same y; the switch and field stick at the top of the sheet's body once scrolled; closing the sheet clears the query; nothing is wider than the page. On main none of it exists, so every leg fails.

## probe:friend-trades-promised

`pnpm probe:friend-trades-promised` (the scratch branch, seed and environment of `probe:friend-trades-sheet`, then `scripts/seed-trade-promised-fixture.mts` on the same branch with `PROMISED_FIXTURE_DATABASE_URL`, `PROMISED_FIXTURE_BRANCH` and `PROMISED_FIXTURE_USER` set; export `RIN_PUBLIC_ID` and the seed's `PROMISED_YOURS`, `AGREED_THEIRS` and `PROMISED_THEIRS` lines) proves the trade picker draws a card a Yes already promised as promised, never hides it (friend trades addendum-promised), at 390 (touch taps) and 1300. On Rin's sheet: Rin's spare another friend's Yes holds is still listed, draws Promised in Add's place with its art at 50%, and a press on it adds nothing; Rin's spare Rin said Yes to the reader for reads Accepted; on Your spares the card the reader said Yes to Tam for draws Promised and a lock chip naming Tam, the chip opens the Promised to popover inside the sheet, its row reads `Your yes · <day>`, nothing is wider than the page, and Open › closes the sheet and lands on `/friends/requests?tab=ofYou` with the Of you tab selected. Read-only, so it reruns on the same seed. It hides the dev server's own badge, which at 390 sits over the lock chip. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. The mutations that fail it: make `allPromised` in `trade-sheet.tsx` return false (the Promised checks fail at both widths), or drop `leaveDialogsForNavigation()` from the popover's Open › (the sheet's Back entry cancels the push, so Open › stays on Rin's Spares at both widths).

## probe:trade-agreed-asked

`pnpm probe:trade-agreed-asked` (the scratch branch, seed and environment of `probe:friend-trades-sheet`, then `scripts/seed-trade-agreed-asked-fixture.mts` on the same branch with `AGREED_FIXTURE_DATABASE_URL`, `AGREED_FIXTURE_BRANCH` and `AGREED_FIXTURE_USER` set; export `RIN_PUBLIC_ID` and the seed's `ACCEPTED_PART`, `ASKED_OPEN`, `VEE_PUBLIC_ID` and `VEE_WANTED` lines; `TRADES_PROBE_DATABASE_URL` and `TRADES_PROBE_BRANCH` name the branch) proves the reader's own asks reach the trade picker and the friend Spares tab (friend trades addendum-agreed), at 390 (touch taps) and 1300. On Rin's Spares tab the Wanted key names `you asked` and `accepted`; Propose a trade opens the picker, whose key names both too; the spare Rin said Yes to part of draws ✓ Accepted first in its chips row, left of the wanted chip, and Add's spoken name ends with Rin's yes; the spare with the reader's open ask draws Asked first, and Add's name says the ask. On Vee's Spares tab, where Vee wants nothing of the reader's and no trade is live, the Wanted call-out has one Trade press, on the you-want row, and pressing it opens the trade sheet. Read-only, so it reruns on the same seed. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. The mutations that fail it: drop the `AskChip` from `theirChips` in `trade-sheet.tsx` (the chip-order checks fail at both widths), or pass `press={undefined}` to the call-out's you-want row (no Trade press on Vee's call-out at both widths).

## probe:spares-tile-accepted

`pnpm probe:spares-tile-accepted` (the scratch branch, seed and environment of `probe:friend-trades-sheet`, with `RIN_PUBLIC_ID`, `TRADE_ACCEPTED`, `TRADE_YOU_MARKED`, `TRADE_THEM_MARKED` and `TRADE_TRADED` exported and `SHEET_FIXTURE_USER` set to the reader) proves a friend's Spares tab draws the Accepted chip on a tile whose card sits in a live accepted or traded trade with that friend, at 390 (touch) and 1300: each such tile's chip reads `data-ask="accepted"` and its press name ends in Accepted, and a spare in no trade keeps the count chip. It fails on main, where the tile read only the asks. It only reads, so it reruns on the same seed. `OFFER_CARD=<name>` adds the wanter's leg (#3627 follow-up): a Rin spare in no trade, with a `spare_requests` row (`initiated_by` 'holder', status 'yes', asker the reader, holder Rin, `answered_at` set) inserted on the scratch branch, must draw the same chip; the asks the tab reads were asker-initiated only, so on main that leg fails (chip none). `PROBE_SHOTS=<dir>` writes the contact-sheet shots. The seed carries the reader-proposed direction only; the friend-proposed direction is resolved in `tradeMarksQuery` (side by proposer) before the payload reaches the tile, which sees only the friend and the state, so the tile's test does not vary it.

## probe:friend-trades-wanted

`pnpm probe:friend-trades-wanted` (the same scratch branch, seed and environment as `probe:friend-trades-sheet`, with `RIN_PUBLIC_ID` and `UMA_PUBLIC_ID` exported) proves what friend trades PR 6 adds to a friend's Spares tab and the Friends list, at 390 (touch taps) and 1300. Read-only, so it needs no reseed. Rin's Spares tab (Rin's offer waits on the reader) carries the strip's accent diamond and Uma's (the reader's offer waits on Uma) does not; the Wanted call-out draws both directions, with no Trade press while Rin has live trades (S4); You want writes `?wanted=wishlist,deck`, is the chosen segment and cuts the grid to its count, and All brings the whole grid back without the parameter; the key line shows beside the switch; the spares sheet draws the trade line (`Wants your ... · N trades open`) on Rin's row and inside it; on /friends Rin's want chip shows its word on desktop, while a phone keeps the figure and shows the panel's key, and pressing it lands on Rin's Spares with You want on. Needs an engine for the address write, the grid cut, the sheet and the breakpoint-hidden word. The call-out's Trade press (no live trade) is not reachable in this fixture, since every seeded friend has a trade; the unit tests cover it. The mutation that fails it: make You want write `[]` (`onWanted(v === "want" ? [] : [])` in `spares-wanted-callout.tsx`); the URL, chosen-segment and grid checks then fail at both widths (6 of 30).

## probe:friend-trades-p7

`pnpm probe:friend-trades-p7` (`TRADES_PROBE_BRANCH` naming a scratch branch made from local-dev, with `TRADES_PROBE_DATABASE_URL` or the worktree's `DATABASE_URL` pointing at it, seeded by `scripts/seed-trade-sheet-fixture.mts` for the `+clerk_test` reader; `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at that branch) proves every press friend trades PR 7 adds, at 390 (touch taps) and 1300. On `/friends`: the Requests box's Trades tab shows at most five rows and its foot names the rest; a Trades row opens its sheet over the page and Close closes it; the box's Request history link lands on `/friends/requests`, whose Trades segment lists the trades and whose rows open the sheet in place. Yes on an ask in Waiting on you, in Home's lead and in a What's new row each draws Make it a trade on the receipt, which opens the picker holding Your yes over the same page with nothing wider than it. Writes: every Yes answers one of the fixture's eight asks, and at 390 the Waiting on you receipt's sheet sends the offer (to Tam: Sol is held by the reader's open offer) and draws Sent. Reseed before each run. Each press waits for React to own the element (a press on server HTML does nothing), and Close waits for the scroll lock to hand the page back its scroll before the next press. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. The mutations that fail it: make `AskBackPress`'s press do nothing (the six picker checks fail), or make the Requests box's Trades rows open nothing (the box row check fails at both widths).

## probe:friend-trades-p8

`pnpm probe:friend-trades-p8` (`TRADES_PROBE_BRANCH` naming a scratch branch made from local-dev, with `TRADES_PROBE_DATABASE_URL` or the worktree's `DATABASE_URL` pointing at it, seeded by `scripts/seed-trade-sheet-fixture.mts`, plus a deck of the reader's, `SPARES_DECK` named `SPARES_DECK_NAME`, holding `SPARES_CARD`, a card the friend `RIN_PUBLIC_ID` spares and the reader does not own; `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at that branch) proves trading from a deck and from All shopping, friend trades PR 8 (FromDeck D2 to D4), at 390 (touch taps) and 1300. On the deck's Shopping tab the friends press opens Before you buy, whose friends section draws Trade beside Ask; Trade swaps that sheet for the trade sheet holding the card (one dialog, nothing wider than the page), and the sheet's back reopens Before you buy. The same on `/decks/shopping` with the spares sheet. On the friend's Spares tab, `?from=deck/<id>` names the reader's deck in the head's back link and links to it, `?from=shopping` reads All shopping, and a deck id the reader does not own or a junk value draws the plain Friends link. Writes (1300 only): Send offer from All shopping draws Sent, and Open the trade lands on the friend's Spares tab with the trade open and the head named for All shopping. That offer holds the friend's one-offer cap, so delete it (or reseed) before the next run. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. The mutations that fail it: drop the stand-ins sheet's `sheet` prop on `TradeFromList` in `decklist.tsx` (the deck's Trade check fails at both widths), or drop `leaveDialogsForNavigation()` before the host's `router.push` (the sheet's Back entry cancels the push, so Open the trade stays on All shopping).

## probe:shopping-trade-marks

`pnpm probe:shopping-trade-marks` (`MARKS_PROBE_BRANCH` naming a scratch branch made from local-dev, with `MARKS_PROBE_DATABASE_URL` or the worktree's `DATABASE_URL` pointing at it, seeded by `scripts/seed-shopping-marks-fixture.mts` for the `+clerk_test` reader with its printed `PIA_PUBLIC_ID`, `TRADE_OPEN`, `TRADE_ACCEPTED`, `TRADE_TRADED` and the five card names as `N0_NAME` to `N4_NAME` exported; `E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at that branch) proves the Shopping trade marks addendum at 390 (touch taps) and 1300, read only. On All shopping (By card): the open offer and the open ask draw the dot, the accepted and the traded trade draw the tick, the untouched spare draws plain, and the key's dot item reads `trade/request pending`. Pressing the offered card's glyph opens its spares sheet with one Open the trade › (the trade friend's row) and one Ask (the other friend's); pressing the link lands on the friend's Spares tab with `trade=` that offer and `from=shopping`. By friend draws Open the trade › on exactly the three traded cards, and pressing the accepted one lands on it. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. With the addendum's commit reverted, 16 of its 20 checks fail.

## probe:friend-share

`pnpm probe:friend-share` (`FRIEND_SHARE_PROBE_BRANCH` naming a scratch branch made from local-dev, with the worktree's `DATABASE_URL` pointing at it; the reader, `E2E_AUDIT_USER_EMAIL`, friends with `DANA_PUBLIC_ID` (shares nothing, never asked), `ELI_PUBLIC_ID` (shares nothing; the reader asked about 3 days ago and Eli asked the reader) and `FERN_PUBLIC_ID` (shares, nothing spare) and `GUS_PUBLIC_ID` (shares directly); `PROBE_BASE` on a dev server pointed at that branch) proves Share my spares with a friend, Social R3 addendum PRs B, C and D (T1 to T3, E1 to E4, N1, N2, W1 to W4), at 390 (touch taps) and 1300. On Dana's Spares tab, Ask Dana to share turns the face-down box asked with the press held and writes one open ask, and a reload draws the held press from the server. Eli's tab draws the held, disabled press and Eli's own ask in the box. Fern's tab draws the open fan with no Ask. On Dana's Wishlist tab the box sits under the head unchecked; pressing it writes the share and draws it checked with its line, a reload keeps it, and pressing again removes the row and the line. Nothing is wider than the page. Writes: the reader's own ask to Dana and share with Dana, deleted before and after each width. It refuses any branch but the one named, and `assertScratchBranch` refuses production, staging and local-dev. PR C's legs: Gus's Spares tab line reads "Shared with you.", "Shared with Thursday pod." and "Shared with you and Thursday pod." for a direct, pods-only and both share, and never "Shared with ." with no name; Home draws Eli's open ask with its card back, Share my spares and the corner ✕, pressing it writes the share and turns the row into its receipt in place, and a reload draws the receipt with no ✕; Fern's granted row draws the Spares kicker, the count line and See spares with no ✕; and `/friends/{id}#share-spares` washes the box. They write, and remove after, a pod of the reader and Gus, Gus's share to it, two spare-share Home rows of the reader's and the reader's share with Eli (Eli's ask reopened, Eli's granted row deleted). The mutations that fail it: on main, before C (the box and empty states hidden, no Home press), or replace the `shareSparesWithFriendAction` call in `friend-share-box.tsx` with `ok = true` (the share and reload checks fail at both widths). PR D's legs, on Settings › Spares › Who sees them (W1 to W4): with Eli's open ask, the reader's direct share with Fern and a Friday pod of the reader and Gus sharing, the box draws Eli's ask row, Fern under Directly and Gus under Through your pods (bands in that order, no checkboxes), the count line reads "2 friends see your spares: 1 directly, 1 through Friday pod.", Gus's row names the pod, pressing Fern's row opens Fern's page, and nothing is wider than the page; with no share and no ask, the Nobody box draws its Friends link with no rows and no count line. D writes the Friday pod and its share, the reader's share with Fern and Eli's ask reopened, and restores the baseline after. Home's ask item is backdated 30 seconds, because the feed reads only items at or before the server's clock and the database's can run ahead of it. The mutation that fails D: Settings' page and `spares-section.tsx` as on main (every D check fails at both widths).

## probe:deck-menu-sheet

`pnpm probe:deck-menu-sheet` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE` on a dev server pointed at `local-dev`) proves the deck ⋯ menu's phone sheet (decks addendum `addendum-phone-menu-sheet`, C1 to C10). At 360×740, 390×844 and 1300×900, on the first `/decks` tile and on that deck's page header, it presses the ⋯ and reads what its `aria-controls` names: below 768px a modal `role=dialog` labelled by the deck's name whose box meets the window's bottom, at 1300 the anchored dropdown. On every surface it checks one rule between each of the menu's groups, scrolls each row into view and asks what is painted at its centre (the row itself, inside the window), requires See it among your decks on the tile and Delete as the last row, and checks Escape hands focus back to the ⋯. A run that reaches no row fails. Its one write is the About row `clearAboutSheet` sets; it presses no row. The mutation that fails it: render the desktop dropdown at every width in `deck-card-overflow.tsx` (every phone dialog check fails).

## probe:decks-row-search

`pnpm probe:decks-row-search` (`PROBE_BASE` and `E2E_AUDIT_USER_EMAIL` set; read-only, so local-dev or any scratch branch) proves the walk-fixes rule from the filter chassis STATES §6: the Decks search is on the persistent row at every width, never in the phone sheet. At 390 and 1300 it finds the search field outside any dialog, types `PROBE_TERM` (default `Tune`, which must name some of the audit account's decks and not all), and checks the list narrows as typed, `q` lands in the address, and no dialog opens. At 390 it then opens Filters and checks the sheet carries no search field. Reverting the fix (the phone row back to the 44px button that opens the sheet with its search focused) fails it at 390: no field on the row.

## probe:home-hero-title

`pnpm probe:home-hero-title` (`PROBE_BASE` and `E2E_AUDIT_USER_EMAIL` set; it writes only its own browser's localStorage, so local-dev or any scratch branch, migrated) proves Hugh's 11-28 ruling on the Home search panel: on the phone, the title "What do you want to do?" is centered vertically against the card fan beside it. Signed in as the audit account, it seeds three recent cards into `card-search:recent:<user id>` so the fan draws, then at 390 checks the title's vertical center is within 1px of the fan's, and at 1300 checks the head row keeps its top alignment (the ruling is phone only; from `md` the fan is absolute). Reverting the fix (`items-start` on the head row) fails it at 390, 20px off. `PROBE_SHOTS=<dir>` also saves the panel at each width.

## probe:copy-edit-demo

`pnpm probe:copy-edit-demo` proves the copy editor's Edit copy works while the landing demo's dialog (`/preview/landing`, "Try it") or a tour (`/?tour=1`) is up. Both are full-screen modals that hold the rest of the page inert, and the door, bar and tray were part of that page (the tour's scrim also sits at z-70, over the old z-60 door), so a press did nothing. The provider now draws its chrome in one live root under `<body>`, above both. At 390 and 1300 the probe checks the door is topmost at its own centre (on the phone the pill shows, because the header pencil is covered), a real press opens the editor bar, and the modal stays open. Needs a dev server with the editor gate open for the `+clerk_test` account (see the script header); read-only.

## probe:checkin-edit-copy

`pnpm probe:checkin-edit-copy` proves the copy editor's Edit copy works while the admin check-in preview (`/admin/feedback` > "Show me the check-in") is open. A modal holds the page inert, which held the editor's door, bar and tray with it, so a press on the door fell to the sheet's scrim and closed the check-in. At 1300 it opens the preview, presses the real door and checks the preview stays open, edit mode is on (Done is there), no editor element sits under `[inert]`, the check-in's lines are outlined, a press on a line opens the line editor with the preview still up, and Done ends the mode with the preview still open; then, with a line editor open over a reopened preview, the first Escape closes the editor and leaves the preview and the second closes the preview. At 390 it draws the preview, checks for sideways scroll and taps the close mark: the phone door is the header pencil, under every sheet's scrim, so it is not pressable while a sheet is up (unchanged, shared by every modal). At both widths it also checks the sheet sits clear of the admin header (no ancestor forms a stacking context below the header, the title and close mark are what a press lands on, a press on the title opens its line editor, a press on the close mark closes the sheet). Reverting the three copy-editor roots' `inertExemptProps` fails four desktop checks; reverting the preview's move out of the sticky pin bar in `feedback-list.tsx` fails the stacking check at both widths; reverting the Escape listener in `editor.tsx` fails the first-Escape check. The Escape legs are desktop only: no line editor can open over a sheet on the phone. Needs a dev server with `ADMIN_USER_IDS`, `ADMIN_ENV_LABEL=staging`, `VERCEL_PROJECT_PRODUCTION_URL=staging.the-99.dev`; `PROBE_BASE=http://localhost:3239 pnpm probe:checkin-edit-copy`. `PROBE_SHOTS=<dir>` keeps PNGs. Read-only: it writes nothing. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.
- `pnpm probe:printing-x-over-tiles` (card details on desktop: the printings picker's tiles no longer paint over the sheet's ✕, and the printings strip no longer clips the selected thumbnail's ring) signs in and at 1300x400 and 768x400 opens a card from card search, selects the first and last thumbnail of the strip and checks each ring's box (the thumbnail grown by its 4px shadow) sits inside the strip's visible box on the right and top; then opens the card with the most owned printings from the collection grid, opens its Pick the printing panel, scrolls the sheet body in 40px steps and checks `elementFromPoint` at the ✕ centre is the ✕ at every stop (and that picker content does pass under it at some stop, so the check is not vacuous). At 390 it only checks the close pill is what a press lands on, since the phone draws no strip. Needs `PROBE_USER_EMAIL` set to an account whose collection holds a card owned in two or more printings (`alpha-test+clerk_test@the99.app` on local-dev; the audit user's collection is empty), `PROBE_BASE=<dev url>`, `PROBE_QUERY` (default Black Lotus), `PROBE_SHOTS=<dir>` keeps the frames. Fails on main: reverting the `z-[3]` on the ✕ in `card-modal-sheet.tsx` fails the press check at both widths (3 and 4 stops hit a tile), reverting the padding on the row in `printing-strip.tsx` fails the ring check (the ring clips 4px at the top and the right end). Read-only. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.
- `pnpm probe:deck-keys-box` (deck page keys, Wishlist keys PR 1) signs in by ticket, opens up to eight of the account's decks at 390 and 1300, and for every visible key group checks its box draws a 1px hairline with 12px corners, that the group is three grid columns at 390, and that turning Lock cards on leaves every key box's top and height unchanged (the twin cell keeps the box). Needs `PROBE_USER_EMAIL` set to an account with decks (`alpha-test+clerk_test@the99.app` on local-dev; the audit user has none), `PROBE_BASE=<dev url>`; `PROBE_LIST=1` only lists the deck links. Fails on main: with `decklist.tsx` at main the 390 column check fails on every deck. Read-only. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`; never production.
- `pnpm probe:surface-keys-box` (Collection, /decks and the cart keys, Wishlist keys PR 2) signs in by ticket and, at 390 and 1300, checks every visible key group on `/collection`, `/decks` and `/decks/shopping` sits in a 1px hairline, 12px-corner box, is three grid columns at 390, and (cart) sits outside `[data-cart-controls]`. Same env as `probe:deck-keys-box`; the account needs a collection, decks and a cart with a card to buy for the cart key to draw. Fails on main: Collection's key has no box, `/decks` is one wrapping line, and the cart key sits inside the pinned controls.

## probe:deck-print-pick-sticks

`pnpm probe:deck-print-pick-sticks` (`PROBE_BASE` set, `PROBE_USER_EMAIL` or `E2E_AUDIT_USER_EMAIL` for an account holding a card in two or more printings; it writes one deck of its own and deletes it, so local-dev or any scratch branch) proves a printing picked in a deck's card details shows at once, with no wait for the pick's server write. At 390 and 1300 it holds the `setDeckPrinting` server action for six seconds, picks a second printing, closes the details and reopens them inside the hold, and asserts the picked tile is checked, then that the pick is stored after the hold. Run against the old provider, which held the deck's pick only in the page's server payload, the reopened details show the pick unchosen. It refuses production, staging and a missing branch id.
- `pnpm probe:wishlist-fold` (Wishlist boxes fold, Wishlist keys PR 3) signs in by ticket and, at 390 and 1300 on `/collection/wishlist`, checks every box has a disclosure button and starts open, folding unmounts the tiles and drops the band hairline, Open deck never folds, the fold survives a reload, and the spare key (when drawn) is boxed. Writes only the browser's `the99.wishlist.folded` localStorage key. Needs an account with wishlist sync on and a wishlisted card in a deck. Fails on main: no box has a fold button.
- `pnpm probe:keys-remaining` (every key on the house key, keys PR 4) signs in by ticket and, at 390 and 1300, checks the open precon view, a friend's deck, Rule Zero's read card and a friend's wishlist have-key each draw their key in the 1px, 12px-corner key box with 3 columns on a phone (Rule Zero 2) and a wrapping line from md, with no sideways scroll; then walks the signed-out landing demo (needs `PUBLIC_LANDING_ENABLED` on) and checks the deck and buy steps' keys. Env: `PROBE_BASE`, `PROBE_USER_EMAIL`, `PROBE_FRIEND`, `PROBE_FRIEND_DECK`, `PROBE_PRECON`, `PROBE_TABLE`, optional `PROBE_SHOTS`. Writes nothing. Needs a friend whose wishlist the viewer holds spares of. Fails on main: 17 checks (unboxed keys, no always-drawn precon entries, the friend deck's lead word).
- `pnpm probe:keys-charts` (the charts and Lineup on the house key, keys PR 5) signs in by ticket and, at 390 and 1300, checks that Cards your decks share, This deck among yours, the Games matchups key, Commander Synergy's key and Role coverage's key each draw once as a named group in the key box (1px border, 12px corners), that the Games samples are the rows' 16px squares, that Synergy's "no figure" entry is desktop only, and that Coverage's dash entry is present exactly when a drawn chip shows the dash (expanded panels included) with the per-panel dash legends gone. Reads only; needs `PROBE_USER_EMAIL`, `PROBE_COMMANDER=<slug>` and `PROBE_DECK=<deck id>` (a deck with games) on a server whose account has them; Lineup opens collapsed, so the probe presses Expand all. Fails with the fix reverted.
- `pnpm probe:import-issues` (`PROBE_BASE=...`, `PROBE_SHOTS=<dir>`, local-dev only) uploads a CSV with issues as its own dev-instance user (`issues-polish-probe+clerk_test@the99.app`, override `PROBE_EMAIL`), presses "View N issues" at 390 and 1300 and proves focus does not land in the filter (no keyboard over the list), and measures the Continue arrow's ink against the label size. It writes only rows keyed to that user's id, removed in a `finally`, and refuses production and staging by `neon.branch_id`.
- `pnpm probe:one-issue-import` (`PROBE_BASE=...`, `PROBE_SHOTS=<dir>`, local-dev only) uploads a CSV of 40 catalog names plus one unknown name on /collection/replace as the `issues-polish-probe` dev-instance user, at 390 and 1300. It presses "View 1 issue" and asserts the phone sheet is held at least 488px tall and no taller than 86% of the viewport (the desktop modal stays 640px), then confirms the import and asserts the receipt draws no "didn't match" / "wouldn't parse" line and no "Look at the file again" button: the review already showed that issue before the confirm (owner request, 2026-11-30). It writes only rows keyed to that user's id, removed in a `finally`, and refuses production and staging by `neon.branch_id`. Mutation that fails it: drop `SHEET_FLOOR` from `useHeldSheetHeight` (`issue-inspector.tsx`).
- `pnpm probe:arrow-sweep` (`PROBE_BASE=...`, `PROBE_SHOTS=<dir>`, read-only, signs in as the `issues-polish-probe` dev-instance user) walks Home, Decks, Commanders, Collection, Precons, Credits and About/Decks at 390 and 1300 and fails on any forward `→` in a link or button inked under 1.2x its label (the `ArrowLabel` / `ARROW_CLASS` rule), or a route that should carry an arrow showing none.

## probe:csv-flash

`pnpm probe:csv-flash` (`PROBE_BASE` set; `DATABASE_URL` on local-dev or a scratch branch, never staging or production; it writes only the dedicated onboarding account's own rows and cleans them) proves the first upload on a new account: from the moment the CSV is picked there is a loading state, and the result stays in place. Signed in as `onboard-probe+clerk_test@the99.app` with its tour unspent, at 390 (touch) and 1300 it presses the real Upload a CSV button, hides the page as a phone's picker does, sets the file, shows the page again, and samples the step card every 40ms. It asserts the page never reloads, the review opens, the card is the same node throughout, an `aria-busy` group is drawn from the pick, the upload button no longer reads "Upload a CSV" while the file is read, and the review holds. `PROBE_SKEW=1` also serves a different `deploymentId` from `/api/live` and moves the clock past the five-minute check gap, which is the walk of 2026-11-29: the tab reloaded when the picker handed visibility back, the pick was lost and the empty step returned. Without the skew hold in `upload-entry.tsx` it fails (one reload, the review never opens); without the `aria-busy` group and the swapped label the baseline run fails two checks per width. With `PROBE_SKEW=1` it also walks the deck import entry (`/decks/import`, file tab) the same way and asserts the page is not reloaded between the pick and the return of the page; without the hold in `import-entry.tsx` that leg fails at both widths. The deck update entry carries the same hold through `useSkewHold` and is not walked. Env knobs: `PROBE_SHOTS=<dir>`, `PROBE_TRACE=1`, `PROBE_DELAY_MS` (slows the server action), `PROBE_WAIT_MS`.

## probe:creator-note

`pnpm probe:creator-note` (`PROBE_BASE` set; `DATABASE_URL` on local-dev or a scratch branch, never staging or production, because opening About records the visit in the probe account's own `user_prefs` row; `PROBE_SHEET=<dir>` for the contact-sheet shots, default the OS temp dir) proves the creator note (discovery R4 PR C, board `Note`) at 390 and 1300, each in default and `prefers-reduced-motion: reduce` contexts. It asserts About's note row sits under the page head and above the tiles with a 40px face, that pressing Read it opens the note with a loaded face (56 below md, 64 at md), the band (132 / 156), six sparks, the 46px drop cap, the italic Hugh signature, the pulled-out last line, a 640px dialog at desktop, and that the italic signature woff2 is requested only after the note opens. In the default context the band's cards, float and sparks have a running animation and the front card's transform moves between two samples; under reduced motion every one of them reports `animationName: none`. It also checks no sideways scroll and that the close button closes the note. Shots: `about-<w>`, `note-row-<w>`, `note-top-<w>`, `note-foot-<w>`.

## probe:arrow-center

`pnpm probe:arrow-center` (`PROBE_BASE=...`, local-dev only; `IMPORT_EMAIL` defaults to `issues-polish-probe+clerk_test@the99.app`, `SWEEP_EMAIL` to the local-dev audit user, `ROUTES` overrides the swept routes) proves the trailing arrow on a forward button (`ARROW_CLASS`, `src/components/ui/chevron.tsx`) is vertically centred on its label, at 375, 390 and 1300. For each inline arrow it reads the label's last character and the arrow character as Range rects (a flex-item arrow, centred on the whole label block, is measured against that block), then finds the arrow's ink centre from the font that draws it (canvas `fontBoundingBoxAscent` and `actualBoundingBox*`), and asserts it sits within 1px of the label's visual centre (the x-height midline: baseline minus half the x-height read off the label's font, which sits below the text box's centre; the box centre read as too high on Help me choose and Browse precons, 2026-12-03). Range rects are the font's content area whatever the element's display, so it measures inline arrows (ArrowLabel) and flex-item arrows (the About tool cards) alike. Two walks: the import walk uploads a ~200-name CSV on Home as its own user and measures "Continue to import →" on the review screen (rows keyed to that user only, removed in a `finally`); the sweep is read-only over `/decks/new`, `/decks/import`, `/about`, `/about/decks`, `/about/collection` and the first deck linked from `/decks`. Each route must show at least one measured arrow. Every arrow must also sit on its label's line (an arrow that wrapped onto a line of its own fails; Hugh, 2026-11-30, the arrow never wraps alone), and its ink must stay inside its control's border. At 375 and 390 the deck's role counter "consider →", the cell where it wrapped, must measure on its word's line. Then it squeezes each control holding an inline arrow to 1px wide and asserts the arrow still shares a line with the character before it, which proves the no-wrap where the label happens to fit. It refuses production and staging by `neon.branch_id`. Mutation that fails it: restore `-top-[0.149em]` in `ARROW_CLASS` (the box-centred lift; every arrow measures 1 to 1.5px high), or restore `text-[1.25em] leading-none align-[-0.08em]` (every arrow measures 2 to 3px low; 32 checks fail). Second mutation: drop `ArrowLabel`'s `whitespace-nowrap` span (the squeezed arrows wrap alone; 11 checks fail with `ROUTES=/decks/new`). Third: drop `tightOnPhone` from the role counter cells ("consider →" overruns its cell at 375; 1 check fails).

## probe:no-autofocus

`pnpm probe:no-autofocus` (`PROBE_BASE=http://localhost:3312`, any dev server whose database holds a precon and a deck of the audit account) presses three opens at 390x844 and 1300x900 and reads `document.activeElement` after each: "Start with this precon" (the deck name field), "New folder" (the folder name field) and the game log's date button. Only a search field takes focus on its own (Hugh, 2026-11-30), so none of the three may leave focus in a text field. It is read-only: it presses and cancels. A fourth press reads the other half: the Add cards sheet on `/collection` (a search field still takes focus). Prove it by restoring `initialFocusRef` on `start-precon.tsx` and watching (a) fail, and by making the sheet's search stop naming itself and watching (d) fail.

## probe:button-busy

`pnpm probe:button-busy` (`PROBE_BASE=...`, local dev only; `SWEEP_EMAIL` defaults to the local-dev audit user; `PROBE_SHOTS=<dir>` photographs each control mid-wait) proves a button that is waiting draws the busy edge (`BusyEdge`, `src/components/ui/pending-mark.tsx`) along its bottom and never a diamond, at 390 and 1300 (Hugh, 2026-11-30: every button's busy state uses the bottom-border loader). It presses each control with the request it starts held open 4s by `page.route`, and reads the control while it waits: `aria-busy="true"`; a `[data-busy-edge]` inside it, fully opaque after its 120ms beat, whose `.pending-track` strip sits within 1.5px of the control's bottom edge, spans its width (less 3px) and is at most 3px tall; no `[data-pending-mark]` crown and no `.anim-pending-pip`; and the label (or, for the phone's icon trigger, the icon) still drawn. Surfaces: the `/decks` Stats tab (its server action held), the `/commanders/discover` Order trigger picking `Something new` from `Best fit` (the RSC navigation held), and, opportunistically, the stand-ins sheet's `Take` from the ⇄ on an over-limit Shopping row (the action held and then aborted in the browser, so nothing is written; a run with no over-limit row among the first `DECKS` decks reports a SKIP, which local-dev's audit user does today). The Retry buttons draw only on a degraded commanders banner the dev data does not produce; they share `PendingLabel` with Take, and `retry-submit.test.tsx` pins them. Read-only. Mutation that fails it: make `BusyEdge` return `<PendingMark />` (8 checks fail: edge and diamond on both surfaces at both widths).

## probe:receipt-show-all

`pnpm probe:receipt-show-all` (`PROBE_BASE` = a local dev server, `SUMMARY_LONG` = a confirmed upload whose `cleared` list holds more than four rows) presses the import receipt's Show all at 390x844 and 1300x900. It checks that the No longer to buy deck box shows four rows; that Show all follows the row list inside the box's foot band (its own 1px top hairline), next to the section's note; that the control is at least 44px tall at 390 and the 11px mono link at both widths; and that pressing it draws every row, removes the control and leaves no sideways scroll. It is read-only: it signs in as the audit account and loads one receipt. The contact-sheet inventory `collection-refresh-receipt.json` says how to make `SUMMARY_LONG` on a scratch branch. Mutations that fail it: `min-h-[20px]` in place of `min-h-[44px]` on `SHOW_ALL` fails the 44px check at 390, and drawing `more` above the rows in `SectionBox` fails "Show all follows the row list" at both widths.

## probe:nav-highlight

`pnpm probe:nav-highlight` (`PROBE_BASE`, `E2E_AUDIT_USER_EMAIL`) proves the nav highlight moves at press time (`useHighlightedPath` in `src/components/shell/pending-report.ts`), at 1300x900 (rail) and 390x844 (tab bar). From Home it presses Collection with that route's RSC reply held 2.5 s and stamps in the page:

1. Collection's slot is `aria-current="page"` within 100 ms of the pointerdown (30-38 ms measured), while the router is still on `/`.
2. Exactly one slot is lit in that frame.
3. After the commit Collection is still the one lit, and pressing the open page's own slot moves nothing.

Needs an engine because it is the first painted frame of a state under a held network reply. Read-only: it signs in and presses. Mutation: `useHighlightedPath` returning `pathname` fails check 1 (3.6 s, lit only at the commit) and the "router still on Home" check at both widths.

## probe:nav-pending

`pnpm probe:nav-pending` (`PROBE_BASE`, `E2E_AUDIT_USER_EMAIL`) proves navigation pending and its escalation to the full screen (`src/components/shell/navigation-pending.tsx`), at 1300x900 and 390x844 on Chromium's Slow 4G profile:

1. A direct load streams its screen.
2. The nav pip paints at 120ms, never before, and the screen is up by about 550ms, never before 400ms. `aria-busy` sits on `<main>` alone, and the screen is a sibling of it. A press lands on the screen, and it is gone after the commit.
3. Home's "Update collection" ghost link reports, and its track is 2px.
4. A kept route (`/decks/<id>/import`) shows its own screen at press, with no escalation.
5. A set page's breadcrumb, a text link that carries only a `PendingReporter`, escalates and draws no mark of its own.
6. The account menu's About press escalates after the menu closes.
7. Retired with the About gate in About visual PR 6b.
8. A commander row's track and a set row's track paint inside their rows.

Needs an engine because every claim is the first painted frame of a signal, timed in the page under a throttled network. The probe writes only the audit account's own `user_prefs` row:
- the About columns (every entry seen, so no launch line sits over a press), with `moments_spent` captured and put back alongside them;
- the page tour marks, stamped where null, so no tour scrim takes a press.

Both are captured before the first write and put back in the run's `finally`.

Check 4's "no mark" holds only when the route's loading boundary is prefetched at press, and a dev server never prefetches (Next's `app-router-utils.js`, "Don't prefetch during development"). On a dev server the check prints `NEEDS NEXT START` and is listed under "NOT PROVEN" at the end, counting neither as a pass nor a failure. Prove it against `next start`.

Mutation: in the provider's 400ms timer, drop the `setShown(route.key)` escalation. Checks 2, 5 and 6 fail.

## probe:history-rows

`pnpm probe:history-rows` (`PROBE_BASE` = a local dev server) loads `/collection/history` at 390x844 and 1300x900 for an account with entries on at least two days, one of them revertible. It checks that each day is a deck box (a section named by its band's h2) holding the day's entries as `:scope > ul > li` rows; that the first Revert sits outside the row's disclosure button and inside its row; that at 390 the Revert face is 30px with a hit area of at least 44px, sits on the figures line, and the title's truncating box ends before the face, so a title of any length stays clear of it; that at 1300 the face is 32px and sits right of the title; that no Revert on the page covers any entry's title text; that the 90-day line closes the last day box in its foot band under a 1px hairline; and that nothing scrolls sideways. It is read-only: it signs in as the audit account and loads one page. The contact-sheet inventory `collection-refresh-history.json` says how to arrange the ledger on a scratch branch. Mutations that fail it: dropping `absolute` from the phone Revert button fails "Revert sits on the figures line" at 390, dropping `max-md:pr-[84px]` from the title and figures column fails "the title's box stops short of Revert's face" at 390, and drawing the pager foot in the first day box instead of the last fails the 90-day checks at both widths.

## probe:demo-back

`pnpm probe:demo-back` (`PROBE_BASE` = a local dev server whose database turns `PUBLIC_LANDING_ENABLED` and `PUBLIC_PAGES_ENABLED` on, for example app-wide `flag_overrides` rows on a scratch branch) walks the signed-out landing's Try it demo at 390x844 (touch) and 1300x900. It opens the demo, presses Next to Step 2, presses a commander's row, then presses the browser's Back: the dialog must be up at Step 2 (`?demo=step-1`, same step label as before). A second Back must step the dialog to Step 1 (`?demo=step-0`) with the dialog still up. Read-only and signed out. Why it needs an engine: the bug lived in the order two `popstate` listeners ran in (the router reopened the demo from `?demo=step-1` inside the same pop, and the dialog's own listener took that pop as its Back). Mutation that fails it: replace the `stoodAt` guard in `onPopState` (`src/lib/a11y/dialog.ts`) with `void above;` (all four checks fail).

## probe:tour-picture

`pnpm probe:tour-picture` (`PROBE_BASE` = a local dev server; signs in as the audit account) opens Home's tour with `/?tour=1`, which a replay leaves unstamped, so it writes nothing. At 390x844 (touch) and 1300x900 it presses Next until the Commanders step's picture draws, holds the Decks picture (`**/tour-decks.webp*`) back for 1.5s, presses Next, and photographs the picture box 400ms in. Downscaled to 24x24, the box must be flat (its mean difference from a flat fill of its own mean color under 2): empty, not the previous step's picture. Then the Decks picture must arrive and draw. Why it needs an engine: a reused `<img>` whose `src` changes keeps painting the last image it decoded until the new one is ready. Mutation that fails it: drop `key={picture.src}` from the tour's `<img>` (`first-run-tour.tsx`); the box measures 8 or so from flat at both widths.

## probe:sign-up-launch

`pnpm probe:sign-up-launch` (`PROBE_BASE` = a local dev server) loads `/sign-up` with no invitation, signed out, at 390x844 (touch) and 1300x900. It checks the page answers 200, that the landing's launch panel (`main [data-testid=launch-panel]`, the same `LaunchPanel` and `LaunchListProvider` the landing draws) is on the page under the Sign in button, inside the viewport with no sideways scroll, and that typing a malformed address and pressing Enter marks the field `aria-invalid`. Read-only: it never sends a well-formed address, so no launch-list row is written. Mutation that fails it: restore `src/app/sign-up/page.tsx` from main (the panel-present check fails at both widths).

## probe:tester-note-first-visit

`pnpm probe:tester-note-first-visit` (`PROBE_BASE` = a local dev server, `PROBE_DATABASE_URL` = the scratch branch that server runs on; refuses production, staging and local-dev by `neon.branch_id`, and refuses a Clerk key that is not a development instance's) proves a card-shop sign-up sees the tester note on its first Home visit, before the `user.created` webhook has joined it to the flyer's flag group. Per run it writes a flag group, a flyer code feeding it and a creator id holding the invites; per width (390x844 touch, 1300x900) a held (`proven`) claim and a fresh Clerk development user (`probe-note-<run>-<width>+clerk_test@the99.app`, sign-in code 424242, no mail) whose public metadata names the claim. No webhook reaches a local server, so the account starts in the race's losing state; the probe checks it has no group, signs in, loads Home once, and asserts the note (`[data-tester-note]`) is on screen and within the viewport. It deletes the Clerk users and every row it wrote in a `finally`. Mutation that fails it: restore `src/app/page.tsx` from main (the note-shows and in-viewport checks fail at both widths).

## probe:upload-flow-head

`pnpm probe:upload-flow-head` (`PROBE_BASE` = a local dev server) loads `/collection/replace` at 390x844 and 1300x900, pastes one line and presses Preview to reach the choice step. It checks that at 390 the Upload step's header is the flow's one bar (`FLOW_HEAD`): 56px tall with its hairline, the ‹ in a 44px slot at the bar's start, the title at 19px; that at 1300 the Upload page title is 28px; that the choice title is 22px at 390 and 28px at 1300; that every boxed callout inside a choice card (the overwrite warning, the note, the unavailable reason) starts at the card's inner left edge, so on the phone it runs out under the radio column; and that nothing scrolls sideways at either step. Pressing Preview leaves an unconfirmed upload behind, so run it on a scratch branch; it never confirms. Mutations that fail it: dropping `max-md:-ml-[34px]` from the overwrite warning fails "each callout starts at its card's inner edge" at 390 (offset 34), and `py-[6px]` in place of `py-[5px]` on `FLOW_HEAD` fails "the Upload bar is 56px tall" at 390 (57px).

## probe:review-r2

`pnpm probe:review-r2` (`PROBE_BASE` = a local dev server) loads `/collection/replace` at 390x844 and 1300x900, pastes two lines (one known card, one unknown name), presses Preview and opens the review for a Replace, then again for an Add. On the Replace review it checks that the one summary leads (the "before → after" figure and four cells in one row), that no second set of figures is drawn (the four tiles are gone, so "going down" appears once), that the "Some rows were left out" panel is gone, that View 1 issue sits in the foot of the issue box and that box is the review's last, and that an issue row keeps its 3px rule; at 390 that the header is the flow's one bar (56px, title 19px) and the body's gutter is 16px; at 1300 that the page title is 28px. On the Add review it checks there is no R2 summary, that the "What gets added" box runs the body's full width, and that View 1 issue sits in the issue box's foot. Nothing scrolls sideways on either. The account needs a collection, and Preview leaves an unconfirmed upload behind, so run it on a scratch branch; it never confirms. Mutations that fail it: `summarized={false}` in `review-screen.tsx` fails "no second set of figures" at both widths ("going down" drawn 2x), and dropping `w-full` from the Rows box in `review-parts.tsx` fails "an Add's list runs the body's full width" at both widths (200 of 358px, 226 of 507px).

## probe:collection-refresh-p2

`pnpm probe:collection-refresh-p2` (`PROBE_BASE` = a local dev server) loads `/offline`, `/unsubscribe` (no token, so the broken-link outcome), `/credits` and `/decks/import` at 390x844 and 1300x900. On the two notices it checks the 404's centered notice: three aria-hidden diamonds over the kicker, the block centered, the title 21px at 390 and 24px at 1300, the body 13.5px and 15px, the kicker at 0.06em in the accent, the button 24px under the body, and a 16px gutter. On `/credits` it checks the title is 22px and 28px, that Purchase history is a framed deck box named by its own band with the refunds line inside it, that a desktop history row is inset 16px, and that the offers and plan heads each carry Home's rotated 7px ◆. On `/decks/import` it checks the title is 22px and 28px, the phone gutter is 16px and the desktop footnote labels sit at 0.06em. Nothing scrolls sideways. `/credits` is a 404 unless payments are on for the account, so run it on a scratch branch of local-dev with an app-wide `PAYMENTS_ENABLED` row. It only reads. Rule 0's table titles and the error notice's diamond rule have no reachable fixture and are pinned by unit tests (`table-body.test.tsx`, `error-notice.test.tsx`). Run against main, it fails 33 of 42 checks.
- `scripts/probe-walkthrough-b1.mjs` (not a `pnpm` script; `PROBE_BASE=http://localhost:<port> E2E_AUDIT_USER_EMAIL=<+clerk_test account> PROBE_OUT=<dir>`, optional `LEG=<name>`, local dev server only) presses the walkthrough batch 1 fixes at 390 and 1300. Legs, in `scripts/probe-walkthrough-b1-legs.mjs`: `toast-inert` (the save toast's Undo is not inert and takes its action while card details are open), `new-game` (Home Start on an ended, unlogged game shows the result with "Start a new game", which opens Who's playing), `notes` (the deck Notes field is a growing textarea and its info tip draws above the page bars), `delete-pane` (the tile menu's delete confirm centers its labels), `end-game` (End game stays on one line at 320 and 390), `play-next` (a regression guard: Who's playing stays gone after Next: the table; the walkthrough's flash did not reproduce, so it passes on main too). `remove-friend` needs Peter, a seeded friend: run `scripts/seed-play-friends.mts` on a scratch branch of local-dev and point the worktree's `.env` `DATABASE_URL` at it first (the same fixture as `probe:play-entry`'s friends walk); it checks the confirm sits whole in the viewport, has 44px buttons on the phone and centers its labels. Every leg except `play-next` fails with its fix reverted.

- `pnpm probe:walkthrough-b4` (walkthrough B4) holds two rulings at 390 and 1300. 8.3: pressing the ✕ of a locked card on the deck list draws the refusal under the row, the card stays in `deck_cards` and its lock stays live, while an unlocked card still removes. 7.5: a deck led by Goblin Storm's commander, pinned to the box printing (the way a precon start without "I own this precon" pins it) and held in no copy by the account, draws that box printing's art on its `/decks` tile, not the oracle crop. It gives the box printing a crop (the local catalog stores none) and puts it back. WRITES, so scratch branch only: `assertScratchBranch` refuses production, staging and local-dev by `neon.branch_id`. Red on `origin/main` (6 of 8 checks), green on the branch. Needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`.

- `pnpm probe:walkthrough-b5` (walkthrough B5, 3.4) holds one ruling at 390 and 1300: the combo sheet opened from the Collection's Two-card combos view draws the printing the reader owns for EVERY piece, not only the opened card. The fixture is Vito, Thorn of the Dusk Rose + Exquisite Blood when the catalog holds the pair (else the first two-card combo whose pieces each have a non-default printing); the account holds both in that printing, the probe opens the pair's sheet (How it works at 1300, the row at 390) and reads each plate's art. Red on main (the partner plate follows `cards.image_uri`), green with the owned-art overlay in `loadCardCombos` and `loadVariantCombo`. WRITES the account's `collection_items` rows for the two pieces and puts them back in `finally`; scratch branch only (`assertScratchBranch`).
- `pnpm probe:walkthrough-b6` (walkthrough B6, 12.11 per R4, 8.4 and 12.10) holds two rulings at 390 and 1300: only a success toast expires (an error toast, here the Credits page's refused Buy, is still drawn after the 5s window and leaves only on its Close), and a moment bubble already showing stays through a toast opening over the page and, on touch, through a bare pointerdown. It writes only the audit account's own `moments_spent` (put back in `finally`) and its About stamp, so it may run on `local-dev`. Red on main: the error toast expires, a toast ends the bubble, a touch pointerdown ends it.
- `pnpm probe:walkthrough-b7` (walkthrough B7, 8.2 and 7.5) holds two rulings at 390 and 1300: the Consider sort and the wishlist sort are the app's order menu (a button that opens a menu of options), never a native `<select>`; and on the Home, Decks, Collection, Commanders, Discover, deck, Tuning and wishlist routes every one-line button has its label centered in its own box within 1.5px (a drawn asymmetric padding, such as the tab underline's room, and screen-reader-only text are skipped). Run against a dev server with `PROBE_BASE`; writes only the audit account's About stamp. Proven red on main (the friend row's "Add a friend" sat 2.7px high through `SteadyLabel`'s baseline gap; the Consider sort was a native select).
- `pnpm probe:walkthrough-b10` (walkthrough B10, 5.5 and 4.5) at 390 and 1300: choosing a theme in Help me choose clears the typed text and leaves one chip, and a pointer press on a feed item's ✕ leaves no `data-ring` on the ✕ focus moves to. The feed check needs two dismissible Home rows and reports a skip, never a pass, with fewer (`local-dev` holds one; the dismiss test covers the rule). Read-only apart from the audit account's About stamp. The tour clamp (3.13) and the start-over hold (5.7) are unit-tested (`tour-steps.test.ts`, `read-as-bar.test.tsx`).
- `pnpm probe:c1` (walkthrough 2.7, 8.10b) at 360x780, 390x844 and 1300x900, read-only: Collection > Cards draws one door to the upload flow named "Update collection" (visible text in the head on desktop; on the phone the first row of the Add cards sheet, update door R1, since the strip carries no link to it), inside the viewport, a 44px+ target on the phone, and pressing it opens /collection/replace; the phone strip does not scroll sideways, its five tabs are equal and Add + stays inside the viewport; a deck's Export dialog has no tabs, no Shopping list and no Mana Pool link, and still shows the decklist. `PROBE_BASE=<dev url>`, `PROBE_SHOTS=<dir>`; needs `E2E_AUDIT_USER_*` and `CLERK_SECRET_KEY`. Red on main: the phone strip carries the icon link, scrolls sideways at 360 and has no sheet row.
- `pnpm probe:cart-split` (`E2E_AUDIT_USER_EMAIL`, `PROBE_BASE`, optional `PROBE_SET`, `PROBE_SHEETS`; walkthrough 3.6) at 390x844 and 1300x900, read-only: opens the set with the fewest missing cards past 99 and checks the cost strip draws one "Cart i of n" link per cart, each cart carries at most 99 cards and every cart but the last exactly 99, no missing card is dropped, the links sit inside the viewport and the page does not scroll sideways. Red on main (one "Send the first 99" link).

## probe:kbd-inputs

`PROBE_BASE=<dev url> pnpm probe:kbd-inputs` proves a focused text field stays fully visible inside a dialog's scroller while the phone keyboard opens, at 390 (touch), and at 1300 that the sheet is unchanged. It replaces `window.visualViewport` with a controllable one (`addInitScript`), focuses the field, then shrinks the viewport the way the keyboard does, and asserts the field's box sits inside the visible part of the dialog body, clear of the footer and the keyboard (within half a pixel). It fails on main, where nothing scrolls the field back once the window shrinks, and passes with the root `FieldInView` watcher (`src/components/ui/field-in-view.ts`). It reads only. `PROBE_SHOTS=<dir>` writes the shots; a 1300 shot shows the sheet unchanged on desktop.
- `pnpm probe:price-limit-cell` (`PROBE_BASE`, optional `PROBE_DECK_NAME`; walkthrough 8.4) at 390 and 1300 on a deck with a Shopping list: the To buy box's middle cell is labelled `Price limit`, the three cells stack on the phone and sit side by side from md, pressing the `$10 ✎` figure opens the limit field inside the box with no editor line under it, the page does not scroll sideways, and a row's lone stand-in glyph is centred in its press. A width with no box measures nothing and fails. Local-dev only; it writes only the account's About row.
- `pnpm probe:credits-sheet` (`PROBE_BASE`, optional `PROBE_CREDITS_PATH`; walkthrough 11.12 and 12.7) at 390 and 1300: the 404 numeral is 64px on the phone and 96px from md (a width with no numeral fails); where the route draws a spent credit line (the phrase only draws on one, and `/credits` itself 404s while payments are off), `What uses credits?` is a button, pressing it opens a dialog holding the `With credits` list with the URL unchanged, and the close button closes it. Without a spent line it says so and does not measure the press. Local-dev only; it writes only the account's About row.
- `pnpm probe:proxy-view` (`PROBE_BASE`, optional `PROBE_SHOTS`; walkthrough 3.7) at 390 and 1300 on `/collection/proxies`: lines is the default, lines stack one column full width with a card-shaped thumb, pressing Cards flips `aria-pressed` and draws two columns on the phone and three or more from md, the page never scrolls sideways, and the choice survives a reload. An account with no proxied rows measures nothing and fails. Local-dev only; it writes only the account's About row.
- `probe:not-found-fan` (walkthrough 12.7): on the 404 (`/no-such-page-12-7`), at 390 and 1300px, three fan cards are `<img>`s of card files served from `public/not-found/` (no Scryfall hotlink), the fan's bottom edge falls inside the numeral's box, the numeral is the top layer at its own centre, and neither the fan nor the page scrolls sideways. The app's own 404 sits behind sign-in, so it signs in as the audit account (the `+clerk_test` pattern) and writes only the account's About row: local-dev only, never production. `PROBE_BASE` picks the server, `PROBE_SHOTS` a screenshot folder.
- `pnpm probe:set-fold-add-undo` (`PROBE_BASE`; walkthrough 3.6 and 3.10) at 390 and 1300: the Set page's "$X to finish" fold keeps one toggle that flips `aria-expanded`, animates its grid rows open, leaves the tab order while folded and is always open on desktop; unowned cells draw at .5 opacity; in the Add cards review the remove press is a drawn bin, a removed card leaves an Undo row, Undo restores it and the next add clears it. Never presses Save; run on local-dev.

## probe:deck-dock-foot

`pnpm probe:deck-dock-foot` (`PROBE_BASE` = a local dev server) writes its own deck (a copy of the template deck, no versions) under the signed-in account and deletes it in a `finally`. Local-dev or a scratch branch only, never staging or production. It proves #3739, the phone's Add a card dock at the very foot of the deck page:

- at 390x844 a scroll down mid-page still steps the dock away (its `translate` reads a positive offset) and a first scroll up brings it back;
- scrolled to the very bottom the dock is in its own slot (no offset), overlaps no part of the Fan Content notice, and the notice is whole above the tab bar; at 1300x900 the same foot checks hold.

Fails with the fix reverted (two foot checks at 390): a hidden dock kept its layout box, so the slot stayed empty and the translated bar drew over the legal line.

## probe:quick-add-dock

`pnpm probe:quick-add-dock` (`PROBE_BASE` = a local dev server) writes its own deck (a copy of the template deck, no versions) under the signed-in account and deletes it in a `finally`. Local-dev or a scratch branch only, never staging or production. It proves Hugh's 2026-12-12 report fixed: the Add a card dock on Deck details sat one bar-height too low near the end of the deck, its slot above the tab bar empty, until the very bottom.

- At 390x844 and 1300x900 it walks the page from the top to the foot in 60px steps of downward travel, waiting for the dock's transitions at each step, and at every offset the dock is either in its drawn place (stuck with no `translate` offset, its bottom at or above the tab bar's top, or drawn in its own slot in the page at the end of the deck) or, on the phone only, wholly behind the tab bar (the designed H4 step-away).
- The walk must cross the stretch where the dock's sticky lets go (its container's bottom above the line it sticks to), must reach the foot, and on the phone must see the dock step away at least once; on desktop it never steps away.

- Frame by frame (`requestAnimationFrame`, 4px a frame) it scrolls from 900px above the foot down to it, up 400px and down again. On every frame where the dock's slot shows above the tab bar, the dock's bottom is at its stuck place or at its slot's, never in between, and no transition runs on it (Hugh's second 2026-12-12 report: at the end of the deck the bar is already in place, never sliding into it). On the phone it then walks down until the stepped-away dock is drawn in its slot before the sticky lets go, focuses the dock's field, and checks the dock steps to its stuck place with no transition.

Fails with #3886's hook (measured 2026-12-12 at 390: 106 frames between places and 78 frames with a transition running, as the bar slides in once its sticky lets go), and with #3739's before it (recorded in #3886: the release stretch shows the dock slid down by its own height, its slot empty). The focus check fails when the hand-back clears the inline `transition` in the same frame as the `translate`. The `useHiddenOnScrollDown` hook now draws a stepped-away bar in its own slot, with no transition, while that slot shows on a phone; `probe:deck-dock-foot` still covers the foot itself.

## probe:deck-tabs-versions

`pnpm probe:deck-tabs-versions` (`PROBE_BASE` = a local dev server) writes its own deck (a copy of the template deck with two committed versions, one set of cards in and out) under the signed-in account and deletes it in a `finally`. Local-dev or a scratch branch only, never staging or production. At 390x844 and 1300x900 it checks walkthrough follow-ups 8.1 and 8.9:

- the deck tab bar pins under the phone header's offset (and at the top on desktop); the All / Shopping / Stats / Notes switch lives in the bar at all times (R4 D1: own row on the phone, the right end of the tab row on desktop) and pressing Shopping there selects the marked `data-shopping-filter` segment;
- on the phone the bar slides away on a scroll down past 120px and returns on a scroll up; on desktop it never moves;
- the Versions tab draws no quick-add dock, an opened version carries the List and Card view toggle, Card draws read-only tiles in bordered In and Out boxes with no sideways scroll, and List brings the rows back.

`PROBE_BUILD_ONLY=1` writes the deck, prints `DECK <id>` and exits without deleting it, for `docs/superpowers/inventories/deck-tabs-versions.json` (`GA_DECK=<id>`); delete the deck by hand after the sheet. It fails with the change reverted (the bar carries no switch to find).

## probe:withdrawn-notice

`pnpm probe:withdrawn-notice` (a scratch branch made from local-dev, never local-dev itself, with `WN_PROBE_DATABASE_URL`, `WN_PROBE_BRANCH`, `WN_PROBE_USER` (the reader's Clerk id), `PROBE_BASE` and `E2E_AUDIT_USER_EMAIL` set) proves the Requests box tells a withdrawal once, at 390 (touch) and 1300. It seeds its own rows (a friend, both friend links, a spare request the friend asked the reader for and then withdrew) and resets the reader's `withdrawn_seen_at`. The first `/friends` visit draws exactly one `withdrawn-notices` line naming the friend and the card, the next visit draws none, the cursor has moved, and the reader's own withdrawal draws no line. It fails with the page's `loadWithdrawnNotices`/`markWithdrawnSeen` wiring reverted to main. It deletes its rows when it ends. `PROBE_SHOTS=<dir>` writes the contact-sheet shots.
## probe:play-pods

`PROBE_BASE=<dev url> pnpm probe:play-pods` (the fixture's "Sunday league" pod) proves Who's playing offers a pod as a "Play as a pod" chip on /play at 390 (touch) and 1300: the chip draws, is at least 44px tall and starts unpressed; pressing it sets `aria-pressed`, shows the note naming the pod, swaps the footer's Next for "Next: the table" and seats the pod's friends on the tiles; pressing it again clears all three. It stops before Next, so it writes nothing and reruns on the same seed. It fails on main, where the sheet draws no pod row. `PROBE_SHOTS=<dir>` writes the contact-sheet shots. A pod of seven or eight cannot be seeded from the fixture; its chip going straight to the table is pinned in the sheet's test.

## probe-builder-tabs-focus

`PROBE_BASE=http://localhost:3713 node scripts/probe-builder-tabs-focus.mjs` (writes only the sign-in's About-gate clear; needs an account that owns a deck). The deck tabs bar stays stuck to the top at 390 and 1300: after each wheel step down it has no transform and `data-scrolled-away` is absent, it sits at the top (`--header-offset`) with no gap, a few px of scroll up or down leaves it in place, and a Tab into it keeps it on screen. Fails if `BuilderTabs` hides on scroll again (the phone dock keeps `useHiddenOnScrollDown`). Hugh, 2026-12-05.

`probe:trade-confirm-sheet` also proves the preview tiles (handoff `addendum-confirm-previews`, L1 to L6) at 390 and 1300: every line is a 63:88 card tile (109px at most) in 3 columns on the phone and 4 on desktop, drawing its image or a named well; the tile line reads `SET · #N`, a name-only holding (no set, no number) draws "No set listed" and never `· # ·`; each tile is spoken whole (`name, set, finish, add one copy`); foil and etched tiles draw the glint and nonfoil tiles none; "Only your collection changes." sits in the pinned foot; with 24 cards the list scrolls between a pinned head and foot and the sheet stays 48px under the top (phone) or 64px from the window edges (desktop). With the new `trade-confirm.tsx` reverted to main, the tile, ratio, image, spoken-line, glint, column and foot checks fail (7 at 390). The seed blanks the reader's Y[2] give and Rin's R[2] give on the Rin-marked trade; the many-cards check needs about 24 trade cards on that trade (add them by SQL on the scratch branch; the probe reads, it does not build them).

## probe:set-detail-strip

`SET_CODE=4ed PROBE_BASE=<dev url> PROBE_WIDTH=phone|desktop pnpm probe:set-detail-strip` (read-only: it signs in and reads pages, so it may run on local-dev) proves a set's own page, `/collection/sets/<code>`, keeps the Collection place strip with Sets lit, at 390 (touch) and 1300. It checks the strip is visible above the breadcrumb with `aria-current` on Sets, that a real press on Cards lands on `/collection` and on Sets lands on `/collection/sets`, that an unknown code's failure page keeps the strip, and that nothing is wider than the page. On main the set page sits outside the `(list)` route group, so no strip renders and the first and unknown-code checks fail.

- `pnpm probe:synopsis-heads` measures the D5 head of the precon synopsis modal (`design/design_handoff_the99_synopsis_modals`) at 1300x900 and 390x844, pressing the real "View full overview" control on a precon page for both editions (`?edition=collector`): the commander-art band is 150px tall at 1300 and 112px at 390 with the image loaded, it is the shown edition's own box-commander crop (never the reader's copy), and the kicker is drawn once, above the band, on one line. It seeds one marker `precon_synopses` row (local-dev holds none) for a precon with a Collector's Edition twin and deletes it in its `finally`; it refuses staging, production and a non-local `PROBE_BASE`. Run it against a dev server on local-dev or a scratch branch. It also presses the Versions tab's `Overview for this version` link on a signed-in user's deck (marker `deck_synopses` and `deck_version_synopses` rows, removed in its `finally`) and checks the same head, with the band above the record line and equal to the deck header's crop of the version's commander. `PROBE_SHOTS=<dir>` saves the modal screenshots. With the head moved back into the body the 18 checks fail.

## probe:social-optimistic

`PROBE_BASE=<dev url> pnpm probe:social-optimistic` (`E2E_AUDIT_USER_EMAIL`; the dev server's database must be local-dev or a scratch branch, never staging or production) proves Waiting on you's friend-request presses answer at the press (walkthrough group E) at 390 (touch) and 1300, with every server action's reply held 2 s. Accept draws the FRIENDS receipt within 400 ms while the action is still held; Decline draws the DECLINED receipt with Put back at once; a Put back pressed straight away restores the row at the press and the server undo waits for the in-flight decline (the database ends `waiting`); a spare ask's Yes and No (asks from per-run accounts for cards the signed-in account already offers; read-only on its collection, skipped with a note under three offered cards) draw the receipt at the press and a refused Yes rolls back; a forced refusal (the request withdrawn under the reader) rolls the receipt back to the buttons and shows the failed toast. Writes only its own per-run `probe-so-*` accounts and their requests, plus a per-user FRIEND_LINKS_ENABLED override for the signed-in account (local-dev has none), all removed in a `finally` (except after `SO_SEED_ONLY=1`, which exits first and keeps the override too; `SO_PURGE_ONLY=1` clears both). `SO_SEED_ONLY=1` seeds four waiting requests and keeps them, for `docs/superpowers/inventories/social-optimistic.json`'s contact sheet; `SO_PURGE_ONLY=1` removes them. Not probed: the HaveSheet reply (needs a friend wishlist plus a holder spare, which means writing the signed-in account's collection; pinned by a component test instead). Mutation that fails it: put the `await` back before `setReceipts` in `pressFriend` (`waiting-on-you.tsx`), and every "at the press" leg reads over 2 s.

## probe:pending-presses-ask

`PROBE_BASE=<dev url> pnpm probe:pending-presses-ask` (`E2E_AUDIT_USER_EMAIL`; the dev server's database must be local-dev or a scratch branch, never staging or production) proves Ask, Ask instead and Offer on a friend's spares answer at the press (pending presses PR 1). At 390 and 1300, with every Server Action reply held 2 s: the pressed button draws `[data-busy-edge]` and `aria-busy` within 400 ms, keeps its label and is not `disabled`; no control in the sheet is disabled or dimmed; a second press sends nothing; a press on another friend's row queues behind the first on the card's lane and sends only after it answers (as Ask instead); a refusal stops the edge and shows a `MutationError` line under that row with no toast; Offer on a friend's wishlist draws the same edge. Fixtures are per-run `probe-pp-*` friends (a collection row and a direct spare share each), purged in a `finally`, plus a per-user `FRIEND_LINKS_ENABLED` override removed there; the Offer leg only reads the signed-in account's collection and skips when it offers no spare card. On main every leg fails: the button is disabled with no edge, a refusal is a toast, and another row sends at once.
- `pnpm probe:edit-foil-split` (`PROBE_BASE=<dev url>`, `PROBE_OWNED_QUERY=<a card the account owns whose printing has a foil finish>`, default Sol Ring, `PROBE_SHOTS=<dir>` keeps the frames) opens Edit copies on an owned card at 390 and 1300, raises a line to three copies (local state, never saved) and asserts the edit-finish S1-S7 behaviours: the unlit Foil chip on two or more copies is the `◆ Foil ▾` count dropdown, choosing 1 adds a foil line directly under its source with its Foil chip lit, the band above the foot reads `+n · -n` and Save is on, choosing 1 again joins the foil line already there (no new line), and pressing the lit Foil chip rejoins the source until the line count is what it began at. The foot holds Remove from collection and Save on one row (both 46 tall on a phone, 40 on desktop), with the band above the buttons and no sideways overflow. Read-only: nothing is saved. Fails on main (plain toggle, no dropdown, the note between the buttons). `PROBE_TOKEN=<a token the account holds two or more of>` (e.g. `Treasure`) runs the same checks on that token's Edit copies, opened from `/collection?quick=token` (token foil, 2026-12-11). Needs `E2E_AUDIT_USER_EMAIL` and `CLERK_SECRET_KEY`.

## probe:credits-modal

`PROBE_BASE=<dev url> pnpm probe:credits-modal` (`E2E_AUDIT_USER_EMAIL`, `CLERK_SECRET_KEY`; local-dev or a scratch branch, never staging or production) proves the two behaviors of the "Where credits work" modal. At 390 and 1300: (1) with a welcome lot, pressing the Overview Try it link ("A deck's Analysis tab") lands the deck's Analysis pane in the top half of the viewport, not at the top of deck details; (2) with the free daily run spent, opening a card, then Find a deck for it, then `What uses credits?` shows the modal and both it and the picker still stand a second later. It writes only marker rows (a `probe-credits-modal` welcome grant and one `model_calls` row), removed in a `finally`. `OUT=<dir>` keeps screenshots. It presses nothing model-backed. With `ModalChrome`'s `unstacked` flag and the `landOnTabPanel` call reverted, all six checks fail.

## probe:nav-pill

The nav's one highlight travels to the slot you press (shell motion N1-N6). `PROBE_BASE=http://localhost:<port> pnpm probe:nav-pill`
(local dev only, development Clerk, read-only): at 390x844 (tab bar) and 1300x900 (rail) it opens `/`, checks there is exactly one
`[data-nav-pill]`, that it sits on the current page's slot (centre and size within 1px) and that no slot draws a background of its own,
then presses the Decks slot with a real mouse down and up while a rAF loop records the pill's centre every frame from the press.
Checks: the pill reaches the pressed slot within 400ms, starts moving within 100ms of the press (it follows the press, not the page
landing), and shows at least 3 frames strictly between start and end (a jump shows none). Mutation that fails it: the `slide` branch of
`NavPill` without its transition classes (the pill jumps; "it travels" fails); the per-slot wash put back on a slot fails "no slot draws a
wash". Not probed in a browser: the cancelled-navigation slide back and the mid-slide retarget (both are the CSS transition's own
retarget from the drawn value), the none-to-slot fade and reduced motion (unit-tested on the classes in `nav-pill.test.tsx`).

## probe:deck-tab-switch

`pnpm probe:deck-tab-switch` (`PROBE_BASE` = a local dev server) writes its own deck (a copy of the template deck) under the signed-in account and deletes it in a `finally`. Local-dev or a scratch branch only, never staging or production. At 390x844 (with and without reduced motion) and 1300x900 it scrolls to the foot of the deck page and presses Analysis, Tuning, Games, Versions and Your deck in turn. After each press, once the scroll settles, the panel's top sits under the pinned tab bar's foot by no more than 10px (the code lands it at 8) (or the page's own scroll clamp, for a panel too short to scroll further), and the panel holds focus. A press with the tab row already on screen does not scroll. It proves `landOnTabSwitch` (`src/components/decks/reveal-tab.ts`, called from `changeView`): with that call removed the page stays where the reader was and the landing checks fail. `PROBE_SHOTS=<dir>` writes a photograph per width.
- `PROBE_BASE=http://localhost:<port> pnpm probe:decks-stats-sort` proves the all-decks Stats deck table's sort is an Instant press (decks stats R1, T2/T3), signed in as the audit account at 390 and 1300: Value is the sorted head on arrival (desktop `aria-sort`, phone Sort menu label); one press on another head (desktop) or one menu pick (phone) moves the sort inside two frames, with no non-GET request, no busy marker, no deck lost, and the order holding once the page settles. Local dev only, read-only; the account needs two or more decks with build figures. Mutation: make the head `onClick` and the `OrderMenu` `onChange` no-ops in `src/components/decks/lineup/deck-table-card.tsx`: the Ramp checks FAIL.
- `PROBE_BASE=http://localhost:<port> pnpm probe:stats-loading` proves the Decks › Stats loading skeleton (stats loading R1, L1/L3/L5/L7), signed in as the audit account at 390 and 1300: arriving on `/decks?view=stats` from another page (About's Open Stats link, held behind a route) draws the Stats skeleton once the 400 ms is up; its seven cards (`[data-stats-skeleton]`) top within 1 px of the loaded cards (`[data-stats-card]`), measured from each screen's title; the body is `inert` and `aria-hidden` with one `role=status` reading Loading; and pressing Stats inside `/decks` never draws it. Local dev only, read-only. The card heights (`STATS_CARD_HEIGHT`) are measured on a six-deck account, so run it on a scratch branch made from local-dev with the audit account trimmed to six decks (Neon scratch rules above; 0.25 CU, delete it after). Mutation: make the `decks` case in `src/lib/shell/pending-routes.ts` ignore `viewOf(href)`: the arrival check FAILS; edit a `STATS_CARD_HEIGHT` value in `src/components/decks/lineup/stats-loading.tsx`: the tops check FAILS. Only a `<Link>` reports a press to the overlay, so About's Open Stats link is the one arrival path the probe can press.
- `PROBE_BASE=http://localhost:<port> pnpm probe:among-overlap` proves the Decks › Stats "This deck among yours" card keeps its rank and median lines inside their column (among card overlap R1, A1-A4), signed in as the audit account at 390 and 1300, choosing every deck in the card's select (local-dev has 21, so "tied 5th of 21", "tied 20th of 21" and two-line medians like "median $1,389" all occur): at 390 no rank or median line starts left of its column, none overlaps a strip label or end figure, and every row is at most 54 px tall; at 1300 nothing wraps, rows stay at the 52 px minimum and nothing overlaps (desktop unchanged). Local dev only, read-only, no scratch branch (local-dev's 21-deck audit account is the fixture). Mutation: put `whitespace-nowrap` back on the rank span in `src/components/decks/lineup/among-card.tsx`: the 390 column and overlap checks FAIL.

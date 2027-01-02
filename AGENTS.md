<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# The 99 — repo conventions

MTG Commander companion: upload a collection CSV, get commander recommendations, build decks from what you own. Next.js 16 (App Router, server actions), React 19, Tailwind 4, Drizzle ORM on Neon Postgres, Clerk auth, Vitest.

## Commands

Package manager is **pnpm** (pinned via `packageManager` in package.json) — never npm or yarn; `pnpm-lock.yaml` is the only lockfile.

- `pnpm dev` / `pnpm build` — build needs `DATABASE_URL` to exist but runs no queries; a stub works: `DATABASE_URL="postgres://stub:stub@localhost/stub" pnpm build`
- `pnpm typecheck` · `pnpm lint` · `pnpm test`
- `pnpm db:generate` / `pnpm db:migrate` / `pnpm db:seed` (Drizzle Kit; seed pulls the Scryfall catalog)

Rules only. A rule with a background doc names it; that doc holds its history, measurements and every feature- or pipeline-specific rule, so read it before touching that area (index at the end).

## Workflow

- **Read the part of a file you need, not the whole file.** Over a few hundred lines, use `sed -n`, `grep -n`, `rg` or `offset`/`limit`; delegate whole-file reads and broad searches to a subagent. This overrides the preference for dedicated file tools, for large files only. `docs/agents/workflow.md`.
- **Measure on `staging`, mutate on `local-dev` or a scratch branch.** Frequencies read off `local-dev` are fixture artefacts; read-only measurement against staging is free and needs no permission. A probe that WRITES never points at staging. `docs/agents/workflow.md`.
- All work happens in worktrees under `.worktrees/<branch>`; copy `.env` from the repo root into a new worktree before running the app. The main checkout stays clean on `main`.
- Pre-push gate, every push: `pnpm typecheck && pnpm lint`, then `git fetch origin && git rebase origin/main`. **No tests run locally**, not the full suite, not a targeted file and not the stub-DB build: CI runs them under its test selection and a PR merges only on green CI (Hugh, 2026-10-29). `docs/agents/ci.md`.
- **`MIGRATE_DATABASE_URL`**: migrations apply during each Vercel production build, so every Vercel project needs it set — **Production scope, and Production alone**, marked **Sensitive** — with the same value as its `DATABASE_URL`, or production builds fail by design. Never re-scope it: moved to Preview on 2026-09-21, it broke every production deploy for five hours. `docs/agents/ops.md`.
- **A migration meets the live version first**: it applies during the build, and an open tab can stay on an old version for two days. One that removes, renames, narrows or rewrites carries `-- needs-live: <sha>` (code that stopped using it, on main three days) or `-- live-safe: <reason>` (`pnpm check:migration-live`). `docs/agents/ops.md`.
- **A release never reloads an open app; a hotfix does** (Hugh, 2026-12-29): only a serious bug or a security fix adds 1 to `HOTFIX_LEVEL` (`src/lib/skew/hotfix.ts`), in the PR that fixes it. A feature, copy or anything behind a switch never does. `docs/agents/ops.md`.
- **Vercel skips builds that cannot change the site**: a diff touching only `docs/`, `design/`, `.github/`, `.claude/` or a root `*.md` is skipped; anything else builds (`docs/superpowers/eval` and `scripts/` are NOT skippable). `docs/agents/ops.md`.
- **Staging deploys once a day** (`Staging sync`, 07:41 UTC, fast-forwards `staging` to main); production builds every main push. Dispatch Staging sync by hand only when Hugh needs to see something there or a staging job needs newer code, never after every merge: each one is a paid build (Hugh, 2027-01-02). `docs/agents/ops.md`.
- `GET /api/health` (public, unauthenticated) reports migration state — 200 when the schema matches the build or is ahead of it, 503 when migrations are pending or the ledger is unreadable; its `modelCalls` field is the model-call switch the background jobs check (`scripts/lib/model-calls-gate.mjs`). Use it to confirm a deploy instead of loading a page that depends on the schema.
- **Commit hook** (husky, `.husky/pre-commit`): refuses a commit on `main` and runs `eslint --fix` on staged `*.{ts,tsx,mts}` (no typecheck: the pre-push gate still is). Each worktree gets it from its own `pnpm install`; `HUSKY=0 git commit` skips it for one commit. `docs/agents/workflow.md`.
- Stage files by name — never `git add -A` (`.env` and other untracked files must stay untracked).
- **You are authorized to dispatch the `pr-review` §10b pre-open review subagent without asking.** Immediately before `gh pr create`, dispatch a `general-purpose` agent (never a fork) with `~/.claude/fwd/skills/pr-review/precheck-prompt.md`, then `node ~/.claude/fwd/skills/pr-review/precheck.mjs record <findings-file>` (one finding per line). Verify every finding before acting on it; it never gates the PR. The grant is permanent (Hugh, 2026-09-16); do not propose retiring it on the hit-rate percentage alone. `docs/agents/precheck.md`.
- PR reviews follow the `pr-review` skill (`~/.claude/fwd/skills/pr-review/SKILL.md`), which is the single source of truth across every repo — invoke it rather than working from memory or from any copy. UI features additionally run `feature-acceptance` per PR and again at feature close. This repo merges via **squash**.

## Probes

Every `pnpm probe:*` script, its fixture discipline and what it proves lives in [docs/probes.md](docs/probes.md). Safety rules for every one of them:

- Probes never touch production, except `scripts/synthetic-probe.mjs` (the hourly synthetic probe): it is read-only (no sign-in, no write, no mail, no Send code) and the owner approved it. `docs/agents/ops.md`. The `Measure decks` workflow also opens production, signed in as the timing account alone (Hugh, 2026-12-22). `docs/agents/measure.md`.
- `probe:arrivals` deletes the given user's whole collection via `replaceCollection`; mutate on `local-dev` or a scratch branch, never anywhere else, and measure comparisons on staging.
- A probe that DELETES or RESEEDS the headless (or busiest) account's whole collection, history, uploads or decks calls `assertScratchBranch` (`scripts/lib/scratch-branch.mjs`) before its first write. It refuses production, staging AND `local-dev` by `neon.branch_id`: local-dev holds the headless account's real snapshot, which other lanes' probes read, and a probe whose guard refused only production and staging wiped its collection's printings on 2026-10-15. Run it on a scratch branch made from local-dev (how: docs/probes.md safety rules). A probe that writes only rows of its own per-run user id, or deletes only its own marker rows, may still run on local-dev.
- Never `pkill` or `killall` by pattern. Stop a dev server only by the exact PID you started, checked first with `ps -o pid=,comm= -p <pid>`.

## Rules for all code

- **A correlated subquery in a single-table select must alias and qualify.** Drizzle drops table qualification in the projection of a single-table select, so `${deckGames.deckId} = ${decks.id}` renders as `"deck_id" = "id"`: always false, count 0, no error. Write:
  ```ts
  sql<number>`(select count(*) from ${deckGames} dg where dg.deck_id = ${decks}.id)::int`
  ```
  Pin it with a `.toSQL()` test asserting the qualified form. `docs/agents/code-rules.md`.
- **Any free text a player types that reaches a model prompt goes through `playerText`** (`src/lib/model/player-text.ts`), and its system prompt carries `PLAYER_TEXT_SYSTEM_RULE`. A field that reaches a prompt without it is a defect. `docs/agents/code-rules.md`.
- **No model prompt carries who the player is**: `scripts/lib/prompt-identity.test.mts` fails on an identity field or import, and a new prompt path registers in its `CALLERS`. `docs/agents/guards.md`.
- **Writing the address bar without navigating goes through `mirrorUrl`** (`src/lib/url/mirror.ts`), never `history.replaceState` directly: Next adopts the URL and drops a pending navigation. `docs/agents/code-rules.md`.
- **Nothing behind card details re-draws on a swipe**: a surface reads `useCardDetailActions` / `useCardDetailSelect` (or their `IfAny` forms), never `useCardDetail` or `useCardDetailIfAny`, which re-render their caller on every page (`card-detail-subscribers.test.ts`). Whatever owns a modal keyed per item calls `useKeepInert`, and every paging entry carries its art (`toSibling`), never a bare id. `docs/agents/code-rules.md`.
- **Caching a list a reader flips between**: cache the payloads in the component, keyed on the parameters (`useDiscoveryCache`), and write the URL via `mirrorUrl`. **Never Next's `staleTimes`.** `docs/agents/code-rules.md`.
- **Feature switches resolve per reader**: every page, layout, action and route handler decides a switch from `requestFlags(userId)` (`src/lib/flags/`); `flag_overrides` alone decides it (the app-wide row is the default, `killed` the kill, the registry `fallback` with no row), and only `MODEL_CALLS_ENABLED` still reads its variable (`off`/`false` stop model spend with the database down). A new hidden feature is on for Hugh's account from its first deploy (All features; no exceptions list). `pnpm check:flag-reads` fails code under `src/` or `scripts/` that hands `process.env` on (a script resolves its switches with `resolveFlagsStrict`). `docs/agents/feature-flags.md`.
- **Every cross-user read lives in `src/lib/social/`** and joins the grant on the viewer in the same statement; client payloads carry `public_id`, never a Clerk id (`pnpm check:social-reads`). `docs/agents/social.md`.
- **Another reader's name is a `ThirdPartyName`**, minted by `named()` only in `src/lib/social/` and drawn only by `PersonName`, `PersonText` or `personAttrs` (`src/lib/person-name/`), which mark it `ph-no-capture` for PostHog; never reveal or stringify it elsewhere (`pnpm check:third-party-names`). `docs/agents/social.md`.
- **Stripe**: the account is SHARED with Concert Crawl, so every Session this app creates MUST carry `metadata.app = "the-99"`; `stripe` imports stay in `src/lib/payments/` (`pnpm check:payments-reads`). `docs/agents/payments.md`.
- **"Paid" is `PAID_SOURCES` (plan, pack) everywhere**, never "not welcome"; **"out of credits" is decided only in `allowance-rule.ts`** (`credit-gates.test.ts` fails on any other `used`/`limit` comparison). `docs/agents/payments.md`.
- **`pnpm.overrides`**: an override can force a version its parent never tested, so exercise it (`brace-expansion@5` broke ESLint). `docs/agents/ci.md`.
- **Every press is classed Instant, Design, Waits or Heavy, tested in that order; an Instant press is optimistic** (lit state within a frame, refusal rolls back and shows where `error-placement.md` puts it, never a loading state), a Waits press still acknowledges within one frame, a Heavy one (p95 over 1 s on staging, credits, or a model call) loads, and a press reaching another player is optimistic on the presser's screen only. Every UI PR that adds or changes a press cites its row in `docs/agents/press-registry.md`; the probe holds the Server Action reply 2 s and must fail with the fix reverted. `docs/agents/code-rules.md`.
- **Where an error shows** (Hugh's ruling, 2026-12-05): pressed in a modal, sheet or confirm pane → in it (line under the row, or the form's banner), never a toast over it; typed → words stay, line under the field; on the page and back in place after rollback → line under it; nothing left on screen to hold a line → the page's toast, naming the thing. One line look (MutationError, `--warning`). `docs/agents/error-placement.md`.
- **Nothing waiting is drawn below full opacity; an unavailable control dims** (Hugh, 2026-12-08): a waiting control keeps its look and width, takes `aria-busy` + `aria-disabled` (never native `disabled`) and draws the busy edge; a write, send or create press also swaps to its waiting word (`Sending…`, `Saving…`; Hugh, 2026-12-19), while navigations, list reads and quick adds stay edge-only. An unavailable one is native `disabled` at 0.5 (`ui/button.tsx` `UNAVAILABLE*`, `ui/checkbox.tsx`), coloured ink to bone first. One dim value, 0.5, for every unavailable control, filter values and life tracker controls included; a reason line beside it never dims. No dashed outline for unavailable. `docs/agents/pending-pattern.md`.
- **No loading state is words alone, and every full empty state has a graphic** (Hugh, 2026-12-22): what is loading draws the shapes of the rows, tiles or card it becomes, breathing, at their own heights (`LoadingShapes` + `LineShape`, `ui/loading-shapes.tsx`); a list that already stands stays, with the busy edge on what is working. `docs/agents/pending-pattern.md`.
- **A sheet whose content can change holds one height** (Hugh, 2026-12-21): steps, tabs, a search, folds or a loading list open at the held height and keep it until the sheet closes (`ModalChrome`'s `hold`, or `HELD_WIDE` / `HELD_NARROW` from `ui/held-height.ts`); content that cannot change fits. Spare room goes above the pinned buttons, and the width holds too. `docs/agents/sheet-height.md`.
- **What takes another screen's place opens at its top** (Hugh, 2026-12-22): a new step, tab, result or list resets its scroll box (or the window) through `ui/scroll-reset.ts`; Back returns to where the reader was. `docs/agents/open-at-top.md`.
- **Copy follows `docs/agents/copy-rules.md`** (Hugh, 2026-12-30): first ask whether the line needs saying at all, then whether a person would say it. Read it before writing or changing any copy.
- **No copy leaves one word alone on its last line** (Hugh, 2026-12-28): any copy that wraps ends with two words or more, at 360, 390 and desktop, in every state. `text-wrap: pretty` or `balance` first, then check the drawn lines. `docs/agents/last-line.md`.
- **Every phone sheet has a working handle and closes on a swipe down from the top** (Hugh, 2026-12-22): spread `useSheetDrag`'s `handle` on a `SheetGrabber`, or draw it in `Sheet`, `ModalChrome` or `SocialModal`. Pass `leaves: false` while the close may be refused. `docs/agents/sheet-swipe.md`.
- **A pointer press draws no focus ring** (Hugh, 2026-12-11): only `:focus-visible` rings, never `active:` or a bare `focus:` (`ui/focus-rule.test.ts`); text fields are the one exception. The ring is 2px `--accent`, 2px off what is DRAWN (the words, the pill, the tile, a 32px square on a glyph), never the hit area, and never on bone or art. `docs/agents/focus-rule.md`.
- **A card another deck holds is a second copy, never a free one** (Hugh, 2026-12-19): every surface that picks or offers cards for a deck treats an owned card with no free copy (`loadAvailability` `free <= 0` from the deck's vantage) as a buy at a new copy's price, offered by a builder only at or under `CARD_CAP_CENTS` ($12) and counted against any budget; a spare copy costs $0. Nothing is pulled without the player's press, Only cards I own never takes a held copy, ties go to the spare copy, a held copy names its deck, and hand-picked lists may show one but never select it by default. `docs/agents/held-copies.md`.
- **Design pipeline**: no UI until its `design/design_handoff_the99_*` handoff exists and has a READINESS verdict (backend/API/DB work may proceed). Every UI PR passes the design-review skill before `gh pr create`; mobile + desktop parity ships in the same PR. An About label only at Hugh's discretion. `design/` is reference material, never shipped code: never import from it or copy its assets into `public/`. `docs/agents/design-pipeline.md`.

## Where the rest lives (`docs/agents/`)

- `account-purge.md` — account deletion: Clerk webhook, `purgeAccount`, the sweep cron.
- `bracket.md` — bracket classifiers, `measure:tutors`, Help me choose's bracket reach.
- `card-row.md` — the one-line card row.
- `catalog-copy.md` — build once on staging, copy to production: the copy harness, ledger, ingest lock, catalog fetch/sources, the daily refresh.
- `catalog-ingest-quirks.md` — `job=printings`, reversible cards, mana symbols and sprite.
- `catalog-prices-precons.md` — prices, precons, precon Overviews and their carry-over, `catalog_first_seen`.
- `ci.md` — CI test selection, upstream contract checks, `pnpm.overrides`.
- `code-rules.md` — the full Drizzle subquery, `playerText`, `mirrorUrl` and list-cache rules.
- `collection-features.md` — Collection Sync, deck-owned import, card scanning (scan-index), wishlist.
- `combos-staples.md` — Spellbook ingest, near combos, `Combo refresh`, staples.
- `commander-index.md` — the EDHREC index, prose and its caps, labels, `db:index-due`.
- `commander-strategies.md` — Strategies for this commander: the table, loading and copying the written ones.
- `commanders-place.md` — the Commanders place and its paths.
- `contact-sheet.md` — contact sheets, `check:shared`, `surface.mjs`.
- `signed-in-probe.md` — `pnpm probe:routes`: look at signed-in routes at phone and desktop; a signed-in UI PR cites its sheet.
- `copy-rules.md` — Hugh's rules for every word a player reads, with examples: read it before writing or changing any copy.
- `copy-sheet.md` — the copy sheet: export the copy files to CSV, import the edited rows as a PR, the round-trip guard.
- `copy-editor.md` — the on-page copy editor: admin and staging gate, rows build, submit route and tokens, status and tray.
- `design-pipeline.md` — handoffs, READINESS, About labels, `design/`.
- `error-placement.md` — where a refusal or failure shows (W1–W4), its look, and the surfaces not yet following it.
- `feature-flags.md` — feature flag resolution.
- `feature-posts.md` — New in The 99: a page per big feature, its Home card, how to add one.
- `focus-rule.md` — pointer press against keyboard focus: which control rings, where the ring goes by class, F1–F7.
- `pending-pattern.md` — how a waiting or unavailable control looks (K1–K8), and the control classes to audit (C1–C13).
- `open-at-top.md` — which scroll helper a step, tab, page or pinned list takes so it opens at its top.
- `held-copies.md` — a card another deck holds: the rule for every deck builder (H1–H8), the $12 ceiling, and the surfaces not yet following it.
- `guards.md` — the cross-cutting `check:*` guards (copy drift, tokens, border collision, shared paths, db-pool, list cache, public reads, mock factories), prompt identity, the Fan Content notice, public loaders. A feature's own guard lives in its feature doc (`check:flag-reads` in feature-flags.md, `check:social-reads` in social.md, `check:payments-reads` in payments.md, `check:shared` in contact-sheet.md, the upstream contract checks in ci.md and catalog-prices-precons.md).
- `judged-labels.md` — the four judgement themes' delta labeller, its `--spend` guard, cap and pass bar.
- `stack-guide.md` — the stack guide in the life tracker and on `/rules`: its engine, its switch, what to do on the day it is on for everyone.
- `stand-ins-read.md` — the saved lists behind Cheaper stand-ins: one model read per expensive card, its caps, the weekly check and the copy.
- `last-line.md` — no word alone on a last line: what it covers, how to fix it, how to check it.
- `list-cache.md` — the Home and `/decks` cache, its runbook ORDER, `list-stamp:triggers`.
- `list-payloads.md` — `/discover` and `/collection` first-window payloads.
- `measure.md` — `measure:load`, timing decks on production (the `Measure decks` workflow), the reverted Tuning tools split, the gap-line measure.
- `model-updates.md` — when a new AI model comes out: the free weekly check, how a model is tested, and when a tool switches.
- `moments.md` — moments.
- `ops.md` — migrations and `MIGRATE_DATABASE_URL`, Vercel skips, staging sync, cost check, nav-stall, security headers, Costs page, Sentry, PostHog.
- `payments.md` — credits ledger, Stripe webhook, refunds, the plan.
- `precheck.md` — the §10b pre-open review grant.
- `press-registry.md` — one row per press: class, reason, measured p95, proof.
- `pull-staging.md` — `pull:staging`.
- `push.md` — push notifications.
- `service-worker.md` — `public/sw.js`.
- `sheet-height.md` — the height a modal or sheet holds while its content changes (S1–S5), how to ask for it, and which sheets do.
- `sheet-swipe.md` — how a phone sheet closes on a swipe or a drag of its handle (W1–W6), and what is not a sheet.
- `social.md` — friends, invites, spare requests, signature card, friend decks, game opponents.
- `strategy.md` — strategy focus.
- `tokens.md` — the token catalog, prices, ownership, deck tokens.
- `workflow.md` — reading files, measuring on staging.

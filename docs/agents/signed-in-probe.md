# Looking at signed-in screens (`pnpm probe:routes`)

**A signed-in UI PR cites a `probe:routes` sheet for every signed-in route it touches, at phone and desktop width, or names in its `## Design review` why it cannot.** "I could not sign in" is not a reason: sign-in works from a fresh worktree with no secret from anyone (measured 2026-12-09: a clean worktree, `.env` copied, `next dev`, signed in first try, `/decks` and `/settings` photographed at 390 and 1300 in about two minutes). Fifteen waiting-state PRs (#3805 to #3823) shipped with no browser proof because nothing said this, and the only entry point was a hand-written inventory.

## Three commands

```bash
cp ../../.env .env                                   # once per worktree; the main checkout's .env
pnpm exec next dev -p 3101 &                         # a free port; keep the PID: DEV=$!
pnpm probe:routes --routes /settings,/decks --base http://localhost:3101
pnpm probe:routes --set signed-in-core --base http://localhost:3101   # docs/superpowers/probe-route-sets/signed-in-core.json
kill $DEV                                            # only the PID you started; never pkill
```

Output lands in `contact-sheets/probe-routes/` (gitignored): one PNG per route and width, plus `sheet.png`. Downscale before reading (`sips -Z 1200 -s format jpeg -s formatOptions 70 <png> --out <scratch>.jpg`); a full sheet costs context on every later turn. Attach the sheet to the PR as the `## Design review` contact sheet.

`scripts/probe-routes.mjs` writes a throwaway inventory and runs `scripts/contact-sheet.mjs`, which owns everything else. A feature with real steps (open a sheet, press a control) still gets its own inventory under `docs/superpowers/inventories/`; this command is for "load these routes and look".

## How sign-in works, and what it needs

- Local dev runs Clerk's **development** instance. The audit account is a `+clerk_test` address (`E2E_AUDIT_USER_EMAIL`), so the email code is always `424242` and no password exists or is needed. The sign-in runs through `window.Clerk` on the app's own origin. Nothing is printed or stored.
- Needs in the worktree's `.env`: `E2E_AUDIT_USER_EMAIL`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (development values, from the main checkout). Never point it at a Production Clerk instance; the command refuses any base that is not `http://localhost:<port>`.
- Use `next dev` (Turbopack). `--webpack` is broken on main. Pick a port nobody holds (`lsof -iTCP:<port> -sTCP:LISTEN`).
- Read-only. It loads and photographs. A probe that writes needs a scratch branch (see `docs/probes.md` safety rules), never staging or production.

## Traps

- **`wait` is page-scoped, never `main`.** Every step already runs inside `<main>`, so `"wait": "main"` matches nothing and every cell times out on a page that is on screen. The default here is `h1`; override with `--wait <selector>` or a per-route `wait` in a route set.
- **Restart the dev server after a branch switch in the worktree.** A server left running across a `git checkout` can fall into a recompile loop ("Compiled in 3ms" over and over, the page reloading itself), and sign-in then fails with `page.evaluate: Execution context was destroyed` or a Clerk `waitForFunction` timeout. Stop it by its PID, `rm -rf .next`, start `next dev` again, and curl `/` and `/sign-in` once so the first sign-in is not racing a cold compile (measured 2026-12-09).
- **A page with no `h1` needs its own `wait`.** `/decks/import` has none and `/play` is a sheet, so the default wait fails their cells even though the screen is on show. Name a selector per route in the set (`{ "path": "/play", "wait": "[role=\"dialog\"]" }`); `signed-in-core.json` does for both.
- **The About gate.** A user whose `user_prefs.about_version_seen` is behind `ABOUT_VERSION` is redirected to `/about` on every route; the sheet fails the cell rather than photograph About. See `reference_local_dev_fixture_accounts` and `docs/agents/contact-sheet.md` (`clearAbout`).
- **A sheet is the screen at rest.** A waiting press (`aria-busy`) is not visible on it: the request answers before the shot. Hold the request with the inventory step `{ "hold": "<url glob>", "ms": 6000 }` (docs/agents/contact-sheet.md, `hold`), and photograph during the hold.
- **Routes with an id** (`/decks/<id>`, `/friends/<publicId>`): pass the real id from local-dev in `--routes`. The fixture accounts and which states exist are in `reference_local_dev_fixture_accounts`.
- Checkout cannot complete locally (the Stripe account is shared); a sheet covers the route up to the redirect only.

## Fixtures: states local-dev does not have

local-dev holds no paid plan, no friend, no waiting friend request, and an empty `flag_overrides` (so every feature switch reads its registry fallback, which is off). `scripts/seed-probe-fixtures.mts` adds them for one viewer:

| Seeded row | Marker | What it unlocks |
| --- | --- | --- |
| `user_prefs.about_version_seen = ABOUT_VERSION` | none (not restored by `--clear`) | no redirect to `/about` |
| a user-scope `flag_overrides` row, `on`: `PAYMENTS_ENABLED` | `updated_by = 'probe-fixtures'` | plan and credits surfaces |
| one `plan` credit lot, 50 units, 30 days | `external_id = 'probe-fixture-plan-lot'` | a paid reader |
| one friend, through `createInvite` and `redeemInvite` | user id `probe-fixture-friend` | friends list, friend page |
| two `waiting` friend requests | requesters `probe-fixture-requester`, `probe-fixture-requester-2` | the incoming-request surfaces; two so a held Accept at each width finds one |

Only that switch is seeded (`FRIEND_LINKS_ENABLED` was seeded too until it was retired, 2026-12-21; friend links, the store choice and Suggested changes v2 are always on now). A surface behind another switch (`PUSH_ENABLED`, `WELCOME_CREDITS_ENABLED`, `ANNOUNCEMENTS_ENABLED`, `FEEDBACK_ENABLED`, `PRECON_UPGRADE_ENABLED`) stays off: add its row by hand on the scratch branch, never on local-dev. `MODEL_CALLS_ENABLED` is on by default; a sheet never presses a model-backed control.

**Scratch-only, not local-dev.** The script refuses production, staging and local-dev by `neon.branch_id` (`assertScratchBranch`). Its rows are keyed to the viewer and to `probe-fixture-*` ids, but the About write changes a real row of the viewer, so it does not run on local-dev, and a dev server pointed at local-dev never sees seeded rows. A lane uses it like this:

1. Cut a scratch branch from local-dev at 0.25 CU (`docs/probes.md` safety rules).
2. In your worktree's env file only, never the repo-root one, point `DATABASE_URL` at the scratch branch. Take the string from the Neon console yourself; never route it through a file another session reads.
3. `pnpm tsx scripts/seed-probe-fixtures.mts <scratch branch id> <viewer's Clerk user id>`. The viewer is the audit account's Clerk id (`user_...`); the script writes nothing to Clerk.
4. Start the dev server from that worktree and run `pnpm probe:routes`.
5. Delete the scratch branch. `--clear` removes only the marked rows if you keep it.

Checkout is not seeded: a sheet stops at the Stripe redirect. A deck in a stuck-pending state is not seeded either; the `hold` recipes below draw waiting states by delaying the reply.

## Hold recipes: photographing a waiting press

A sheet is the screen at rest, and a press answers before the shot. To photograph the waiting state, an inventory row holds the request the press starts, presses, and waits on the waiting marker while the request is out. The pattern, in one row:

```json
{ "goto": "/decks", "wait": "[data-decks-view=\"stats\"]", "settle": 1500 },
{ "hold": "**/decks", "ms": 10000 },
{ "click": "[data-decks-view=\"stats\"]" },
{ "wait": "[data-decks-view=\"stats\"] [data-busy-edge]", "settle": 400 }
```

1. **Find the request.** A button that calls a server action POSTs to the page's own path: hold `**/<the page's path>` (the stand-ins read in `sheet-loader-fill.json` is `**/decks/*`). A button that fetches an API holds that route (`**/api/friend-spares**`); a `router.push` or `replace` holds the destination (`**/commanders/discover?*`).
2. **Hold after `goto`, before the press.** `hold` applies from its step on, so the page itself loads at full speed. Add `{ "throttle": "slow" }` only for a loader the hold alone races past.
   On a sign-in page, wait 1800 ms after `goto` before filling (`"settle": 1800`), so hydration does not reset the fill.
   The typing step is `{ "fill": "<selector>", "text": "<what to type>" }`: the key is `text`, not `value`, and a row that uses `value` types nothing (the field stays empty and a button gated on it stays disabled).
   On a cold dev server, `curl` the route once before the first sheet, or the first cell races the compile and fails with "Execution context was destroyed".
3. **Wait on the marker the PR draws.** A control that uses `waiting()` (`src/components/ui/pending-mark.tsx`) carries `aria-busy="true"` and, for the busy edge, `[data-busy-edge]`; a control held by a sibling's press carries `aria-disabled` only. A press that swaps in an optimistic row (friend Accept) is photographed on that row. Take the marker from the PR's own change, never from the rest shot.
4. **Keep the hold longer than the run.** Photographing takes a few seconds per width; 8000 to 10000 ms is the working range. The held request is let through afterwards and the real answer lands, so a press that writes **writes**.

| Recipe | Inventory | Needs |
| --- | --- | --- |
| `/decks` Stats switch busy edge | `button-busy-edge.json` `decks-stats-busy` | local-dev as is, read-only |
| `/commanders/discover` Order busy edge | `button-busy-edge.json` `discover-order-busy` | local-dev as is, read-only |
| `/friends` Accept held (receipt row stands) | `probe-hold-friend-accept.json` `friends-accept-held` | the scratch seed (two waiting friend requests); writes, so a scratch branch only, and one run per seed |

Copy the nearest row for a new PR, change the route, the glob, the press and the marker, and add it to that PR's own inventory; the recipes above are the proof that each pattern draws.

**Not a recipe: credits Buy.** The held request is let through, and Buy's server action creates a Checkout session on the shared Stripe account. A sheet covers `/credits` up to the press, never the press itself.

## Where this sits

`contact-sheet.md` documents the inventory format and every step verb. `probes.md` indexes the behavioural probes. This page is the front door for the common case, a lane that needs to see a signed-in screen.

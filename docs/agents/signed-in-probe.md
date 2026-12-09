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
- **The About gate.** A user whose `user_prefs.about_version_seen` is behind `ABOUT_VERSION` is redirected to `/about` on every route; the sheet fails the cell rather than photograph About. See `reference_local_dev_fixture_accounts` and `docs/agents/contact-sheet.md` (`clearAbout`).
- **A sheet is the screen at rest.** A waiting press (`aria-busy`) is not visible on it: the request answers before the shot. Hold the request with the inventory step `{ "hold": "<url glob>", "ms": 6000 }` (docs/agents/contact-sheet.md, `hold`), and photograph during the hold.
- **Routes with an id** (`/decks/<id>`, `/friends/<publicId>`): pass the real id from local-dev in `--routes`. The fixture accounts and which states exist are in `reference_local_dev_fixture_accounts`.
- Checkout cannot complete locally (the Stripe account is shared); a sheet covers the route up to the redirect only.

## Where this sits

`contact-sheet.md` documents the inventory format and every step verb. `probes.md` indexes the behavioural probes. This page is the front door for the common case, a lane that needs to see a signed-in screen.

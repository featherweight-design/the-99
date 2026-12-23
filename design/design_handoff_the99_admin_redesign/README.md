# Admin redesign (R1–R4, 2026-12-20; R5, 2026-12-23)

`/admin`, every tab. Today the admin has nine tabs (Costs, Payments, Models, Feedback, Flags, Accounts, Groups, Invites,
Lore); five start off screen on a phone, and several sections read as runs of mono text. Hugh's use: a daily phone scan,
weekend desk dives, and deep dives when something breaks. Audit doc: https://claude.ai/artifact/RSMsdCqmwp6da5xvs3EzHA
(F1–F8); tab content audit: https://claude.ai/artifact/6dyPxXunkd4HXaxvoo7A56 (cuts, clarifications, flag retire list).

Canvas: https://claude.ai/artifact/EEfyF2AAJe1hjaAHLFJju4 (boards R5 on top, then R4, R3Money/R3Tabs, R2/MoneyPeople/
FeedbackR2, R1 Main/Tabs/Feedback). Exported here as `*.dc.html`; renders in `art/` (a1- R1, a2- R2, a3- R3, a4- R4, a5- R5).
R1–R4 rendered from main 3d2f03aa (no admin change between it and 725cf646); R5 from 334591a8.

## R1: structure (A1–A7)
- **A1** Today is the landing (`/admin`): *N things need you*, *This month*, *Newest feedback*, then *Flags changed
  lately* and *Elsewhere* (right column from 1024). Every line links into the tab that holds it.
- **A2** Needs you lists only what wants an action: new problem reports, an open dispute or paused buyer, a killed flag,
  Monday's Lore piece still a draft, a cap past 80%, Anthropic or Clerk not read. Quiet day: *Nothing needs you.*
- **A3** This month, four tiles: Model spend against the workspace cap ($150), Paid net, Net less model spend, Every
  app cost (fwd-costs: The 99's line against its budget, from the report committed each Monday).
- **A4** Elsewhere links out (new tab): Sentry *The 99: errors*, *performance*, Issues, Alerts; PostHog Core actions,
  Funnels, Newcomers, Retention; the fwd-costs month report. Links live in one admin file, not env vars.
- **A5** Six tabs: Today · Money · Feedback · Flags · People · Lore. Money = Spend · Revenue · Breakdown (Costs,
  Payments, Models folded into Breakdown); People = Accounts · Groups · Invites. Old URLs redirect.
- **A6** Feedback triage: *Open* leads, *Done* is a pill; rows get *Mark done* (Instant + Undo toast), done rows say
  *✓ Done Dec 19* + *Reopen*; the masked name links to the account, the error chip opens Sentry's search for the
  digest, *Copy as issue* copies a GitHub issue body (problem reports only, never the player's name).
- **A7** No new spend alerts (Anthropic console + fwd-costs cover it); a cap past 80% shows in Needs you.

Answers (Hugh, 2026-12-20 6:03 PM CT): **Q1** yes, an admin push for problem reports and disputes, his account only, at
most one an hour, opens Today. **Q2** a live Sentry count only after launch; links only now. **Q3** Money/People
structure approved.

## R2: the app's look (B1–B7)
- **B1** Admin tabs are the app's `PlaceStrip` (accent underline, mono counts); on phones the six share the full width.
  Today carries the accent ◆ when something needs you; Feedback carries its new count.
- **B2** `admin-icons.tsx`: one small icon set (nav icon style, 20 grid, 1.5 stroke) on tinted squares (`IconTile`):
  amber problems, red disputes, accent Lore + model spend, green money in, grey costs elsewhere.
- **B3** Money tiles draw their month: daily spark, pace mark on the cap bar, ▲/▼ against last month. Check-in
  ratings as ◆.
- **B4** Elsewhere is a grid of link tiles grouped Sentry / PostHog / Costs, each icon, name, what it shows, ↗.
- **B5** Money on the app's `SegmentedSwitch`: Spend · Revenue · Breakdown (Revenue counts open disputes).
- **B6** People on the same switch: Accounts · Groups · Invites.
- **B7** The admin push: kind `admin_attention`, Hugh's account only, ≤1 an hour, grouping what arrived since the last;
  counts and a masked name, never what the player wrote; opens Today; overnight waits for the 9:00 slot.

R2 approved by Hugh 2026-12-20 6:24 PM CT ("This all LGTM").

## R3: content (C1–C10)
- **C1** Spend loses System ceiling (row, dialog, tile percent line); System tile sub *free rewrites and commander prose*.
- **C2** Caps in plain words: *Your testing allowance*, *The 99 workspace*, *Whole org* (source tags kept); hatched lines
  say what they are; the foot says which limit stops a call.
- **C3** Breakdown cuts Card label runs, Eval ledgers and the evals panel. Order: By model, Keys (moved from Spend),
  By feature, Player against system (two series), Per account, Refunds, Background jobs, Reserved against spent.
- **C4** Models folds in without repeating numbers; job flags become *7 of 8 set* + a GitHub link.
- **C5** Revenue = Paid, Tax, Net (Model spend tile cut); Disputes and Buying paused lead; Credits granted table cut;
  Grant credits at the foot.
- **C6** Flags: *Launch* filter replaces Overridden (every flag has an app row on prod). Launch = Model calls, Buying
  credits, Welcome credits, Flyer trial, Feedback, Push.
- **C7** Feedback: *Preview the check-in* becomes a quiet link beside the summary (was a pill).
- **C8** Account page: Tuning hub tile cut; new *Feedback* section (counts only, *Open in Feedback ›* filtered to the
  account). Accounts list phone rows label numbers: *3 of 5 credits · 2 invites (1 waiting)*.
- **C9** Invites: Flyer codes first; facts end *ends when you turn the trial off*; launch email card *Sent to 23 on
  Jan 6. Nobody on the list is waiting.* once sent; Email previews at the foot.
- **C10** Flag retirement is a separate engineering PR (list in the tab content audit doc).

Answers (6:32 PM CT): cut System ceiling; flyer codes stay live after soft launch; retire list in the doc.

## R4: Money, readable (D1–D6)
- **D1** Player runs: *So far* and *On pace by Dec 31* above the plot; the plot holds marks only (area to today + dot,
  dashed pace to a hollow end dot), whole-dollar scale in a left gutter (`niceTop` steps 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10).
- **D2** Days mid-column; end labels align inward; on the last day the pace goes and the head reads *Month total*; the
  pace dot hides within 3 days of the end; each day bar has a hover tip.
- **D3** By feature and model: ranked grid, model chip (`prettyModel`: Sonnet 5.5), effort when recorded, *free rewrite*
  chip, share bar, Runs / Avg run / p90 run / Month; phone: labelled 3-up stat strip.
- **D4** Refunds: rows (feature, bar, runs, $) under a totalling head; the rule once, under the card.
- **D5** Breakdown keeps only Background jobs, one line each with chips. Drift found: `MODEL_ROWS` on main misses Guided
  build, Suggested changes v2 and Upgrade this precon.
- **D6** By model: *255 calls · 5 features*, pretty names.

R4 approved by Hugh 2026-12-20 7:41 PM CT ("this LGTM. Please proceed with implementation").

## R5: Feature use link (2026-12-23)
- **E1** Today's PostHog links gain *Feature use* (*weekly, by feature*), second, beside Core actions, with its own
  glyph (three squares and a plus). It opens the dashboard PR 4162 added.
- **E2** A group with an odd number of links gives its last tile the full row, so the grid never ends on a gap.

Canvas: board R5, on top. Approved by Hugh 2026-12-23 ("This LGTM").

## Decision log
Locked: A1–A7, B1–B7, C1–C10, D1–D6, E1–E2, Q1–Q3 as answered. Tentative: none.

## Build
`proposal.diff` is the rig's component/copy change against main (the screens as drawn, on fixtures). It does not include
routes, loaders, the Feedback done state, the push, or the fwd-costs read; see `READINESS.md`. Rig in `scratch-gen/`
(`build.mjs`, `css.mjs`, `shot.mjs`, `entry.tsx` views today/feedback/done/money/breakdown/revenue/flags/account/people/
invites, `specs.json`; stub `node:*` and zod with an ESM proxy, and css.mjs rewrites every `./x.css` in globals.css).

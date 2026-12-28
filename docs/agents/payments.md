# Payments (background)

The full text moved out of `AGENTS.md`, verbatim. `AGENTS.md` keeps each section's rules; this file keeps the history, measurements and derivations behind them.

- **Paid credits in the ledger** (payments PR L, `boards/plan-payments-ledger-2026-10-13.md`, Hugh's answers in
  `boards/scope-payments-2026-10-13.md`). `credit_grants` holds one row per lot of paid credits, `plan` (a
  subscription period; rolls over with no cap while subscribed, `expires_at` set to the period end on cancel) or
  `pack` (never expires, which a check holds). `model_calls.credit_grant_id` names the lot a run spent, null for the
  free allowance. `reserveModelCall`, under the per-player lock it already took, funds from the free allowance while
  it has room, then a plan lot (soonest to expire, then oldest), then a pack lot (oldest), else refuses as before.
  A lot is spent by the rows naming it under the allowance's own rule minus the 24-hour window
  (`src/lib/model/credit-rule.ts`), so a refunded run, or a reservation past its TTL, returns its credit to the lot
  that funded it with no second refund path, and a paid run never counts toward the free window. `Allowance` carries
  `plan` and `pack` when the player holds a lot. Nothing writes a lot yet (the Stripe webhook is K1), so every
  reserve takes the pre-payments path. **"Out of credits" is decided in one place** (L2): `hasCredit` (the free
  allowance has room, or a lot holds a credit), `freeRoom` (the free allowance alone) and `freeCount` (the free
  credits a line shows, never below zero) in `allowance-rule.ts`. Every reader that decides whether a press may start
  asks `hasCredit`, the server gates (`tuning/gate.ts`, `synopsis/read.ts`,
  intake's `closedBy`) and the panels alike (tuning, cuts, fits, and the overview's press note and refusal), after the
  owner's `ownerShare`. (The app-wide spend cap was removed on 2026-10-17, and the Anthropic workspace limits
  bound the whole app's spend. Its `paused` state is gone from the type, the refusals and every reader.) `src/lib/model/credit-gates.test.ts` fails, anywhere else in `src/`, on a
  comparison of `used` against `limit`, on `limit - used` worked out by hand, and on a comparison of the free count.
  The free COUNT a line shows (`N of 5 left`) is still the free allowance's alone: how a paid balance is drawn is the
  buying screens' design (U1). Purged
  with the account; unspent credits are forfeited (Q7). `pnpm probe:payments-ledger` proves it on a scratch branch.

- **Stripe, the webhook half** (payments K1a, scope `boards/scope-payments-2026-10-13.md` §5). `stripe` is pinned
  EXACTLY, and so is the API version in `src/lib/payments/stripe.ts`; an upgrade is its own reviewed change. Its
  types took the type check past Node's default heap in CI (about 2GB, where `main` already sat), so `typecheck`,
  `build` and `vercel-build` run with `NODE_OPTIONS=--max-old-space-size=4096`. On 2026-12-18 CI's `next build` type
  check outgrew 4096 too (heap out of memory on main), so `typecheck` and `build` now take 6144 (the GitHub runner has
  16GB). The same day every Vercel production deploy failed the same way, so `vercel-build` takes 6144 too (Build heap
  in `ops.md`).
  **Test mode everywhere but production**: `stripeClient()` refuses a live key unless `ADMIN_ENV_LABEL=production`
  and a test key when it is (`key-mode.ts`), and is then null, so a misconfigured deployment does nothing.
  `STRIPE_SECRET_KEY` must be a RESTRICTED key (`rk_`): an account secret key (`sk_`) is refused in either mode.
  On the production project it is live, Production scope alone and Sensitive. `POST /api/stripe-webhook` is public in `src/proxy.ts` and authorized only by the signature over the
  RAW body (`STRIPE_WEBHOOK_SECRET`, and `STRIPE_WEBHOOK_SECRET_PREVIOUS` while a roll overlaps; 5-minute
  tolerance; a signature needs no API key, so the key is asked for only once a Session is known to be ours). It
  answers 503 unconfigured (a completed Checkout with a pack's Price variable unset included, so
  Stripe retries rather than a real payment being refused for good), 400 unsigned or stale, 200 to an event type it ignores, and reads no
  feature switch: a payment already taken is processed even while sales are stopped. **The Stripe account is
  SHARED with Concert Crawl** (one LLC; each app has its own restricted key and endpoint, and every endpoint
  receives every Checkout on the account), so every Session this app creates MUST carry `metadata.app = "the-99"`
  (`PAYMENTS_APP`; the Checkout builder is K1b, and its test pins the tag), and a Session without it is answered
  200 and left alone before anything else is read, with one fixed info line: never a 503, which would have Stripe
  retry another app's payment for days. Only one of OURS waiting on config is 503. A `checkout.session.completed` is a TRIGGER: `fulfilCheckoutSession`
  retrieves the Session from Stripe and `decideFulfilment` (`fulfil-rule.ts`) grants only a paid, one-item,
  quantity-1 Session for a Price in the pack registry (`packs.ts`, $5 for 40), in its currency and amount net of
  tax, whose customer maps through `stripe_customers` to the account its `client_reference_id` and metadata
  name. A disagreement is refused and logged, never fixed; a customer with no account is kept `unattributed` in
  `payment_records` for Hugh to refund by hand. The grant is one transaction: the `stripe_events` row first (a
  conflict is a duplicate), then the `payment_records` row and the `credit_grants` lot, both idempotent on
  Stripe's ids. A refusal, a duplicate or an unattributed payment answers 200; a failure to reach Stripe or the
  database answers 500 and Stripe retries. Logs carry the type and the outcome, never an id or an amount.
  `payment_records` holds no account id and is KEPT through the purge (Hugh, Q6); `stripe_customers` goes, FIRST
  of the payment rows: the grant reads that mapping `FOR SHARE`, so a purge holding it leaves a late payment
  unattributed, and a grant holding it commits before the purge deletes the lots.
  `pnpm check:payments-reads` fails when code under `src/` outside `src/lib/payments/` imports `stripe` or names a
  Stripe table, and runs against the shipped tree inside `pnpm test`. `pnpm probe:payments-webhook` proves the
  grant transaction on a scratch branch.

- **Card statements** read `FWDESIGN* THE 99`. The account's shortened descriptor (prefix) `FWDESIGN` is Hugh's Dashboard
  setting, in the sandbox and live (not settable by API). A pack's Checkout carries `payment_intent_data.statement_descriptor_suffix`
  (`STATEMENT_DESCRIPTOR_SUFFIX`, `checkout-rule.ts`). A plan has no code lever: Checkout's `subscription_data` has no descriptor
  and a subscription's PaymentIntent cannot be set, so its descriptor is the plan Product's own `statement_descriptor`
  (`FEATHERWEIGHT THE 99`, set by Hugh on the product in both modes). A finalized subscription invoice cannot be edited.
- **Creating a Checkout Session** (K1b) is `buyPackAction` (`src/app/credits/actions.ts`), behind `PAYMENTS_ENABLED`
  (unset on production and on staging until Hugh's Stripe test keys exist; Hugh's group first, Q13; the `off` literal
  stops every sale while the webhook keeps settling). It takes a pack id from the closed registry and a uuid press id,
  nothing else, and refuses a reader without a verified email. `createPackCheckout` (`checkout.ts`) refuses the 11th
  Session in an hour (`checkout` in `RATE_RULES`, an ENFORCED bucket), makes
  the reader's Stripe Customer once (`ensureCustomer`: a per-account idempotency key, then the mapping read back, so a
  race keeps the stored one), and creates the Session from `packCheckoutParams` under the press's idempotency key: the
  facts `decideFulfilment` checks (one item at the registry's Price, the customer, `client_reference_id`,
  `metadata.app`, `pack` and `user_id`, on the PaymentIntent too), cards only, Stripe Tax, and return URLs on
  `APP_ORIGIN`, never a request header (unset or not a bare `https` origin, nothing is created). Stripe Tax is why each
  pack Price must be tax-EXCLUSIVE: an inclusive Price makes the amount net of tax differ from the registry's, and the
  webhook refuses that payment as `amount`. A test builds a Session's params and runs them through `decideFulfilment`,
  so the two halves cannot drift. Nothing is granted on the return.
- **Account deletion reaches Stripe** (`src/lib/payments/delete-customer.ts`, called by `purgeAccount` as step 0, before its transaction). With a `stripe_customers` mapping it retrieves the Customer and deletes it ONLY when `metadata.app` is `the-99` and `metadata.user_id` is the account (the Stripe account is shared); a Customer not so tagged is left in place, logged, and the purge goes on. Deleting cancels its subscriptions. **A 404 from Stripe counts as done**, so a deployment keyed to the wrong Stripe mode or account would drop the mapping and strand the Customer; the guard against that is `keyAllowed` tying key mode to the environment (production = live key only), not this code. Any other failure or no usable key throws and the purge does nothing. A Checkout started between the Stripe delete and the purge transaction fails at `ensureCustomer` (the account is being deleted; accepted). Needs only Customers write, which the restricted key already has.


- **The monthly plan** (payments, the subscription PR; worded in the product as a credit bundle that renews, never
  a membership). `STRIPE_PRICE_PLAN_MONTHLY` (plain env var, $5 a month for 50 credits) names the Price; unset, the plan
  is not on sale and `createPlanCheckout` answers `unconfigured`. It lives in `PLANS` beside `PACKS`, NOT in it:
  `isPackId` is the pack Buy's closed set and `packsConfigured` gates every pack payment. Checkout is mode
  `subscription` with `subscription_data.metadata` (app, plan, user_id), because an invoice carries a snapshot of the
  SUBSCRIPTION's metadata and the session's own tag stops at the session; a second live plan is refused (`already`),
  by `subscriptions` and by Stripe's list for the Customer. The webhook takes three more events: `invoice.paid`,
  `customer.subscription.updated`, `customer.subscription.deleted`. Each is a trigger: the invoice and the
  subscription are retrieved and judged (`decideInvoice`, `decideSubscription`, `subscription-rule.ts`), under a
  transaction advisory lock per SUBSCRIPTION taken before the retrieve, so events for one subscription run in order
  and the state written is the state as it stands, never an older event's. An invoice grants a `plan` lot of 50 for
  `subscription_create` and `subscription_cycle` only, `external_id` = the invoice id, with the invoice's
  `billing_reason` stored on the lot (`credit_grants.billing_reason`, which history labels "first month" by). Its
  `payment_records` row stores the INVOICE id in `checkout_session_id` (the column means "the Stripe object that paid
  for the lot"), which is how a refund of a plan charge finds its lot through `external_id`. `planExpiry` is the one
  rule for the lots: a held, not-cancelling subscription CLEARS the expiry of every live plan lot (a keep, a
  renewal, a resubscribe); `cancel_at_period_end` SETS it to the period end; an ended subscription sets it to the
  period end if ahead, else now. A lapsed lot is never given an expiry again, but a KEEP clears it too (the subscription never ended; a late webhook must not turn timing into lost credits). `supersedes` makes an ended subscription
  terminal for its id and a period end monotone. `readAllowance` fills `planExpiresAt` from the earliest expiry of
  the plan lots that still hold credits. The webhook runs whatever `PAYMENTS_ENABLED` says; another app's objects are
  200 and ignored; a paid invoice whose customer maps to no account is `unattributed` (refund by hand). Stripe setup:
  add the three events to the endpoint, the Price id as `STRIPE_PRICE_PLAN_MONTHLY` (Production scope only, in two Vercel projects: `the-99` holds the live Price, `the-99-staging` the sandbox one), and the restricted key needs
  Subscriptions read (Checkout's duplicate-plan list) and Invoices read (the invoice webhook and `reconcile:payments` retrieve invoices). Subscriptions write arrives with in-app cancel, U3.
  **Changing the plan:** the plan id (`monthly`) is stamped into each subscription's Stripe metadata, and the webhook
  refuses an invoice whose Price or `metadata.plan` the registry does not name. So the id never names a count: a change
  to the credits a month is a change to `units` alone, and the next renewal grants the new count ($5/60 became $5/50
  on 2026-11-01, when the id also moved from `plan60` to `monthly` with no subscription live; the Price, which carries
  no count, stayed). A new PRICE needs its variable set BEFORE the
  deploy (unset, plan events answer 503 and the plan is off sale), and an old entry retires only when no subscription
  still bills it; otherwise every renewal on it is charged and grants nothing.

  **Cancel, keep and Update card (U3a, plan E4/E5; no UI yet, the plan card is U3b).** `cancelPlanAction` and
  `keepPlanAction` (`src/app/credits/actions.ts`, logic in `plan-manage.ts`, rule `plan-manage-rule.ts`) set
  `cancel_at_period_end` on the reader's plan. Our `subscriptions` table is only how the id is found: the
  subscription is RE-READ from Stripe and written only when its `metadata.app` is `the-99`, its `metadata.user_id` is the
  reader and its status holds a plan. A repeat answers `unchanged`; a foreign, ended or absent plan answers `not_found`
  with no detail; the action writes NOTHING of ours, so the `customer.subscription.updated` webhook stays the single
  writer of the row and the lots' expiry. `manageCardAction` makes a billing portal Session for the mapped Customer
  (re-read and tag-checked) on `configuration: STRIPE_PORTAL_CONFIG`, `return_url` = `APP_ORIGIN` + `/credits`; an unset or
  malformed id answers `unconfigured`, never the account's default configuration (shared with Concert Crawl). All three
  answer `off` under the payments switch. **Hugh-owned setup:** the restricted key gains Subscriptions WRITE and Customer
  portal WRITE (Sensitive, as the key already is), and `STRIPE_PORTAL_CONFIG` is the `bpc_...` id of a configuration made
  once with the Stripe CLI (`billing_portal configurations create`, metadata `app=the-99`; a plain env var, not a secret),
  set on both Vercel projects. Proof: `pnpm probe:plan-cancel`.
- **A run's units** (Suggested changes v2 pricing, Hugh 2026-10-30; migration 0205). `model_calls.units` (smallint, 0 to 3
  since migration 0317, default 1) is what a run costs. Every feature costs 1, except a Suggested changes v2 run,
  which costs 1 when it asks for 1 to 4 swaps and 2 from 5 (`unitsFor` in `src/lib/tuning/v2/charge.ts`, Hugh 2026-12-26; it never costs more than it reserved, and a run of 2 settles at `FEW_UNITS`, 1, when it leaves the player 1 to 4 swaps, whatever held it short, and refunds whole at none, except past the day's third miss, below), as does an Upgrade this precon run, and a Guided build run (`guided_build`, table `guided_builds` keyed on the deck, migration 0258, `src/lib/guided/store.ts`: 2 credits for a v1 run (`GUIDED_UNITS`), 3 for a guided v2 draft run (`GUIDED_V2_UNITS`, Hugh 2026-12-20, behind `GUIDED_V2_ENABLED`; the marketing copy, landing and credits modal, moves to 3 with the v2 launch), no Overview written (Hugh, 2026-11-21: the player writes it with the 1-credit Overview button, so an edit after the build never pays for it twice), one pending run per deck by advisory lock and partial unique index). A Guided build's note is read by a small model for creature types (`src/lib/guided/note-model.ts`, Haiku at low effort, prompt in `note-prompt.ts`, measured by `pnpm measure:note-themes`): that call rides the same run reservation as a third priced step of `guided_build` in `FEATURE_CALLS` (step `note_themes`), so it adds no credit and no switch, and its usage is settled with the run's other calls. It runs before the reservation because the pool is built from its answer, so `noteCallAllowed` gates it first (the model-call switch on, the app and owner's share not paused, the player with room), and `guidedStartBlocked` (store.ts) refuses a deck with a pending or current run before the call, so a repeated press makes no paid call; only a race past that read, or a start the reservation then refuses, leaves one unbilled call of about a tenth of a cent, accepted. It falls back to the lookup `creatureTypesNamed` when the call is off, fails, times out or replies with no catalog name, and only catalog names ever leave it. Neither run writes an Overview any more (Hugh, 2026-11-21): the 0-unit player-origin Overview an upgraded deck started with (migration 0234) is gone (its old `units = 0` rows and set `overview_at` values are history), and `overview_at` on `precon_upgrades` and `guided_builds` is no longer written. It is still one row:
  `reserveModelCall` takes `units` (default 1) and writes it, and settle, refund and the reapers move that row, so a
  refunded run returns all its units. Every counter over the ledger SUMS units and never counts rows: the free window
  (`allowanceFrom`), a lot's balance (`grantBalances`, `readWelcomeLot`, `heldOnGrant`), the paid limit and the admin's
  free count. `credit-gates.test.ts` fails on a `count(` over `model_calls` outside its named press and run counters.
  **One source funds a whole run**: the free allowance when the whole cost fits there, else the first lot in spend order
  (`pickGrant(balances, units)`) holding all of it, with the paid limit's room for all of it; never free plus a lot,
  never two lots. `reserveModelCall` alone decides a run of 2, with `freeRoom` and `paidRoom` (`allowance-rule.ts`) taking
  its units; `hasCredit` stays a one-credit gate. A run refused only because it costs 2 (a 1-credit run would start)
  carries `costs` on the reservation's refusal, through `startRun`, `startTuningV2` (which answers with
  `deckTuningCopy.allowance.costsTwo`) and `runTuning`. The panel's cue before the press comes with the Small items 7
  handoff.
- **Suggested changes runs that find nothing** (`src/lib/tuning/v2/misses.ts`, Hugh 2026-12-26). A run with no addition or
  no cut to apply is a miss: it settles `refunded` with `refund_reason = 'nothing_valid'` and still costs us a run. The
  first `FREE_MISSES` (3) in a rolling day give the run's credits back; a further one settles at `FEW_UNITS`, and the form says
  so before the press (`TuningState.misses`). Nobody is blocked, and there is no run limit (Hugh turned one down). A
  failure of ours settles `failed` and never counts. At `ALERT_MISSES` (5) in a day the settle sends the Sentry warning
  `tuning.misses`, with no person on it; who it was, and what their returned runs cost, is Money, Breakdown, Per account.

## The refused-call log (migration 0295, Hugh 2026-12-07)

`refused_model_calls` counts the runs `reserveModelCall` refused for the allowance, so refusals at the daily cap can be
counted for the paid-limit read (`PAID_DAILY_LIMIT`, `allowance-rule.ts`). One row per refusal: `user_id`, `feature`,
`source`, `cause`, `limit_applied` and `created_at`. No amounts, no prompt text, no names.

- **`source`** is who the player was when refused: `plan` or `pack` (paid, the `PAID_SOURCES`), `welcome` or `gift` (a lot
  that is not paid), or `free` (no lot with any credit). **`cause`** is `free` (no lot, free allowance spent), `credits`
  (a lot, but none holds the whole run) or `paid-limit` (a lot holds the run and the day's paid limit is spent).
  **`limit_applied`** is the limit that decided it: the paid limit for `paid-limit` and `credits`, the free limit for `free`.
- **Written in one place**, `recordRefusedCall` (`src/lib/model/refused-log.ts`), called from `reserveModelCall`'s refusal
  branch, not from the callers (`guided/store.ts`, `intake/run-store.ts`, `precons/upgrade/store.ts`,
  `swaps/fits-read-store.ts`, tuning v2). It writes on the global pool's own connection, outside the caller's
  transaction, because the caller throws on a refusal and the throw rolls its transaction back. It never throws: a failed
  write, a synchronous throw or a write still running after `REFUSED_LOG_TIMEOUT_MS` (2 s, so a held pool cannot hold the
  refusal) is logged to the console and the player sees the same refusal. It also awaits a second pool connection while the
  refusing transaction holds one, hence the timeout.
- **Capped**: one row per player, feature and five minutes (`REFUSED_LOG_WINDOW_MS`), by a `where not exists` inside the
  insert. Two refusals racing are held apart by the per-user advisory lock the refusing transaction already holds, which
  lasts past the first write's commit. On the timeout path the abandoned write may still commit after the lock is
  released, so a second row in a window is possible then: the cap is best effort under a saturated pool, never a guarantee.
- **Not logged**: `paused` (the model-call switch is off) and `ownerShare` (the owner's monthly share is spent). Neither is
  a player hitting a limit.
- **Reading it**, on a branch you may read (staging for measurement):
  ```sql
  select date_trunc('day', created_at) as day, feature, source, cause, count(*) as refusals, count(distinct user_id) as players
  from refused_model_calls
  group by 1, 2, 3, 4 order by 1 desc, 5 desc;
  ```
  A refusal is one capped row, so `refusals` counts player-feature-five-minute windows, not presses.
- **Account deletion**: `refused_model_calls` is in `PURGE_ORDER` (`account-purge.md`); `purge.test.ts` fails when a table with
  a `user_id` column is in neither `PURGE_ORDER` nor `KEPT`. Proof: `pnpm probe:refused-log` (the log) and `pnpm probe:purge`.

## Reward credits (`REWARD_CREDITS_ENABLED`, off)

The launch's free credits (Hugh, 2026-12-24; screens approved 2026-12-25, `design/design_handoff_the99_reward_credits/`), in `src/lib/rewards/`. The switch is resolved per account and stays out of All features: it changes what free credits an account gets, and starts for everyone on launch day. Off, nothing below draws except the launch note, which opens by date.

- **The free allowance is weekly** for a player on the app-wide default: three credits (`WEEKLY_FREE_CREDITS`; Hugh, 2026-12-26), each back seven rolling days after the run that used it (`freeRule`), held at 0 while the welcome lot has 3 or more left (`afterWelcome`): the last 1 or 2 cannot pay for a run of 3, and no run mixes sources. They can pay for a run of 2 or 3 whole, never with a lot's credits. `startHold` is why a run of 2 or 3 can't start, said before the press. Public copy writes the number out, and `weekly-copy.test.ts` fails when a line and the constant part. A group's allowance (a shop's, friends') and the owner's stay daily.
- **The welcome lot is 10**, and 15 for an account with a store code's claim (`flyer_claims`), which was promised it.
- **Earned lots**: `credit_grants.source = 'earned'`, one unit, never expiring, not in `PAID_SOURCES`, spent after plan lots and before gifts. Six discoveries once per account (`DISCOVERIES`: a camera scan, a tracked game of 15 minutes or more, a trade both people confirmed, feedback of any kind, a friend with cards or a deck, three different smart tools) and one a week, Monday to Sunday UTC, for a logged game or a finished trade. `external_id` is `earned:<reward>:<account>`, so a reward lands once however often it is checked.
- `grantRewards(userId)` reads what the player has already done and grants what is owed, so past actions count while their record stands (a tracked game's goes after a week; a scan has one only since the column shipped). The presses that can earn call it after their response (`later.ts`); a tool run, the other side of a new friendship and anything done before the switch are found by that player's next check.
- `user_prefs.card_scanned_at` is the only server record of a scan. It is written whatever the switch says.
- **A run of 2 or 3 pools earned credits** (`poolEarned`): each earned lot holds one unit and one lot funds a whole run, so `reserveModelCall` first moves the units it needs onto the oldest earned lot (`moveEarned`, inside the reservation's transaction and lock), raising that lot and revoking the same number on the others.
- **What draws.** Home's Earn free credits list (`HomeRewards`; Hide is saved in `user_prefs.rewards_hidden_at`, and `/credits` keeps the list), and `RewardHost` in the shell, which asks `landedRewardsAction` once a page settles and after a press that can earn (`mayHaveEarned()`), never while a dialog stands over the page. `credit_grants` keeps whether a lot was told, so one tab claims each message once. The scan row opens `/collection?add=scan`, the feedback row `/?feedback=1` (`useAsked`).
- **Weekly wording** follows `allowance.weekly` in a reader's own lines, and the app-wide switch on the public pages, the Terms (`rewardTerms`) and the landing page.
- **The launch bonus** (`grantLaunchBonus`): one gift lot from `LAUNCH_AT`, 5 credits and one for each day the player opened the app (`check_in_state.visit_days`), at most 15, for accounts made before launch. `external_id` is `gift:launch:<account>`. It lands on the player's first visit after launch.
- **The launch note** (`launch-note.ts`): a one-time modal over Home in the week before `LAUNCH_AT`, with the reader's own bonus so far. It needs no switch. An admin sees it any time at `/?preview=launch-note`.

**Launch day, in order:**

1. `LAUNCH_AT` in `src/lib/rewards/launch.ts` is the real date, and `launchNoteCopy` names the same day. If the date moves, change both BEFORE the note opens a week ahead (January 21 for January 28): the note opens by date alone.
2. Turn `REWARD_CREDITS_ENABLED` on app-wide.
3. Clear the shop groups' own daily allowance (Admin, Groups). A group's allowance wins over the app-wide one, so without this the shop players keep one a day. Friends' groups that set their own keep theirs.
4. The shop codes' join page and its admin facts still promise 15 credits and one a day, which was the trial's offer: end the codes or change those words the same day. The testers' note stops by date (`testerNoteDue`).
5. Then send the launch email: its words say 10 welcome credits and 3 free ones a week, which is only true with the switch on.

## The welcome lot (launch epic D1, ruling L5)

- `credit_grants.source = 'welcome'`: 15 units, `expires_at` required (the migration rewrites
  `credit_grants_pack_never_expires_check`: a pack never expires, a welcome lot always does, a plan lot may). A partial unique
  index (`credit_grants_welcome_once`) holds one per account ever.
- `grantWelcome(userId, createdAt, env, emailHash)` (`src/lib/payments/welcome.ts`) runs from the `user.created` webhook for EVERY new
  account, before and apart from the invite spend; either failing answers 500 for a retry. It takes the account's invite lock
  (the purge's), reads the tombstone and its own lot under it, claims the mailbox (below), then inserts `on conflict do nothing` (a lot absorbed there gives the claim back). The expiry is the Clerk event's
  `created_at` plus 30 days, never `now`, so a redelivery cannot extend a lot and an account past its 30 days gets nothing.
- **The admin Payments tab** (`/admin/payments`, admin plan A2b, A3): a UTC month's revenue from `payment_records` per currency (gross, tax, and net of tax and of refunds less the tax they carried back, counted in the payment's month), the disputes still open and the month's, the accounts whose buying is paused with Let them buy, the Costs page's own spend figure beside it, the month's plan, pack and gift lots, the `credits_granted` events, and Grant credits (`grantCredits` → `grantGift`, one `actionId` per grant). Reads in `src/lib/payments/admin-read.ts`. Proof: `pnpm probe:admin-payments`.
- Spend order is free, welcome, plan, earned, gift, pack (`SOURCE_RANK`). A gift (admin plan A-R5) never expires, so it goes after plan lots, which can lapse, and before packs, which were bought and can be refunded; /credits draws its Gift cell only while it holds a credit, like Welcome. `heldCredits` is the one definition of "holds a lot"; the 20-a-day
  paid limit applies to welcome runs. A group can set its own paid limit (`flag_groups.paid_daily_limit`, 1 to 1000, the
  admin group editor's "Daily paid runs"): `paidLimitFor` reads the largest among the player's groups, else
  `PAID_DAILY_LIMIT`, and `readAllowance` and `reserveModelCall` (inside its lock) both take it, so the line and the gate
  never disagree. `PAID_TODAY_SHOWN_FROM` (15) is unchanged: under a group limit of 15 or less the meter shows only once the limit is reached. The `/credits` history leaves welcome lots out (a gift is not a purchase), and the page
  draws a Welcome cell only while it holds a credit.
- There is NO in-page fallback and no backfill of LOTS: a missed webhook means no grant. `user_prefs` carries no creation time,
  so it is not a "new account" signal; a fallback is a D2 decision. One lot per MAILBOX (sign-up hardening, 2026-11-21):
  `grantWelcome` also takes `emailHash`, the keyed HMAC of the account's canonical primary address
  (`src/lib/payments/canonical-email.ts`: lowercase, `+tag` dropped everywhere, dots dropped and googlemail.com folded on Gmail only), and
  claims it in `welcome_email_claims` inside the same transaction as the lot. A claimed address gets reason `alias` and no lot; an
  account that already holds its lot is `already` before the claim, so a redelivery is not an alias. No verified primary address, or no
  usable key (`SENTRY_USER_HASH_KEY`, else `ANON_KEY_SALT`, 32+ characters), is `unclaimable`: fail closed, never an unkeyed hash, and the
  webhook warns in Sentry (`clerk-webhook:welcome-key`) on a missing key. The webhook still answers 200 and the player sees nothing
  different: no Welcome lot, the existing `none` state. The claim has no account column and is NOT purged, so deleting an account and
  signing up again on the same address gets nothing. Limits: a custom domain or catch-all cannot be folded; accounts purged
  before the table hold no claim and cannot get one (their address is gone); rotating the key quietly resets every claim (it fails open).
  **Every skip is logged** as `user.created: welcome skipped reason=<switch|deleted|already|alias|expired|unclaimable>` (the reason only, no
  address, hash or id), and `alias` and `expired` also raise a Sentry warning (`clerk-webhook:welcome-alias`, `clerk-webhook:welcome-expired`, tag
  `reason`); `switch`, `already` and `deleted` are expected and log only. A missing address or key keeps its own warning.
- **The claim backfill** (`pnpm db:backfill:welcome-claims`, `scripts/backfill-welcome-claims.ts`, one-off, Hugh runs it on
  production): accounts welcomed before 0260 held a lot but no claim. For every account with a `welcome` lot it reads the verified
  primary address from Clerk and writes the claim `grantWelcome` would have (`primaryVerifiedEmail` + `welcomeEmailHash`, through
  `scripts/lib/welcome-claims-backfill.mts`), `on conflict do nothing`. Dry run by default, counts only (never an address or hash);
  `--apply` writes. Refuses with no usable key, on production with a non-`sk_live_` Clerk key, and on any database but production
  unless `--target` names it (checked by `neon.branch_id`); `--apply` refuses when none of the run's claims match one already in the table
  (a wrong key, or an empty table that cannot confirm it; `--no-key-check` skips that alone), and on a short Clerk page or a user without raw JSON. It claims the address that is primary TODAY, which may differ from the one at sign-up.
- **The staging reset** (`Staging welcome reset` workflow, dispatch only, `scripts/staging-welcome-reset.ts`, `pnpm db:staging-welcome-reset`): so a
  tester can walk Welcome again, it removes ONE staging account's welcome lot (named by its `social_profiles.public_id`; found by the account,
  not by hash, because staging's claim key was rotated and the old claim row cannot be matched), with the `model_calls` rows that name the lot,
  clears any claim row matching its Clerk primary address under the current key, and calls `grantWelcome` with the creation time set to now, so
  the lot runs 30 days from the reset. Zero lots is fine (the account has none), more than one changes nothing; a grant that fails after the removal puts a
  cleared claim back (the old lot stays removed: dispatch again). It refuses any
  database whose `neon.branch_id` is not staging's before reading Clerk or writing, and prints counts and reasons only. Secrets, in the
  `catalog-staging` environment: `CATALOG_DATABASE_URL`, `STAGING_CLERK_SECRET_KEY`, `STAGING_CLAIM_KEY` (staging's claim key).
- Proof: `pnpm probe:payments-ledger` section `m` (order, expiry, the index, the check, the purge).
- **What the reader is told (D2, plan `2026-10-21-welcome-credits.md`).** `readWelcomeLot` (`src/lib/payments/welcome-read.ts`)
  is the one read that tells a lot used up, expired and absent apart (the allowance drops an expired lot and reads a
  used-up one as `welcome: 0`): one indexed read of the welcome row whose correlated subqueries gather its ledger rows,
  with `remaining` and `isLive` from `credit-rule.ts` deciding what is left. `welcomeState` (`welcome-state.ts`, pure)
  maps it, with `now`, the dismissal, `everBought` (the chip's `boughtFrom`, never restated) and `PAYMENTS_ENABLED`, to
  held, partly, expiring (3 days, `EXPIRY_WARNING_MS`), usedUp, none (expired or no row) or dismissed; `readWelcomeState`
  reads it per request, outside every cached payload. `user_prefs.welcome_strip_dismissed_at` (0159) is the strip's ✕,
  drawn only once every welcome credit is used, daily or weekly (Hugh, 2026-12-27), per account, written only while null (the stamp trigger fires on any update) by `dismissWelcomeStripAction`, which
  checks no switch (the strip draws whatever the switches say) and revalidates nothing.
  The `Allowance` carries `welcomeExpiresAt`. The credit line counts welcome in its own segment (`paid` is held less
  welcome), and its expiring tail and the chip's welcome line are dated in the reader's own day (`localDay`), drawn only
  after hydration. A surface wording its own paid form asks `welcomeNext` to say a welcome credit instead.


- **Refunds and disputes** (K2). The webhook also handles `charge.refunded`, `charge.dispute.created` and
  `charge.dispute.closed` (`reverseCharge`, `src/lib/payments/reverse.ts`; rules in `refund-rule.ts`). The charge,
  dispute and PaymentIntent are RETRIEVED; the event is a trigger. A charge is ours when its PaymentIntent has a
  `payment_records` row. With none, a PaymentIntent tagged `the-99` answers 500 while the charge is under 72 hours old (Stripe's redelivery horizon, so a valid Checkout still failing to fulfil is not mistaken for a refused one; a refused Checkout's hand refund therefore retries for up to 72 hours, bounded and noisy by design) (not recorded yet, Stripe
  redelivers); older, the event is recorded and answered 200 `unmatched` with an error log (a refused Checkout never gets a
  record; `reconcile:payments` covers it),
  anything else is Concert Crawl's and is 200 ignored. One transaction: the `stripe_events` row first, the
  `model-allowance:<user>` advisory lock `reserveModelCall` takes, then the lot FOR UPDATE (after
  `stripe_customers`, the purge's order). A refund's target is `min(units, ceil(units * amount_refunded / amount))`
  from the lot's stored MONOTONIC refund claim (`credit_grants.refunded_cents`, `greatest(stored, fetched)` written under the player lock, so a stale snapshot never lowers it or `unrecovered_units`), so replays and out-of-order partials converge; the charge's cumulative refund is ALSO kept on `payment_records.refunded_cents` (`greatest`, written right after the `stripe_events` insert on every refund and dispute event, including `no_grant` paths), account-free so it survives the purge and covers a payment with no lot; `revoked_units` only rises, and
  never past what is unspent (`countsAgainstGrant`); only a WON dispute lowers it, and then to the refund target alone
  (recomputed, never `revoked - took`), unless another dispute on the payment is open OR lost. Every exit (no lot, lot gone mid-event, normal) moves the dispute row through one upsert (`advanceDispute`), so a dispute keeps closing after a purge. The spent part is NOT
  clawed back: the shortfall is `credit_grants.unrecovered_units`, set (not added) by each event, WRITTEN for the admin
  PR to read (no reader yet). A dispute revokes every unspent
  credit, keeps a `payment_disputes` row (no account id, kept through the purge like `payment_records`;
  `units_revoked` is what THIS dispute took) and sets `stripe_customers.purchase_blocked_at`. The lot-revoke is a SNAPSHOT at the event: credits freed afterwards by failed runs stay spendable (known,
  accepted). A win recomputes as above; a loss stays revoked. The dispute row is the state machine (`planDispute`), so a
  `closed` before its `created` cannot revoke a won dispute. **The block is cleared only by an admin**: Let them buy on
  `/admin/payments` (`clearPurchaseBlock`, `src/lib/payments/clear-block.ts`, admin plan A3) nulls it under a row lock and
  writes one `purchase_block_cleared` event in the same transaction; a repeat clears and records nothing. The block is set
  when a dispute is created and again when one is lost, so clearing it while one is still open is allowed, and the press
  says how many are and that losing one pauses buying again. A payment's refund is read off its own
  record (`payment_records.refunded_cents`, capped at the payment), so a purged account's refunds and an unattributed payment's refund still count on the tab. `createPackCheckout` (the one place a Session is made) refuses as
  `blocked`, and `buyPackAction` reads the same helper first; a Session made before a dispute still fulfils when paid; credits already held keep spending. Dashboard: add the three events to the
  endpoint. `pnpm reconcile:payments` is read-only and dry-run only: the last 72 hours of paid `the-99` PaymentIntents
  with no record, and records or pack lots with no paid PaymentIntent, as counts and ids; `RECONCILE_TARGET_BRANCH`
  must equal the database's `neon.branch_id`, and production or staging also need `RECONCILE_READONLY_OK=<branch id>`.
  Proof: `pnpm probe:payments-webhook` (cases j to q).

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **Paid credits in the ledger**: `credit_grants` holds one row per lot (`welcome`, `plan`, `gift` or `pack`); `reserveModelCall` funds from the free allowance, then a welcome lot, a plan lot, a gift lot, a pack lot, else refuses. **"Paid" is `PAID_SOURCES` (plan, pack) everywhere**, never "not welcome": a welcome lot and an admin's gift (`grantGift`, `src/lib/admin/gift.ts`: never expires, idempotent on `gift:<actionId>`, one `credits_granted` event in the same transaction) are held and spent but never bought. **The welcome lot** (`WELCOME_CREDITS_ENABLED`, needs `PAYMENTS_ENABLED`) is 15 credits written once per account by `grantWelcome` on Clerk's `user.created`, expiring 30 days after the ACCOUNT was created; the held count is `heldCredits`; what a reader is told about it is `welcomeState` over `readWelcomeLot`, the one read that tells used up, expired and no lot apart. **"Out of credits" is decided in one place**: `hasCredit`, `freeRoom`, `freeCount` in `allowance-rule.ts`; `src/lib/model/credit-gates.test.ts` fails on any other comparison of `used` against `limit`. Purged with the account. Proof: `pnpm probe:payments-ledger`.
- **Stripe, the webhook half**: `stripe` and the API version are pinned EXACTLY. Test mode everywhere but production, with a RESTRICTED key (`rk_`). `POST /api/stripe-webhook` is authorized only by the signature over the RAW body. The Stripe account is SHARED with Concert Crawl, so every Session this app creates MUST carry `metadata.app = "the-99"`, and a Session without it is answered 200 and left alone, never 503. A completed Checkout is a TRIGGER: `fulfilCheckoutSession` retrieves the Session and `decideFulfilment` grants only what it validates; a disagreement is refused and logged, never fixed. `pnpm check:payments-reads` fails on `stripe` imports outside `src/lib/payments/`. Proof: `pnpm probe:payments-webhook`. Pack Prices must be tax-EXCLUSIVE (Checkout uses Stripe Tax; an inclusive Price is refused as `amount`); Checkout creation (K1b) is in `docs/agents/payments.md`. **Refunds and disputes** (`reverseCharge`): a charge is ours only by a `payment_records` row, a refund revokes the UNSPENT part from the charge's cumulative figure (`revoked_units` only rises, the spent shortfall is written to `unrecovered_units` for the admin PR, no reader yet), a dispute revokes the lot as a snapshot at the event and sets `purchase_blocked_at` (cleared only by an admin's Let them buy on `/admin/payments`, `clearPurchaseBlock`, which records `purchase_block_cleared`; enforced in `createPackCheckout`), only a WON dispute lowers `revoked_units`, to the refund target, and `pnpm reconcile:payments` is read-only. A refund's cumulative figure is also kept on `payment_records.refunded_cents` (monotonic, account-free), so it survives the purge and covers a payment with no lot. **The monthly plan** (`STRIPE_PRICE_PLAN_MONTHLY`, `PLANS`, `subscriptions`) rides the same webhook: `invoice.paid` grants a 50-credit `plan` lot per invoice (`credit_grants.external_id` = the invoice id, `billing_reason` stored), `customer.subscription.updated`/`deleted` apply `planExpiry` to the live plan lots, all judged on the RETRIEVED objects under a per-subscription lock (`subscribe.ts`, `subscription-rule.ts`). **In-app cancel, keep and Update card** (`cancelPlanAction`, `keepPlanAction`, `manageCardAction`) re-read the subscription or Customer from Stripe and check `metadata.app`/`user_id` before writing, write nothing of ours (the webhook is the one writer), and need the key's Subscriptions and Customer portal WRITE plus the plain env var `STRIPE_PORTAL_CONFIG` (a `bpc_` id; unset means `unconfigured`, never the default configuration); proof `pnpm probe:plan-cancel`.

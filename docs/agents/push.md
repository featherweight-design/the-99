# Push notifications (background)

Plan: `docs/superpowers/plans/2026-10-22-push.md`. Handoff: `design/design_handoff_the99_push/` (README, STATES-push.md).
This file holds what a reader of the code needs and the plan's decisions in one place; `AGENTS.md` keeps the rules.

## What exists after PR 1 (foundation, no UI, no sender)

- **Switch** `PUSH_ENABLED` (feature), unset in production and held in `ALL_FEATURES_EXCLUDED`
  until close-out. Off, push has no column, no device row, no send and the foot line is as shipped.
- **Keys.** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` (Sensitive), `VAPID_SUBJECT`, set by Hugh in Vercel, Production scope,
  on BOTH projects with a keypair each. `pnpm push:keys` prints a pair and touches nothing. `pushConfig(env)`
  (`src/lib/push/config.ts`) is `null` unless all three are present and well formed: the code is dormant, never throws,
  and never logs a key. The switch alone does not turn push on and neither do the keys. Rotating a pair invalidates every
  subscription made under the old one; nothing rebuilds them.
- **Tables** (migration `0171`): `push_subscriptions` (one row per device; `endpoint` unique; the browser's `time_zone`),
  `push_outbox` (one row per event per reader, written in the SAME transaction as the feed item it announces, from PR 3),
  and `user_prefs.push_kinds` / `push_kinds_declined`, which have `feed_kinds`' exact shape and rule (`isKindOn`,
  `nextFeedPrefs` are reused; `spare-request` is the one default-on kind). All three are purged with the account.
- **Rules** (`src/lib/push/`, pure): `hold.ts` (21:00 to 09:00 in the DEVICE's zone, and on to 10:00 or 12:00 for the later morning slots; an unknown zone is judged as UTC),
  `message.ts` (an item becomes a message; `collapse` is one per (kind, batch) live and one per kind on release; a spare
  request or a Wizards post is never collapsed), words in `src/lib/copy/push.ts` over `feedCopy.home`.

## Added by PR 2 (subscribe, prefs, sign-out)

- `src/lib/push/endpoint.ts` (pure): a stored endpoint must be https on a push service's own host (`fcm.googleapis.com`,
  `*.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`, no port, no credentials) because the SERVER
  later POSTs to it; the keys must be a 65-byte point and a 16-byte secret. `parseDevice` cleans the label and falls back to UTC.
- `subscriptions.ts`: `saveDevice` upserts by endpoint (a browser signing in as another account takes the row over) and trims
  the reader to 10; `removeDevice` deletes only the reader's own row. `prefs.ts`: `setPushKinds` is `setFeedKinds` over the push
  columns (`nextFeedPrefs` decides).
- Actions in `src/app/settings/push-actions.ts`: `savePushKinds`, `subscribeDevice` (both refused unless `pushAvailable`) and
  `unsubscribeDevice` (never refused by a switch). Sign-out (`forget-device.ts`, called by the account menu) deletes this
  browser's subscription BEFORE the session ends, bounded at 3 seconds, never throwing. The actions have no UI caller until
  the Settings PR; `probe:push-subscriptions` proves them against a real database in the meantime.

## Added by PR 3a (the outbox, no sender yet)

- **`recordFeedItem` is the one trigger** (`src/lib/social/feed-write.ts`). A NEW item (it returned true) queues a push in the SAME
  executor: `enqueuePush` (`src/lib/push/enqueue.ts`), one statement, a `push_outbox` row only while the reader has a device,
  the kind's PUSH is on and the item is newer than the kind's push stamp (`pushKindEnabledAt`, `feed_kinds`' rule over the push
  columns); the unique index (user, kind, item key) makes a repeat free. It checks no switch: a device exists only if the reader
  subscribed while push was available, and the flush judges the switch and the keys again before sending.
- **Push is its own choice**, so the feed insert also writes when the reader has a device and the item is newer than the PUSH stamp,
  with the feed kind off. Such a row is never drawn: every feed read filters by the feed kind's own stamp.
- **The row holds no words** (`payload` is reserved, always `{}`). The flush resolves (kind, item key) through the feed's own read:
  `storedItemsByKeyQuery` (`src/lib/social/feed-items.ts`, the same `standing` rules as the feed: a withdrawn trade match, an
  answered or expired ask or an unfriended friend is not pushed), `toViews` and `lookups` (`feed/home.ts`), then `toPushItem`
  (`src/lib/push/to-push-item.ts`); `resolvePushItems` returns the items and the DROPPED refs the flush abandons. A push says what
  Home says; the spare request's body is Home's line, with no copy count (Home has none).
- **Batch key.** No job-run id exists at the writers, so `FeedItemInput.batchKey` is optional and defaults to the kind's 15-minute
  window (`defaultBatchKey`): one run writes within seconds, and a night's held rows collapse by kind anyway.
- Proof: `probe:push-subscriptions` (queue, resolve and drop, against a real database).

## Added by PR 3b (the server sender)

- **`/api/cron/push-flush`** (`vercel.json`, every 15 minutes, the cost ruling of 2026-10-22: a 5-minute cron keeps both Neon databases awake;
  `CRON_SECRET` bearer like `account-sweep`): `flushPush`
  (`src/lib/push/flush.ts`). Without the three VAPID variables it answers 200 `dormant` and reads nothing; the code is live on
  every deployment and sends only where Hugh set the keys. It takes no lock: an overlapping run can send a push twice (a
  notification's `tag` is its kind or its own key, so the second replaces the first on the device), but never loses another run's progress:
  `payload.done` is merged in the database and a row is settled only when the merged set covers every device. Each device
  takes its oldest `PER_DEVICE` (50) rows still waiting for it, so a held or failing device never starves an awake one. Switches
  are read STRICTLY (`resolveFlagsStrict`): a failed override read leaves the reader's rows for the next run.
- **Per reader**: the switch again (off abandons the row); a row over 24 hours old is stale and abandoned; the words come from
  `resolvePushItems`, and a row that no longer stands is abandoned. **Per device** (`planDevice`, pure, `plan.ts`): nothing inside
  its held hours (21:00 to 09:00 in ITS zone), nor an item before its morning slot (below); a LIVE push (one per kind and batch) for what arrived while it was not held; the
  morning RELEASE (one per kind, at the item's slot) for what arrived while it was; a spare request or a Wizards post never merged; a device that subscribed after an
  event never hears of it. A row is SENT once every device the reader still has is done with it (`payload.done` lists them); a
  send that succeeded is recorded at once, so a later failure never repeats it.
- **Send** (`send.ts`, the only caller of `web-push`, exact pin 3.6.7): VAPID-signed, TTL one day, NO `topic` (the push service keeps
  one undelivered message per topic and would drop the rest of a burst the flush already recorded as sent). The device's own `tag`
  does the replacing: the kind, except a spare request or a Wizards post, each tagged by its own key so two asks or two posts never replace each other (#3894: a later post's push silently replaced the rules posts' push on Dec 14, 2026). A 404 or 410 deletes the device; any other failure, a send that waits
  over 10 seconds included (`SEND_TIMEOUT_MS`), is transient and leaves the rows for the next run. Counts only are logged: never an endpoint, a key or a word.
- Rows a week old are pruned. Proof: `probe:push-flush` (a fake sender against a real database).

## Added by PR 3c (the catalog kinds)

- **The cron flush queues new sets and precons itself** (D2 as amended: no fan-out from the refresh job, which holds the
  `catalog-ingest` lock). `enqueueCatalogArrivals` (`src/lib/push/catalog.ts`) runs first in every `flushPush`: for each reader
  with a device and a catalog kind's PUSH ticked, under their own switches (`catalogPushKinds`: push on, and the kind available,
  so a precon needs Precons), one statement per kind inserts a `push_outbox` row per arrival, `on conflict do nothing`. A reader
  whose switch read fails is skipped until the next run; the others go on. The flush limited to one reader (the request-time
  kick) is meant to skip this pass: it is the cron's job.
- **An arrival is exactly what Home lists**: the feed's own branch (`catalogBranch`, extracted from `feedUnion` in
  `src/lib/feed/read.ts`, with a gate per caller): a stamp that is not the baseline, released by today, a release-type set that is
  not digital or a precon with no twin. Its moment (the later of the stamp and the release day) must be newer than the kind's PUSH
  stamp (`pushKindEnabledAt`), inside the flush's 24-hour stale window and not after now. The row's `created_at` IS that moment, so
  `stillWanted`, the stale rule, the held hours and a device's subscribe time judge the event, as for a stored kind.
- **Keys** are the feed's own (`set:<code>`, `precon:<file name>`; `catalogKey` / `parseCatalogKey` in `catalog-rule.ts`), so a
  notification's `keys` match Home's. **Batch**: `<kind>:<UTC day of the run>` (`catalogBatchKey`), so the precons one refresh
  brings are one push ("2 new precons are out", landing on `/decks/precons`); one set is one push on its page.
- **Resolve**: `resolvePushItems` reads catalog keys through the same branch with no stamp (`catalogItemsByKeyQuery`), then the
  feed's `lookups` and `toViews`, then `toPushItem`. A set or precon the feed no longer lists is dropped as `gone`; a precon with no
  count of its cards is dropped too (a notification is never half-worded), but a new set with no card count yet (none of its
  printings has art) still goes as "<Set> is out" with "See the set.", because a dropped row is settled and never retried.
- `FlushReport.queued` counts the rows the catalog pass wrote. Proof: `probe:push-flush` section 7 (its own set, printing, precons
  and stamps, removed in its finally).

## Added by PR 4 (the Settings column)

- `news-section.tsx` takes `push` (`{ publicKey, on }`, from `settings/page.tsx` only while `pushAvailable`; the PUBLIC key
  alone reaches the client). Without it the section is exactly as shipped. Words in `src/lib/copy/push-settings.ts`.
- The device row's state is `deviceState` (`src/lib/push/device.ts`, pure, facts in, state out); `readDeviceFacts`
  (`device-browser.ts`) is the one reader of `window`. No service worker registration (any non-production build, or a
  worker that is not there 3 seconds after `ready` is awaited) reads Can't, so the column never shows under `next dev`.
  A registration whose first worker is still installing is waited for too (`subscribe` fails until it is active). The
  section reads the device AGAIN, never prompting, when the page comes back to the foreground or the window regains focus
  (permission allowed or revoked in the browser's or phone's settings) and when the worker becomes ready after the first
  read gave up; a read that began before or during a subscribe or unsubscribe is dropped (`ops`).
- The prompt is asked only from a push tick's press while permission is `default`. A kind's tick sends its save FIRST and
  then asks in the same press without awaiting the save, because awaiting a round trip spends the press's user activation.
  G1's silent re-subscribe runs on EVERY page load, not only Settings (`PushHeartbeat`, mounted by the shell while the
  reader's switch is on): permission granted and a live subscription calls `subscribeDevice` once, so the device's time zone,
  which its held hours follow, stays current when the reader travels. Never a prompt.

## Decisions the plan fixed (D1 to D5)

1. Outbox, not a direct send: `recordFeedItem` runs inside transactions, so a send from it could announce a rolled-back event.
2. New-set and new-precon have no per-user row (`catalog_first_seen`): as amended, the cron flush computes each subscribed reader's
   arrivals and queues them (PR 3c), instead of a fan-out from the refresh job.
3. `push_kinds` is `{kind: enabledAt}` plus a declined list: ticking a kind never pushes what already happened.
4. Seen is a cursor (`feed_seen_at`, `friends_seen_at`), so a push cannot mark one key seen. Home and `/friends` landings
   already move their cursor; set, precon and friend-page landings do not. Opening Home closes every delivered notification.
   (A departure from the handoff's G5, recorded for Design.)
5. An installed iPhone must show every push (WebKit revokes a silent subscription), so the "no push with a focused client"
   rule skips only off iOS.

## Added by the kick PR (after 3b)

- **The kick** (`src/lib/push/kick.ts`, D1): `recordFeedItem`'s one statement also says whether it queued a push
  (`pushed`), and when it did, `kickPush(userId)` schedules a flush of that reader's rows with `after()`, once that reader's
  writes on this instance have been quiet for `KICK_DELAY_MS` (2s; each new item restarts it, capped at `KICK_MAX_WAIT_MS`,
  10s), so a spare ask reaches the friend in seconds rather than at the next 15-minute cron. Every request
  schedules its OWN callback, so the coalescing is decided after that request's transaction committed, never at the call:
  a callback that finds that reader's flush already running asks it for one more pass and does nothing else. A burst is one
  flush and at most one more pass, never two at once (per server instance; across instances an overlap can send twice, as
  the cron's can). The quiet window is what keeps a notice's loop, which writes from inside `after()`, one batch. A reader whose
  flush fails inside the run is reported there (`push-flush-reader`), for the cron and the kick alike. `flushPush({ onlyUser })` selects that reader's rows
  only and never prunes. Outside a request (a job such as the price-drop run, a script, a probe) `after()` cannot be
  scheduled, so nothing happens and the cron delivers it; a kick that fails is reported (`push-kick`) and its rows wait.
  The flush is imported lazily, so the feed writer does not load the sender. Dormant without the VAPID keys.
- Proof: `probe:push-flush` section 4g (the `pushed` flag both ways; a kicked flush sends only its reader's rows and leaves
  another's for the cron; fails with the filter removed), `kick.test.ts`, `feed-write-push.test.ts`.

## Added by PR 5 (landing, badge, seen)

- **Gate.** Everything here runs only with the reader's `PUSH_ENABLED` on (`pushEnabled`, decided on the server). Not
  `pushAvailable`: Home is a cached page, and `available.ts` brings `config.ts`'s key parsing (and its catches) onto its
  path, which `list-cache-tables.test.mts` refuses. Without the keys no push is ever sent, so a landing never arrives and
  there is nothing to close; only the icon badge runs with the switch on and no keys. Off, Home and the shell render
  exactly as before and no browser API is called.
- **The landing** (`src/components/push/push-landing.tsx`, rules in `src/lib/push/landing.ts`). Home mounts `PushLanding`
  inside the feed's `CardDetailProvider`, only when the visit marks the feed seen (the switch on and the feed read; never
  after a failed read). On mount it reads `push-card` (exactly one, a uuid, lowercased), `push-combo` (exactly `1`) and, with a combo, `push-variant` (one Spellbook variant id: letters and digits joined by single dashes, at most 64) from
  the live address, opens that card through the feed's own opener (`useCardDetailActionsIfAny().open(id, …, { combo: true, comboVariantId })`,
  the call `FeedPress` makes for a price drop or a combo: with a variant, the provider opens that combo's sheet over the card once it
  lands, and a variant the card's list lacks leaves its combo block open), and strips every parameter, valid or not, through `mirrorUrl`
  (with `history.state` kept). A first-run Home has no provider: it opens nothing and still strips. A landing marks nothing
  seen (D4); Home's own `after()` does, as shipped.
- **Closing what was delivered** (D4, G5): the same mount closes every notification the worker has shown, ONCE per
  server visit (a `visit` token from `page.tsx`, outside the cached payload; a Home restored by Back brings the same token
  and closes nothing, since no fresh visit marked anything seen) (`registration.getNotifications()`), a landing or not, since the visit marks every unseen item seen. Guarded throughout:
  no service worker, no registration or no `getNotifications` does nothing and throws nothing.
- **The badge** (G6, call 7; `src/components/push/app-badge.tsx`): the shell mounts `AppBadge` with the bars' own
  `badges`, and it puts the Home slot's count AS THE BAR SHOWS IT (`useSeenBadges`, so 0 on Home and after the visit) on
  the icon with `navigator.setAppBadge`, or `clearAppBadge` at 0. On every page, not Home alone: on Home the slot always
  reads 0, so a Home-only badge could only ever clear. Missing or refused (a page that is not an installed app), nothing
  happens. Apart from the landing so the shell never loads the card-detail provider. The icon keeps its last figure
  while the app is closed: the worker does not count pushes.
- Proof: `landing.test.ts` (hostile values), `push-landing.test.tsx`, `app-badge.test.tsx`, the mount boundaries in
  `dashboard-feed.test.tsx`, `page.test.tsx` and `shell-badges.test.tsx`. No real-browser probe yet (the plan's
  "presses a notification in a real browser" is owed).

## Landing contract (consumed by the landing PR)

A message carries `route`, `tag` (the kind, or the item's own key where it is never collapsed), the item `keys`, and for a price drop or combo `openCard` (an oracle id) and
`openCombo`: Home opens that card's details on landing, for its combo when `openCombo`.

## Added by Announcements 3b (Wizards' posts)

- The three post kinds (`secret-lair`, `commander-decklists`, `wizards-news`) are catalog kinds keyed `post:<contentful id>`: the cron's catalog pass queues them by the feed's own arrival rule (not baseline, not dismissed, first seen after the reader's push tick, inside the 24-hour window), so turning them on never pushes the back catalogue.
- One post, one push, never collapsed (#3894; handoff `design_handoff_the99_wizards_post_push`): title is the post title less a trailing date (` – December 14, 2026`), body its excerpt (or "Read it on Wizards."), image the hero when https, tag `<kind>:<key>`. A run sends its posts after every other push, lowest rank first (`postRank`: other news, Secret Lair, Commander decklists, then a rules post by `isRulesTitle` in `announcements/classify.ts`), so a rules post lands on top of the shade; best effort, since the push service does not promise order. The morning release follows the same order.
- A post's push lands on `/out/wizards/<contentful id>` (`src/app/out/wizards/[id]/route.ts`): signed in (a signed-out tap goes to sign-in through the proxy), `ANNOUNCEMENTS_ENABLED` from `requestFlags`, then a 307 to the stored url only when it is https on `magic.wizards.com`; anything else goes to `/`. It marks nothing seen (D4). Home's post presses use the same route.
- Staging test: `pnpm announcements:test-fire --user <clerk id>` (staging only by `neon.branch_id`, one account's rows, flushes that account only). Hugh runs or watches it.

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **Push notifications** (`PUSH_ENABLED`; unset in production until Hugh turns it on; its About entry is `push`). Web push, the feed's six kinds, each with its own push tick (`user_prefs.push_kinds`, `feed_kinds`' shape and rule, `spare-request` on by default). The code is DORMANT unless `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` are all set and well formed (`pushConfig`; Hugh sets them in Vercel himself, Production scope on BOTH projects, the private key Sensitive; `pnpm push:keys` prints a pair and touches nothing). A device is a `push_subscriptions` row; an event is a `push_outbox` row written in the SAME transaction as its feed item, never a send from inside `recordFeedItem`. Nothing is sent 21:00 to 09:00 in the device's zone, and what waited goes out in three morning slots (`hold.ts`, `slotOf` in `plan.ts`); several of one kind from one job are one message, a spare request never (`message.ts`). `/api/cron/push-flush` (every 15 minutes; a request that queued a push also kicks a flush of that reader's rows with `after()`, `kick.ts`) sends the outbox through `web-push` (`flush.ts`, `send.ts`), the cron's run first queueing each subscribed reader's new sets and precons from `catalog_first_seen` itself (`catalog.ts`, the feed's own arrival rule): per device, a 404 or 410 deletes it, a transient failure retries next run. With the switch on, Home opens a landing's `push-card`/`push-combo` through the feed's card opener, strips them through `mirrorUrl` and closes every delivered notification, and the shell puts the Home slot's count on an installed app's icon (`push-landing.tsx`, `app-badge.tsx`). Proofs: `pnpm probe:push-subscriptions`, `pnpm probe:push-flush`. Plan `2026-10-22-push.md`.

## Added by the seat push (Rule 0 revisions, item 6, PR 6a)

- **A push kind that is not a feed kind.** `SEAT_PUSH_KIND` = `rule_zero_seat` (`feed/kinds.ts`) is allowed by `push_outbox_kind_check` through
  `PUSH_OUTBOX_ALL_KINDS` (migration 0219) and by nothing else: it is not in `FEED_KINDS` or `PUSH_OUTBOX_KINDS`, so there is no Home row,
  no Settings tick, no `push_kinds` key and no `stillWanted` judgment. It obeys the reader's master switch (`pushEnabled`) and needs a device.
- **Send.** `setTable` and `reseatTable` queue `enqueueSeatPushQuery` (`push/seat.ts`) in their own transaction for each NEWLY seated player but the
  setter, then `kickPush` after the commit. `item_key` is `table:<id>`, so a player gets one push per table however often they are reseated.
  The row holds no words; the flush resolves host, pod and the reader's own deck through `unseenSeatNotices` (`social/rule-zero-notice.ts`), and
  a table closed, a seat gone or a notice already seen is dropped. A seat changed or removed sends nothing.
- **No overnight hold.** `HOLD_EXEMPT_KINDS` (`push/hold.ts`); `planDevice` plans only exempt rows inside a device's held hours and never merges a
  seat notice (tagged by its own key).
- **Seen** is `rule_zero_seats.notice_seen_at` (null = unseen; the setter's seat is born seen). `markSeatNoticeSeen` runs when `/friends/table/<id>` draws.

## Added by the log reminder push (log reminder, PR 3)

- **A second push kind that is not a feed kind.** `LOG_PUSH_KIND` = `rule_zero_log` (`feed/kinds.ts`), allowed by `push_outbox_kind_check` through `PUSH_OUTBOX_ALL_KINDS` (migration 0265). Master switch plus a device only, no Settings tick. Unlike the seat notice it is NOT in `HOLD_EXEMPT_KINDS`: a game saved at 22:00 waits for the morning release.
- **Send.** `saveTableResult` queues `enqueueLogPushQuery` (`push/log-reminder.ts`) inside the save's transaction for every seated player but the saver whose Start seat holds a deck, then `kickPush` after the commit. `item_key` is `game:<table id>:<epoch ms>` (the game's id in a Log URL), `batch_key` the table: a re-save of the same game queues nothing new.
- **Words at flush.** The row holds none. `resolvePushItems` reads `loadLogGames(userId, false)` (`social/rule-zero-log-home.ts`, Home's candidate query without the `tableEnded` rule, since a game saved before 21:00 is pushed while its table may still be open). A game logged, hidden (`rule_zero_log_hidden`), undone, left with the pod or with no deck is absent from that read and is dropped at the flush.
- **Merge.** `collapse` groups one table's games into one push in both live and release modes; two tables are two pushes, tagged `rule_zero_log:<table id>`. One game opens its Log form (`logGameHref`), several open Home. Title 40 characters or fewer, else the split in `pushCopy.one.log`.
- Proof: `log-reminder.test.ts`, `resolve-log.test.ts`, the log block in `message.test.ts`.

- **A Secret Lair drop's announcement names its sale** (Hugh, 2026-12-21): the `post:` push's body leads with "On sale Wed Dec 16 at 10 a.m. on the US store." (device zone unlabelled, store zone labelled with none; the day alone with no hour) and then the summary, while the sale is ahead (`announceWords` in `sale-words.ts`, the item's `drop`). Other post kinds keep the summary alone.

## The sale-time push (drop alerts)

A Secret Lair drop's own heads-up (`src/lib/push/sale.ts`, `sale-enqueue.ts`), sent when its pre-queue opens, or at the sale when the post names none a quarter hour ahead (`SALE_PUSH_LEAD_MS`, 15 minutes: the words name a time ahead and the cron is 15 minutes, so it always lands before the hour; at 0 a drop with no pre-queue would never send). The times are `wizards_announcements.on_sale_at` and `pre_queue_at`, read from the post's words (`announcements/on-sale.ts`). No model call. A post that names its day and no hour (not one whose stated hour was rejected, `hourRejected`) takes Secret Lair's usual hours, 9 a.m. PT sale and 8 a.m. PT pre-queue (`USUAL_SALE`, `withUsualTime`; Hugh, 2026-12-21, after Doomsdrop's day-only post sent no sale push), so both pushes send; a later read that finds the post's own hour replaces them, and assumed hours never overwrite a stored hour of the same day (`ingest-store.ts` `keepTime`). Posts are re-read whenever their sitemap `lastmod` moves.

- **Rides the `secret-lair` kind**: its push tick, stamp and availability, no new setting and no switch. It is a second `push_outbox` row for the post, keyed `sale:<contentful id>` against the announcement's `post:<id>`; the unique index is the whole "once", so a time edited after the push went out sends nothing again.
- **Queued only when due** (the cron, `enqueueSalePushes`, after the catalog arrivals): its send instant has come, the sale began no more than `SALE_PUSH_GRACE_MS` (15 minutes, one cron interval) ago, and it is inside the stale window. The grace is for a late or skipped tick: a push that lands after the sale began says "On sale now" with no hour (`sale-words.ts`). Nothing is queued early, so an edit before then just moves what the next run judges; a row already queued (held overnight) is read with the current times at the flush and dropped once the grace past the sale has gone.
- **The row's `created_at` is the send instant**, so the stamp, the stale window and a device's subscribe time are judged on the event. The flush resolves the post alone (`saleItemsQuery`) into an item holding the instants and the store's zone; the words are built per device (`sale-words.ts`, called from `planDevice` with the device's `push_subscriptions.time_zone`): the title leads with the hour ("Pre-queue opens at 11 a.m." or "On sale at 12 p.m."), in the device's zone unlabelled, or in the store's zone labelled ("at 8 a.m. PT") for the default `UTC` or a zone the runtime does not know, and a time on another day than the push takes its weekday. It lands on the post through its out route.
- **Two constants**: `SALE_PUSH_LIVE` is true (the cron queues sale pushes; set it false to stop queueing, a row already queued still sends or is dropped; the whole push still stops with `PUSH_ENABLED`, which is a switch row, no deploy); `SALE_PUSH_IGNORES_HOLD` is true (Hugh, 2026-11-10): the sale push goes THROUGH the 21:00 to 09:00 hold, since a 9 a.m. PT sale is 6 a.m. in Hawaii and a held 8 a.m. PT pre-queue push would find the sale begun at 09:00 and be dropped (`exemptFromHold` in `plan.ts`; every other kind keeps the hold). Once-per-drop holds while the outbox row survives (pruned a week after `created_at`).
- Proof: `sale.test.ts` (keys, the due rule, an edit before sending, the query shapes, the words, never merged with an announcement, both hold arms).

## The morning slots (Hugh, 2026-12-19)

The overnight hold used to release everything at 09:00, so a reader's morning was one burst (a Monday after game night could be
six buzzes in a second). Held items now go out by slot, in the device's zone (`SLOT_HOURS` in `hold.ts`, `slotOf` in `plan.ts`):

- **09:00, waiting on you**: spare request or offer, trade, spare share, a game to log, trade match, combo, and a Wizards post that
  changes the rules (`postRank` = `RULES_RANK`).
- **10:00, the week's story**: Card of the week and a set release. Card of the week goes up at 08:00 Central (09:00 Eastern); its
  slot holds it to 10:00 there too, so it lands at 10:00 in every zone at or west of UTC-4; further east it is already past 10:00 and goes live.
- **12:00, news**: price drop, new set, new precon, and every other Wizards post.

A kind's hold runs from 21:00 to ITS slot's hour, so news that arrives at 10:30 also waits for noon, while a friend's ask after
09:00 goes at once (`PER_DEVICE` is a share per kind, so a night's waiting news cannot crowd it out of a run). Until its slot an item's row is untouched (neither sent nor covered); at the slot, what waited is one message per
kind, oldest first, posts last by rank, as before. Exempt kinds (seat notice, sale-time push) are unchanged; a sale-time push would take the 09:00 slot if it were ever held. "Release" collapse mode (one per kind) now means "held for its slot", which includes news that arrived after 09:00 and waited for noon. Rows waiting for a slot count as `held` in the flush report. The longest wait is
21:00 to 12:00, inside the flush's 24-hour stale window. Audit: Claude Doc "Push notification timing audit".

## Added by the admin push (Admin redesign R2 B7, Hugh 2026-12-20)

- **A third non-feed kind, for the owner only.** `ADMIN_PUSH_KIND` = `admin_attention` (`feed/kinds.ts`), allowed by `push_outbox_kind_check` through `PUSH_OUTBOX_ALL_KINDS` (migration 0314). Master switch plus a device only, no Settings row. Queued and resolved only for `modelOwnerUserId()`; a row for anyone else is dropped at the flush. Not in `HOLD_EXEMPT_KINDS`: a report at 23:00 waits for the 09:00 "waiting on you" slot (`slotOf`'s default).
- **What it counts.** New problem reports (`player_feedback` kind `problem`) and newly opened Stripe disputes (`disputesOpenedBetween`, inside `payments/`, so `check:payments-reads` holds). Check-ins never push.
- **At most one an hour, never overlapping.** `push/admin-attention.ts`: each row is a window, `batch_key` = `window:<since ms>:<until ms>`, `item_key` = `window:<since ms>` alone, so two callers racing from the same last row (two reports a second apart, a nudge and the cron) collide on the unique index and one row is written. `nextWindow` starts a window where the last one ended (or 24 hours back for the first) and is due only an hour after the last row's `created_at`. A row is queued only when the window holds something, and only while the owner has a device (`enqueueAdminQuery`, `on conflict do nothing`). Known gap: a dispute whose transaction is still open when a window closes can fall before the next window and go unpushed (it still shows on Today).
- **Two doors.** `nudgeAdminAttention()` runs after the response (`after()`) from `sendProblemReport` (both signed-in and signed-out rows) and from the Stripe webhook on `dispute_opened`, then `kickPush(owner)`. The cron flush (the route passes `queueAdmin: true`; probes and the kick leave it off, so a probe never writes a row under the real owner) calls `queueAdminAttention` after the sale pass as the safety net for anything that arrived inside the hour after the last push. Failures go to Sentry as `admin-push` and never fail a report or a webhook.
- **Words at flush.** The row holds none. `resolvePushItems` reads `readAdminAttention(since, until)`: counts, plus the newest arrival (a dispute first) by its masked name (`listAccounts` names are masked) and flag group, or the dispute's amount. Never what the player wrote, never an id. `collapse` merges every admin window in a mode into one push; `planDevice` runs live and slot-held rows separately, so the first flush at 09:00 can send the overnight push and a post-09:00 one together. `toMessage` sums the counts for the title ("2 new problem reports", "1 new dispute", "3 new problem reports, 1 dispute") and names the newest for one window of one kind, else "Since 9 p.m." from the first window's start in the device's zone ("Since Mon 3 p.m." when that start is 20 hours or more back). Opens `/admin` (Today), tag `admin_attention`. Copy: `pushCopy.one.admin`.
- During a deploy, the previous build's flush settles an admin row it does not know as unwanted; that window is spent. Rare, and the reports still show on Today.
- Proof: `admin-attention.test.ts`, `resolve-admin.test.ts`, the admin block in `message.test.ts`, `isNonFeedPushKind` in `kinds.test.ts`, `queueAdmin` in the cron route test, the nudge assertions in `feedback-actions.test.ts` and `stripe-webhook/route.test.ts`.

# Readiness Review — Social R3 addendum: share my spares with a friend

**Verdict:** 🟡 Yellow
**Audited:** 2026-11-28, cold read against origin/main (fca972163, includes ee5ce782f / PR #3475)
**Related ticket(s):** Social R1 (pod spare shares), spare requests (G4/G5), friend trades, push (`docs/agents/push.md`), PR #3475
**Plan PR target:** TBD (`docs/superpowers/plans/`), five PRs, split below
**Supersedes:** the in-folder `READINESS.md`, a Design self-audit ("Green ... concur"). That one is not a cold read, and it misses four code facts below (D2 incompleteness, the retired switch, the two-kind vs one-kind conflict, check constraints).

## Summary

Buildable as drawn. Every surface (box, Friend › Spares empty/asked/shared-empty, Who sees them, the Home row and receipt, push, asker-told) is drawn at phone and desktop, with states in STATES.md and Hugh's 11-28 rulings in the decision log. No state is missing and no Design round-trip is needed. What remains are eng-side clarifications the plan PR must record as decisions. The biggest are: the grant widening touches more call sites than the handoff lists; the `SOCIAL_FRIENDS_ENABLED` claim is stale (the switch is retired, so there is no switch and none may be added without Hugh); a migration is required for two tables and two CHECK constraints; and the handoff names two feed kinds where the closed-set design supports one. Copy goes through `copy-review` before build.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Boundaries T1–T4, E1–E5, W1–W4, A1–A6 are explicit; Q1–Q5 are answered and logged.
- 🟡 Non-goals are not listed. Inferred from the boards, and the plan should state them: no mark on /friends rows (Q5), no per-pod change, no block or mute of askers (✕ hides one row only), no change to trades or request rules beyond the widened grant.
- 🟡 A6 ("the asker is told when the share turns on") does not say whether this fires only when an ask was open or on every direct share. See Gap G3.

### 🎭 State coverage
- ✅ Phone and desktop are drawn for T, E, W, N; loading, busy and failure reuse the pod card's busy state and the shipped toasts; Nobody and Show all are drawn.
- 🟡 Share turned off again inside the 14-day window: STATES says "back to Not shared", but not whether the press is live or held. Rule it held until the 14-day date from the last ask (matches A5). See G5.
- 🟡 Signed-out is not applicable (every route is authed). Friend page for a non-friend is the app's existing not-found.
- 🟡 Where the ask sits in Waiting on you, the shell and Friends badges, the Home lead order and `WAITING_KINDS` is not drawn. `spare-request` is in `WAITING_KINDS`, `LEAD_PRIORITY` and `waitingAsksCount`. See G4.
- 🟡 Spares tab figure: `friend-strip.tsx` draws the Spares tab only when a count exists or a trade waits, so E1 ("no figure while not shared") is already what `spares === null` gives, except that the layout currently passes `spares?.lines.length ?? 0` (so it draws 0). The layout must pass `undefined` for null.

### 🔌 Data contract
- ✅ D1 `friend_spare_shares (user_id, friend_user_id, created_at)`. Compatible. Pod-share precedent: `podSpareShares` (`src/db/schema.ts:4191`).
- 🟡 D2 is incomplete. The grant is not one function. Direct-grant widening touches:
  - `spareGrantorsQuery` and `spareGrantDetailsQuery` (`src/lib/social/spares.ts`). The details query inner-joins pods and `array_agg`s pod names, so a direct-only friend has no pod rows. It must become a union (direct rows + pod rows), with `pods` possibly empty. `SpareFriend.pods` and every `shares with {pods}` line must survive an empty list (the handoff's E5 `Shared with you.`).
  - `claimModelsFor` and `loadFriendSpares` re-read the grant inside the snapshot, so they inherit the fix. `spare-requests.ts`, `trades.ts` and `spare-offers.ts` all go through `loadFriendSpares`, so the request and trade powers follow for free. Verify with tests.
  - `feed-items.ts:85`, a hand-written raw-SQL `trade-match` stand-condition that joins `pod_spare_shares` + both `pod_members` (pinned by a test string in `feed-items.test.ts:39`). A direct share must satisfy it, or trade-match rows will vanish for a direct-only friend.
  - `waiting.ts:106` (`spareGrantDetailsQuery` for Waiting on you's trade-match rows) and `trade-match.ts:153` (`spareGrantorsQuery`).
  - `friendGeneration`, built on grantors, so it moves on a direct share. `check:list-cache` should stay satisfied.
- ✅ Every one of these is already in `src/lib/social/` and joins on the viewer in the same statement. The new reads and writes must do likewise.
- 🟡 D3 `spare_share_asks`: needs a partial unique index (one open ask per pair) and a server-held `last asked_at` per pair for the 14-day rule (atomic: insert ... where not exists recent). The ask must join `friend_links` and refuse when the viewer already has a grant (pod or direct) in the same statement.
- 🟡 D4 feed kinds. The README says "a new stored feed kind"; the in-folder READINESS says two (`spare-share-ask` and `spare-share-granted`, same toggle). `FEED_KINDS` is a closed set that drives one Settings checkbox per kind, `feed_items_kind_check` (`schema.ts:4471`), `push_outbox_kind_check` (`:4700`), `DEFAULT_ON_KINDS`, `LEAD_PRIORITY` (every kind must appear once) and `feedKindAvailable`. One kind with `data.event` of `ask` or `granted`, as `trade` does with its events, keeps one checkbox. See G2.
- 🟡 A6 body `Colin has 212 spares. 3 are on your wishlist.` needs the sharer's claim model plus the asker's spare-settings minimum and wishlist: heavy for a write path. Compute at row read time (as the spares read does) or in `after()`, never inline in the toggle action. Also decide what happens when the count changes before the row is read (compute at read, not stored). See G6.
- 🟡 D5 Who sees them: one new read in `src/lib/social/` (friends with a direct row or shared pod, open asks, pod names). The Settings page currently calls `listSharedPods` (`settings/page.tsx:81`), which stays for the pod pointer line. Faces: reuse `commanderColumns`.
- ✅ Retired switch: the in-folder READINESS says "Rides `SOCIAL_FRIENDS_ENABLED`". `feed/flag.ts` states it is retired and `feedKindAvailable` returns true for all spare kinds. So there is no switch to ride and none to add (a new switch needs Hugh first; improvements ride the line's switch or none). The plan should say "none". See G1.

### 🧱 Codebase fit
- ✅ Files named in the README all exist on main: `friend-head`, `friend-strip`, `friend-spares-tab`, `pod-card`, `ui/checkbox`, `ui/button` (`PRIMARY`, `ACTION_SIZE`; GHOST is private, exposed as `GhostButton`), `settings/spares-section` (`WhoSees` at line 166), `feed-item`, `home/dashboard`, `shell/nav`, `lib/copy/{social,feed,push,settings}`. The cited commit eb415ab is stale; main has moved but none of these changed in kind.
- ✅ The box reuses `Checkbox` (`busy` prop exists) with the pod card's label pattern. The wash is `useWashFromHash`/`WASH` from `settings/wash-from-hash.ts`; it takes a stable `ids` array and is Settings-located, so it must be reused (moved to a shared path or imported) on the friend page. No new pattern.
- 🟡 `Empty` in `friend-spares-tab.tsx:388` is a private function taking `{title, body}`. E2/E3/E4 need a fan, a press and a note, so it needs extending or lifting into a social component. Eng-side only.
- 🟡 Copy lives in a new `friendShareCopy` per `copy strings.ts` but must land in `src/lib/copy/` and go through `copy-review` first, replacing `socialCopy.friend.spares.noneTitle` / `noneBody` and `settingsCopy` `offeredTo` / `offeredNone`. Findings for copy-review (not Design gaps): `whoSees.count` has no singular ("1 friends see"), `through ${pods}` has no rule for 3+ pods or a long list, `copy-sheet` / `check:copy-drift` registration, and curly apostrophes as in the drawn strings.
- 🟡 Tokens: no new color or size is named beyond existing tokens (`--accent-text`, `--surface-sunken`, `--fg-body`, `--fg-faint`). The mono 9.5px and 11px sizes and the fan of card backs are drawn but need a token check at build; design-review will enumerate.
- ✅ Tests the handoff lists are right, plus these: `feed-items.test.ts` (the raw-SQL pin), `waiting` tests, the `social-reads` guard test, `account-purge` coverage test for the new tables, `purge-friend-links.test.ts`, and a `.toSQL()` test for any new correlated subquery (qualified form).

### ♿ Cross-cutting
- ✅ Hit targets (44px box row, presses, 52px rows, Show all) and the spoken name `Share my spares with {name}` are drawn.
- ✅ Third-party names: names and pod names must be minted with `named()` in `src/lib/social/` and drawn through `PersonName`/`PersonText`/`personAttrs` (the copy functions are written as plain strings; the plan must use `personText` as `socialCopy` does). `pnpm check:third-party-names` and `check:social-reads` apply.
- ✅ Security: abuse cases to specify in the plan (Hugh's standing "assume abuse" rule): the toggle and ask server actions take a `public_id`, never a Clerk id, and join the friendship in the same statement; the ask is rate-limited server-side (not by the held press); a non-friend can neither ask nor toggle; an ask never discloses whether the sharer has spares; ✕ hides the row without telling the asker.
- 🟡 Social-reads guard: `scripts/lib/social-reads.mjs` (`SOCIAL_BINDINGS`, the table-name regex) must gain `friendSpareShares`/`friend_spare_shares` and `spareShareAsks`/`spare_share_asks`, and `scripts/lib/fictional-fixture/purge.ts` and `SOCIAL_PURGED` in `purge.ts` need both tables. The guard would otherwise silently miss the new tables.
- 🟡 Analytics: the registry is closed and typed (`src/lib/analytics/tool-events.ts`). The handoff names no events; resolution: add none unless Hugh asks (spare-request precedent), and note it in the plan.
- 🟡 Performance: a server action that revalidates ships its caller's page (`reference_server_action_revalidation_cost`); the share toggle and the ask should defer revalidation with `after()`. The layout already reads `friendSpareList` per request (request-cached), and the box state read must be request-cached beside it so no read runs twice.

### ⏰ Drift from reality
- 🟡 Stale claims in the handoff and the in-folder READINESS: `SOCIAL_FRIENDS_ENABLED` is retired; eb415ab is behind main; D2 omits `feed-items.ts`, `waiting.ts` and `trade-match.ts`.
- ✅ No schema, nav or auth change since the design affects it. Latest migration is 0278 (the next is 0279).

### 📝 Decision log
- ✅ R1, R2 and R2b are logged with dates, Hugh's rulings are marked, and the Q1–Q5 answers are recorded. The locked list (per-friend, one grant three powers, off by default, rate-limited ask, label without name) is explicit.
- 🟡 Not marked locked vs tentative: A6 scope, the 14-day rule after a hide, and the feed-kind count. The plan records them (below).

## Gaps requiring a Design round-trip (Orange/Red only)

None. No state, route or viewport is missing.

## Eng-side clarifications (Yellow), with resolutions

Items marked **[Hugh]** are ones where a ruling would be nice but eng's default stands if he does not weigh in (do not ask while he is away; queue as a to-do).

- **G1 No switch.** `SOCIAL_FRIENDS_ENABLED` is retired and `feedKindAvailable` is always true. Resolution: ship with no switch; the share is off by default and the ask has a server rate limit, so exposure is opt-in per friend. **[Hugh]** only if he wants a kill switch for a new privacy grant (that would be a new switch, which needs him first).
- **G2 One feed kind, not two.** Resolution: one stored kind (`spare-share`) with `data.event` `ask` or `granted`, following `trade`. Appended to `FEED_KINDS`, `STORED_KINDS`, `PUSH_OUTBOX_KINDS`, `DEFAULT_ON_KINDS`, `LEAD_PRIORITY`; this changes both CHECK constraints (migration). Settings gets one checkbox. Copy-review decides whether `Friends asking to see your spares` (`kindName`) still names a toggle that also carries the asker's "shared with you" row; it is a copy question, not a Design one.
- **G3 A6 scope.** Resolution: tell the asker only when the share turns on while an ask from them is open (or hidden, not older than the 14-day window). A direct share with no ask notifies nobody, as a pod share does today. **[Hugh]** can override ("tell every friend I share with").
- **G4 Waiting and badges.** Resolution: the ask is a Home feed row (as drawn) and does not join `WAITING_KINDS`, the shell badge, `waitingAsksCount` or Waiting on you, since only Home is drawn and a share is not an answer owed. Place it in `LEAD_PRIORITY` after `trade` and before `trade-match` (waiting-like) and record it; or never lead (`NEVER_LEADS`) if the plan prefers. The granted row is ordinary news and never leads. Flag to Hugh as an optional later round if he wants a badge.
- **G5 Window rules.** Resolution: the 14-day clock runs from the last `asked_at`, regardless of answer, hide or share-off; inside it the press is held with `You can ask again on {date}.`; after it, live. If the share is later turned off inside the window, E3 shows (held) with copy unchanged except the body, which the copy pass settles ("When they turn it on" still reads true).
- **G6 Asker-told counts.** Compute `212 spares / 3 on your wishlist` when the row is read (the `loadFriendSpareList` path), not when written, and in a read that already joins the grant on the viewer. Push body stays `Share them from {name}’s page.` / the granted title with no counts.
- **G7 Ask already satisfied.** Server refuses an ask when the sharer already grants (pod or direct), and returns `already` so the page re-reads; the box state `Colin already sees them through …` (T2) is the sharer-side analog. Resolution: refuse, idempotent.
- **G8 Unfriend.** `unfriend` (`friends.ts:433`) deletes both `friend_links` directions under a lock order (pod, then friendship, then ...), and `purge.ts` the same. Delete `friend_spare_shares` and open `spare_share_asks` for the pair in both directions inside that transaction, in that lock order, so a re-friend never resurrects a grant. Cascade on account delete as D1 says.
- **G9 Layout reads.** `FriendPageLayout` passes `spares?.lines.length ?? 0`; change to omit the figure when `spares === null` (E1), keeping the trade-wait diamond as is. The box state and the open ask come from one new request-cached read beside `friendSpareList`.
- **G10 Feed stand-conditions.** An ask row stands only while the friendship exists and the ask is open (share off); the receipt row stands while the direct share exists. Add both to the `feed-items.ts` condition block, joined on the viewer (`check:social-reads`).

## Routes × viewports touched

Phone 390 (79px header, 74px tab bar) and desktop 1300 (62px rail), each:
- `/friends/[publicId]` (Decks tab), `/friends/[publicId]/wishlist`, `/friends/[publicId]/spares`: the box on all three (layout), E states on `/spares`
- `/settings` (Spares › Who sees them; Notifications gains one checkbox)
- `/` Home: the Spares ask row, receipt and asker-told row (desktop right column at 316px, phone What's new)
- Push banner, and push tap landing on `/friends/[publicId]` with the box washed (`feature-acceptance` route inventory)
- Not touched: `/friends` list (Q5), pods, trades pages, `/decks`, `/discover`

## Migration

**Yes.** One or two new migrations (next number 0279):
- `friend_spare_shares` (user_id, friend_user_id, created_at; PK on the pair; both FKs cascade; index on friend_user_id)
- `spare_share_asks` (asker_id, sharer_id, asked_at, closed_at; partial unique on open pairs)
- Replace `feed_items_kind_check` and `push_outbox_kind_check` to add the new kind (`kinds.ts` drives both via `schema.ts`)
- Pre-push gate stays typecheck, lint, rebase. Tests run in CI only.
- Production migrations run on Vercel build (`MIGRATE_DATABASE_URL`); no env change.

## Proposed PR split (no stacking: each branches from main after the previous merges; each under ~20 files / ~800 lines)

1. **PR A1 Grant data and widening (backend, no UI).** Migration 0279 for `friend_spare_shares`; schema; `shareSparesWithFriend` in `src/lib/social/spares.ts` (or a sibling file) + server action; widen `spareGrantorsQuery`, `spareGrantDetailsQuery`, `feed-items.ts` trade-match condition, `waiting.ts`; `unfriend` and `purge.ts` deletes; `social-reads.mjs` and fixture purge registration; tests (`spares.test.ts`, feed-items pin, purge coverage). About 14 files.
2. **PR A2 Ask table and the feed kind (backend + plumbing).** Migration for `spare_share_asks` and both CHECK constraints; the ask write with the 14-day rule and the closing on share; kind registration (`kinds.ts`, `flag.ts`, `LEAD_PRIORITY`, `DEFAULT_ON_KINDS`), `feed-write`, push mapping, Settings notification checkbox copy (`feed.ts`, `push.ts`) via `copy-review`; the A6 trigger. About 16 files. Nothing is user-visible until the ask action is exposed in PR B.
3. **PR B The box and Friend › Spares.** `friend-head` area box (T1–T4), the layout read and figure fix (E1, G9), `Empty` states E2–E5 including the Ask press and the held state, the `friendShareCopy` module (copy-reviewed). Phone + desktop in the same PR; design-review and feature-acceptance contact sheet for the three friend routes. About 12 files.
4. **PR C Home row, receipt, asker-told, push tap.** `feed-item.tsx`/`whats-new.tsx`/home feed home.ts handling for the new kind (A2, A3, A6), the push title/body and tap landing with the shared wash on the box (A4); the box answers the ask (T3). About 12 files. Home at both widths, desktop right column.
5. **PR D Settings › Who sees them.** The new read (D5), `WhoSees` replacement with groups, Show all, Nobody (W1–W4), the copy swap (`offeredTo`/`offeredNone`). About 8 files. Needs A1 only, so may merge any time after it.

Order: A1, A2, B, C, D (D may move earlier). Each PR gets `/code-review medium` plus the risk checklist (DB, migration, a new cross-user read, auth-adjacent) with `## Copilot off`.

## Decisions inherited

- Per-friend share on the friend's page, off by default; one grant opens viewing, spare requests and trades; unfriending deletes it; grants add up (unticking never hides spares a pod still shares) (Hugh 11-28).
- A friend not shared with sees the explanation plus `Ask {name} to share`; the ask notifies the sharer, who answers by turning the share on; the ask is rate-limited (14 days, Q2).
- R2b: the visible label is `Share my spares` with no name; the spoken name carries it.
- R2: Settings drawn at 23 friends (groups, eight rows then Show all); boards on the shipped shell. Q3 tell the asker; Q4 eight rows; Q5 no mark on /friends rows.
- Friends only in Who sees them; pods stay pointers; pointers, never switches.
- Repo rules: every cross-user read in `src/lib/social/` joined on the viewer in the same statement; names are `ThirdPartyName`; no new feature switch without Hugh; copy through `copy-review`; no legal or exposure material in the repo.

# Readiness Review — Social R3 addendum: share my spares with a friend

**Verdict:** 🟢 Green (approved by Hugh 2026-11-28 at R2b, "this all LGTM and we can open a PR")
**Audited:** 2026-11-28, against origin/main eb415ab
**Related:** Social R1 (pod spare shares, README 14 and Q3), spare requests (G4/G5), friend trades (#3401), push
notifications (`docs/agents/push.md`), Settings › Spares
**Plan PR target:** TBD (data layer, then the page box and Spares empty, then Settings and the feed)

## Summary

A second grant beside `pod_spare_shares`: one row per (sharer, friend). It opens what a shared pod opens today
(viewing, spare requests, trades), so the work is mostly widening the grant join, plus one ask table with a 14-day
limit, one new feed and push kind, and four surfaces. Rides `SOCIAL_FRIENDS_ENABLED` with the rest of spares.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ The box (T1–T4), Friend › Spares empty (E1–E5), Who sees them (W1–W4), the ask (A1–A6); phone and desktop.
- ✅ Decided with the approval: the page placement, 14 days, tell the asker, eight rows before Show all, no mark on
  the /friends rows.

### 🎭 State coverage
- ✅ Every state in `STATES.md` is drawn or carries a rule; busy and failure states reuse the pod card's and the
  shipped toasts.

### 🔌 Data contract
- 🟡 D1 `friend_spare_shares (user_id, friend_user_id, created_at)`, PK on the pair, both cascading on account delete;
  deleted when the friendship ends (`purge.ts`, unfriend). Written by a `shareSparesWithFriend(viewerId, publicId, on)`
  action beside `shareSparesWith`.
- 🟡 D2 The grant join: `spareGrantorsQuery` / `spareGrantDetailsQuery` and every spare-request and trade check must
  accept a direct row OR a shared pod, with `pods` still listed for the line (E5, T2). Every such read stays in
  `src/lib/social/` and joins on the viewer in the same statement (`pnpm check:social-reads`).
- 🟡 D3 `spare_share_asks (asker_id, sharer_id, asked_at, closed_at)`: one open ask per pair; a new ask only 14 days
  after the last `asked_at`, enforced on the server, which returns the next date for the held press (A5). Ticking the
  box (page or Home) closes it. ✕ hides the feed row only.
- 🟡 D4 Feed kind `spare-share-ask` (and the asker's `spare-share-granted`, same Settings toggle) appended to
  `FEED_KINDS`, `PUSH_OUTBOX_KINDS` and `DEFAULT_ON_KINDS` (on by default, as `spare-request`). The asker row's counts
  (spares, on your wishlist) are read when the share turns on.
- 🟡 D5 Who sees them: one read listing friends with a direct row or a shared pod, the open asks, and per friend the
  how (`Directly`, pod names). Friends only.

### 🧱 Codebase fit
- ✅ The box is the pod card's `Checkbox` and label; presses are `PRIMARY` / `GHOST` at `ACTION_SIZE`; the empty box
  is the shipped `Empty`; the Home row is the spare request's composition; the wash is Settings' hash wash.
- ✅ Copy replaces `socialCopy.friend.spares.noneTitle` / `noneBody` and `settingsCopy` `offeredTo` / `offeredNone`;
  see `copy strings.ts`.
- 🟡 Tests to extend: `spares.test.ts` (direct grant opens viewing; grants add up), `spare-request-rules.test.ts` and
  the trade rules (a direct grant allows both), `purge-friend-links.test.ts` (unfriend deletes the row),
  `feed-write-push.test.ts` (the new kinds), `spare-settings.test.ts` (Who sees them order and grouping).
- 🟡 `scratch-gen/` and the boards are reference only. Never import from `design/`.

### ♿ Cross-cutting
- ✅ Hit targets: the box row 44px, presses 44px, Settings rows 52px, Show all 44px.
- ✅ Spoken names: the box and the Home press say `Share my spares with {name}`; the visible label carries no name
  (R2b). The name is a `ThirdPartyName` drawn through `personAttrs` / `PersonText` (`pnpm check:third-party-names`).
- ✅ No figure on the Spares tab while nothing is shared, so 0 never reads as "no spares".

## Decisions inherited

- Per-friend share on the friend's page, off by default; one grant, three powers; ask rate-limited (Hugh, the brief).
- R2: Settings at 23 friends; boards on the shipped shell. R2b: the label drops the name (Hugh, 2026-11-28).

Audited 2026-11-28: concur

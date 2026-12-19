# Readiness Review — Card of the week: Lore boost addendum

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19
**Related ticket(s):** Lore handoff (`README.md`, R4) and its addenda; this audit covers only "Addendum: Lore boost (board Boost, 2026-12-19)". Lore shipped as a default-on kind in #3947.
**Plan PR target:** TBD

## Summary

The addendum can be built as drawn. It changes two surfaces, the release page's *The story* block (B1–B6) and Home's release card teaser (H4–H6). It also makes one Settings line change (P7). The Monday push is already shipped and its delivery slot is owned elsewhere (P8–P10). Every file, component and route it names exists today. `boost-proposal.diff` dry-runs cleanly against every file it touches in this checkout. The reused pieces (`ArcStrip`, `PrimaryButton`, the store door's underlined link look, `TOUCH_HIT_INLINE`, `Block`) all exist with the signatures the diff uses.

What is missing is plumbing. The diff draws the UI but does not build its data:
- nothing fills `ReleaseView.story` in the new shape;
- `ReleaseRecord` has no story art field;
- nothing reads the reader's push state for B5;
- nothing fills `FeedView.release.story`.

Each of these is a small read over data that already exists. In two places the diff disagrees with the README, and the README wins:
- B6 keeps the shipped Wizards row, but the diff deletes it;
- the B5 door's anchor.

None of this needs Design. The plan PR records the items below as decisions, and UI work can start once that plan is in.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is clear: release page story block (B1–B6), Home release card teaser (H4–H6), one Settings line (P7). The push message is shipped (P9) and the push slot is out of scope (P8, owned by the notification-timing work in `hold.ts`/`plan.ts`).
- [✅] Non-goals are implicit but clear: no new push kind, no new Home block, no change to `/lore` or the piece page.
- [✅] Q1–Q3 are logged and answered (2026-12-19).

### 🎭 State coverage

- [✅] Release page states are drawn at desktop and phone:
  - release day with push on (`lb-prop-story0-1300`, `lb-prop-day0-*`);
  - day 14 with week 1 out (`lb-prop-story14-1300`, `lb-prop-day14-*`);
  - push off or no device on a phone (`lb-prop-off-390`; `lb-prop-off-1300` is in `art/` but not on the board).
- [✅] Home teaser is drawn at desktop and phone (`lb-prop-home-*`), with today's card beside it (`lb-base-home-*`).
- [✅] B6 (Lore off, or no arc) is "as today". Today's box is drawn (`lb-base-day0-1300`, `lb-base-story0/14-1300`).
- [🟡] Some states are not drawn, and the nearest pattern settles each one:
  - **After the arc's last Monday** (the release page has no end date; `next` is null). The diff already falls back to "Push is on for Card of the week." and "A new piece every Monday". The shipped box drops the next line in this case.
  - **An off week** inside the arc, where the newest piece is more than a week old. The kicker reads *Latest*, as on `/lore`.
  - **Story art missing from the catalog.** The panel draws without the art column, as the diff does.
  - **Push unavailable in this environment.**
- [✅] Signed out is not applicable. `/release/[code]` requires sign-in (`requireUserId`), and so does Home.
- [🟡] There is no loading state, because the page is server-rendered inside the cached read. A failed push-state read has no drawn error and is settled below (it falls back to the push-off line).

### 🔌 Data contract

- [🟡] **B2 story art.** `ReleaseRecord` has no story art field. It needs `storyArt: ReleasePrinting` (Nauctis: `nau` 260, Q3) and a catalog read for its art crop, the same as `heroQuery`. The data is reviewed data in `records.ts`, so no migration is needed.
- [🟡] **B3 lead.**
  - The fields the lead needs all exist on `lore_pieces` plus `readLoreCard`: title, hook, writer, body (for `readMinutes`), the card's artist and art.
  - `readLatestOut` is global (newest piece across all arcs), and the release page needs the newest out piece **of the release's arc**.
  - The fix is a small arc-scoped read in `src/lib/public/lore.ts` reusing `loreOutWhere`/`finish`, plus `isThisWeek` for *This week*/*Latest*.
  - Today the release page reads only `readOutWeeks`, which carries `card`, `art` and `slug`, not the text.
- [🟡] **B4.** `arcView(arc, out)` already builds `LoreArcView` from `readOutWeeks`. That is enough to drive the strip.
- [🟡] **B5 push state: no loader exists today.** It is composable from shipped parts:
  - `readPushPrefs` + `effectiveKinds` for `lore`;
  - `exists push_subscriptions where user_id` (the pattern of `enqueue.ts`/`feed-write.ts`);
  - `pushAvailable(env)`.

  "Has a device" means any device row for the reader, not this browser: a server read cannot see the browser's state.

  It **must be read outside the `cacheForUser` read**, as `loadReleaseFriends` is. `src/app/settings/push-actions.ts` (`setPushKinds`, `saveDevice`, `removeDevice`) never calls `revalidateUserLists`, so a cached value would show the old line for up to 10 minutes after the reader turns push on.
- [🟡] **H4 teaser data.** The Home release item can derive the teaser:
  - the arc from `releaseByCode(code).loreArc` → `arcById` (name, week count, `startsOn`);
  - the art from the same new `storyArt` printing, added to Home's release lookup (`lookups`/the release read).

  `FeedView.release.story` is new. The diff adds only the type.
- [🟡] **H6 "first Monday still ahead"** is judged at `publishAt(arc, 1)` (Mon 08:00 Central), the instant `storyPieces` and `isOut` already use. It is not judged at the calendar date.
- [✅] P7 is verified:
  - `lore` is in `DEFAULT_ON_KINDS`;
  - `pushKindEnabledAt` uses the same default-on set, so Push starts on.
- [✅] P9 is verified: the shipped `lore` push message (`src/lib/push/message.ts`) is title, hook, image and route.

### 🧱 Codebase fit

- [✅] The panel reuses `/lore`'s Latest panel look and the shipped `ArcStrip` (`{ arc, current, thisWeek, here }`). The press is `PrimaryButton` (href form). The door is the store door's class string (`store-door.tsx`). All tokens are theme vars (`--accent`, `--surface-rail`, `--fg-*`, `--border`, `--bg`, `--accent-text`).
- [🟡] **Settings anchor.** The README and diff link `/settings#settings-news`. The shipped constant is `NEWS_SETTINGS_HREF` (`/settings#settings-notifications`, `src/lib/feed/kinds.ts`). `settings-news` is only the h2's id, so the section's arrival wash (`WASHED = [NEWS_SETTINGS_ID]`) would not fire.
- [🟡] **Layering.** The diff makes `src/lib/releases/page.ts` import its story type from `components/release/release-story`. Lib should own the type.
- [🟡] **B6 vs the diff.** The diff deletes the shipped foot box (the Wizards row, the piece rows and *Next piece*) outright. With Lore off or no arc, it renders no story at all. README B6 says the shipped Wizards row stays at the foot "as it is today".
- [✅] The copy lives in `src/lib/copy/release.ts` and `feed.ts`, marked as drafts for `/copy-review`. Wording is not assessed here.
- [✅] The diff uses existing helpers (`smallNumber`, `cap`, `PendingReporter`).

### ♿ Cross-cutting

- [🟡] **Focus.** The teaser row is a new link tile. Per `focus-rule.md` it takes a `:focus-visible` ring on the tile (2px `--accent`, offset 2px), not on the hit area. The diff gives none. The door link inherits the store door's treatment.
- [🟡] **Presses.** None are new in kind:
  - *Read the story*, the teaser and the door are navigations (edge-only, `PendingReporter`);
  - the Wizards links are external.

  The UI PR cites existing press-registry rows for navigations.
- [✅] Art images are decorative (`alt=""`) next to the text that names them. The lead's heading is labelled (`aria-labelledby`). The ` · ` separator is `aria-hidden`.
- [✅] Performance adds a handful of reads:
  - one arc-scoped piece read plus one card read, inside the existing cached read;
  - one story-art row;
  - one small uncached push-state read.

  Home adds one printing lookup for releases in the feed.
- [🟡] **Analytics.** The README names none. The plan relies on existing navigation capture (no new events) unless Hugh asks for a teaser click metric.

### ⏰ Drift from reality

- [✅] The frames were rendered from main 3d2d2d1f, which is not in this checkout's history. Even so, every hunk of `boost-proposal.diff` dry-runs cleanly against the current files, and `release-story.tsx` is new. No drift in the touched code.
- [✅] Every named path exists:
  - release page, release lead and the route (`src/app/release/[code]/page.tsx`, plus `preview/`);
  - `page.ts` (`storyPieces`, `ReleaseView.story`) and `records.ts` (`RELEASES`, `loreArc`, `storyUrl`);
  - `lib/lore/{arcs,view,schedule,flag}.ts`, `lore-piece.tsx` (`ArcStrip`) and `lore-index.tsx`;
  - `feed/home.ts` (`FeedView.release`) and `feed/kinds.ts` (`DEFAULT_ON_KINDS`);
  - `push/kind-gate.ts`, `push/hold.ts` and the copy files;
  - `news-section.tsx` and `store-door.tsx`.
- [✅] P8: `hold.ts` today releases held pushes at 09:00 device time. The 10 AM local slot is the notification-timing work's change, and this addendum must not touch it.

### 📝 Decision log

- [✅] Approval is recorded ("This LGTM", 2026-12-19). Q1–Q3 are answered and the answers are written into the README and on the board.
- [✅] Stand-ins are marked: week 1's title, hook and card until Colin Griffith sends the piece.
- [✅] The diff is marked a harness reference, not typechecked.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

1. **B6 keeps the shipped foot box.** With Lore off (`loreEnabled`) or no `loreArc`, the page renders today's `release-story` box at the foot, Wizards row included (`lb-base-*`). With an arc and Lore on, the new block replaces it. The README wins over the diff.
2. **B5 door href.** Use `NEWS_SETTINGS_HREF` (`#settings-notifications`), so the section washes on arrival as every other "Choose your news" link does.
3. **B5 push state.** There is a new uncached read beside `loadReleaseFriends`:
   - `push`: `lore` push on (`effectiveKinds(readPushPrefs)`) AND the reader has any `push_subscriptions` row;
   - `false` otherwise, and `false` if the read fails (reported via `captureServerError`).

   When `pushAvailable(env)` is false, the line is the push-off lead without the *Get it as a push* door. The admin preview reads the admin's own state.
4. **B3 lead read.** Add an arc-scoped newest-out read in `src/lib/public/lore.ts` (`loreOutWhere` + arc id, newest `publishAt`, `finish`). Map it to kicker, title, hook and byline (*By {writer} · Art by {artist} · {date} · n min read*, from `readMinutes` and `readLoreCard`). Use `isThisWeek` for *This week*/*Latest*, as `/lore` does.
5. **Story art (Q3).** Add `storyArt: ReleasePrinting` to `ReleaseRecord` (Nauctis `nau` 260). Read its art crop on the release page and in Home's release lookup. When the printing is missing, the lead and the teaser draw without art, as the diff does.
6. **"Lore on" (B6, H6)** means the `LORE_ENABLED` flag for the reader (`requestFlags`), the same gate the shipped story box uses. It does not mean the reader's own `lore` feed choice: S1 keeps the pages reachable with the kind off.
7. **H6 cut-over instant.** The teaser shows while `now < publishAt(arc, 1)` (Mon Feb 15, 08:00 Central). The B2 "soon" lead switches to B3 at the same instant, which `storyPieces` already uses. The release page's 10-minute cache ceiling is the shipped tolerance.
8. **After the arc ends**, or no next Monday in it: the B5 line drops the date (the diff's fallbacks). The lead stays the arc's newest piece as *Latest*, following the shipped `next: null` pattern.
9. **Types live in lib.** `ReleaseStoryView`/`ReleaseStoryLead` move to `src/lib/releases/` (or `page.ts`). The component imports them from there, not the other way round.
10. **Teaser focus ring.** Add the `:focus-visible` 2px `--accent` ring on the teaser tile, per `focus-rule.md`. No new analytics events.

## Decisions inherited

- Hugh approved the addendum on 2026-12-19 ("This LGTM").
- **Q1.** Colin Griffith names each upcoming week with a theme (never its card) before launch. Until he does, `LORE_ARCS` labels stay *Week n* (week 1 is *The plane*).
- **Q2.** The overnight hold stays, with no 8 AM Central push. The push is delivered at **10 AM device-local**, built by the notification-timing work in `hold.ts`/`plan.ts`. This addendum must not touch slot logic.
- **Q3.** Each release record gets one story art printing, never the headliner. For Nauctis it is Shimmering Citadel, `nau` 260.
- **P7.** Push is already default-on through `DEFAULT_ON_KINDS` (#3947), so there is no new default to build. Only the Settings line changes, and its wording goes to `copy-review`.
- **P9.** The push message is the shipped one.
- **B1.** The story block sits second on the release page, full width. *Your set* and *Friends* stay as the pair at the foot.
- **H4/H5.** The teaser goes to `/release/{code}#release-story`. The filled press stays *See the release*, and the card's line drops "and the story" while the teaser shows.
- All new copy is draft. It goes to `/copy-review`, not to Design.

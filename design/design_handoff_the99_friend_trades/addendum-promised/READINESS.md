# READINESS: a promised card in the trade picker (addendum)

**Verdict: Yellow.** Approved 2026-11-28 (R2, Q1–Q3 as recommended). The UI reuses shipped parts (the picker tile and press heights,
the Offered chip's tone and popover box, `offeredCount`, `friendPage.spares.chipYours`); it is Yellow only because the picker's reads
don't yet carry promises.

For the plan:
- Data (Q3): your own spares read gains, per card, the copies promised and to whom (friend, request id, day of the yes); a friend's
  spares read gains a promised **count only**, never a recipient, plus whether the yes was to the reader (for ✓ Agreed). Cross-user
  reads stay in `src/lib/social/` (`check:social-reads`); names only through `PersonName`/`PersonText`.
- `trade-sheet.tsx` Picker: free = spare − promised; free 0 → the Promised (or Agreed) label in the press's place, art at 50%, `toggle`
  refuses it; part promised → `+ Add · N free`; your side's promise chip + sectioned popover (C2, C4); key line "promised".
- Out of scope, flagged: a card already in a draft or open offer that you then promise is the trade box's concern.

New strings, for copy review: listed in README § Copy.

---

## Engineering audit (appended)

### Readiness Review: friend trades, addendum-promised (PR #3478, f1eda7ce9)

**Verdict: Yellow.** (Audited 2026-11-28 against origin/main and `git diff origin/main...origin/trade-accepted-ask`; the two-dot diff also shows the main-only tuning-intro work, ignore it.)
No gap needs Design or Hugh. Five eng-resolvable clarifications go in the plan as decisions. Everything drawn is reachable from real data once the UI half adds three read fields the branch lacks.

#### What the branch already covers (12 files, +168/-36, one commit, unmerged)
- `FriendSpareLine.committed` via `committedQuery(viewer, holder, exemptRequestId)`: the holder's uncleared Yes copies (status yes, `asker_cleared_at is null`), any friend, counts only, joined on both friend links in one statement (social-read rule holds). Returned by `loadFriendSpareList`, so it feeds BOTH picker sides (`theirSpares` and `yourSpares`, since `loadOwnSparesFor` calls the same list with roles swapped).
- `addableCopies = spare - committed` (`spare-rules.ts`). Wanted call-out and press Wants line count only addable copies. The switch's All count stays every spare.
- Server guard: `goneCards`/`anyGone` take `fromRequestId`; propose, counter, revise and answer refuse a card whose every spare is committed. The trade's own `from_request_id` Yes is exempt.

#### What the addendum adds (UI half, nothing of it is in the branch)
1. The tile in `trade-sheet.tsx` Picker: fully promised swaps the Add press for a flat "Promised" `<p>` (32px phone, 28px desktop), art at 50%, price tag stays; `toggle` must refuse it. This answers "can a promised copy be picked at all": no, not from the picker, and not from a stale client either (the guard).
2. Partly promised: live Add reads `+ Add · N free` (N = `addableCopies`), no chip; picked reads "In the trade".
3. Your side only: a promise chip (left half of the chips row, lock + name or "N friends") and a sectioned popover (PROMISED TO with "Your yes · Nov 26" + Open ›, then ALSO IN YOUR OFFERS TO). Never shares a chip with Offered.
4. Their side: label only, never a name; a Yes given to the reader reads "Agreed" (flat, success tone).
5. Key line gains "promised" (lock). Order and counts unchanged.
6. 14 new strings (README § Copy), 6 of them aria strings.

#### Per-dimension findings
### Scope clarity
- Green. Calls C1 to C6, Q1 to Q3, non-goals stated ("nothing locked is reopened"; a promise made after the card is already in a draft or open offer is the trade box's concern).
### State coverage
- Green. S1 draws the press slot's four states and one promise as you, Colin and Ash each see it; Y1 desktop and phone; Y2 popover; T1 their side. Picker loading, empty, search and show-more are inherited unchanged from the picker-search addendum.
- Yellow: the picked-and-promised card is not drawn (see clarification 1).
### Data contract
- Yellow. Branch gives the count. Missing for the UI:
  - `committedToReader` (or a count split) on a friend's line, for "Agreed". Branch counts the reader's own Yes inside `committed` with no way to tell it apart; with fully-promised-to-reader the tile would read "Promised" instead of "Agreed".
  - Your-side promise detail (friend `OtherSide`, request id, day of the Yes, per card), for the chip and popover. New read in `src/lib/social/` beside `loadOfferedTo`, returning `OtherSide` so names go through `PersonName`; it must join the friendship in the same statement and only for the viewer as holder. Added to `TradeSheetData` next to `offered`.
  - `exemptRequestId` exists in `committedQuery` but `loadTradeSheet`/`loadOwnSparesFor` do not pass one.
### Codebase fit
- Green with notes. Reuses the Offered chip tone/box (`OfferedChip`), `offeredCount`, `offeredPop`, `friendPage.spares.chipYours`, tokens (`--fg-muted`, `--surface-inset`, `--success`, `--border`). No new token. Lock glyph: no lock glyph exists in `src/components/social` (grep); a small inline SVG like `OfferedGlyph` is needed, same file.
- Third-party names: the chip, popover rows, `promisedTo`, `promisedAria.yours` and `agreedAria` all carry a friend's name. They must be `personText` templates over `ThirdPartyName` (as `tradeCopy` line 236 does) and drawn by `PersonName`/`PersonText`; `check:third-party-names` enforces it. The other-friend view and Q2 (partly promised names nobody) are consistent with the social rule: the cross-user read returns counts only, names only on the holder's own side.
- Copy goes through copy-review (README says so); no em dashes seen in the strings; one string, `free(n)` as "· 2 free", leads with a middle dot, fine.
- No new feature switch: rides the existing trades line. Do not add one.
### Cross-cutting
- Yellow (a11y). Label is a `<p>`, not a disabled button, with spoken text (good). Chip is a press with `promisedChipAria`. Popover must follow the OfferedChip's Escape/outside-click/focus-return. Phone "2 friends" drops the lock (R11 rule) so the lock must not be the only carrier: the aria string carries it.
- Perf: one extra read (your promised detail), batched per sheet open, no per-tile query. The Q9 `MAX_SPARES_BATCH` cap applies.
- Analytics: none specified, none needed.
### Drift from reality
- Green. `trade-sheet.tsx` (527 lines), `OfferedChip`, `offeredPop`, `chipYours`, `/friends/requests` all exist as named. Branch is behind main on unrelated tuning-intro files; rebase before PR. READINESS from Design says "your own spares read gains ... never a recipient" for the friend side; the branch matches.
### Decision log
- Green. Q1 to Q3 recorded as approved 2026-11-28; Hugh's ruling is in the README problem statement.

#### Gaps requiring Design or Hugh
None.

#### Eng-side clarifications (each resolvable, to be recorded as plan decisions)
1. **A promised card that is already picked, or is the askBack card.** The drawn label has no press, so a picked card could not be removed. Resolution: picked wins over promised (C3 already says picked reads "In the trade"); the Promised label draws only when not picked. The askBack card is `compose.agreed`, which `toggle` already refuses and which is the trade's own `from_request_id` Yes: it draws its existing agreed state, not Promised, mirroring the server exemption.
2. **"Agreed" needs reader-awareness** (see data contract). Resolution: add `committedToReader: number` (copies of the Yes to this reader) to the line; label is Agreed when `committed === committedToReader`, else Promised (a partly-to-reader mix names nobody, reads `· N free`).
3. **C6 "the wishlist line still counts it" vs the branch.** The picker's own Wants chip and key count (`lines.filter(onWishlist)`) keep a promised card, as drawn; the Wanted call-out and the press Wants line (branch, per Hugh 11-28) leave it out. Both stand; the plan states which surface is which so review does not flag the difference as a defect. The call-out count can be lower than the picker's Wants-first block by design.
4. **Popover "Open ›" target.** `/friends/requests` has no tab or row param (page loads both lists, default tab). Resolution: link to `/friends/requests` and open the "To you" tab; a `?tab=ofYou` param is the only addition if the tab is not already URL-addressable. No row scroll.
5. **Day of the Yes** ("Nov 26") uses the reader's zone via the existing `tradeDay`/ZoneProvider, as other trade rows do; the read returns a timestamp, not a formatted day.

#### Routes x viewports
Surface: the trade sheet's Picker, opened from several routes through `TradeSheetHost`.
- `/friends/[id]/spares` (Spares tab, sheet via press, `?trade=`) at 390 phone and 1280 desktop. Primary.
- `/friends/requests` (Request history; sheet host present) phone + desktop: sheet reachable, Picker identical.
- Friend page header/Home press paths that call `useOpenTrade` (FromDeck, from-list, askBack from a Yes): same Picker component; confirm by import equality plus one marker check.
- Both sides (Them / You) x states: free, partly promised, fully promised (you), fully promised (them), Agreed, picked-and-promised, chip + popover open (desktop and phone, popover at the sheet's edge), search active, Wanted-first order. Contact sheet per `feature-acceptance`; design-review before `gh pr create`.

#### Migration
None. No schema change; `spare_requests` already holds status, copies, `asker_cleared_at`, `holder_user_id`, `asker_user_id`. Check for an index on `(holder_user_id, status)` is the branch's concern (already the same query); the new read adds nothing heavier.

#### PR shape
Branch (12 files, 168 lines) plus UI half: `trade-sheet.tsx`, `trade-reads.ts` (new promised read, `TradeSheetData`), `spares.ts` (`committedToReader`), `trade-sheet-host.tsx` if it threads data, `lib/copy/trades.ts`, a lock glyph (in `trade-sheet.tsx`), tests (trade-sheet, trade-reads, copy), a probe for press, popover and refusal. Roughly 8 to 10 files, 450 to 650 lines.
- Together with the branch: about 20 to 22 files, ~650 to 800 lines: at the ceiling, and the branch is unmerged, so a second PR on top of it would be a stacked PR (banned).
- Recommended: merge the branch as the data-half PR first (its own review and green CI; it is guard code, so risk-checklist and /code-review medium apply), then open the UI PR on main. Alternative: squash both into one PR only if the UI half stays under ~600 lines.
- UI PR needs: design-review, feature-acceptance (route x viewport sheet), copy-review of the 14 strings, a `.toSQL()`-style test pinning the qualified subquery form for any new correlated read.

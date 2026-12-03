# Readiness Review — One game-start experience (4.6)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-03 (cold audit, lane 9b, rebased on origin/main)
**Related ticket(s):** 4.6 (handoff PR #3609)
**Plan PR target:** TBD

## Summary

Buildable on this codebase, but not as a client-side change. The drawn screens (Who's playing with the pod row, the
Game to log card in Option C with its collapse, the result's Start a new game) are comprehensive, and the pod row, the
row meta and the collapse are eng-side work over shipped components. The behaviour the handoff relies on is not there:
a tracker game with no friend has no server record, so Game to log cannot list it; Start a new game discards the
game; and "ended" is defined by the table, not the game. Each of those needs an engineering plan and a migration, and
one needs a product ruling that is already made (guest names stay on the device). Nothing here is a Design gap.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] Six decisions, the card and collapse rulings, and what is unchanged (the ✕ hide, Friends › Pods › Rule 0) are stated.
- [🟡] Four PRs, no stacking, in this order. PR 3 opens only after PR 1 merges, since it reads what PR 1 writes.
  1. Server games: a result for every tracker game (about 10 files, risky: DB and a migration).
  2. Start a new game keeps the game (about 6 files).
  3. Game to log card, Option C, rows and collapse (about 8 files).
  4. Pod chips on Who's playing (about 10 files).

### 🎭 State coverage

- [✅] Drawn: Who's playing with and without a pod picked, Start a new game's empty sheet and toast, one game, five games
  with "Show 1 more", logged one of five, collapsed and expanded, the card under Tonight's table, all six themes.
- [🟡] Not drawn, resolved from the shipped patterns at plan time: a pod chip whose table is `occupied` and a pod load
  that fails (the `SetupSheet` alert pattern, `src/components/rule-zero/setup-sheet.tsx`); a pod larger than the seats
  the sheet takes; a seat with no deck (see Data contract 5).

### 🔌 Data contract

1. **A tableless game has no server record.** `seatTable` returns `{ kind: "done", table: null }` when no friend is picked
   (`src/components/tracker/quick-play.tsx`, around `seatTable`), and `saveTableResult` needs a table. Decision 3
   (a guest-only game is listed) therefore needs either a nullable `table_id` on a stored game or a new game row with
   its own key. Today's hide key is `tableId:gameMs`; a tableless game has no table id, so the hide key needs a new shape.
   `deck_games.rule_zero_table_id` is the only table link a logged game carries (nullable, `on delete set null`).
   Needs a migration, so PR 1 is a risky PR (`/code-review medium` plus the checklist).
2. **Guest names stay on the device.** Hugh's ruling: the server record holds seat numbers and decks, never a guest's name.
   Rows read a guest's name from the device's saved game; a row for a game started on another device shows "Guest".
3. **"Ended game" has no server definition.** Today it is `tableEnded` (the table is closed or past 6 am,
   `src/lib/social/rule-zero-open.ts`), read by `loadLogGames(viewerId, ended)` in `rule-zero-log-home.ts`. Decision 3
   wants it as soon as a result is saved, so "ended" becomes "a result was saved", and the 7-day keep (`tableKept`)
   needs an anchor for a game with no table: the result's saved time.
4. **Pod chips need the pod members, not the friends list.** The sheet's data is `friendsSetup`; the pod row needs
   `podSetupMembers` (`rule-zero.ts`) per pod, then the picks seat them. `SEATS_MAX` is 8 (`setTable` takes 2 to 8) while
   the drawn sheet caps at 6, so a pod of 7 or 8 needs a rule (seat the first 6, or the chip is disabled with a reason).
   `occupied` and `failed` follow the `seatTable` outcomes already used by Done.
5. **Start a new game must save, not discard.** `QuickPlay.startOver` calls `discardGame` (`quick-play.tsx`), and the
   mount effect does the same for a done game. The new rule: an unlogged ended game is saved (PR 1's write) before the
   sheet opens empty, and a seat with no deck cannot be saved as a game for a deck, so it needs a rule (it is listed
   without a deck line, or the deck is required before Start).
6. **Collapse state is per device,** in guarded browser storage (it may be absent), as the handoff says. No server field.

### 🧱 Codebase fit

- [✅] The Who's playing sheet, the Home log card and `loadLogGames` are the shipped homes for each change.
- [✅] Copy owed to copy review is listed in the handoff ("Play as a pod", "Next: the table", the toast, "Newest:", the row lines).
- [🟡] Every Home change touches the list cache and its stamp triggers (`docs/agents/list-cache.md`); PR 1 and 3 check it.

### 🛠️ Design-asset readiness

- [✅] Boards and art are in the handoff folder; nothing is imported from it.

## Flags

None go back to Design. The migration and the ended-game definition are engineering calls the plan makes under the
ruling above.

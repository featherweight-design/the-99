# The 99 · Rule 0 from Home game start (D10, addendum to 4.6, 2026-12-05)

Canvas: https://claude.ai/artifact/8yzveg2pvGZNtoR3FKyuqd (boards Main, Phone, Desktop, Steady)
Status: **APPROVED by Hugh 2026-12-05** ("This LGTM, please open a PR.").

Starting a game from Home with friends now runs the same Rule 0 check as Friends › Pods › Rule 0. Every frame is the
app's own components from main b847755 with `scratch-gen/proposal.diff` patched in, Low Sun theme, fixtures from
`src/lib/social/rule-zero-fixtures.ts` (T2, T10) with art from `design/*/art`. To view a board, open any `*.dc.html`
with `support.js` and `art/` beside it.

## The brief (Hugh, 2026-12-05)

Rule 0 runs only on the Friends table page. Starting from Home (Who's playing, then Tonight's decks, then "Next: the
table") goes straight to the life tracker, so no deck comparison happens. Decide whether Home start offers Rule 0, where
it sits, what Back does, how guests and missing decks read, and whether Start hands back to the tracker with the same
seats and decks. Added in review: the deck picker sheet changes size with the length of a deck list; give it one size.

## Today, from the code (main b847755)

- Who's playing (`src/components/tracker/who-sheet.tsx`) already sets a pod-less friends table when a friend is picked
  (life tracker entry B2, `QuickPlay` `seat()`), then opens the tracker's setup on `/play`, skipping the table page.
- The table page (`/friends/table/[id]`, `TableBody`) already draws a pod-less table ("Set by you · N seated").
- The setter's Seats on a pod-less table does nothing useful: `tableSetup` returns null for `pod_id` null, so the
  button only refreshes (build gap).
- `SocialModal` sizes to its content: a deck list of 1 is a short sheet, a list of 17 grows to 90dvh.

## Decisions

| # | Decision |
|---|---|
| G1 | **When it runs.** A friend seated on Who's playing (from Home, or deck details' Track a game) means a Rule 0 check, every time. You alone, or you plus guests: quick play as shipped (no other deck is on The 99). The pod chip is unchanged. Revises game start Decisions row 1: Rule 0 is still not a question; it follows who is seated. |
| G2 | **Where.** The shipped table page, reached by the decks step's **Next: the table** (shipped label). Nothing is added to the sheet. The move replaces `/play` in history. |
| G3 | **Back.** A table set from Home draws its back row as **‹ Home** (DRAFT) and goes to Home; browser Back lands there too. The table stays open until its 6 am. Before a game has started, it reopens only from the table's own page, Seats, or Start again; Home's Tonight's table card does not reopen it (Hugh's ruling, 2026-12-05; **superseded 2026-12-31** by `../addendum-home-friends-table/`: the card now lists it). The setter's **Seats** on a friends table reopens Who's playing with picks and guests kept, and reseats through the same Done. |
| G4 | **Guests.** Never block the check, never in the read. Drawn after the table's seats, on the setter's device only (names never leave it): initials tile, shipped **guest** tag and **No deck**, DRAFT sub **not on The 99, so not in the read**. The head's N seated counts them on that device; friends' phones show the table's seats alone. A guest never counts toward "N seats aren't in the read yet". |
| G5 | **Missing decks.** Shipped seat states only: Picking their deck, short / over-100 / unread deck boxes, Nothing to compare yet. A missing deck never stops Start the game (its shipped waiting line). Your own seat still needs a deck before Next when a friend is seated (shipped ruling B). |
| G6 | **Start.** Shipped Start the game opens `/friends/table/[id]/play`: the table's seats and decks (a swap made on the table counts), then guests in seating order. Result saves to the table, friends get Game to log. Over six with guests: Start unavailable with its shipped reason. |
| G7 | **Resume.** A game from such a table lives under the table, so Home's live card Resume opens the table's play. `tracker_start{from:"home"}` keeps its source. |
| S1 | **Deck picker, one steady size.** Every screen of Who's playing (players, Tonight's decks, each deck list) and of Rule 0's SetupSheet keeps one height: desktop `min(640px, 80dvh)` (the revert dialog's pattern), phone the shipped `tall` height (86% of the visual viewport). Short lists leave room; long lists scroll inside with head and footer fixed. |

## Boards

| Board | What |
|---|---|
| Main | The answer, G1 to G7, the phone flow (decks step, table, setup), engineering notes, copy |
| Phone | Table with a guest (T2), decks missing (T10), the decks step before, the tracker setup after |
| Desktop | The same at 1300 |
| Steady | S1: desktop before and after (4 screens), phone after |

## Engineering notes

- E1 `QuickPlay.onDone`: when `seat()` returns a friends table, store the guests for that table id on the device and
  `router.replace(`/friends/table/${id}?from=home`)` instead of opening setup.
- E2 `TableBody` takes `guests` (read after mount) and `fromHome`; `GuestSeat` beside `TableSeat`; `BackLink` gains the
  Home target; StartGame's seat count adds the guests.
- E3 The table's play page appends the stored guests after the table's seats, with the numbering rule `seatsFrom` uses.
- E4 Seats on a pod-less table: `loadTableSetupAction` answers the friends setup and SeatsButton opens `WhoSheet` with
  `initial` picks; Done reseats via `setFriendsTableAction`; dropping every friend closes the table (shipped rule).
- E5 `SocialModal` gains `steady`; every `SocialModal` in `WhoSheet` and `SetupSheet` passes it.
- `scratch-gen/proposal.diff` is the render patch (it also carries two scratch-only exports, `HelpContext` and
  `CardSearchContext`, and a `__BASE` switch for the before frames: not for shipping).

## DRAFT copy (owed to copy review)

| String | Key | |
|---|---|---|
| ‹ Home | `ruleZeroCopy.page.backHome` | DRAFT |
| not on The 99, so not in the read | `ruleZeroCopy.seat.guestSub` | DRAFT |

Everything else on the boards is shipped copy (Next: the table, guest, No deck, Start the game and its waiting line,
Picking their deck, Nothing to compare yet.).

# Addendum: confirm a trade into your collection (approved R1, 2026-12-04)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401). **Nothing else locked is
reopened** except the copy marked CHANGED below. It covers what happens to each player's collection once a trade is Traded, the
Traded rows on the Friends pages, and the Trades tab of Request history.

Canvas: https://claude.ai/artifact/GK5dQYU4VKsUDE1tDjhCBj (Main, S1, S2, T1, T2, R1, R2, F1, H1). Previews: `previews/*.webp`.
The boards are hand-drawn on the default theme's tokens (`scratch-gen/gen.py` on the approved picker-search generator `head.py`),
with geometry read from `trade-rows.tsx`, `trade-sheet.tsx`, `edit-toast-frame.tsx` (`ToastFrame`, center) and `sheet-grabber.tsx`.

## The ask

Today, after both players mark a trade Traded, nothing changes in either collection (`tradeCopy.tradedFoot`: "Your collection stays
as it is until you change it"). Hugh's rulings: each player gets their own confirm sheet, pre-filled from the trade; Add lists the
cards you received with the printing and finish from the giver's spare row; Remove lists the cards you gave; one Confirm per side
writes only your collection, at once, never waiting on the other player; a given card you no longer own is skipped and the receipt
says so in one line (an edge case, no up-front row state); a toast Undo reverses the whole confirm, and after the toast scan or
manual add is the correction; Traded rows collapse after a few days.

## Calls

| # | Call |
|---|---|
| C1 | **When it opens.** A trade reaches Traded at the second mark. For that player, Mark traded writes the mark and opens the confirm at once. The first player meets it as their row's Update collection and the Traded trade sheet's foot. Each side has its own sheet. |
| C2 | **The sheet.** Phone bottom sheet with the shared `SheetGrabber`; desktop the app's 520px dialog. Head: eyebrow `Trade with Colin · Nov 27`, title `Update your collection`, ✕. Two lists, Add to your collection and Remove from your collection, each with its count. Rows read only: art (30px), name, then `set · #number · finish` in mono, and `+1` (success) or `−1` (muted). |
| C3 | **Printing and finish.** Added cards take the giver's spare row's printing and finish. Removed cards are your own spare copy (the one that made it a spare), so a deck's copy is never touched. |
| C4 | **One Confirm, your side only.** `Not now` and `Confirm` (`PRIMARY`). One line under the lists: `Only your collection changes.` Busy: `Updating…`, both presses locked. Failure: a danger alert in the sheet, nothing written, Confirm reads `Try again`. Escape, ✕, Not now and a press outside write nothing. |
| C5 | **Skipped card.** A given card you no longer own is skipped. The sheet looks the same; the receipt's detail line names it. |
| C6 | **Receipt.** The shared center toast (`TOAST_MS`, held on hover and focus, ✕ and swipe end it): `Saved. 2 added, 1 removed.`, detail `Trade with Colin`, Undo. Undo reverses the whole confirm in place (`Undoing…`, then `Undone. Your collection is as it was.` with no action), and the row goes back to Update collection. A failed undo is an alert toast (stays until closed) with History in place of Undo, as I got it's failed undo. |
| C7 | **Traded row before you confirm:** kicker TRADED (success), `You and Colin traded`, line `Update your collection to match.`, filled `Update collection` where Mark traded sits. It waits on you (sorts with the waiting rows, counts in Waiting on you, Q3) and has no ✕. |
| C8 | **After you confirm:** line `Ghalta and Sai for Lathliss · Nov 27. Your collection is updated.`, ✕ clears it. A row never says whether the friend has confirmed. |
| C9 | **Collapse (Friends pages only, Q4).** Three days after the trade reached Traded (Q1), the row folds to one 44px line: ✓, `Traded with Colin`, the cards (desktop only), the day, ✕. Not confirmed yet, it still folds but keeps `Update collection ›` in place of ✕. Order in the list is unchanged; a folded row stops counting in Waiting on you. Applies to Friends › Trades and the friend page's Trades with Colin. |
| C10 | **The Traded trade sheet's foot (T9):** `Traded Nov 27. Your collection hasn't changed yet.` with Update collection (closes the trade sheet, opens the confirm in its place) and Propose a new trade; after, `Traded Nov 27. Your collection is updated.` |
| C11 | **Request history is the record** (Hugh's R1 note). Its Trades tab lists every trade the reader was part of, for all time, cleared or folded on Friends or not. No ✕ there and no folding: rows stay full and open their trade sheet; a Traded row not yet confirmed keeps Update collection. ✕ dismisses from the Friends pages only. (Asks and offers already persist after ✕.) |

## Questions (all answered 2026-12-04)

- Q1 Fold 3 days after the trade reached Traded, the same for both players. **Yes.**
- Q2 History (collection) lists the confirm as one entry, `Trade with Colin`, with no revert past the toast. **Yes.**
- Q3 An unconfirmed Traded row counts in Waiting on you until it folds. **Yes.**
- Q4 Fold in Request history too? **No: Friends pages only.**

## Copy (`src/lib/copy/trades.ts`, for /copy-review)

| Key | Text | Where |
|---|---|---|
| `confirm.eyebrow` (new) | Trade with Colin · Nov 27 | sheet eyebrow, uppercase by CSS |
| `confirm.title` (new) | Update your collection | sheet title |
| `confirm.addHead` (new) | Add to your collection | list label |
| `confirm.removeHead` (new) | Remove from your collection | list label |
| `confirm.count(n)` (new) | 1 card / 2 cards | beside each label |
| `confirm.printing` (new) | Rivals of Ixalan · #130 · Nonfoil | row sub line |
| `confirm.only` (new) | Only your collection changes. | under the lists |
| `confirm.confirm` / `busy` / `notNow` (new) | Confirm / Updating… / Not now | foot presses |
| `confirm.failedTitle` / `failedBody` (new) | We couldn’t update your collection. / Nothing changed. Try again. | alert; Confirm reads `Try again` |
| `confirm.saved(a, r)` (new) | Saved. 2 added, 1 removed. | toast title; a part drops at 0 |
| `confirm.which(f)` (new) | Trade with Colin | toast detail |
| `confirm.skipped(card)` (new) | Lathliss skipped: it’s not in your collection. | toast detail; 2+: `2 cards skipped: they’re not in your collection.` |
| `confirm.undo` / `undoing` (new) | Undo / Undoing… | toast action |
| `confirm.undone` (new) | Undone. Your collection is as it was. | toast, no action |
| `confirm.undoFailed` (new) | We couldn’t undo that. / Check History before you try again. | alert toast, History link |
| `row.update` (new) | Update collection | row press, sheet foot press |
| `row.updateLine` (new) | Update your collection to match. | row line before confirm |
| `row.tradedLine` (CHANGED) | Ghalta and Sai for Lathliss · Nov 27. Your collection is updated. | was “Your collection stays as it is.” |
| `row.folded(f)` (new) | Traded with Colin | folded row; then cards (desktop) and day |
| `row.updateFolded` (new) | Update collection › | folded row, not confirmed |
| `tradedFoot` (CHANGED) | Traded Nov 27. Your collection hasn’t changed yet. / Traded Nov 27. Your collection is updated. | trade sheet foot, before / after |

## Boards

Main (calls, copy, questions, engineering) · S1 phone sheet: ready, confirming, failed · S2 desktop dialog: ready, failed ·
T1/T2 receipt toast at 390 and 1300: saved, skipped, undoing, undone, undo failed · R1/R2 Traded rows at 390 and 1300: before,
after, folded, folded not confirmed · F1 the Traded trade sheet's foot · H1 Request history's Trades tab.

## How the boards were made

`scratch-gen/HOW.md`. Fixture names, printings and prices are placeholders; art is crops of the approved friend-trades renders.

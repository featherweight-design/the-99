# Addendum: one-sided trade confirm (D7, approved R1, 2026-12-04)

An addendum to `addendum-trade-confirm/` (built as drawn in #3655, #3663, #3667, #3671). **Nothing else locked is reopened**
except the rulings in the table below. It lets the first player to mark a trade update their own collection without waiting on
the other player.

Canvas: https://claude.ai/artifact/XPhvwyGN5Kk6kshvESCMJM (Main, A1, A2, B1, C1, C2, U1, F1). Previews: `previews/*.webp`.
Boards are hand-drawn on the default theme's tokens with the same shells as `addendum-trade-confirm/` (the confirm sheet, the
receipt toast, the trade rows); `scratch-gen/gen_d7.py` runs that round's `gen.py` for its helpers.

## The ask

C1 said a trade reaches Traded only at the second mark, so the first player to mark sees "Waiting on Colin" and cannot update
their collection. That contradicts the intent: each player's collection is their own fact, and the confirm already writes only
your side. A player who traded in person should be able to make their cards match now.

## Calls

| # | Call |
|---|---|
| D1 | **The first mark opens the confirm.** Mark traded writes your mark, then opens your confirm sheet at once, whether or not the other player has marked. The second mark opens it too, as shipped. Traded still means both marked. |
| D2 | **Traded by you, confirmed:** kicker TRADED BY YOU, title `You marked the trade with Colin done`, line `Your collection is updated. Waiting on Colin to mark it too.`, Open ›. Not waiting on you; no ✕ (the trade is still live). |
| D3 | **Traded by you, not confirmed** (Not now, or after Undo): same kicker and title, line `Update your collection to match.`, filled Update collection. Waits on you; no ✕. |
| D4 | **The trade sheet after your mark** (Accepted band): not confirmed, Update collection above `You marked it traded. Your collection hasn’t changed yet.`; confirmed, no press, `You marked it traded. Your collection is updated. Waiting on Colin.` Update collection opens the confirm in the trade sheet's place (as C10). |
| D5 | **Rescind leaves once either side has marked.** *(Reversed, Hugh 2026-12-04: Rescind stays until BOTH have marked.)* A mark says the cards changed hands, and a confirmed side may already have written its collection. Accepted with no marks keeps Rescind beside Mark traded; the other player's sheet after your mark shows Mark traded alone. |
| D6 | **The other player sees no change.** Their row and sheet read `Traded by Hugh` as shipped; nothing says you confirmed (C8). No notice. Their Mark traded opens their own confirm. |
| D7 | **When the second mark lands,** a side that already confirmed goes straight to C8 (Traded, updated line, ✕); a side that hasn't goes to C7 (Update collection). Never a second confirm. |
| D8 | **Undo reverses your collection only, never your mark.** Before the other mark the row returns to D3; after it, to C7. Either way the confirm can be done again. |
| D9 | **Fold and history.** The fold counts from the trade reaching Traded (the second mark), the same day for both (Q1 unchanged); an unconfirmed "Traded by you" row folds 3 days after the reader's OWN mark and stops counting in Waiting on you (ruling 2 supersedes "never folds"). Request history already lists a trade from the offer (C11), full height, in its current state; Update collection stays reachable there. |

## Rulings this changes

| Rule | Was | Now |
|---|---|---|
| C1 | A trade reaches Traded at the second mark. For that player, Mark traded opens the confirm. | Either mark opens the confirm for the player who pressed it (D1). Traded still means both marked. |
| C7 | Before you confirm (Traded): Update collection, waits on you, no ✕. | Also before Traded: the Traded by you row carries Update collection and waits on you (D3); once confirmed it reads D2. |
| C10 | Traded foot: hasn’t changed yet / is updated. | Unchanged. Adds the Accepted band's foot after your mark (D4). |
| Q1 | Fold 3 days after Traded, the same for both. | Unchanged; a row waiting on the other mark never folds (D9). |
| C11 | History lists every trade, full rows, no ✕. | Unchanged; the trade shows from the first mark in its current state (D9). |
| T8 (shipped) | Accepted after their mark: Mark traded + Rescind trade. | Mark traded alone (D5). |

## Copy (`src/lib/copy/trades.ts`, for /copy-review)

| Key | Text | Where |
|---|---|---|
| `youMarked(f)` (CHANGED) | You marked it traded. Your collection hasn’t changed yet. / You marked it traded. Your collection is updated. Waiting on Colin. | Accepted foot after your mark, not confirmed / confirmed; was “You marked it traded. Waiting on Colin.” |
| `row.youMarkedLine(f)` (CHANGED) | Your collection is updated. Waiting on Colin to mark it too. | row line, confirmed; was “Waiting on Colin to mark it too.” |
| `row.updateLine` | Update your collection to match. | row line, not confirmed (shipped key) |
| `confirm.update` | Update collection | row and foot press (shipped key) |

## Not drawn

- The other player never marks: Traded by you stays as drawn (an accepted trade never expires, as shipped) and never folds; its ✕ waits for Traded.
- Unfriending mid-trade: as shipped for accepted trades.
- The confirm failing or a skipped card on the first mark: as C4 and C5, the same sheet and toast.

## Boards

Main (calls, rulings, copy, not drawn) · A1/A2 the first mark at 390 and 1300: accepted, confirm opens, confirmed, Not now ·
B1 the trade sheet after your mark, not confirmed and confirmed · C1/C2 the other player: row, sheet without Rescind, their
confirm, your row when they mark · U1 Undo before and after the other mark · F1 the fold's clock and Request history.

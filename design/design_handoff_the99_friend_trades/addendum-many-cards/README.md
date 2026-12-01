# Addendum: many cards on one side of the trade box (approved R1, 2026-12-01)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401), after
`addendum-picker-search/` (#3460), whose B4 it replaces. **Nothing else locked is reopened**: the sheet, the picker, the box's
band, figures, store line and foot stay as drawn there.

Canvas: https://claude.ai/artifact/5DwFKHoMoQhG7dAXkPGk9V (Main, M1, M2). Previews: `previews/*.webp`.

## The problem

Colin's screenshots: with 6 and with 15 cards from Colin, the Propose a trade box squeezed the whole side into one row until the
cards were specks. Cause: a build bug. Picker search B4 kept each card at 64px (78px from md) and let the row scroll sideways, but
the built card (`trade-tab.tsx`, `Card`) is `w-[64px] min-w-0` inside a flex row with the default shrink, so the row shrinks every
card to fit instead of scrolling. Even scrolling, 13 of 15 cards sat behind a fade nobody finds on a phone, so the side gets a new
way to show many cards.

## Calls

| # | Call |
|---|---|
| C0 | **Build fix.** The box's card never shrinks (`flex-none` on `Card`'s `li`). |
| C1 | **Cards keep their size**: 64px wide below md, 78px from md, composing or reading. |
| C2 | **The row shows whole cards, then +N.** It holds what fits whole, measured (two slots in a phone half, three on desktop at the board widths). When a side has more, the last slot becomes a card-shaped tile (63:88, `--surface-sunken`, 1px `--border-strong`): the figure "+14" (sans 600, 17px / 18px md) over "more" (mono 9.5px uppercase, `--fg-faint`). No sideways scroll (replaces B4's scroller and its fades). |
| C3 | **Order: newest pick first**, so a card just added always shows (replaces B4's scroll-into-view). In a counter or Needs a look, marked cards (Added, Taken out, Your yes, No longer available) come first, so a mark is never behind +N. |
| C4 | **Show all opens a list inside the box**, under the two cells and above the store line, on a slightly sunken wash with a hairline above. Head: the side's label and "all 15" (box label style) left, `Show fewer` (accent, 13px) right. One row per card, hairline between: art 28px (26px md), name (13.5px, `--fg`, one line), type line (11px, `--fg-faint`, one line), single-copy price (mono 11px, `--fg-muted`; nothing when unpriced, as the picker tile), and while composing a × press (44px hit below md) that takes the card out. One column at both widths. It is the house disclosure (Show all N / Show fewer); the +N tile is its press too, tinted accent (border, figure, 8% wash) while open, `aria-expanded`. |
| C5 | **One list at a time.** Opening the other side's +N swaps the list. It stays open while picking (a new pick joins the top) and closes on Show fewer, the tile, Send, or closing the sheet. |
| C6 | **Steady box, as approved.** Closed, the box keeps picker-search B1's one height whatever the count, so picking never moves the picker. Opening the list is the reader's press, so it may grow the box. |
| C7 | **Every box state** (draft, ask back, counter, revise, their offer, their counter, accepted, traded, look) draws the same row and list; only composing states show ×. The Trades row picture is unchanged. |

## Copy (`lib/copy/trades.ts`)

| Key | Text | Where |
|---|---|---|
| `tradeCopy.moreTile(n)` (new) | +14 | the tile's figure |
| `tradeCopy.moreLabel` (new) | more | under the figure (aria-hidden) |
| `tradeCopy.showAll(n, side)` (new) | Show all 15 cards from Colin / … from you | the tile's spoken name (house showAll wording) |
| `tradeCopy.listHead(n)` (new) | From Colin · all 15 | the list's label |
| `tradeCopy.showFewer` (new) | Show fewer | the list's close, as `changeCommander.showFewer` |
| `tradeCopy.takeOutAria(card)` (new) | Take Sai out of the trade | the row's × |

## Boards

Main (calls, copy) · M1 phone 390: 6 and 15 from Colin, the list open while composing, Colin's 15-card offer read (no ×) ·
M2 desktop 1300: 15 and 9, then the list open.

## How the boards were made

`scratch-gen/gen.py` on top of `scratch-gen/head.py` (the picker-search shell, unchanged); see `scratch-gen/HOW.md`. Hand-drawn on
the default theme's tokens. Prices are placeholders.

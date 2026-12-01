# Addendum: trade marks in Shopping (approved R2, 2026-12-01)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401). **Nothing else locked is
reopened.** It covers the Shopping rows (a deck's Shopping and All shopping), the Shopping key and the spares sheet those rows open.

Canvas: https://claude.ai/artifact/PJRc6MCWRk56KzhHPcTWeS (Main, R1, R2, S1). Previews: `previews/*.webp`. Every frame is the
shipped page rendered from the app's components and CSS with `scratch-gen/proposal.diff` applied.

## The ask

The two-people glyph (`spare-key-item.tsx`, `MarkedSpareGlyph`, `cardMark`) shows a spare, an open ask (accent dot) and a yes
(success tick). A card in a trade shows none of it: once you offer a trade for it, or a trade for it is accepted, the row looks
untouched.

## Calls

| # | Call |
|---|---|
| C1 | **Same glyph, the marks it has.** A live trade carrying the card to the reader draws the accent dot while open (whoever proposed it) and the success tick once accepted (marked traded by either side included). No new atom. |
| C2 | **One mark per row**, across every friend and both kinds: accepted (an ask's yes or an accepted trade), then a pending trade, then an open ask, then plain. A yes anywhere wins (Q1: this flips the shipped open-first order). |
| C3 | **Key: one item per mark.** The dot's item reads `trade/request pending` (was `requested`), the tick's stays `accepted`, each only while a row draws it. Layout as shipped (keys K3): three columns on the phone, a wrapping line from md, the Shopping key above the mark key in one box. |
| C4 | **Press unchanged.** The row's press opens the shipped spares sheet. A friend whose live trade carries the card: sub line `1 spare · ● Offered` or `1 spare · ✓ Accepted`, the `N trades open` line dropped, and one thing on the right, `Open the trade ›` (FromDeck D4: their Spares tab with that trade open, back named for where you came from), in place of Trade and Ask. Other friends' rows are as shipped (Q10: your unanswered offer to a friend draws `Offer waiting`). |
| C5 | **Totals and buy tags unchanged.** An accepted trade's card keeps its buy tag and counts toward the Shopping total, as an ask's yes does (spare requests call 5); it leaves the list by I got it or a collection update. The tick stays after Traded until then (Q4). |
| C6 | **Spoken:** the row press reads `…, trade offered` or `…, accepted` (`markAria`). |
| C7 | **All shopping** draws the same marks on its Spare press and the same key; By friend's line for that friend and card swaps Ask for `Open the trade ›` (not drawn). |

## Copy (`lib/copy/social.ts`, `spareCopy.request`)

| Key | Text | Where |
|---|---|---|
| `keyRequested` (changed) | trade/request pending | the key's dot item, every surface that draws it |
| `tradeOffered` (new) | Offered | sheet friend row sub line |
| `tradeAccepted` (new) | Accepted | sheet friend row sub line |
| `markAria` (changed) | takes `offered` → `…, trade offered` | row press name |

Shipped: `tradeCopy.sheet.openTrade`.

## Boards

Main (calls, questions, engineering) · R1 a deck's Shopping at 390 and 1300, every state and the key · R2 All shopping (By card)
at 390 and 1300 · S1 the spares sheet on a pending and an accepted trade, 390 and 1300.

## How the boards were made

`scratch-gen/HOW.md`: a scratch copy of main, `proposal.diff` applied, `render.diff` (render-only seeds from `globalThis`),
`r-sm.tsx` renders the frames server-side, `shoot.cjs` screenshots them. Fixture names and prices are placeholders.

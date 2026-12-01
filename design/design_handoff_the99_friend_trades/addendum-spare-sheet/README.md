# Addendum: the spare sheet on a friend's Spares tab (approved R1, 2026-12-01)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401). **Nothing else locked is
reopened.** The sheet is the shipped spares-only modal (`SparesSheet`, title "Friends with a spare") that a tile opens on a friend's
Spares tab (`friend-spares-tab.tsx`, `AskTab` → `SparesSheetHost`).

Canvas: https://claude.ai/artifact/TCSsKd6t3gjX3JKbLbsVBU (Main, A1, A2, B1, T1). Previews: `previews/*.webp`. Every frame is the
shipped page and sheet rendered from the app's components and CSS with `scratch-gen/proposal.diff` applied.

## The ask

Hugh: "I want to see what deck this card is wanted for in this sheet. I should be able to initiate a trade with all friends who
have the card, not just the one whose spares I'm viewing."

Today: the box says "ON YOUR WISHLIST" or nothing, never which deck wants the card. The rows already list every holder, but on a
friend's tab only that friend's row has Trade (`TradePressBridge` answers for one friend); the deck page and All shopping give every
friend's row Trade through `TradeFromList`.

## Calls

| # | Call |
|---|---|
| C1 | **Deck line.** Under the card row, inside the card's box (the stand-ins sheet's job-line slot): the tile's dashed deck dot (7px, 1px dashed `--fg-muted`) and `For Thopter Works`, mono 10.5px / 1.5, `--fg-muted`. Several decks use the house list (`cardList`): `For A and B`, past two `For A, B and 2 more`. It wraps, never truncates. |
| C2 | **Kicker unchanged.** `ON YOUR WISHLIST` when it is, none otherwise. A card no deck needs draws no deck line (B1 S5). |
| C3 | **Friend Spares tab only.** The deck page's sheet already says `replacing, in {deck}`; All shopping and the cart are unchanged. |
| C4 | **Trade on every friend's row.** Each friend's row draws what the deck page's does: Trade beside Ask, or `Offer waiting` while the reader's offer to them is unanswered (Q10), with the "Wants your…" / "N trades open" line. Read per friend as the deck page reads it (`tradePressesAction`, batched). |
| C5 | **Another friend's Trade opens their trade in place.** The spares sheet closes; the shipped trade sheet opens with that friend and the card on their side; `← Friends' spares` reopens the spares sheet (FromDeck D2). After sending, Open the trade goes to that friend's Spares tab. |
| C6 | **The page's friend is unchanged:** their Trade opens the tab's own trade sheet, as shipped. |
| C7 | **Pod members who aren't friends keep Ask only** (addendum-agreed C8: trades are between friends). |

## Copy (`lib/copy/social.ts`)

| Key | Text | Where |
|---|---|---|
| `spareCopy.forDecks(decks)` (new) | For Thopter Works / For A and B / For A, B and 2 more | the box's deck line |

Every other string is shipped (`tradeCopy.sheet.press`, `capShort`, `wantsShort`, `openCount`, `sheet.back`).

## Boards

Main (calls, engineering notes) · A1 phone 390: today, one deck, wishlist + deck, two decks · A2 desktop 1300: today and proposed ·
B1 the deck line from one deck to four, and none · T1 Trade on Max's row opens the trade with Max, phone and desktop.

## How the boards were made

`scratch-gen/HOW.md`: a scratch copy of main, `proposal.diff` applied, `render.diff` (render-only: the providers seed their state
from `globalThis`), `r-ss.tsx` renders the frames server-side, `shoot.cjs` screenshots them. Fixture names and prices are placeholders.

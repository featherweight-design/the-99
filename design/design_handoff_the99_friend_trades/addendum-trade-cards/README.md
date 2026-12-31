# Addendum: larger trade cards, both sides, and which printing (approved R2, 2026-12-30)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`), its `addendum-many-cards`,
`addendum-trade-confirm` and `addendum-confirm-previews`. **Nothing else locked is reopened.**

Canvas: https://claude.ai/artifact/1HyEidhRmuWjeyacCd9Ybw. Frames: `art/`. Every frame is the shipped trade sheet rendered from
the app's own components and CSS with `scratch-gen/proposal.diff` applied. Which printings a player owns is fixture data.

## The ask

Hugh: "Can we make the card tiles larger? They're hard to scan quickly, especially when pulling from my collection that is
organized by color and CMC. There's no hover preview on Desktop (we may need to scan for gaps in implementation here...). I can view
the list of the trades Colin is giving me, but not what I'm giving him, which feels like a gap."

On R1: "Make the "From X" heading more prominent, they're easy to miss. A tabbed view might honestly be a better approach. Yes, let's
fix everything you listed. Let's walk through the points you have about picking a printing with trades. This is important as we're
updating collections once the trade is complete." On R2: "Once all of these updates are done, this LGTM. Please proceed."

## Calls (all locked)

| # | Call |
|---|---|
| T1 | **A trade being read draws one side at a time, whole,** under two tabs, `From {friend}` and `From you`, each with its count and total. Three cards across on a phone, four from md. There is no `+N` tile. The buttons stay pinned. |
| T2 | **Order.** White, blue, black, red, green, multicolor, colorless, lands; by mana value, then name. A card with a mark (added, removed, gone) still leads. |
| T3 | **The tab it opens on.** `From {friend}` while the offer is open; `From you` once it is accepted, since that is the side the reader has to pull. |
| T4 | **Composing keeps the small row.** Its `Show all` list has the same two tabs. |
| T5 | **Hover preview everywhere it was missing**: the eight gaps below. |
| P1 | **Choose a printing when adding the card, only if its owner has more than one printing or finish.** The choice starts on a copy no deck uses. With one printing, the card is added at the press as today. |
| P2 | **Whoever builds the offer picks, for both sides.** |
| P3 | **The trade shows the chosen printing**: its art, set and number, foil, and its own price. |
| P4 | **A chosen printing that is gone before the answer needs a look.** It is never swapped for another. If its owner has another to spare, the line says Counter to choose one, and Counter opens the choices. If not, the line says Counter without it. |
| P5 | **`Update your collection` lets each player change a printing before Confirm**, for their own collection only: any printing for a card coming in, one they own for a card going out. The choices open only on a press. This covers trades already accepted. |
| P6 | **Privacy.** A friend's card never names a deck, and never lists a copy as kept back. The reader's own copy names its deck. |
| P7 | **The gone line is in the warning color** with the warning mark, on both variants. |

### The hover gaps (T5)

The trade sheet and its picker; a commander page's strategies; the swaps on Upgrade this precon; a deck's Import rows; `In this deck` on
a token's details; `How it plays` on a guided result; the cards on `Update your collection`; the small pictures on trade and request
rows in Friends. `hover-art.test.ts` learns to check that a provider is mounted, which is how most of these went unseen.

## Copy

| Key | Text |
|---|---|
| `tradeCopy.printing.title` | Which printing? |
| `tradeCopy.printing.add` / `use` / `cancel` | Add to the trade / Use this one / Cancel |
| `tradeCopy.printing.printings` | {n} printings |
| `tradeCopy.printing.inDeck` | In {deck} |
| `tradeCopy.printing.lookLine` | {friend} no longer has this printing of {card}. Counter to choose another printing. |
| `tradeCopy.printing.lookLineYours` | You no longer have this printing of {card}. Counter to choose another printing, or withdraw. |
| `tradeCopy.lookLine` (changed) | {friend} no longer has a spare {card}. Counter without it, or answer No. |
| `tradeCopy.lookLineYours` (changed) | You no longer have a spare {card}. Counter without it, or withdraw. |

The title leaves the card's name out because a long one would not fit. The word is "printing" everywhere, never "version".

## Frames

At 390 and 1300 unless noted: `offer`, `tab`, `accept` (reading a trade); `pick`, `picked` (choosing while building); `look`, `looka`,
`lookac`, `lookmine` (a printing gone); `pre`, `confs`, `confa`, `confr`, `conf` (Update your collection); `draftlist`, `draftend`
(building); `hover`, `rows`, `small` (previews, 1300); `load` (loading).

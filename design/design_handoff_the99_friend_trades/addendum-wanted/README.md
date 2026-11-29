# Addendum: wanted cards marked in the trade picker (approved R1, 2026-11-29)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401), after
`addendum-picker-search/` (#3460) and `addendum-promised/` (#3478). **Nothing locked is reopened**: the sheet, the box, the switch and
search, Add, your side's Wants, Offered and promise chips, the Promised and Agreed labels, and the Spares tab stay as drawn there.

Canvas: https://claude.ai/artifact/JBedN18pSgAqDm34o1aete (Main, W1, W2). Previews: `previews/*.webp`.

## The problem

The friend's Spares tab marks each spare that's on the reader's wishlist or that one of their decks needs. The trade picker sorts the
friend's spares that way but draws no mark, so a reader who doesn't know the order can't tell which of the friend's cards they want.

What "Wants" means today: the Wants chip (`--fact` blue, two-people glyph + the friend's name) is drawn on **your** side only and means
the friend wants your card. The friend's side had no mark. This addendum marks the friend's side, the other direction, so it does not
reuse Wants.

## Calls

| # | Call |
|---|---|
| C1 | **The Spares tab's chip, as is.** On the friend's side, a card you want carries the Spares tab tile's wanted chip (`TileChip` in `friend-spares-tab.tsx`): **Wishlist** in the accent tone (`--accent-text` on `color-mix(--accent 14%)`, `WishGlyph`) when it's on your wishlist, with the dashed `DeckDot` added when a deck needs it too; **A deck** in the muted tone (`DeckDot`) when only a deck needs it. Same words (`tradeCopy.chipWishlist`, `chipDeck`) and glyphs. |
| C2 | **Where it sits.** The chips row under the press, 6px below it, like your side's chips; the picker's chip height and type size (`CHIP`). The friend's side never carries another chip, so this one fills the tile's width (the Spares tab's rule: one chip fills, two share). At half width "Wishlist" plus a glyph would cut off on a 3-up phone tile. |
| C3 | **The line and the key.** When any wanted card is shown, "Add from Colin's spares below." becomes "Colin has 3 cards you want, listed first." (the call-out's wording), and the Spares tab's key line sits under it: bookmark "on your wishlist" · deck dot "a deck needs it" (`callout.keyWish`, `keyDeck`). With none shown, the line stays as today and no key draws. |
| C4 | **Every state keeps it.** Promised (someone else's yes), ✓ Agreed, ✓ In the trade and "+ Add · 1 free" all keep the chip: you still want the card. The count in the line, like your side's wishlist line, leaves out cards that can't be added (fully promised, Agreed). |
| C5 | **Order: the Spares tab's Wanted first.** On your wishlist, then a deck needs it, then the rest by name (`sortSpares` wanted rank). Today the picker lifts wishlist cards only (`spareLineOrder`). |
| C6 | **Spoken.** The chip is `aria-hidden`; the Add press (or the Promised/Agreed label) says why, as the Spares tab tile's press does: "… On your wishlist." / "… A deck needs it." |

Questions, taken as recommended with the approval: **Q1** a card on your wishlist that a deck also needs keeps the Spares tab's chip
(bookmark + deck dot + "Wishlist"), an exception to the picker's one-glyph-per-chip rule, since matching the Spares tab is the point.
**Q2** data layer (READINESS).

## Copy (`lib/copy/trades.ts` unless named)

| Key | Text | Where |
|---|---|---|
| `tradeCopy.chipWishlist` (existing) | Wishlist | chip, accent |
| `tradeCopy.chipDeck` (existing) | A deck | chip, muted |
| `tradeCopy.youWantListed(f, n)` (new) | Colin has 3 cards you want, listed first. | line over the friend's side; "1 card" for one |
| `tradeCopy.callout.keyWish` / `keyDeck` (existing) | on your wishlist · a deck needs it | key line, friend's side |
| `tradeCopy.addAria(…)` + reason (extended) | Add Miku, Song of the People, $3.25 to the trade. 1 of 2 free. On your wishlist. | Add's spoken text |
| `sparesSearchCopy.tile.deck(n)` (existing) | a deck needs it | spoken reason for a deck |

## Boards

Main (calls, copy, questions) · W1 Colin's spares in the picker, marked (desktop 1300, phone 390), scrolled with the switch and search
stuck · W2 the picker's chip beside the Spares tab's at 2×, across the picker's press states (part promised, promised, in the trade, plain).

## How the boards were made

`scratch-gen/gen.py` on top of `scratch-gen/head.py` (picker-search shell) and `scratch-gen/promised.py` (the promised addendum's tile,
press and chip helpers), both unchanged; see `scratch-gen/HOW.md`. Hand-drawn on the default theme's tokens. Prices are placeholders.

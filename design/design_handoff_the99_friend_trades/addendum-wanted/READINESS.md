# READINESS: wanted cards marked in the trade picker (addendum)

**Verdict: Yellow.** Approved 2026-11-29 (R1, Q1 and Q2 as recommended). The UI reuses shipped parts only (the Spares tab's
`TileChip` tones, `WishGlyph`, `DeckDot`, `tradeCopy.chipWishlist`/`chipDeck`, `callout.keyWish`/`keyDeck`, the picker's chips row and
`key_line`); it is Yellow only because the picker's read of the friend's spares lacks deck need.

For the plan:
- Data (Q2): `loadTradeSheet` (`lib/social/trade-reads.ts`) reads the friend's spares with `loadFriendSpareList`, which carries
  `onWishlist` but not `deckNeed`, and sorts with `spareLineOrder` (wishlist first only). It needs the same deck-need read the Spares tab
  page does (`app/friends/[publicId]/(tabs)/spares/page.tsx`, fails soft to `{}`), `withDeckNeed` on `theirSpares`, and the wanted
  order of `sortSpares` (wishlist, deck, name). Your side is unchanged.
- `trade-sheet.tsx` Picker: on `side === "them"`, a wanted line draws one full-width chip in the chips row (C1, C2); the line and key
  under the search (C3); the reason appended to `addAria` / the label's spoken text (C6). Lift `TileChip` (or its tone map) out of
  `friend-spares-tab.tsx` so both surfaces share it rather than copying it.
- The count in the line leaves out lines that can't be added (`allPromised`), matching your side's wishlist line.

New strings, for copy review: README § Copy (one new, one extended).

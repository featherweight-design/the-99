# Readiness Review: A friend's spares by deck (friend trades addendum)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21 (a cold read by a separate agent; code and frames read, nothing run)
**Related ticket(s):** friend trades handoff; follows `addendum-wanted`, `addendum-spare-sheet`, `addendum-agreed`
**Plan PR target:** none: one build PR, `claude/friend-spares-by-deck`

## Summary

Buildable as drawn: the box, band, fold store, order menu and chip all ship today, and every call can be fed from reads the page
already makes, with no migration and no new query. Yellow because `scratch-gen/proposal.diff` departs from the README in places,
would send a friend's wishlist data to the client, and assumes one tile per card. The build takes the nine items below; none needs Design.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ Bounded to the Spares tab while Wanted is on. The trade picker is out of scope: changes to what it shares are opt-in.

### 🎭 State coverage
- ✅ Boxed at 1300 and 390, Sort open and folded are drawn. Filters leaving nothing keep the shipped `ZeroState`.
- 🟡 Undrawn: the first box alone (item 1); `?spare=` landing in a folded box (item 5); one card's tile in two boxes (item 4).

### 🔌 Data contract
- ✅ `ownerLinesQuery` (`src/lib/wishlist/lines.ts`) returns `source`, `added_at` and `deck_ids`; `loadFriendSpareList` keeps only the id.
- 🟡 `loadDeckNeedNames` returns names without ids, so the sketch as wired draws no box (item 2).
- 🟡 Privacy: `loadOwnSparesFor` runs the same loader with the FRIEND as viewer, and its lines reach the client (item 3).
- 🟡 The wishlist sync includes commanders and the deck-need read does not, so a synced commander has no deck here (item 6).
- ✅ Decks kept off the wishlist still get boxes; their cards have no added date and sort by name after the dated ones (D5).

### 🧱 Codebase fit
- ✅ Reuses `DeckBox`, `WishlistBoxBand`, `useStoredKeys`, `OrderMenu`, `TileChip`, `PendingReporter`. No new token.
- 🟡 D1's "gaps" against the frames' tile grid (item 7).

### ♿ Cross-cutting
- ✅ Heading, `aria-expanded` and Open deck's label come with the band; the tile's spoken label still says wishlist and deck count.
- 🟡 Tile refs are keyed by card (item 4). Press-registry rows are owed (item 9).

### ⏰ Drift from reality
- ✅ Every component, route and copy key named as reused exists as named.
- 🟡 The key does not name Accepted when it comes from an accepted trade, a shipped gap against C10 (item 8).

### 📝 Decision log
- ✅ D1 to D9 are recorded and locked.

## Eng-side clarifications

1. The plain grid draws only when no spare of this friend's is needed by a deck, tested before the other filters. Otherwise the
   first box may draw alone; Sort, key and chips follow the same test.
2. The one deck-need read returns id and name together; names and counts derive from it. Boxes key by id, in the read's name order.
3. Source and added date ride only the reader's own read of a friend's spares, never `loadOwnSparesFor`. Pinned by a test.
4. Tiles key by box and card. Only the pressed tile rings, and focus returns to it.
5. `?spare=` still opens the sheet when its box is folded; the fold is left alone.
6. A deck-sourced line sits in the boxes of its own `deck_ids`, as in the Wishlist's `groupTiles`, and in the first box only when
   those decks are gone.
7. The frames win: ground, padding and spacing between boxes are the Wishlist's; the tile grid inside is the Spares tab's.
8. The key takes the same accepted test the tile uses.
9. Press-registry rows for the fold and Open deck; a fold list of its own, one for all friends.

## Decisions inherited

- D1 to D9, including D4, which differs from the Wishlist on purpose.
- `You want N` and the result line count each card once; box counts may add up to more.

# Addendum: a friend's spares by deck (approved R3, 2026-12-21)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`) and its `addendum-wanted`,
`addendum-spare-sheet` and `addendum-agreed`. **Nothing else locked is reopened.** The boxes are the reader's own Wishlist's
(`design_handoff_the99_cart_wishlist`, call 3).

Canvas: https://claude.ai/artifact/5GWpm3sWdrYVMLKUohop44 (Main, Phone). Frames: `art/`. Every frame is the shipped friend page
rendered from the app's own components and CSS with `scratch-gen/proposal.diff` applied (Amonkhet theme). Which card sits under
which deck is fixture data.

## The ask

Hugh: "I'd also like an easier way to tell what spares and friend has are needed by which decks." On R1: "I like this, but let's
maintain whatever order and styling we use on a user's own Wishlist today." On the first box's name: "Added by you" felt off here.

## Calls (all locked)

| # | Call |
|---|---|
| D1 | **Wanted on = the Wishlist's boxes.** With You want, or either value of the Wanted filter, on, the Spares tab's grid sits in the Wishlist tab's own boxes: `DeckBox` with `WishlistBoxBand` (diamond, title, count, `Open deck ›`, chevron), same grounds, padding and gaps. All (Wanted off) stays the plain grid as shipped. |
| D2 | **Order.** `Added to your wishlist` first, then `For {deck}` by name. A box with no card is not drawn. |
| D3 | **The first box is named for this page.** `Added to your wishlist`, not the Wishlist's `Added by you`, which here could read as cards added to the friend's spares. |
| D4 | **A card shows in every box it belongs to.** Two decks need it: both boxes. Added by hand and a deck needs it: the first box and the deck's, where the Wishlist draws it in the first only, because a deck's box here answers what this friend has for that deck. |
| D5 | **Sort.** While boxed, the default order reads `Newest` (the Wishlist's default: last added first, then cards not on the list by name) in place of `Wanted first`. Every order holds inside each box. |
| D6 | **Tile chips.** The spare count or Asked / Accepted chip stays. The Wishlist and A deck chips are not drawn in a box, since its title says why. In a deck's box a card other decks need too carries `+1 deck` / `+N decks`. The key leaves out both wanted marks while boxed. |
| D7 | **Folding.** A press on a heading folds its box, Instant, remembered on this browser across friends, as on the Wishlist. |
| D8 | **`A deck needs it` alone** draws the decks' boxes only. **`On your wishlist` alone** draws the first box and the boxes of decks that need one of those cards. |
| D9 | **Nothing to split.** When none of the friend's spares is needed by a deck, or the deck read fails, the tab draws the plain grid and `Wanted first` as shipped. When the other filters leave no deck card, the first box draws alone. |

## Copy

| Key | Text | Where |
|---|---|---|
| `sparesSearchCopy.wanted.added` (new) | Added to your wishlist | first box's heading |
| `sparesSearchCopy.sort.newest` (new) | Newest | Sort, while boxed |
| `tradeCopy.chipOtherDecks(n)` (new) | +1 deck / +{n} decks | tile, in a deck's box |

Reused as shipped: `wishlistCopy.page.groups.deck` (For {deck}), `openDeck`, `openDeckAria`. Long deck names cut with an ellipsis, as
on the Wishlist.

## Frames

`want-1300` and `want-390`: You want on. `sort-1300`: the Sort menu while boxed. `fold-390`: four boxes folded, one open.
Empty, loading and refusal states are as shipped: no new surface waits or fails on its own.

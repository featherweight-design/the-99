# Addendum: All-decks cart key (K7)

2026-11-28 · light addendum, approved by Hugh on 2026-11-28 (R2). Part of one round that puts every top-of-list key on
Collection's phone grid in one hairline key box. The full addendum, its canvas, frames and the reference diff live in
[`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/`](../../design_handoff_the99_cart_wishlist/addendum-sections-keys/README.md). Where this file and that one disagree, that one wins.

Canvas: https://claude.ai/artifact/KHfHWAH5h48YpW7JHmFjVX. This handoff's frames: `Keys-Phone` (K7, with friends and without) and `Keys-Desktop` (K7). The rendered frames are in
`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/previews/` (`r2-*` proposed, `r2-tk*` and `today-*` shipped).

## The rule

On a phone every key is three equal columns in Collection's type (`MarkKey phoneColumns={3}`): 10px mono, 12px
between columns, 6px between rows. From `md` it is one wrapping line. Entries fill left to right, a partial last row
stays in its columns, and a 1 to 3 entry key is one row. Every key sits in the hairline key box the deck page already
draws (`KEY_BOX`): 1px `--border`, 12px corners, no fill.

## Here

- **K7 · All-decks cart.** The key leaves the view switch's row (`CartKeyRow` keeps only the switch) for its own boxed line between the controls and the list (`CartKey` in `cart-view.tsx`). Phone: it scrolls with the list, under the pinned controls, on 3 columns. Desktop: above the column header, one wrapping line. Same entries and show rules: spare items never under By friend, buy while a line has the press.

No new tokens, motion, data reads or visible strings.

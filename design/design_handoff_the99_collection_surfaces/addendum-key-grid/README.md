# Addendum: Collection's key goes into the key box (K0)

2026-11-28 · light addendum, approved by Hugh on 2026-11-28 (R2). Part of one round that puts every top-of-list key on
Collection's phone grid in one hairline key box. The full addendum, its canvas, frames and the reference diff live in
[`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/`](../../design_handoff_the99_cart_wishlist/addendum-sections-keys/README.md). Where this file and that one disagree, that one wins.

Canvas: https://claude.ai/artifact/KHfHWAH5h48YpW7JHmFjVX. This handoff's frames: `Keys-Phone` (K0) and `Keys-Desktop` (K0). The rendered frames are in
`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/previews/` (`r2-*` proposed, `r2-tk*` and `today-*` shipped).

## The rule

On a phone every key is three equal columns in Collection's type (`MarkKey phoneColumns={3}`): 10px mono, 12px
between columns, 6px between rows. From `md` it is one wrapping line. Entries fill left to right, a partial last row
stays in its columns, and a 1 to 3 entry key is one row. Every key sits in the hairline key box the deck page already
draws (`KEY_BOX`): 1px `--border`, 12px corners, no fill.

## Here

- **K0 · Collection.** Collection's key is the house rule every other key now follows: 3 equal columns on a phone (10px mono, 12px column gap, 6px row gap), one wrapping line from `md`. The only change here is the box: the key sits in the hairline key box (`KEY_BOX` in `mark-key.tsx`: 1px `--border`, 12px corners, no fill). `CollectionMarkKey` gets `boxed` (default true); Settings' spares section passes `boxed={false}`. A boxed key sits 14px inside the tile columns, as the deck page's box already does.

No new tokens, motion, data reads or visible strings.

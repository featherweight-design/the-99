# Addendum: Upgrade result key (K6)

2026-11-28 · light addendum, approved by Hugh on 2026-11-28 (R2). Part of one round that puts every top-of-list key on
Collection's phone grid in one hairline key box. The full addendum, its canvas, frames and the reference diff live in
[`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/`](../../design_handoff_the99_cart_wishlist/addendum-sections-keys/README.md). Where this file and that one disagree, that one wins.

Canvas: https://claude.ai/artifact/KHfHWAH5h48YpW7JHmFjVX. This handoff's frames: `Keys-Phone` (K6, three facts and one) and `Keys-Desktop` (K6). The rendered frames are in
`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/previews/` (`r2-*` proposed, `r2-tk*` and `today-*` shipped).

## The rule

On a phone every key is three equal columns in Collection's type (`MarkKey phoneColumns={3}`): 10px mono, 12px
between columns, 6px between rows. From `md` it is one wrapping line. Entries fill left to right, a partial last row
stays in its columns, and a 1 to 3 entry key is one row. Every key sits in the hairline key box the deck page already
draws (`KEY_BOX`): 1px `--border`, 12px corners, no fill.

## Here

- **K6 · Upgrade result.** The 1 to 4 fact entries between the facts and the commander group sit on 3 columns on a phone (one or two rows), inside the hairline key box (`result-view.tsx`).

No new tokens, motion, data reads or visible strings.

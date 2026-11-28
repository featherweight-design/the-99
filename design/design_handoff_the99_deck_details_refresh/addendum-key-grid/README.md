# Addendum: Deck page keys, Consider and top-off (K2 to K4)

2026-11-28 · light addendum, approved by Hugh on 2026-11-28 (R2). Part of one round that puts every top-of-list key on
Collection's phone grid in one hairline key box. The full addendum, its canvas, frames and the reference diff live in
[`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/`](../../design_handoff_the99_cart_wishlist/addendum-sections-keys/README.md). Where this file and that one disagree, that one wins.

Canvas: https://claude.ai/artifact/KHfHWAH5h48YpW7JHmFjVX. This handoff's frames: `Keys-Phone` (K2, K3, K4 pairs) and `Keys-Desktop` (K3, K4). The rendered frames are in
`../../design_handoff_the99_cart_wishlist/addendum-sections-keys/previews/` (`r2-*` proposed, `r2-tk*` and `today-*` shipped).

## The rule

On a phone every key is three equal columns in Collection's type (`MarkKey phoneColumns={3}`): 10px mono, 12px
between columns, 6px between rows. From `md` it is one wrapping line. Entries fill left to right, a partial last row
stays in its columns, and a 1 to 3 entry key is one row. Every key sits in the hairline key box the deck page already
draws (`KEY_BOX`): 1px `--border`, 12px corners, no fill.

## Here

- **K2 · Mark key.** Up to 10 entries (buy, proxy, locked, foil, the four facts, combo) move to 3 columns on a phone (`MarkKey phoneColumns={3}` in `decklist.tsx`).
- **K3 · Shopping key.** From 2 columns to 3, built as `MarkKey` entries in the mark key's type (`shopping-key.tsx`), so the two keys stack on the same columns in the keys box. Its entries are unchanged. It now wraps from `md` (it waited for `lg`).
- **K4 · Consider and top-off.** Five entries, always drawn: 3 + 2. Consider's filled key panel becomes the hairline key box with its two notes inside (`consider-panel.tsx`). Top-off's key sits in the box 14px under **Clear all selections** (`top-off-frame.tsx`). Consider's tiles stay 2 across on a phone; the key keeps 3 columns.

No new tokens, motion, data reads or visible strings.

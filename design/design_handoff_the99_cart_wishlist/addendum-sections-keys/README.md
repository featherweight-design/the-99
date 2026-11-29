# Addendum: Wishlist sections fold, and every key sits on Collection's grid

Cart + wishlist · 2026-11-28 · light addendum. Approved by Hugh on 2026-11-28 (R2: "This is a small but really
effective change").

This folder holds the whole round: the Wishlist fold (W) and the key rule (K) across every surface it reaches. Each
other owning handoff carries a short `addendum-key-grid/` that points back here for its frames:
`deck_details_refresh` (K2 to K4), `decks` (K5), `precon_upgrade` (K6), `all_decks_cart_v2` (K7) and
`collection_surfaces` (K0, the house key).

Canvas: https://claude.ai/artifact/KHfHWAH5h48YpW7JHmFjVX. The boards are in `canvas/` (`Main`, `Wishlist-Phone`,
`Wishlist-Desktop`, `Keys-Phone`, `Keys-Desktop`). The frames are in `previews/`: `r2-*` is proposed, and `today-*`
and `r2-tk*` are the shipped build. Every frame is the shipped shell and the shipped component rendered from main
(eb415ab) with the shipped CSS, with this round's change applied in code (`scratch-gen/proposal.diff`).

Nothing here is a new control. The fold is the Consider shelf's fold, every key is `MarkKey phoneColumns={3}`, and the
box is the hairline keys box the deck page already draws.

## W · Wishlist sections

1. **The control.** Each box ("Added by you", and one per deck) takes the Consider shelf's band
   (`consider-panel.tsx`) as is. The whole title (◆, name, count) is a disclosure button inside the heading, with
   `aria-expanded` and `aria-controls`. A chevron sits at the band's far end (▾ open, ▸ folded) as a second,
   mouse-only target. **Open deck ›** stays beside it and never folds or toggles.
2. **Folded.** The box becomes its band: no hairline, no tiles (the grid is unmounted), and the count is kept. It keeps
   its place and the shipped spacing, so a folded box between open ones reads as a closed drawer.
3. **Default and memory.** Every box starts open. A folded box stays folded on the next visit in this browser, through
   `useStoredKeys("the99.wishlist.folded")`: one list of box keys, `hand` or the deck's id. A deck box that appears
   later starts open. Folds are per browser, not per account (Q2).
4. **Unchanged.** Sort works inside each box, and search dims boxes as today. With wishlist sync off the tab is still
   one grid with nothing to fold. Friends still see one list. A card added from search lands in its box even when the
   box is folded: the count goes up, the box stays folded, and the shipped toast confirms it (Q3).

## K · Keys

**K0 · The rule.** On a phone a key is three equal columns in Collection's type: 10px mono, 12px between columns and
6px between rows. From `md` it is one wrapping line (10.5px). Entries fill left to right. A partial last row stays in
its columns, never stretched or centred, and a 1 to 3 entry key is one row in the first columns.

**The box (R2).** Every key, Collection's included, sits in one hairline key box, the one the deck page already draws:
1px `--border`, 12px corners, no fill, 14px × 11px padding (16px across from `md`), hidden when empty. The box lives in
`mark-key.tsx` as `KEY_BOX`. A boxed key sits 14px inside the tile columns, as the deck page's box already does.

| | Surface | Change |
|---|---|---|
| K0 | Collection | The key goes into the box. `CollectionMarkKey` gets `boxed` (default true); Settings' spares section passes `boxed={false}`. |
| K1 | Wishlist | The spare item leaves the meta line for its own boxed key under it: friend has a spare, requested, accepted, each only while a tile draws it. Once for the tab, above the boxes. |
| K2 | Deck page, mark key | Up to 10 entries (buy, proxy, locked, foil, the four facts, combo) move to 3 columns. |
| K3 | Deck page, Shopping key | From 2 columns to 3, built as `MarkKey` entries in the mark key's type, so both stack on the same columns in the box. Its entries are unchanged. It now wraps from `md` (it waited for `lg`). |
| K4 | Consider and top-off | Five entries, always drawn: 3 + 2. Consider's filled panel becomes the hairline box, with its two notes inside. Top-off's key sits in the box 14px under **Clear all selections**. Consider's tiles stay 2 across on a phone; the key keeps 3 columns (Q1). |
| K5 | /decks | 1 to 3 conditional entries: always one row. The key's list item spans the grid (`col-span-full`). |
| K6 | Upgrade result | 1 to 4 fact entries between the facts and the list: one or two rows. |
| K7 | All-decks cart | The key leaves the view switch's row for its own line between the controls and the list. Phone: it scrolls with the list, under the pinned controls. Desktop: above the column header. Same entries and show rules (spare items never under By friend; buy while a line has the press). |

## Copy

Two new region labels, no visible strings:
- `spareCopy.keyRegionAria`: "Spare marks"
- `gotItCopy.row.keyRegionAria`: "Shopping marks"

## Out of scope, unchanged

The precon open view, a friend's deck ("key:"), Rule Zero, the landing demo and the Commander Fit legend.
The first four (and more) were brought onto the house key later, and the chart legends ruled on, in
[`../addendum-keys-remaining/`](../addendum-keys-remaining/) (2026-11-29).

## For the build

`scratch-gen/proposal.diff` is the change behind the frames, against main eb415ab. It is reference for the lane, not a
patch to apply blind. `scratch-gen/render-hooks.diff` holds render-only fixture hooks and is never shipped.
`scratch-gen/HOW.md` and `r-*.tsx` re-render the frames.

- `mark-key.tsx`: add `KEY_BOX`.
- `wishlist-groups.tsx`: `WISHLIST_FOLD_KEY` and `WishlistBoxBand`, built from Consider's band (`Chevron`,
  `BAND_GROUND`, `BAND_HEIGHT`, `BAND_RULE`).
- `wishlist-view.tsx`: `useStoredKeys(WISHLIST_FOLD_KEY)`; the grid is not rendered when folded; the new boxed
  `WishlistKey` replaces the spare item on the meta line.
- `spare-key-item.tsx`: `useSpareKeyEntries`, which returns the spare, requested and accepted entries as
  `MarkKeyEntry[]`.
- `shopping-key.tsx`: build `MarkKeyEntry[]` and render `MarkKey phoneColumns={3}`; export `swapEntry`, `buyEntry` and
  `overEntry`.
- `decklist.tsx`, `add-surface-mark-key.tsx`, `decks-mark-key.tsx`, `result-view.tsx`: `phoneColumns={3}` and the box.
- `consider-panel.tsx`, `top-off-frame.tsx`: the box in place of the filled panel, and `mt-[14px]` under the button.
- `cart-view.tsx`: `CartKeyRow` keeps only the view switch; a new boxed `CartKey` sits before the list.
- `collection-mark-key.tsx`, `settings/spares-section.tsx`: the `boxed` prop.

Mobile and desktop ship in the same PR.

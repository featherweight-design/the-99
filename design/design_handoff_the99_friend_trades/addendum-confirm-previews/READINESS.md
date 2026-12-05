# READINESS: card previews in the trade confirm

**Verdict: Green.** Approved 2026-12-05 (R1). One shipped component (`src/components/social/trade-confirm.tsx`, `Group`)
changes its list markup; the preview read gains one column.

For the plan:
- **Image (L2).** `PreviewLine.art` is the art crop today (`loadFaces` in `src/lib/social/trade-confirm.ts` reads
  `printings.art_crop_uri`, falling back to `cards.art_crop_uri`). Read `printings.image_uri` with `cards.image_uri` as the
  fallback, for both matched printings and name-only holdings, and pass it as the tile's image.
- **Grid (L1).** `Group`'s `<ul>` becomes `grid grid-cols-3 md:grid-cols-4 gap-x-[12px] gap-y-[16px]`; each `<li>` a card well
  (`aspect-[63/88]`, the app's card radius, `FadingImg`) over the name and line. Keep `data-testid="trade-confirm-line"` and
  `data-sign` on the `<li>`.
- **Line (L3, L4).** `printingShort(setCode, number)`; no number: the set code alone; no set: `noSet`. `FoilMark` (silent)
  for foil and etched. `aria-label` on the `<li>` from `tileAria`; the sign span keeps its own label off (spoken once).
- **Scroll (L5).** `ModalChrome cap` already pins head and foot; move the "Only your collection changes." line into `foot`.
- **Copy.** Three new keys in README's table.
- Mobile and desktop parity ship in the same PR.

# READINESS: trade picker search, steady box, tile prices (addendum)

**Verdict: Green.** Approved 2026-11-28 with Q1–Q4 as recommended. Every call names the shipped part it reuses
(`DeckSearchField` and the Spares tab's matcher, `sparesSearchCopy.result`/`.none`, `collectionPlaceCopy.showMore`,
`PriceTag`'s look on the BuyTag tile plate, `ACTION_SIZE`'s 44px) and the sizes that hold the box steady.

For the plan:
- `trade-sheet.tsx` Picker: per-side query on `Compose`, 60-tile pages, sticky switch + field, result and "Not shown here" lines.
- `trade-tab.tsx` Side/TradeBox: fixed rows (figure line, reserved note line), store line always, foot min 44px, card row scrolls sideways.
- Tile price from `TradePrices.cents` on both sides; spoken in Add's name.

New strings, for copy review: "Not shown here: {card}, in the trade above." / "Not shown here: {n} cards in the trade above.";
the field's names "Search {friend}'s spares by name or type" / "Search your spares by name or type"; Add's spoken price clause.
Prices on the boards are placeholders.

# Readiness Review: larger trade cards and which printing (friend trades addendum)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-31 (code and frames read by the designing session, nothing run)
**Related ticket(s):** friend trades handoff; follows `addendum-many-cards`, `addendum-trade-confirm`
**Plan PR target:** none: one build PR

## Summary

Buildable as drawn, with no migration: `trade_cards` already has `set_code`, `collector_number`, `finish` and `scryfall_id`, written
today only at the Yes. The build writes them with the offer. Yellow because `scratch-gen/proposal.diff` draws the choices but
neither reads nor saves them. The build takes the items below; none needs Design.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ The trade sheet, its picker, `Update your collection`, and eight named hover gaps.

### 🎭 State coverage
- ✅ Reading, building, choosing, gone (two variants, both sides), accepted, confirm and loading are drawn at 390 and 1300.
- 🟡 Undrawn: a holding with no set recorded (item 6).

### 🔌 Data contract
- ✅ Storage exists. `loadPrices` can already price a named printing.
- 🟡 The offer sends card ids only (items 1 and 2). The spares reads carry no printings (item 3).
- 🟡 `goneCards` decides by card (item 4).

### 🧱 Codebase fit
- ✅ Reuses `ModalChrome`, `HoverPreviewProvider`, `FoilMark`, `TilePrice`. The two tabs are the sheet's own `tablist`. No new token.
- ✅ A card cannot be on both sides of one offer (`cleanSides`), so prices keyed by card stay right.

### ♿ Cross-cutting
- ✅ The choices are a radio group with arrow keys. Each choice speaks its set, number, finish, deck and price.
- 🟡 Press-registry rows are owed.

### ⏰ Drift from reality
- ✅ Every reused component and column exists as named on main dffdb487.

### 📝 Decision log
- ✅ T1 to T5 and P1 to P7 are recorded and locked.

## Eng-side clarifications

1. A printing travels with the offer beside the card ids, so an open tab on the older version can still send an offer.
2. The server settles a printing for every card: the one picked, else the one already on the offer, else the first choice. A
   printing the holder does not have is refused. A changed printing counts as a change to the offer.
3. Printings are read with the spares, under the same grant and in `src/lib/social/`. A friend's list leaves out copies their decks
   use, unless that is all there is; the reader's own list has them, with the deck's name.
4. A chosen printing is gone when its holder has no copy of it left, counting the copies other accepted trades hold.
5. The Yes keeps a stored printing and fills only a card that has none, so older offers behave as today.
6. A holding with no set recorded is offered only when it is all the holder has, and draws no printing line.
7. Confirm checks a changed printing against the catalog (coming in) or the reader's own copies (going out).

## Decisions inherited

- Many cards C3 (marked cards lead), trade confirm C1 to C6, promised and agreed marks in the picker.

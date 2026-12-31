# Readiness Review: Collection tiles and rows, the same information on every sort

**Verdict:** 🟢 Green
**Audited:** 2026-12-31
**Depends on:** PR #4389 (merged), which adds `RarityIcon`

## Summary

The handoff can be built. Every card already ships its price and rarity. The set symbols need one read added, `sets.icon_svg_uri` in `loadOwnedSetMeta`. No model call, and no new press. The build ships behind a feature switch, which needs a migration to widen the switch check.

## Clarifications

1. **No symbol on file.** The space stays empty at the same size, so nothing beside it moves. The set code is still there.
2. **Prices that fail to load.** Every sort shows prices now, so the "Prices didn't load" line shows on every sort, not only the price sort.
3. **Date in details.** Card details must be sent the same two figures the sort uses (`added`, `since`), for cards and tokens. A card with neither draws nothing.
4. **Sorting by date** still works. Only the date on the card goes.

## Design round-trip needed

None.

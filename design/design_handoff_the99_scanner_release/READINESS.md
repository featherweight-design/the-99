# Readiness Review: steady screen, prices, and Review shelf

**Verdict:** 🟢 Green
**Audited:** 2026-12-31
**Depends on:** PR #4379 (merged), which keeps unsaved cards on the device

## Summary

The handoff can be built. The data exists: `printings.rarity`, `sets.icon_svg_uri`, `printing_prices` and `printing_store_prices`. There is no migration, flag or model call. Phone and desktop are drawn.

## Clarifications

1. **Unseen card.** As in the scanner-steady handoff, a panel lets go when something else is in view and the card goes unread for 1.5s.
2. **A price still loading.** Auto adds a card before its printings are read. The panel shows the name and count at once, and the printing and price fill the room held for them.
3. **Rarity can be null** on printings not refreshed since the column was added. The symbol takes `--fg-muted`.
4. **A line with no price** draws none and adds nothing to the total. With no priced line there is no total.
5. **Press classes.** Review, closing the shelf and Clear are Instant: they are on-screen state, with nothing sent.

## Design round-trip needed

None. The set symbol on the Review list's lines was drawn and approved on 2026-12-31 (README).

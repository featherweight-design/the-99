# Readiness Review: Precon prices and price alerts

**Verdict:** 🟢 Green
**Audited:** 2026-12-31
**Depends on:** nothing unmerged

## Summary

The handoff can be built. Mana Pool's sealed prices are already saved each day. Card Kingdom's sealed price list and TCGplayer's daily prices (tcgcsv.com) join the same job. No model call. The build ships behind a feature switch, which needs a migration to widen the switch check and add two tables: one for prices, one for the reader's alerts.

## Clarifications

1. **What a deck is.** Prices and alerts are kept by set code and deck name, not by a store's product or by our decklist file. Three stores have to agree on it, and a deck named before release has no file yet.
2. **A named deck with none for sale** (C5) still opens its sheet, or the Card Kingdom sheet on the Cases board could not be reached. Its tile and row then draw no figure.
3. **When an alert goes off.** After the daily price save, if the box is for sale at or under the alert at the reader's store. A price under half of the market price is taken for a mis-listing and skipped.
4. **Price drops turned off.** The kind is off until a reader picks it. Saving an alert turns it on, because the sheet says the news shows up on Home.
5. **A failed price read** draws the page as it is today. A store that can't be read keeps its last saved prices, and "Checked" says how old they are.
6. **Saving** is a Waits press: a busy edge, and the sheet closes with the new figure behind it. A refusal shows in the sheet.
7. **Changing stores** keeps the alert, and it watches the new store. Where that store doesn't list the box, the Wishlist row says none is for sale.

## Design round-trip needed

None.

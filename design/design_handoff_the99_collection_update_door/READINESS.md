# Readiness Review: Phone Update collection door

**Verdict:** 🟢 Green (design-side note; a cold audit may replace it)
**Reviewed:** 2026-12-04
**Related:** #3611 (walkthrough 2.7)
**Plan PR target:** TBD

## Summary
Removes the phone strip's icon door, names the Add cards sheet's existing phone upload row "Update collection" when
the collection has cards, and lowers the filled strip's phone tab padding floor so five tabs stay equal at 360 to 390.
No new data, routes, copy or migrations.

## Notes for the plan
- ✅ **No backend.** Same link to /collection/replace.
- ✅ **Copy.** Reuses `collectionEditCopy.head.update`; no new strings.
- ✅ **Tap size.** Sheet row 52 px; tabs 47 px tall, 57 px wide at 360; Add + 54 × 47.
- 🟡 **Tests and probes.** `collection-place-head.test.tsx` and `scripts/probe-c1.mjs` read the strip's `collection-update-phone`; it now lives on the sheet row (`add-cards-sheet.tsx`). `scripts/probe-modal-sweep.mjs` and `scripts/lib/about-locators.mjs` reference the phone strip's testids: check them.
- 🟡 **`PlaceStrip` change is shared.** Scoped to `fill && tabs.length >= 5`, which today is Collection only.
- ✅ **Desktop** unchanged; **mobile** drawn at 390 and 360, with no-collection and emptied states.

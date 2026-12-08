# Readiness Review: Collection export

**Verdict:** 🟡 Yellow (design-side draft; Hugh's audit may replace it)
**Reviewed:** 2026-12-08
**Plan PR target:** TBD

## Summary
Export in Collection's desktop head (Update · Export · Add cards) and, on phones, a ⋯ at the end of Cards' toolbar (the deck menu sheet: Update collection, Export collection) open Export collection, the deck Export dialog's chrome, whose Download CSV saves every card and token the player owns as one CSV the upload reads back. One new dialog, one new Waits press, a new route, draft strings.

## Notes for the plan
- 🟡 **Backend.** New route `GET /api/collection/export` (G1); token count in the head's stats (G2).
- 🟡 **Tokens round trip.** Every token row needs a Scryfall ID (G3) or a re-upload loses it. Prove with a round-trip test: export → `parseCollectionCsv` → `matchRows` gives back the same cards and tokens.
- 🟡 **Press registry.** New Waits row; measure p95 on staging, a probe holding the reply 2 s at 390 and 1300 (busy edge, then the X3 line).
- ✅ **Error placement.** W1 `MutationError` in the dialog, under the press.
- ✅ **Tab strip unchanged.** The phone door is a sheet row (X1); new testids (G6).
- ✅ **Copy.** `src/lib/copy/collection-export.ts`, DRAFT for copy-review.
- ✅ **Parity.** One component at every width; drawn on the real Collection page at 390, 360 and 1300, with the empty state.
- ✅ **No migration, no sync or price change, no import change.**

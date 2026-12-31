# Readiness Review: Decks for your new cards

**Verdict:** 🟢 Green
**Audited:** 2026-12-31

## Summary

The handoff can be built from data the app holds: `collection_items.added_at`, free copies, the EDHREC index, Spellbook combos, and card labels. No model call. The build ships behind a feature switch, which needs a migration to widen the switch check.

## Clarifications

1. **Commanders with little play data.** Matching by labels alone was not tested in the design. The build measures it first. If it does not find good matches, those decks match on combos only, and their cards stay under "Other new cards".
2. **The line's count** is the last 30 days, the page's default range.
3. **Copy.** Every line lives in `src/lib/copy/`, so the copy editor reaches it.

## Design round-trip needed

None.

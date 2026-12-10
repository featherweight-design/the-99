# Readiness Review: Update collection's one home (collection export addendum)

**Verdict:** 🟡 Yellow (design-side draft; Hugh's audit may replace it)
**Reviewed:** 2026-12-09

## Summary
Phone: Update collection leaves the Add cards sheet; the Cards toolbar ⋯ becomes a labeled File ▾ chip (Sort's chip look) opening the same sheet, whose rows gain marks. Every width: Update collection's mark changes from ↻ to a page with an up arrow. Collection tour: a seventh stop on File (phone) or Update (desktop), plus a one-time catch-up for accounts that already took the tour.

## Notes for the plan
- 🟡 **Migration.** The catch-up needs a `user_prefs` column and a new `CatchUpStop` (gap report). The tour stop alone needs none.
- 🟡 **Tests.** Testids and stop counts move (gap report).
- ✅ **No behaviour change.** Update collection's href and flow are untouched; Export unchanged.
- ✅ **Patterns.** Sort's FilterPanel chip, DeckMenuSheet rows, the Add cards sheet's row marks, the shipped tour stop and lone card. No new motion.
- ✅ **Parity.** Phone at 390 and 360, desktop at 1300, zero-card state.
- ✅ **Copy.** DRAFT, for /copy-review.

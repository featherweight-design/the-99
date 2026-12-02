# Readiness Review — Walkthrough follow-ups

**Verdict:** 🟡 Yellow (Design-side note; a cold audit may replace it)
**Reviewed:** 2026-12-02
**Related ticket(s):** walkthrough items 8.1, 8.4, 8.5, 8.6, 8.9, 8.10, 8.11, 3.6, 3.7, 3.10, 8.14, 11.2, 11.12, 12.7
**Plan PR target:** TBD

## Summary
Fourteen small fixes across the deck page, Analysis, Tuning, Collection, Settings, Credits and the 404, drawn on the shipped
components (`scratch-gen/proposal.diff`). No new data, routes or migrations.

## Notes for the plan
- ✅ **No backend.** Every change is presentational or reuses an existing action (`setShoppingLimitAction`, card details, the
  credits sheet).
- 🟡 **Mock hooks in the diff.** Strip every `(globalThis as any).__X` line; they exist only to pin states for the renders.
- 🟡 **8.1 scroll behaviour.** The phone hide-on-scroll needs `motion-reduce` respected (drawn) and must not fight the
  deck page's existing sticky offsets or `mirrorUrl` writes.
- 🟡 **8.4.** `StandInLimit` gains an in-cell mode; the line under the To buy box draws only when the box does not.
  `priceCopy.strip.box.over` / `overValue` / `changeMark` go; tests that read them need updating.
- 🟡 **8.11.** The matched grid scrolls inside the modal: keyboard-focusable, `overscroll-contain`.
- 🟡 **Copy.** New strings above are DRAFT for `/copy-review`.
- ✅ **Mobile + desktop parity** drawn for every item.

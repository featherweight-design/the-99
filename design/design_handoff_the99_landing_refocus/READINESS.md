# Readiness Review: Landing page refocus

**Verdict:** 🟢 Green
**Audited:** 2026-12-30

Every section is drawn at 1300 and 390, from the components that ship.

## Engineering notes

1. **Copy.** Every word is in `lib/copy/landing.ts`, the pictures' own words included, so the copy editor reaches it. The tracker's words are the tracker's.
2. **Under the bar.** The bar stays, so a link to a section, or to a section's title (`#landing-demo`), stops below it (`UNDER_BAR`).
3. **The tracker's link** counts the demo's steps, since the Guided build and precon steps come and go with their switches.
4. **The tracker without the demo's data** draws the same table with a deck of its own.
5. **Reduced motion.** Set releases shows a still frame, as the release page does.

## Design round-trip needed

None.

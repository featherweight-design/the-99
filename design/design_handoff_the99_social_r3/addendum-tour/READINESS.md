# READINESS: Friends and a friend’s page: tours (addendum)

**Verdict: Green, pending copy review.** Approved 2026-11-28 with both open questions as recommended (every account once; Take the tour stays Home's, page tours retaken from About). Built entirely from the shipped tour (`FirstRunTour`, `TourCard`, `tourCopy`, `tourPictureSrc`-style pictures) over the shipped screens.

Before building: engineering copy review of the new strings in README.md.

## Engineering audit (2026-11-29)

**Verdict: Yellow.** Buildable as drawn. Every Yellow item is decided in `docs/superpowers/plans/2026-11-29-walkthroughs.md`, which also holds the copy review (run before building, as asked) and the PR split. Nothing goes back to Design.

- Storage: one nullable timestamptz per tour and per catch-up on `user_prefs`, all seven in migration 0282, written once while null. This supersedes the earlier 0281/0282 split. `user_prefs` is already purged whole, so neither purge list changes.
- Reuse: `TourCard` is extracted from `FirstRunTour` in its own PR, with lone mode as a mode of the one card. Home's behavior and tests are unchanged.
- Stops never navigate. The stop list is fixed at run start from the registered targets, and stop 1's foot is counted, one full string per count.
- Catch-ups follow `CATCH-UP.md`, which supersedes `Main.dc.html`. A catch-up is owed when the tour is spent and the stop's mark is null, and one claim stamps every stop shown.
- Correction to the #3486 audit: a friend's Wishlist tab always draws (its read returns an array), so the Wishlist stop is never absent and can be lit empty. Its picture ships (G2). Decks and Spares skip on a figure of 0, not on a missing tab.
- The friend's name is a `ThirdPartyName` throughout, drawn by `PersonName`/`PersonText`. The first-friend read lives in `src/lib/social/`.
- Copy: "Tick" becomes "Select" (#3467), and the Spares body's "from both sides" becomes "offer a trade for it".

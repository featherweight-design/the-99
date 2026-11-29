# READINESS: Deck: first deck tour (addendum)

**Verdict: Green, pending copy review.** Approved 2026-11-28 with both open questions as recommended (every account once; Take the tour stays Home's, page tours retaken from About). Built entirely from the shipped tour (`FirstRunTour`, `TourCard`, `tourCopy`, `tourPictureSrc`-style pictures) over the shipped screens.

Before building: engineering copy review of the new strings in README.md.

## Engineering audit (2026-11-29)

**Verdict: Yellow.** Buildable as drawn. Every Yellow item is decided in `docs/superpowers/plans/2026-11-29-walkthroughs.md`, which also holds the copy review (run before building, as asked) and the PR split. Nothing goes back to Design.

- Storage: one nullable timestamptz per tour and per catch-up on `user_prefs`, all seven in migration 0282, written once while null. This supersedes the earlier 0281/0282 split. `user_prefs` is already purged whole, so neither purge list changes.
- Reuse: `TourCard` is extracted from `FirstRunTour` in its own PR, with lone mode as a mode of the one card. Home's behavior and tests are unchanged.
- Stops never navigate. The stop list is fixed at run start from the registered targets, and stop 1's foot is counted, one full string per count.
- Deck: own decks only. The next-step and mix boxes drop when absent, and the Tuning stop lights the tab with no switch. The retake label is `About › Decks`. Copy: the mix, Analysis, Tuning and Games bodies are tightened to what ships (no price figure, no Matchups, no description-field claim).

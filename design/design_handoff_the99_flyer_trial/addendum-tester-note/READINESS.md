# Readiness: tester thank-you note addendum

**Verdict: Green**, once Hugh's letter is in. One code PR (M). One migration (a nullable column), no new switch (it rides
the shipped flyer-trial switch), no About entry. Checked against `origin/main` @4045e0f; frames at a4c5f97. Ship before
the posters go up on **Dec 5**.

## For engineering

1. **Column**: `user_prefs` (beside `tour_seen_at`) gains `tester_note_seen_at timestamptz` null, with a write-once
   `spendTesterNoteWrite` (only while null), like `spendTourWrite`, under the same stamp trigger.
2. **Who**: a reader sees it when they belong to a group some `flyer_codes.group_id` names and `tester_note_seen_at` is
   null. Resolve it in Home's loader with the tour's state, so it is in the first paint. Claim it as it opens.
3. **Component**: `TesterNote` beside `NoteDialog`; share #3517's face, byline, drop cap, signature and paw parts (lift
   them out of `creator-note.tsx` rather than copying). The band is its own component ported from `pack-band.mjs`.
4. **Copy**: `testerNoteCopy` in `src/lib/copy/`, written by Hugh. The stand-in in `tester note · copy strings.ts` shows
   the shape; it goes through `/copy-review` with the code PR.
5. **Tour handoff**: none to write. Check that `FirstRunTour` opens 600 ms after the note closes by each of the button,
   ✕, Esc and the scrim, and that the button reads Close when the tour is spent.
6. **Tests**: the who rule (flyer group + null, not a non-flyer reader, not twice); the claim is write-once; the band
   renders settled under reduced motion; the tour waits while the note is open.

## Checked

- Fits at 390 × 844 with no scroll; 375 × 667 scrolls inside under the foot; 1300 dialog 721 tall.
- The band sits in the creator note's band box (132 / 156) and stays inside it at every moment of the opening.
- The crowned 99 matches `src/app/icon.svg`.
- Credit copy says "free credit" and promises no launch amount.

# Readiness Review — Upload confirmation wait

**Verdict:** 🟢 Green (Design-side note; a cold audit may replace it)
**Reviewed:** 2026-12-04
**Related ticket(s):** none (Hugh's design prompt 6, 2026-12-04; canvas approved 2026-12-04 at R1b)
**Plan PR target:** TBD

## Summary
Loading, landed and failed states for the collection upload's confirmation: the first-import receipt's commanders line
(B0, the main fix), the step that follows the pick (review or choice, B1), the first-upload review's title and summary (B2),
and failed parse in place (B3). Built from shipped parts: `BAR` / `anim-skeleton`, the card search's progress sweep, the
R2 Replace summary panel, the shipped no-column alert, `DeckBox`. No new tokens, no new data.

## Notes for the plan
- 🟡 **Order.** B0 is the priority (Hugh: "the main thing I wanted fixed"): it is page-local (`page.tsx` fallback,
  `commanders-line.tsx`, `arrivals-summary.tsx` `first`) and can ship alone.
- 🟡 **Flow state for B1.** ReplaceFlow must know the picked file before `onPreview`: lift UploadEntry's pending (filename,
  and whether the collection is empty, which the page already has as `currentCardCount`) so the next step draws from the pick.
  The first-run card (`FirstRunChecklist`, embedded) takes the same body without a header (Q1).
- 🟡 **Failure kinds for B3.** The upload action must answer parse failures as kinds: `noColumn` (+ column, + detected app),
  `notUtf8`, `noCards`, and a network/timeout failure apart from them. Today these surface as messages on the dropzone.
- 🟡 **Meaning changes** (Main M1–M5): the crown screen no longer stands between upload and choice; a parse failure is
  reported on the next step, not the dropzone; first-upload step line 2 OF 3 → 2 OF 2; the first upload's matched banner,
  tally panel and mini stats give way to the summary panel; receipt's commanders line never vanishes.
- 🟡 **Reduced motion:** the 2px sweep already stops under `prefers-reduced-motion` (globals.css); `anim-skeleton` too.
- ✅ **No layout shift:** every waiting shape is drawn at its landed size (receipt box min 41 × 330 from sm).
- ✅ **Touch sizes:** alert buttons 44 phone / 38 desktop; existing bars unchanged.
- 🟡 **Copy:** the new, split and reused strings are listed in `COPY.md`, for `/copy-review` before the build.

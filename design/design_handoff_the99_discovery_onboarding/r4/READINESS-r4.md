# Discovery r4 · READINESS

**Verdict: 🟢 approved by Hugh, 2026-11-29** (creator note at R5; step 1 on phones and the Commanders tour carried through
the same round). Launch Dec 6; lane 58 builds step 1 the same day.

## Drawn

| What the brief asks | Where |
|---|---|
| Step 1 at 390, T1 revised over the Landing 7b block | `Main`, `Phones` |
| 375 × 667, and the block grown by a row and a lead line | `Phones`; `step-geometry.md` |
| Desktop 1300 unaffected | `README.md` › Desktop |
| Commanders tour: Discover and Help me choose, 390 and 1300, no collection | `Commanders` |
| No footnotes on any tour; ✕ named Close to skip | `Main`, `Commanders` |
| Creator note: header, Hugh's representation, letter, signature, corner, motion | `Note` |
| The note's home on About | `README.md` › Its home; `art/about-*.webp` |

## Engineering

- Step 1 below md: the lit box, the dock at `FRAME`, scroll offset 22 (`README.md` › Build).
- `probe:tour step 1 at 390` passes at 390 × 844 and 375 × 667 (`README.md` › Acceptance).
- `commandersTourSeenAt` in `user_prefs` (migration) and its `page-tours.ts` entry.
- Drop the footnote line from `TourCard` for every tour; the ✕'s accessible name is `Close to skip`.
- Creator note: `creatorNoteCopy.face` constant, the letter's set pieces, the Cormorant signature face, the band motion
  with its reduced-motion branch, and the About row.
- `/copy-review` for the new strings (Commanders stop copy is Hugh's own).

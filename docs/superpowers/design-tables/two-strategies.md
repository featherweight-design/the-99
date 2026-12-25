# Design property table: up to two strategies in Tuning

Handoff: `design/design_handoff_the99_two_strategies_maybeboard/` (`Main.dc.html`, README 1 and 2).

| Element | Property | Phone | Desktop | Built in |
|---|---|---|---|---|
| Legend label | none or one picked | "Pick up to two" | same | `strategy-block.tsx` |
| Legend label | two picked | "2 of 2 picked. Clear one to change it." | same | `strategy-block.tsx` |
| Legend row | control | checkbox, 16px box, radius 4, 1.5px edge | same | `strategy-block.tsx` |
| Legend row, picked | box | accent ground, a tick in `--bg` | same | `strategy-block.tsx` |
| Legend row, two others picked | state | unavailable, dimmed to 0.5, native `disabled` | same | `strategy-block.tsx` |
| Ring | two picked | both slices pulled out in accent | same | `strategy-ring.ts` |
| Ring centre | two picked | both glyphs, 0.29 of the centre each (one: 0.56), gap 5 | same | `strategy-block.tsx` |
| Band | focus clause | not drawn | "Focus · Drain and Burn" | `strategy-block.tsx` |
| Foot | nothing picked | names both tools, what each does with a pick | same | `strategy-focus.ts` |
| Foot | picked | "Suggested changes builds toward X and Y. Proposed cuts keeps the cards that carry them." | same | `strategy-focus.ts` |
| A pick outside the top five | row | after the five, marked "your focus", one for each | same | `strategy-block.tsx` |
| Form's Focus line | two picked | one under the other, each with its count | side by side, 18px apart | `suggested-changes-intake.tsx` |
| Form's noticed chips | two picked | one chip each, at most four chips in all | same | `v2/intake.ts` |

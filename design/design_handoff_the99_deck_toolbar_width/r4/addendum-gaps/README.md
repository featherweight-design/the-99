# Deck page toolbar · R4 addendum: two undrawn states

Answers the gaps raised on the R4 handoff (#3684) before its build lands. Everything else in R4 stands; nothing here
redraws it. Approved by Hugh on the design canvas, 2026-12-04.

## Boards

| Board | What it shows |
| --- | --- |
| `A-Main.dc.html` | The three calls (G1–G3), copy and what changes in code |
| `A-Panels.dc.html` (16) | Desktop 1440, 1024, 768: Stats open and Notes open with none; Notes open with notes at 1024 |
| `A-Phone.dc.html` (17) | Phone 390: the same three states |
| `A-Note.dc.html` (18) | The draft note on Shopping (1024, 390), Shopping with no changed rows, and 768 scrolled down |

Art is in `art/` (`g-*.jpg`), rendered from the real components with the R4 diff plus `scratch-gen/addendum.diff`.

## G1 · Stats or Notes open: the row keeps the provenance line

With the switch in the tab bar (R4 D1), the toolbar row under Stats or Notes holds only the panel's provenance line
(`deckStatsCopy.segment.provenance`, `deckNotesCopy.head.provenance`). The row stays, at its shipped size, and the line
is **left-aligned at every width**: both spans drop `md:ml-auto` (they keep `basis-full md:basis-auto`).

When there is no line to show (Notes open with no open notes), `GroupToggle` returns `null`, so there is no empty
bordered strip under the tab bar. All of its hooks run before that return.

| Width | Stats | Notes (notes) | Notes (none) |
| --- | --- | --- | --- |
| 1440 / 1024 / 768 | one provenance line, left | one provenance line, left (drawn at 1024) | no row |
| 390 | one provenance line, left | one provenance line, left | no row |

## G2 · The draft note by view

- **All:** on the caption line as R4 D4. Unchanged.
- **Shopping:** on Shopping's own caption line (`changeListCaption(markedOnScreen)`), right-aligned, reading
  `pending.toolbarNote(markedOnScreen, pendingVersion)` so its count matches the changed rows Shopping shows. With
  no changed rows on Shopping, neither the caption nor the note draws (as today for the caption). The row is
  `flex flex-wrap items-baseline justify-between gap-x-[16px] gap-y-[4px]`; on a phone the note wraps under the caption.
- **Stats and Notes:** no note, as shipped today. The panel replaces the list, and the note belongs to the list's rows.

## G3 · 768 stacked switch: left-aligned

Left-aligned is right (R4c: `md:justify-between` + wrap; a lone wrapped item sits at the line's start).
`r4/art/r4-768-down.jpg` predates R4c and showed it right-aligned; `art/g-768-down.jpg` replaces it.

## Constraints

- No new strings; existing copy keys only. Tokens only (`--fg-faint`, `fg-locked`).
- No control is added or resized, so tap targets are unchanged (44px where R4 set them).
- Desktop and phone are drawn together and ship together.

## Code

`scratch-gen/addendum.diff` applies on top of `../scratch-gen/proposal.diff`, both against main 26e73995.
Two files: `src/components/decks/group-toggle.tsx` (G1) and `src/components/decks/decklist.tsx` (G2).

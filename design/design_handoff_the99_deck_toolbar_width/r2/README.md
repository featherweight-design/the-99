# Deck page toolbar width · R2: under 880 (2026-12-04)

Canvas: https://claude.ai/artifact/HctL7Wn1iux7WeTu2UJ37n (boards 5–7 and `R2 · Main`, below the R1 row). Hugh chose to
hand it off on 2026-12-04. The boards are in this folder too (`R2-Main`, `R2-At-768`, `R2-States`, `R2-Range`, plus
`art/`). Every frame is the real deck page built from main 4603569 (after #3665) with `scratch-gen/proposal.diff`
applied. The before frames are main as shipped. `scratch-gen/HOW.md` says how to rebuild them.

## Source of truth

- Brief (Hugh, 2026-12-04): #3665 built the R1 bands (in `../README.md`) and kept 768 "no worse than main". At 768 the
  md floor gives a 654 px toolbar, the tab well and reading cluster need about 690 px for one line, and the toolbar
  falls back to main's three-line wrap (133 px). Draw 768 and the widths under 880, say where each cluster and the
  note sit, the line count, the tab order and the phone handover. Keep 880 and up as drawn. Same controls and labels.
- Reading of "640 to 879": toolbar widths under 880, so 654 to 879 (windows 768 to 993). A 640 window is under `md`,
  which is the phone layout, drawn unchanged on `R2-Range`.
- Bands are the toolbar's own width (`@container/deckbar`). The window is the toolbar plus 114 px (rail and padding).

## Calls

- **N1 654–699 px: three lines.** Windows 768 to 813. This is the 880 band's rule carried down. Line 1 is the tab well
  (311). Line 2 is the reading cluster (361), which cannot sit beside the well under 692. Line 3 is the act cluster with
  the note at its head (594 of 654). Clusters stay whole and left-aligned, and there is no hairline. 133 px tall: 36 px
  lines (the sort is 40), 10 px between.
- **N2 700–879 px: two lines.** Windows 814 to 993. #3665 drew main's three-line wrap here, though line 1 fits. The
  two-line band's floor moves from 880 to 700 (692 plus room for a third count digit). This is the same drawing as
  1024: the well … the reading cluster, then the act cluster. 82 px.
- **N3 Keep all asking under 700.** The note stands down with Lock cards while the question is open (addendum F3's
  rule). That leaves 194 px spare at 654, where it had 0 (186 + 8 + 460).
- **N4 Why three lines at 768.** No two clusters share a 654 px line: well + reading 692, well + act 925, reading + act
  965 (without the note: 692, 731, 771). Two lines would need shorter labels, which the brief keeps.
- **N5 Phone handover.** At the `md` breakpoint, unchanged: 768 is the last desktop width, and 767 and below are the
  phone's rows (44 px controls, phone labels, no note in the toolbar).
- **N6 1,180 and up.** Unchanged: the 1,320 note line (4 px spare) and Keep all asking at 1,186 (13 px spare).
- Under Shopping, Lock cards and the view well are absent: the reading cluster (277) fits beside the well at 654 and
  the act cluster (470) takes line 2.

## Tab order

DOM order at every desktop width: All, Shopping, Stats, Notes → Keep all → Clear all auto → Lock cards → By type/By
role → sort → view well. The note is text, not a stop. On two and three lines the act cluster draws last
(`order-last`), so Tab goes from the well to the act line, then back up to the reading controls. That is one line back
at 700–1,179 (as #3665 ships) and two lines down at 654–699. The phone is unchanged: the same DOM order, with the view
well drawn at the right of the act row.

## Sizes

| Part | Size |
|---|---|
| Tab well | 311 × 36 (All 65 · Shopping 99 · Stats 60 · Notes 64) |
| Act cluster | 594 × 32 (note 186 · Keep all 12 105 · Clear all auto · 12 163 · Lock cards 116, 8 px gaps) |
| Reading cluster | 361 × 40 (By type/By role 154 · Name · A–Z 113 · view well 74, 10 px gaps) |
| Toolbar | 654 × 133 at 768 · 700 × 82 at 814 · 766 × 82 at 880 · 880 × 82 at 994 · phone 608 × 182 at 640 |

## Files the build changes

`scratch-gen/proposal.diff` is the reference implementation, against main 4603569, and it applies cleanly to b499b75.

| File | Change |
|---|---|
| `components/decks/group-toggle.tsx` | `ACT_OWN_LINE` and `HAIRLINE_ONE_LINE` lose their 880 lower bound (`md:@max-[1180px]/deckbar:…`); new `NOTE_WHILE_ASKING` (`md:@max-[700px]/deckbar:hidden`) on the note while Keep all asks; header comment |
| `scripts/probe-deck-locks.mjs` | T1b gains 880 (two lines). New T1c at 768: three lines, act cluster on the last line, no hairline drawn, and the note hidden while Keep all asks |

## Later

Hugh, 2026-12-04: the Keep all / Clear all auto controls are older UI and want a refresh. Not in this round; a later
round starts from the act cluster, whose width drives every band here.

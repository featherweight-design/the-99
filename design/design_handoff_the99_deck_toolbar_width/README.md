# Deck page toolbar width (R1, 2026-12-04)

Canvas: https://claude.ai/artifact/HctL7Wn1iux7WeTu2UJ37n. Hugh approved R1 on 2026-12-04 ("LGTM"). The boards are in
this folder too (`Main`, `At-1300`, `At-1024`, `Range`, `States`, plus `art/`). Every frame is the real deck page
built from main 0c0b2ce with `scratch-gen/proposal.diff` applied. The before frames are main as shipped.
`scratch-gen/HOW.md` says how to rebuild them.

## Source of truth

- Brief (Hugh, 2026-12-04): at 1300 px the deck page toolbar (`/decks/[id]`, `group-toggle.tsx`) wraps to two rows.
  Stats and Notes joined the tab well and the draft note joined the act cluster, and no handoff drew what happens when
  they don't fit. `scripts/probe-deck-locks.mjs` check T1 caught it. Draw 1300 and 1024 and say what folds, shortens or
  moves into a menu. Desktop only: the phone keeps its own rows.
- Fixture (the probe's): twelve auto cards, a draft at v10 with one change, Lock cards on, All filter.

## Measured (on the render)

| Part | Width |
|---|---|
| Tab well (All 53 · Shopping 2 \| Stats · Notes) | 311 px (Hugh's page: 325) |
| Act cluster: draft note 186 · Keep all 12 105 · Clear all auto · 12 163 · Lock cards 116, 8 px gaps | 594 px |
| Reading cluster: By type/By role · Name · A–Z ▾ · view well | 361 px |
| Whole row with 10 px gaps and the hairline | 1,307 px |
| Toolbar at a 1300 / 1024 window (nav rail and page padding take 114) | 1,186 / 910 px |

## Calls

- **W1 Fit by the toolbar's own width.** A container query on the toolbar (`@container/deckbar`), the way decklist rows
  already fold by their own width. Three bands, desktop only: every class is `md:`-scoped.
- **W2 ≥ 1,320 px: one line with the note.** As shipped. A 1440 window (toolbar 1,326) lands here.
- **W3 1,180 – 1,319 px: one line, the note steps out.** This is the phone's rule (`Draft-Note-Phone`): the caption
  over the list (*the brass rule marks the N rows you have changed*) and each group's *N changed, not yet committed*
  still say the draft. 1300 lands here at 1,113 of 1,186 px.
- **W4 < 1,180 px: two lines, broken between clusters.** Line 1: the tab well, then grouping, sort and the view well
  pushed right by the spacer, as on one line. Line 2: the act cluster, left-aligned, with the draft note back at its
  head. The hairline is not drawn, because the line break divides acting from reading. 1280 and 1024 land here, down
  to `md` (768).
- **W5 What does not change.** No label shortens and nothing moves into a menu. Keep all's question (460 px) still
  replaces the pair and Lock cards. It fits one line at 1300 with 13 px spare, which is why the two-line band starts at
  1,180 and not 1,140. Done keeps Lock cards' 116 px box. Under Shopping, Lock cards and the view well are absent and
  the same bands apply. With Stats or Notes open every list tool steps aside, unchanged.
- **W6 Probe.** T1 keeps asserting one line at 1300, now with the draft note in the fixture. Add T1b: at 1024 and 1280,
  every act control sits on line 2 and every reading control on line 1, tops within 6 px per line. Print the band at
  1440. The old 1280 note ("about 5 px over") is replaced by T1b.

### Answered questions
- Q1 Between 1,180 and 1,319 px nothing on screen names the version (v10). Accepted, as on the phone (recommended).
- Q2 The note line stays at 1,320, so 1440 keeps the note (recommended). Hugh's row measures 1,316, so the margin there is
  4 px. A three-digit All count could wrap one deck at exactly that width. If it shows up, raise the line to 1,340.

## Copy

No new or changed strings.

## Files the build changes

`scratch-gen/proposal.diff` is the reference implementation. It applies cleanly to main 2f67e8c and has no render
hooks in it (those are in `scratch-gen/render-hooks.diff`, for rebuilding the frames only).

| File | Change |
|---|---|
| `components/decks/group-toggle.tsx` | `@container/deckbar` on the toolbar; `DRAFT_NOTE_SHOWS`, `ACT_OWN_LINE` (order-last + basis-full under 1,180), `HAIRLINE_ONE_LINE` |
| `scripts/probe-deck-locks.mjs` | T1b (W6) |

# Deck page toolbar · R4: redesign (2026-12-04)

Canvas: https://claude.ai/artifact/HctL7Wn1iux7WeTu2UJ37n (the R4 row: `R4 · Main`, boards 11–15). Approved by Hugh
on 2026-12-04 ("This LGTM, let's open a PR"). The boards are in this folder too (`R4-Main`, `R4-Desktop`, `R4-Scrolled`,
`R4-Menu`, `R4-Phone`, `R4b-Notes`, plus `art/`). Every "This round" frame is the real deck page with
`scratch-gen/proposal.diff` applied. `scratch-gen/HOW.md` says how they were rendered.

**This replaces the width bands of R1 (`../README.md`) and R2 (`../r2/`), and the R3 pinned-bar round, which was
drawn but never handed off.** R1 and R2 stay in the repo as history; build from this folder.

## Source of truth

- R3 brief (Hugh, 2026-12-04): the pinned tab bar (#3661) overflows at 768: tabs 468 + the mirrored well 325 = 815 in
  a 646 px row. R3 drew a wrap for it; Hugh then called the toolbar "really awkward" after three rounds of fitting
  widths, and asked for a redesign instead. R4 is that redesign, plus two review notes (board 15).
- Hugh's earlier note on R2: the Keep all / Clear all auto controls are "an older UI" that needed a refresh.

## Calls

- **D1 The switch lives in the tab bar.** All · Shopping · Stats · Notes sits in the deck tab bar on Your deck, always,
  never copied. One row (tabs left, switch right) wherever the two fit; when they don't, the switch takes its own row
  starting under "Your deck" (left-aligned, like the phone). No breakpoint: the row is `md:justify-between` and wraps,
  and a lone item on a justify-between line sits at the start. One row down to an ~937 window with Hugh's widths
  (468 + 22 + 325), ~824 with the render fixture (369 + 22 + 311). Phone: its own full-width row under the tabs, as today.
  On other tabs the bar has no switch.
- **D2 The toolbar is two clusters on one line.** Left: `12 auto ▾` and Lock cards (215 px). Right: By type / By role,
  sort, view well (361 px). 596 px needed, 654 available at the 768 floor: one 40 px line at every desktop width. The
  `@container/deckbar` bands (`DRAFT_NOTE_STEPS_OUT`, `ACT_OWN_LINE`, `HAIRLINE_ONE_LINE`, `NOTE_WHILE_ASKING`) and the
  hairline come out. Phone: two rows (12 auto ▾, Lock cards … view well; then grouping and sort), 116 px, one row less.
- **D3 `12 auto ▾`.** The trigger reads `auto.groupCount(n)`, the group headings' own clause. Desktop: the deck ⋯
  menu's anchored panel (`ANCHORED_PANEL_CLASS`, 38 px rows, 200 px; 300 px while asking). Phone: the deck ⋯ menu's
  bottom sheet (`DeckMenuSheet`, head `12 auto`, 50 px rows). Rows: `Keep all 12`, `Clear all auto · 12` (full labels
  at both widths). Clear acts at once and keeps its receipt. Keep all asks inside the panel or sheet (`keepAllConfirm`,
  Keep them / Cancel); Cancel and Back return to the rows. Absent at 0; disabled in Lock cards mode and while any
  auto or lock write runs, as today. Lock cards no longer stands down while Keep all asks (the question is in the menu).
- **D4 The draft note moves to the caption line.** `1 of these differs from v10` sits right-aligned on the line with
  `the brass rule marks the 1 row you have changed`, at every width (the phone wraps it under). vN is always on screen.
- **D5 Phone scrolling.** Scrolling down, the header, the deck tab bar and now the Add a card dock step away; only the
  74 px app tab bar stays (list gets 770 of 844 px; today 703). The first scroll up brings all three back. Focus inside
  the dock keeps it. Same hook (`useHiddenOnScrollDown`, exported from `builder-tabs.tsx`) and 6 px slack. Approved by
  Hugh ("Scroll up with just the two bars LGTM").
- **D6 Tab order.** Tabs → switch → 12 auto ▾ → Lock cards → By type/By role → sort → view well. DOM order is the visual
  order at both widths (no `order-last` any more).

## Sizes

| Part | Size |
|---|---|
| Tab bar | 59 px one row · 103 px stacked · phone 119 px |
| Switch | 311 × 40 in the fixture (325 on Hugh's account) |
| Act cluster | 215 × 32: 12 auto ▾ 91 · Lock cards 116 · 8 px gap |
| Reading cluster | 361 × 40, unchanged |
| Toolbar | one 40 px line from 1440 to 768 · phone 116 px |
| Auto panel | 200 px wide, 38 px rows; 300 px while Keep all asks |

## Copy

No new strings. `keepAllMobile`, `clearAllMobile` and `keepAllConfirmMobile` fall out of use (the sheet fits the full
labels); delete them in the build if nothing else reads them.

## Files the build changes

`scratch-gen/proposal.diff` is the reference implementation against main 782e51e6 (after #3681). It was rendered, not
typechecked or linted.

| File | Change |
|---|---|
| `components/decks/group-toggle.tsx` | the toolbar's `SegmentedSwitch` and the draft note leave; `AutoMenu` replaces `ClearAutoButton`; the spacer moves between the clusters; bands, hairline and `keepAsking` go |
| `components/decks/clear-auto.tsx` | new `AutoMenu` (panel desktop, `DeckMenuSheet` phone, question inside). `ClearAutoButton` is then unused outside tests |
| `components/decks/builder-tabs.tsx` | row `md:justify-between`, wraps (`md:gap-x-[22px]`, no `md:flex-nowrap`); switch slot loses `md:ml-auto`; `useHiddenOnScrollDown` exported |
| `components/decks/builder-shell.tsx` | the switch renders on the deck view always; quick-add dock hides on phone scroll down |
| `components/decks/decklist.tsx` | the draft note joins the All view's caption line |

Also for the build: `PinnedDeckWell` is now the switch itself, so it should take the tablist ids (`DECK_BAR_IDS`)
the toolbar's well owned, and `useToolbarScrolledUnderBar` / `data-toolbar-group` can be deleted. The phone sheet
reuses `DeckMenuSheet`, whose props are named for a deck (`deckName` is the head, `commanderName` the line under it);
rename them or pass the deck name as the sub-line. `scripts/probe-deck-locks.mjs` T1/T1b assert the old bands and need
rewriting to "toolbar is one line at 1300, 1024 and 768".

## Questions (recommendations stand unless Hugh says otherwise)

- **Q1** Under the fit width the Your deck bar is 103 px and other tabs' 59, so switching tabs moves the page 44 px.
  Accept (it is the switch's own row; the phone does the same).
- **Q2** The trigger's words: `12 auto` (existing copy) rather than a new label.

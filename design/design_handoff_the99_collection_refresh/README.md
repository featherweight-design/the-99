# Collection screens refresh · R2 (approved 2026-12-01)

Hugh's ask (2026-11-30): the October collection screens never got the R4 heading sweep (#3390, #3391, #3393). Redraw
them in the current language as a cohesion pass, reusing shipped parts, behaviour and copy unchanged. Priority 1 is
needed before the Dec 5–6 trial; priority 2 follows it. At review (2026-12-01) Hugh added one redesign: Review before
you replace (R2).

Canvas: https://claude.ai/artifact/9udKJYyBq6TnvNiH9qaNHs

## How to read the boards
Every frame is the SHIPPED component server-rendered with the shipped CSS. BEFORE is main as it was (2758827); AFTER is
main with `scratch-gen/proposal.diff` applied in source, so anything not named on a board is exactly as shipped. Each
surface is drawn at 1300 and 390. Open a `.dc.html` from disk (it loads `support.js`). `Main.dc.html` holds the calls
(C1–C9), what changes meaning (M1–M7) and the answered questions.

## Priority 1 (before the trial)
- **P1-Receipt / P1-Receipt-States** (/collection/replace/summary/[id]): each section is a `DeckBox` with a ◆
  `DeckBoxBand` ("Title · N" via `splitBand`), rows on hairlines, the section note and Show all in `DeckBoxFoot` (Q1).
  Title 22, 28 from md; step line tracking 0.06em; 16px phone gutter. The "N names didn't match" line is not drawn
  (owner ruling 11-30); its removal is its own change. Nothing to report and lost receipt change only title/gutter.
- **P1-History / P1-History-Empty** (/collection/history): one `DeckBox` per DAY (shipped grouping kept, Q2), entries as
  hairline rows. Phone: tag + time on line 1, Revert at the end of the figures line (30px button, 44px hit, still outside
  the row's disclosure button). Desktop keeps three columns. Show older changes + the 90-day line close the last box.
  Head = Home's ◆ section head; empty = `ZeroState`. Gutters 16 phone, 34 desktop.
- **P1-Upload**: upload's phone bar becomes the flow's one header (`FLOW_HEAD`: 56px, 16 gutter, ‹ in a 44px slot,
  19px title). Titles at `FLOW_TITLE` (22/28). Choice keeps no phone bar (Q3). Choice cards' warning, ⓘ and
  not-available callouts run the card's full inner width on the phone (R1b).
- **P1-Review** (R2 redesign): for a Replace with its comparison, ONE summary replaces the matched banner, the mini
  stats (desktop: the issue tally panel) and the four tiles: "2,733 → 2,790 cards" (`upload.after`, the choice card's
  figure), a mono line (matched & ready · rows read · N rows will be skipped in warning ink), then leaving / going down /
  going up or new / unchanged as one row of cells. Then the overwrite warning, Decks that will read short, Leaving,
  Going down, Going up or new, the two issue boxes. The issue entry ("N rows were skipped…", View N issues) moves into
  the last issue box's foot; the "Some rows were left out" panel goes. Add, Sync and a first import keep their shipped
  summary. Lists and issue lists are deck boxes; issue rows keep their 3px warning/danger rule; the ◆ bands are --fg
  (M2). Phone header = `FLOW_HEAD`.

## Priority 2 (after the trial)
- **P2-Notices**: Error, Offline and Unsubscribe take the shipped 404's centred notice (21/24 title, 13.5/15 body, button
  24px below) with `DiamondRule` (now exported from zero-state.tsx) over the title. 404 unchanged (the reference).
  Offline/Unsubscribe kickers stay uppercase mono in the accent at 0.06em.
- **P2-Credits**: title 22/28; Get more credits = Home's ◆ head; Purchase history = `DeckBox` with refunds + Terms/Privacy
  in `DeckBoxFoot`, rows inset 16. Read failed changes only by the title.
- **P2-Rule0**: live table title 24/30 → 22/28; closed table title 22 → 21/24 (the notice size). Nothing else.
- **P2-DeckImport**: title 20/28 → 22/28; phone gutter 18 → 16 (entry and parsing); desktop footnote labels 0.16em → 0.06em.

## Source
`scratch-gen/proposal.diff` is the whole source change against main 2758827 (20 files). It is a reference for the
build, not code to apply blindly. `scratch-gen/README.md` is the render recipe (fixtures in `r-cr.tsx`).

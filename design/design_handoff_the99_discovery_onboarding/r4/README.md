# Discovery onboarding · r4 addendum: the tour's step 1 at phone width

Status: **approved by Hugh, 2026-11-29 (creator note R5)**: step 1 on phones, the Commanders tour, the creator note. Launch Dec 6.
Open the boards (`Main`, `Phones`, `Commanders`, `Note`) with `r4/support.js` beside them; the Note board's header previews are
live CSS, the motion as specified below. Verdict and engineering items: `READINESS-r4.md`.

Builds on `r3/` (Tour-Stops T1, FirstRunPhone step 1) and `design-tables/discovery-r3.md` ("Step geometry"). The block it
lights is the public_landing First-Run board as built in Landing 7b (#2708). Measured on main 5c71847 from the shipped
components (`FirstRunChecklist`, `FirstRunStepOne`, `WaysGroup`, `TourCard`).

## The gap

At 390 step 1 lights `[data-step1-controls]`: title to Add cards by hand, now 504 tall. The cutout is 340 × 520 and the
shipped 294 card, docked 100 up, has its top at 450, over Import a deck and Add cards by hand. At 375×667 the card's top is
273, over everything under Paste a list. No scroll fits the whole block beside the card: at 844 the clear band is 424.

## The calls

1. **What it lights, below md:** Upload a CSV's top to the foot of the ways group's first row, Precons I own, at the
   controls column's x and width. The two ways the card names (a file, and Precons I own) and what sits between them
   (Paste a list, How to export, the ways kicker and lead). 275 tall at 375 and 390. Scan your cards, Import a deck and Add
   cards by hand stay under the scrim. md and up: unchanged, the whole card.
2. **Where the card sits:** step 1 in first-run mode docks at `FRAME` (14) above the screen's foot, over the tab bar. Nothing
   in the bar is lit on step 1 and the bar is inert under the scrim. Every other stop, and the dashboard's step 1 (the
   Collection slot, which is in the bar), keeps `phoneDock(navLocked)`. The card itself is unchanged in chrome and copy, less its footnote (footnotes are gone from every tour): 268 tall.
3. **The scroll:** the lit box's top goes to 22, so the cutout (8 of room) sits at 14. Today's offset is 14, which puts the
   cutout at 6.

## How it holds

- **A new row:** rows join the ways group under Precons I own (Scan, Import and Add did), and the light stops at the first
  row, so a new row never enters it. Drawn: a fifth row and a lead line at 375×667, 60 clear.
- **A new line above Precons I own** (How to export, the ways lead) grows the light: 375×667 has 68 to spare, three lines;
  390×844 has 245.
- **A row added above Precons I own** still fits: 36 clear at 375×667.
- **Seven or eight stops:** no footnote, so the card is 268 whatever the count.

## Desktop

1300 is unaffected: step 1 lights the whole card (90, 126, 1182 × 337 with 7b's two-column ways) and the card sits below it
at 477, foot 746, inside 886.

## Build (lane 58)

- `tour-steps.ts` / `first-run-step-one.tsx`: below md the step-1 target's box is Upload's top to the first ways row's foot
  (two registered rects, or a box the step-one card reports). md and up keep the card's box.
- `first-run-tour.tsx`: step 1 (`collection`, first-run mode) passes a dock of `FRAME` below md; the run's body padding
  follows the stop's dock. Scroll offset 14 → 22 for `tour:step-one` (the Credits stop keeps 14).
- `tour-card.tsx` is untouched apart from reading the stop's dock.

## Acceptance: `probe:tour step 1 at 390`

At 390×844 and 375×667, on the bare first run:
- Upload a CSV and Precons I own both inside the cutout;
- cutout foot + 12 ≤ card top;
- card foot = innerHeight − 14;
- Scan your cards, Import a deck and Add cards by hand outside the cutout.

Expected numbers: `step-geometry.md`.

---

# Commanders page tour (r4)

Canvas board `Commanders`. Collection's page tour, on Commanders' place strip: `PageTour` with its own stops and copy.

- **Stops:** 1 Discover tab, 2 Help me choose tab. Slot cutouts (5 of room, radius 14). Desktop card `under` the tab (18
  below the cutout); phone docked at `phoneDock(false)` (86). Stops never navigate.
- **When:** once per account, the first open of any Commanders tab with `uniqueCards > 0`; new `commandersTourSeenAt` in
  `user_prefs` (`page-tours.ts`). With no collection the page is the shipped Nothing to rank yet and the tour stays unspent.
- **Again:** About › Commanders' head gets `Take the tour →` (`?tour=1`), as About › Collection has.
- **No footnotes** on any stop; ✕ named `Close to skip`.

| Stop | Kicker | Title | Body |
|---|---|---|---|
| 1 | `1 of 2 · Discover` | Beyond what you own | Commanders outside of your collection, ranked by how much of their 99 your cards already cover. |
| 2 | `2 of 2 · Help me choose` | Not sure what to build? | Select colors, themes, budget, and bracket to rank commanders that fit for free. Have specifics about the deck you’re building? 1 credit gives you more tailored results. |

Lit (`litAria`): `the Discover tab`, `the Help me choose tab`. Stop copy is Hugh's (R3).

| Frame | Cutout | Card |
|---|---|---|
| 1300, stop 1 | 153, 104, 85 × 49 | 158, 171, 340 × 173 |
| 1300, stop 2 | 232, 104, 132 × 49 | 237, 171, 340 × 214 |
| 390, stop 1 | 88, 74, 93 × 57 | 16, 563 → 758 |
| 390, stop 2 | 172, 74, 134 × 57 | 16, 519 → 758 |

# The creator note, reworked (r4)

Canvas board `Note`. `creator-note.tsx` keeps its container (sheet below md, 640 dialog from md), its foot fade and every
word of `aboutCopy.pageIntro`; the letter is the same sentences, set differently.

- **Band B** (Hugh R4): first run's card fan drawn big (132 below md / 156 from md), front card in `--accent` carrying 99,
  sparks; tokens only, no art. Grab bar and the ✕ (44 round, `rgba(10,8,6,.45)`) sit on it.
- **Head:** Hugh's card, Dogmeat, Ever Loyal (Pip-Boy showcase), art crop as a 56 / 64 face (2px `--surface-rail` ring,
  1px `--border-strong`) overlapping the band by 30. Beside it, 34 / 36 down: the title (display 20 / 24), then the byline
  `**Hugh** · creator of The 99` in body type 13.5 / 14 `--fg-muted`, Hugh semibold `--fg` (R4: the mono kicker over the
  title got lost). Hairline under the head. The card is a copy constant (`creatorNoteCopy.face`). `r4/art/dogmeat-face.webp` is a reference crop only: ship the
  card's own art crop, never a file from `design/`.
- **The letter:** display drop cap (46, `--accent-text`) on the first paragraph. Questions have one treatment (R4):
  paragraph 3 stays one paragraph, italic `--fg` 500, and paragraph 5's quoted questions get the same italic `--fg` 500.
  No `?` bullets. A diamond rule (hairlines and three diamonds) after paragraph 4; "Something for nerds…" pulled out as a
  centred display line (19 / 21) between hairlines.
- **Signature** (Hugh R5: option 1): sign-off italic; `Hugh` in Cormorant Garamond italic 46 with the accent SVG wave
  swash under it; `Creator of The 99` Mono 10 caps `--fg-faint`. No paw beside the name.
- **Corner graphic** (Hugh R5): one big paw print, SVG 58, `--accent` at 85%, turned -16°, at the right of the signature.
- **Header motion** (R5): on open, with the sheet or dialog's own entry, the fan deals itself from a stack on the middle
  card: middle rises 10 and fades in (420), back swings to -14° (520, +60), front to 13° (520, +120), ease
  `cubic-bezier(.2,.8,.2,1)`; the six sparks pop in from 300, 40 apart, with a slight overshoot
  (`cubic-bezier(.3,1.6,.5,1)`, fill both). Then, while open: the front 99 card floats 3 up and 1° over, 5.6 s
  ease-in-out, alternating; each spark twinkles opacity .35 to 1 and scale .7 to 1.1, 2.8 to 4.2 s each, offset.
  Transform and opacity only. `prefers-reduced-motion: reduce` draws the settled band with no motion. Stops on close.
- **Its home: About.** A row under the index line, above the tiles, in `ReportRow`'s shape: Dogmeat face 40, **A note
  from the creator**, `Why I built The 99, and who it’s for.`, press `Read it` opening `NoteDialog` over About. The tour's
  `Read the note ›` still opens it. Drawn at 390 and 1300: `r4/art/about-p.webp`, `r4/art/about-d.webp`.

## Decisions

- Q1. Help me choose's cost: free to rank, 1 credit for Anything else? (Hugh's stop copy, R3). Settled.
- Q2. Hugh's card: Dogmeat, Ever Loyal, Pip-Boy showcase printing (R3). Settled.
- Q3. The band: B (Hugh, R4). Settled.
- Q4. Signature: 1, no paw by the name (Hugh, R5). Settled.
- Q5. Corner graphic: a big paw print (Hugh, R5). Settled.

# Life tracker addendum: What's what at every seat count (account 1, 2026-12-04)

Canvas (Design type): https://claude.ai/artifact/Sm7fUPAs1uu3wSZ2HvBnK8 (Main, Seats-2, Seats-3, Seats-4, Seats-5, Seats-6, Edges).
Status: **APPROVED by Hugh 2026-12-04 (R1).** Builds on `../addendum-whats-what/` (approved 2026-11-22) and replaces its call 6.

## The problem

The guide labels eleven controls with eleven bubbles (148 px wide on a phone) plus a header card, placed by
`guide-place.ts` around the drawn controls. On a phone the strip is a 56 px column between two 155 px panels, so seven
strip labels have to alternate down both sides of it. At 390 × 844 that just fits. On a real phone the board is shorter
(Safari with its bars shows about 390 × 664, so the canvas scales to 0.79 and leaves bars either side) while the labels
keep their size: they pile up, sit 100 px or more from their controls, their leaders cross each other and the strip, and
the header card lands on Dice and Your sheet. Main draws the shipped guide at 3 seats, 390 × 664, beside this round's.
Call 6 said labels never cover a control's cutout; it said nothing about labels, leaders and the header card covering each other.

## The pick: one list card and numbered pins

Chosen over a layout that scales, for three reasons:

1. **There is no room beside the strip for a scaling layout.** Anything placed beside a phone's strip is at most about
   140 px wide, whether it is a label or a card. A label must also sit at its control's height, so seven of them need
   seven slots down a column whose buttons are 46 to 60 px apart. A card only needs one free run, so it can hold the same
   words without crowding.
2. **Pins never cross anything.** A number on the control's own ring needs no leader. That leaves at most four leaders
   (your panel's), and usually one (Life) on a phone.
3. **One rule for every board.** The same rule places the card above a tablet's row strip, beside a phone's column, and
   beside an upright tablet's column, without a table of layouts. Phone and tablet ship together.

## Calls

1. **Pins.** Each strip control carries a numbered pin on its halo ring, on the side facing the card that names it: 22 px
   on a phone, 26 px on a tablet, `--accent` fill, digits in `--bg`, Plex Mono 600 (12 / 14 px), and a 2 px `--elevated`
   ring so it reads over the halo. This is the End turn press's accent-on-ink pairing, so no new token is needed. The pins are
   numbered in drawn order: down a column, across a row. End turn, when it is on someone else's panel, comes next (8).
   Pins are `aria-hidden`, and the card's list carries the order.
2. **The list card.** It replaces the header card. "What's what" (16 px phone, 18 px tablet) and the 44 px ✕ come first,
   then one row per pinned control: the pin and the name on one line (15 px phone, 16 px tablet, semibold `--fg`), and
   under them the control's line at the card's full width (13 / 14 px `--fg-body`). The intro sits last, under a hairline
   (`--border-strong`), in `--fg-muted`. It uses the R1 bubble surface, as before. The list is an `<ol>`, and the ✕ keeps focus.
3. **Callouts on your panel.** Life, End turn, Your sheet and What's on you keep a callout with a leader, in that order,
   when the callout fits by the rule below. One that does not fit is pinned instead and joins the list after the strip.
   On a tablet that is usually none of them. On a phone it is usually all but Life. Callout text goes up to the card's sizes
   (15 / 13 px phone, was 13 / 12; 16 / 14 px tablet).
4. **Arm's length.** No guide text is under 13 px. Names are 15 px or more, and pins are 22 px or more. The phone keeps its short
   lines (`copy[id][2]`) and the tablet keeps its long ones (`copy[id][1]`).
5. **Unchanged:** call 1's scrim, cutouts, halo and surface; calls 2 (what it labels), 3 (once, on first open), 4 (the
   Menu row) and 5 (closing, inert board, motion); decisions Q1 to Q3.

## The placement rule (replaces call 6)

The guide still faces the screen's foot. It measures the drawn controls each time it opens or the board resizes, and it
may use the whole board, including any bars a short screen leaves beside the canvas.

- **G1 · Nothing overlaps.** No label, card or pin covers a cutout that isn't its own, another label, a card or a pin, and
  no leader crosses a cutout that isn't its own, a label or another leader. Every board on the canvas, and every layout in the audit
  below, passes this check (`__wwAudit` in the proposal).
- **G2 · The strip's zone.** The strip and a pin's width either side of it are kept clear: no callout or card goes there.
- **G3 · Callouts first.** In the order Life, End turn, Your sheet, What's on you: the callout takes the free spot
  nearest its control (`placeLabels`) inside your panel, with 8 px to spare. Its leader is straight, from the callout's near edge to the
  ring. A callout that cannot meet G1 there is pinned instead.
- **G4 · The card.** It goes in the free run beside the strip (left or right of a column, above or below a row), on the
  side away from your panel first, centred on the controls it names and clamped to the run. These forms are tried in
  order, and the first that fits is used:
  1. one card with the intro: one column, then two, then three;
  2. the same without the intro;
  3. two cards: rows 1 to k on the left (or above) and the rest on the other side, with the title on the first card if it fits
     and the intro on the second if it fits;
  4. the same three forms with **dense rows**, where the name runs into its line beside the pin;
  5. the list flowing through every free run in reading order (down the left, then down the right), one card per run;
  6. one dense card in the tallest free run, whose list scrolls. Only a phone under about 600 px tall gets this.
- **G5 · Where a pin sits.** On a strip button, the pin goes on the ring at the point facing its card. On any other control,
  it goes on whichever of the ring's eight compass points is nearest its card and clear of every other ring, pin, card
  and callout.

## Audit: every layout

All 18 layouts that setup offers (9 phone, 9 tablet), mid-game from the Menu (badges showing), measured in the real build.
G1 held on every one of them.

| Board | Sizes | Result |
|---|---|---|
| Phone, 9 layouts | 390 × 844, 390 × 740 | roomy rows, two cards (3-side: one two-column card); 5-sides at 740: three dense cards |
| Phone, 9 layouts | 390 × 664 | two cards, dense on most; 5-sides four cards, 5-end three |
| Phone, 9 layouts | 375 × 560 | 3-end: two dense cards; the other eight: one scrolling card (G4.6) |
| Tablet, 9 layouts | 1180 × 820, 1024 × 768, 820 × 1180 | one card (three columns landscape, one column upright) |

## Not drawn

First open. It shows the same rule with fewer controls, because there are no badges until something lands. A partner
panel (its halves stay one Life callout). Desktop (classed as a tablet, the same as Seats-*'s tablet frames).

## Boards

| Board | What |
|---|---|
| Main | The shipped guide vs this round at 3 seats, 390 × 664; the pick and the rule |
| Seats-2 … Seats-6 | Each count's default layout: phone at 390 × 844 and 390 × 664, and tablet at 1180 × 820 |
| Edges | An upright tablet (820 × 1180), a 375 × 560 phone (the scrolling card), phone 3 along one side (a two-column card) |

Files: `*.dc.html` + `canvas.json` (open with the handoff's `../support.js`), `READINESS.md`, `art/ww*.webp` (2×),
`scratch-gen/` (reference only, never import): `proposal.diff` (whats-what.tsx and guide-place.ts against main
d46763b), `build.mjs` / `css.mjs` / `entry.tsx` / `page.mjs` / `fix.mjs` / `stubs/` bundle the real `PlaySurface`, `shot.mjs`
takes the frames (`final.json`) and the audit (`audit.json`).

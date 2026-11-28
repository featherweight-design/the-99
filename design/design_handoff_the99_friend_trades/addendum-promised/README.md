# Addendum: a promised card in the trade picker (approved R2, 2026-11-28)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401), after
`addendum-picker-search/` (#3460). **Nothing locked is reopened**: the sheet, the box, the switch and search, Add, the Wants and Offered
chips, the Spares tab and the askBack box stay as drawn there.

Canvas: https://claude.ai/artifact/F9gMWGVsdT4rvYxw7HMN73 (Main, S1, Y1, Y2, T1). Previews: `previews/*.webp`.

## The problem

When a friend asks for a card and you say yes, that copy is promised. Today the picker still offers it, in that friend's trade and in
every other friend's trade. Ruling (Hugh): show the copy as already committed, don't hide it, and don't let it be added.

## Calls

| # | Call |
|---|---|
| C1 | **Fully promised: a label in Add's place.** "Promised" with a lock glyph, flat: `--fg-muted` text on a `color-mix(--fg-muted 10%)` wash, no border, 7px radius, the press's exact height (32px phone, 28px desktop), so the row stays level. A `<p>`, not a press and not a disabled button. The card's art drops to 50% opacity; the price tag stays. |
| C2 | **One chip, one glyph.** On your side a fully promised card carries one promise chip in the chips row's left half: lock + who ("Ash", or `offeredCount` "2 friends"; on a phone "2 friends" drops the lock so it fits, R11's rule). It is a press (the Offered chip's muted tone). Wants keeps the right half. It never shares a chip with Offered: if the card is still in one of your open offers, that offer moves into the chip's popover (C4) and no Offered chip is drawn. |
| C3 | **Partly promised (you hold 3, promised 1): one tile, no chip.** Add stays a live press and says it: `+ Add · 2 free` ("· 2 free" in mono 10.5px `--fg-faint`). Wants and Offered sit as today. Picked, it reads ✓ In the trade (no count). |
| C4 | **Your view names the friend** on the chip. Its popover is the Offered popover's box (232px, `--surface-raised`, Open › rows) with **one section per list**, each under an inset heading band (`--surface-inset`, 1px `--border`, 6px radius, mono 9.5px uppercase `--fg-muted`, 10px between sections): PROMISED TO, each friend with "Your yes · Nov 26" and Open › (that yes in Request history, To you); then ALSO IN YOUR OFFERS TO (`offeredPop` rows, unchanged) when the card is still in an offer. |
| C5 | **The other friend's view never names anyone.** Fully promised: the same "Promised" label. Partly: `+ Add · 1 free`. No chip, no popover. A yes given to the reader themself reads **✓ Agreed** (`friendPage.spares.chipYours`, the Spares tab's word), the same flat label in `--success` on a 10% wash. |
| C6 | **Order, counts and the box are unchanged.** A promised card keeps its place (wanted first holds); the wishlist line still counts it. The key line under your side gains "promised" (lock glyph) when a promised card is shown. |

Questions, taken as recommended with the approval: **Q1** promised cards keep their place (not sunk). **Q2** a partly promised card of
yours names nobody in the picker; the name shows once the last copy is promised. **Q3** data layer (below).

## Copy (new strings, `lib/copy/trades.ts` unless named)

| Key | Text | Where |
|---|---|---|
| `tradeCopy.promised` | Promised | the label in Add's place (both sides) |
| `friendPage.spares.chipYours` (reuse) | Agreed | with ✓: the friend's yes to you |
| `tradeCopy.free(n)` | · 2 free | after "+ Add" |
| `tradeCopy.promisedTo(names)` | Ash / 2 friends | your chip (`offeredCount` for several) |
| `tradeCopy.key.promised` | promised | key line, your side |
| `tradeCopy.promisedPop.title` | Promised to | popover section heading (uppercase by CSS) |
| `tradeCopy.offeredPop.title` (existing) | Also in your offers to | second section, when it applies |
| `tradeCopy.promisedPop.line(day)` | Your yes · Nov 26 | popover row |
| `tradeCopy.promisedPop.open` | Open › | same as `offeredPop.open` |
| `tradeCopy.promisedAria.yours(card, names)` | Lathliss, Dragon Queen is promised to Ash, so it can't be added. | label's spoken text |
| `tradeCopy.promisedAria.theirs(card)` | Ghalta, Primal Hunger is promised, so it can't be added. | never names who |
| `tradeCopy.agreedAria(card, f)` | Sai, Master Thopterist: Colin already said yes to you. | label's spoken text |
| `tradeCopy.addAria(card, price, free, of)` | Add Dina, Essence Brewer, $0.48 to the trade. 2 of 3 free. | Add, part promised |
| `tradeCopy.promisedChipAria(names)` | Promised to Ash. Show details | your chip |

## Boards

Main (calls, copy, questions) · S1 the press slot's four states at 2×, and one promise as you, Colin and Ash each see it ·
Y1 your spares, promised beside free (desktop, phone) · Y2 the promise popover in sections · T1 Colin's spares: promised, never to whom;
his yes to you reads ✓ Agreed. Frames are scrolled to the picker with the switch and search stuck (S8 of the picker-search addendum).

## How the boards were made

`scratch-gen/gen.py` on top of `scratch-gen/head.py` (the picker-search generator's shell, unchanged); see `scratch-gen/HOW.md`.
Hand-drawn on the default theme's tokens, geometry from the R11 renders and `trade-sheet.tsx`. Prices are placeholders.

# Addendum: card previews in the trade confirm (approved R1, 2026-12-05)

An addendum to `addendum-trade-confirm/` and `addendum-one-sided-confirm/`. **Nothing else locked is reopened** except the
rulings in the table below. It replaces the confirm sheet's 30px thumbnail rows with whole card images, so a player can see the
printing they are adding or removing.

Canvas: https://claude.ai/artifact/CRQZ1PaKngz38PnUCzdVKb (Main, S1, S2). Previews: `previews/*.webp`.
Boards are hand-drawn on the default theme's tokens with the same sheet shells as `addendum-trade-confirm/`;
`scratch-gen/gen_lg.py` runs that round's `gen.py` (on `head.py`) for its helpers: `python3 gen_lg.py <root> --files`.

## The ask

Hugh (2026-12-05, on the shipped "Update your collection" sheet): larger card previews are more helpful when updating.

## Calls

| # | Call |
|---|---|
| L1 | **Whole cards, in a grid.** Add to your collection and Remove from your collection each become a grid of card images (63:88, the app's card radius) in place of the 30px art-crop rows. Phone: 3 to a row; desktop dialog (520px): 4 to a row. Cards are 109px wide at both; 12px column gap, 16px row gap. |
| L2 | **The printing's own card image** (`printings.image_uri`, the card's `image_uri` when the printing has none), so set symbol, frame and art show what you're getting. Foil and etched draw the shipped `FoilMark` glint (12px) on the tile's line; nonfoil draws nothing. |
| L3 | **Under each card:** the name (12.5px, one line, truncates), then set code · number in mono (`RIX · #130`) and the sign, +1 in success or −1 in muted. The full set name and finish move to the tile's spoken name: "Ghalta, Primal Hunger, Rivals of Ixalan #130, nonfoil, add one copy." |
| L4 | **Never a blank card.** No printing image: the card's own image. No image at all: the app's card-shaped missing-art well with the name. A name-only holding (no set, no number) reads `No set listed` (Q1). |
| L5 | **Many cards.** The sheet grows to 48px below the top on the phone and 64px from the window edges on desktop; then head and foot stay pinned and the lists scroll between them, with a fade at the cut edge. `Only your collection changes.` moves into the pinned foot, above Not now / Confirm. |
| L6 | **Unchanged:** head, section labels and counts, read-only tiles (not presses), busy, the failed alert, the receipt toast and Undo, the rows and the D7 one-sided flow. Loading keeps its blank well, now one tile row tall. |

## Question

| # | Question | Answer |
|---|---|---|
| Q1 | A name-only holding's line reads `No set listed`, or stays blank? | `No set listed` (approved as recommended). |

## Copy

| Key | Copy | Where |
|---|---|---|
| `tradeCopy.confirm.printingShort` (NEW) | `RIX · #130` | tile line, set code uppercase |
| `tradeCopy.confirm.noSet` (NEW) | `No set listed` | tile line, name-only holding |
| `tradeCopy.confirm.tileAria` (NEW) | `Ghalta, Primal Hunger, Rivals of Ixalan #130, nonfoil, add one copy` | tile's spoken name; composes `printing` and `plusAria` / `minusAria` |

`printing` and `printingNoNumber` stay, used only in `tileAria`.

## From the screenshot

The shipped Remove rows with empty art and `· # · Nonfoil` were name-only holdings. #3692 already draws those with the card's
own art and the finish alone (on staging and production). If it still shows, it is a build bug, not part of this addendum.

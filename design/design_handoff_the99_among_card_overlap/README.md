# This deck among yours: rank over the value label (R1, 2026-12-10)

Decks › Stats, the **This deck among yours** card (`src/components/decks/lineup/among-card.tsx`). At 390px a tied rank
("tied 5th of 21") ran left out of its 72px column into the strip, over the chosen deck's value label near the right
end and over the strip's top end figure in every position. Found in the build's phone photographs; on main before the
Stats redesign.

Canvas: https://claude.ai/artifact/FRmmd253xtSqakf5LyjsbG (boards The fix, Right end, Middle, Left end). Rendered from
main 234357b with a 21-deck fixture (`scratch-gen/fxa.tsx`).

## Cause (measured)
- Phone grid `74px | 1fr | 72px`, gap 10. Rank is 12px IBM Plex Mono, `whitespace-nowrap`, aligned right by the column's
  `items-end`. "tied 5th of 21" is 101px, "tied 20th of 21" 108px: 29–36px past the column's left edge.
- Desktop column is 110px: every rank of 21 decks fits (108px), so desktop never overlapped.

## The fix (A1–A4)
- **A1** The rank and the median line wrap inside their column at their spaces, right aligned (`whitespace-nowrap` → `text-right`).
  "tied 5th of 21" reads "tied 5th" over "of 21"; "median $1,389" reads "median" over "$1,389".
- **A2** The value label is unchanged (left < 0.2, centred, right > 0.8). At the right end it reaches ≤ 6px past the strip
  into the 10px gap: ≥ 4px clear of the rank (measured 4px at Card draw tied 1st, Deck value 1st).
- **A3** Frame, row order, columns (74/72 phone, 112/110 desktop) and the bar's lo/hi scale unchanged. Desktop wraps only past 99 decks.
- **A4** A wrapped row is 53px against the 52px minimum. No new copy, no new tokens, nothing dims.

| 390, right end | today, label → rank | proposed |
|---|---|---|
| Lands 37, tied 5th of 21 | −5px (over) | 24px clear |
| Card draw 15, tied 1st of 21 | −25px (over) | 4px clear |
| Deck value $2,488.00, median $1,389 | −2px (over) | 4px clear |
| top end figure, any tied rank | −19 to −26px | 10px clear |

## Decision log
Locked: A1 (rank wraps in its column, not the label moved: moving the label leaves the rank over the end figure),
A2, A3, A4, no copy change.
Tentative: none. Approved R1 by Hugh 2026-12-10 11:53 AM MT.

## Build
`proposal.diff` (src/components/decks/lineup/among-card.tsx, one class change + comment). Boards: Main, Right, Middle, Left (.dc.html, art/ao-*.webp); rebuild per scratch-gen/HOW.md.

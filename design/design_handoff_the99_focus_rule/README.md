# Focus rule for small controls (R1, 2026-12-11)

A press on a small control with a finger or mouse left a large accent ring on it. Fixed once on card details' combo
lines (#3869); Hugh then found it on the deck name under a combo partner in card details. This round sets one rule
for every control: what a pointer press draws, and where keyboard focus draws its ring by control class.

Canvas: https://claude.ai/artifact/KGRAhgUrNPTXNVhKKyRvR1 (boards The rule, Small text, Icon button, Chip, Tile,
Rows and segments, Fields and buttons, Dark and light surfaces). Rendered from main 007834cf and from the proposal
with the shipped components, phone 390 and desktop 1300, Low Sun plus Phyrexia and Ixalan.

## Cause (measured on main)
- The deck name (`combo-where-line.tsx`, 10px mono) gets its 44px hit from `-my-[15px] py-[15px]` and draws its ring
  on `active:`. A press rings the whole padded box: 152×51 round 17px of words, over the partner names above and below. (#3872, merged during this round, already removed the press ring;
  the proposal moves the hit into a pseudo-element so the keyboard ring hugs the words.)
- Two more pointer rings: the deck Combos sheet's near-combo row (`active:`) and a friend's Spares tile (bare `focus:`,
  which also rings when the sheet hands focus back after a tap).
- Four classes ring the focused box instead of what's drawn: the feed ✕ (48×48 on a 13px glyph), quick-filter chips
  (the 44px box, square, clipped to two bars by the phone scroller), the precon tile (rings only the set name), and the
  deck name (the 44px hit).
- Not a cause: a sheet returning focus with `el.focus()` after a tap draws no ring in Chromium (`scratch-gen/fv.mjs`).

## The rule

| Control class | After a pointer press | Keyboard focus |
| --- | --- | --- |
| Small text button or link | none | 2px accent ring hugging the words, 2px off, radius 3; the 44px hit is a pseudo-element |
| Icon button (no drawn box) | none | 32px square centred on the glyph, radius 8, both widths (−6px offset in the 44px phone box, 0 on the 32px desktop box) |
| Icon button (bordered) | none | its border, 2px off |
| Chip | none | the drawn pill, 2px off, fully rounded; never the 44px box |
| Segment | none | the segment, 2px off; 2px inside a scrolling well (shipped) |
| Row | none | the row, 2px off, radius 6; desktop rows keep 8 (shipped) |
| Tile | none | the tile's edge, 2px off, its radius; drawn by the tile, never the name |
| Button (bone Primary, Ghost) | none | 2px off; on bone, a dark 2px gap, never on the bone |
| Text field | the field's look (exception) | the field's look: accent border + 3px accent halo at 16% |

Calls:
- **F1** A pointer press draws no ring on any control. Only `:focus-visible` rings; never `active:` or a bare `focus:`.
  Guard: `src/components/ui/focus-rule.test.ts`.
- **F2** Text fields are the one exception (typing follows; browsers ring every field focus). Unchanged.
- **F3** One ring: 2px solid `--accent`, 2px off the drawn edge, following its radius. Inside only where clipped, on a dark fill.
- **F4** The ring goes on what's drawn, never the hit area. Hits past the drawn shape are pseudo-elements.
- **F5** Scripted focus rings only after a keyboard press (feed ✕ `data-ring`, shipped).
- **F6** Dark and light surfaces, below.
- **F7** Waiting and unavailable unchanged: waiting rings at full accent beside the busy edge, never dims; unavailable
  is native `disabled` at 0.5, takes no focus, no ring.

## Ring colour on dark and light surfaces (needs 3:1)

| Theme | --accent | --bg | --surface | --elevated | bone (--fg) |
| --- | --- | --- | --- | --- | --- |
| Low Sun | #CF8745 | 6.45 | 5.94 | 5.27 | 2.35 |
| Neon Rain | #FF4D9A | 6.18 | 5.72 | 5.12 | 2.53 |
| Ixalan | #A3C445 | 9.42 | 8.53 | 7.42 | 1.58 |
| Phyrexia | #52827A | 4.51 | 4.25 | 3.89 | 3.38 |
| Eldraine | #AE88E6 | 6.78 | 6.22 | 5.49 | 2.14 |
| Kaldheim | #6C97DB | 6.30 | 5.54 | 4.56 | 1.91 |

All six themes are dark; the light surfaces are the bone button and card art. So the ring always stays outside them on
the dark ground, with the 2px offset as a dark gap. No new colour or token.

## Exceptions (flagged)
- **E1** Text fields (F2).
- **E2** A friend's Spares tile stays ringed while its sheet is open: an open marker, not focus. Only its focus ring moves to `focus-visible`.
- **E3** The filter panel's search field draws a 2px outline, not the halo (shipped: focus never leaves it while the panel is open).
- **E4** Segments in a scrolling well ring 2px inside (shipped).
- **Q1 (open)** A focusable held press dimmed with `aria-disabled` at 0.5 dims its ring too. Rare; recommend leaving it.

## Surfaces
In the proposal: card details deck name, deck Combos sheet row, friend Spares tile, feed ✕, quick-filter chips, precon tile.
Sweep (same fix, follow-up): arrival strip link and precon pick receipt link (padding hit), I got it receipt text press and
What's new Show button (44px-tall ring on 13px words), tour card ✕ and Commanders hide (44px ring on a glyph).

## Build
`proposal.diff` against main (drawn on 007834cf, applies on cac05b76): 6 component files, `feed/dismiss.test.tsx` and the
guard test `ui/focus-rule.test.ts`. This PR commits the rule itself: `docs/agents/focus-rule.md` and its AGENTS.md bullet.
Boards: `boards/*.dc.html` (art in `art/`), made by `scratch-gen/gen.py repo`; how the frames were rendered: `scratch-gen/HOW.md`. Out of scope and untouched: hover, pressed (`active:`) fills, every control's size and position (hits
keep their size; only where they are drawn from moves).

## Decision log
Approved R1 by Hugh, 2026-12-10 7:03 PM MT: F1–F7, the class table, E1–E4. He confirmed the aim: no ring on a click or tap,
especially on phones; keyboard and screen-reader focus keep it. Fields keep their look on a tap (keyboard opens).
Open: Q1 (recommend leaving it). Not in this round: Android's own tap highlight (`-webkit-tap-highlight-color`), offered as a follow-up.

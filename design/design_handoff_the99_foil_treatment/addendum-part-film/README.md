# Addendum: foil film on part-foil stacks (R1, approved 2026-12-11)

Status: **R1 approved by Hugh 2026-12-11** ("LGTM"). Canvas: https://claude.ai/artifact/YDuDD9uRevRhxiJkL49qCT (boards Main, Collection).
Boards rendered from main 65845729 with `proposal.diff`; "Today" is main as it stands. Phone 390 and desktop 1300.

## The ruling

The film says: **the art you are looking at is a foil copy you hold.**

- A surface that stands for **your copies** of a printing (Collection, card details) draws the film once ANY held copy of
  the drawn printing is foil (`heldFoilFinish`).
- A surface that stands for **a deck's slot** (deck tile, deck hover preview) draws it only when EVERY held copy of the
  drawn printing is foil (`soleFoilFinish`). A slot holds one copy and nothing records which, so a film over a part-foil
  stack would claim "this deck uses my foil". Part foil there shows the tally (`✦1`) alone, which #3845 already draws on
  deck tiles and deck list rows.

This replaces the "Mixed" rule (no film) and audit G8 in `foil-treatment.md`, and amends token foil (#3873) T5 for the
Collection token tile.

## One rule per surface

| Surface | Film draws when | Part foil (1 of 3) | All foil | No foil | vs main |
|---|---|---|---|---|---|
| Collection grid and rows | any held copy of the drawn printing is foil, over its own art | film + ✦1 | film + ✦ | plain | **Changes**: part foil gains the film |
| Card details (and its phone peek, neighbor plates) | any held copy of the shown printing is foil | film, ×3 ✦1 | film, ×3 ✦ | plain | unchanged (#3871) |
| Deck tile (Card view) | every held copy of the drawn printing is foil | no film, ✦1 | film + ✦ | plain | unchanged, now a stated rule |
| Hover preview (desktop) | the rule of the row it opens from | Collection row: film. Deck row: none | film | plain | **Changes** on Collection rows only |
| Deck list rows (no art of their own) | the row draws no film; its preview is the row above | ✦1 | ✦ | nothing | unchanged (#3845) |
| Tokens | Collection tile: Collection rule. Details: details rule. Deck Tokens box: deck rule | tile film + ✦1, details film | film | plain | **Changes**: Collection token tile (amends #3873 T5) |

## Calls (approved R1)

- R1 Collection: any foil copy of the drawn printing. The tile is the door to card details, which already opens a part-foil stack with the film (#3871); tile and details now agree.
- R2 Only the drawn printing's own foil. A foil copy in another printing gives `✦1` and no film, under either rule.
- R3 Decks: all foil only. The deck tile draws the printing the deck uses (G5) and a slot holds one copy without saying which; all foil is the one case where the film is sure.
- R4 The tally carries part foil on deck surfaces; no new mark (shipped #3845, `foilTallyOf`, tooltip "1 of your 3 copies is foil.").
- R5 Hover preview follows the row it opens from. Card details and its peek/neighbor plates keep #3871's rule.
- R6 Tokens take the same split. Collection token tile: Collection rule. Token details: unchanged from #3873. A deck's Tokens box tile: deck rule; it records no finish yet, so it stays plain.
- R7 Everything else stands: film only over the printing's own art; reduced motion, reduced transparency and forced colors follow the shipped rules; etched when every foil copy is etched. No schema change, no new copy.

## Build (one sentence)

In `cardArt` (`src/lib/collection/browse.ts`) swap `soleFoilFinish` for `heldFoilFinish`, and leave
`src/lib/decks/printings.ts` on `soleFoilFinish`, so no deck file changes. The Collection grid film, the rows' hover
preview, the Collection neighbor plate and a pick's list patch all read `cardArt`. When token foil (#3873) is built, the
Collection token list card takes `heldFoilFinish` too.

`proposal.diff` (vs main 65845729): the swap, doc comments in `browse.ts`, `foil-tally.ts` and `quick-filters.ts`, and
one `browse.test.ts` case pinning part foil, etched part foil, all foil, none, and no own art. Not run locally (repo rule).
Side note in the diff: `foilTallyOfCounts`' no-count fallback (`c.foil` with no `foilCopies` yet) can show a lone glint for
a part-foil stack until the list's counts arrive; the next list read brings the count.

## Files

- `Main.dc.html`, `Collection.dc.html`, `canvas.json` (from `scratch-gen/gen.py repo .`), `art/pf-*.webp` + `sizes.json`.
- `proposal.diff`.
- `scratch-gen/`: render rig (HOW.md, entry.tsx with `FIX.rule` sole|held, specs2.json, mk.py crops, build/css/page/shot.mjs, stubs).

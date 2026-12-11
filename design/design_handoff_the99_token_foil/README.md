# Handoff: mark tokens as foil (R1, 2026-12-11; R1b 2026-12-11)

**R1b (this PR's update):** a part-foil token now gets the foil film in details, as part-foil cards do since #3871; Q1–Q3 settled; Details boards redrawn.

Status: **R1 approved by Hugh 2026-12-10 ("LGTM")**; R1b ruling by Hugh 2026-12-11 (part-foil tokens get the film in details). Q1–Q3 settled below. Canvas: https://claude.ai/artifact/UcgiWTWahp44wDorWrHMSe (boards Main, Sheet, Tiles, Details).
Details board rendered from main cac05b76 (with #3871) plus `proposal.diff`; Main, Sheet and Tiles boards from main 007834cf (unchanged by #3871: the grid's film rule did not change). Phone 390 and desktop 1300 on every board.

## What changes

Tokens get the card Edit copies foil split, nothing new. The token line in Edit copies takes the card's Foil control; a foil
token then reads on its tile, row and details exactly as a foil card does.

## Decision log

### Locked (Hugh's brief)
- L1 Tokens reuse the card foil control (Edit copies Foil chip + count dropdown), not a new control.
- L2 Phone 390 and desktop 1300 in the same PR.
- L3 Only new word is "foil"; no new tokens or type.
- L4 Unmark sets the owned count to 0.
- L5 Unavailable dims to 0.5; waiting never dims.

### Calls (approved R1)
- T1 Entry point is the card's: tile or row opens token details (shipped); `Edit copies` on the In your collection line opens the sheet (shipped). No new press on the tile.
- T2 The token line takes `AddLine`'s finish chip (drop the `line.kind === "token"` exclusion). x1: `◆ Foil` toggle. x2+: unlit chip is the count dropdown (FilterPanel single choice; phone sheet "How many are foil?"), bare counts 1..N. Fewer than all splits to a foil line right under it (`editSetFinish`, shipped moved-from note); all N turns the whole line; a lit Foil rejoins. Printing chip stays off for tokens.
- T3 Finishes come from `token_printings.finishes`. No foil printing: chip unavailable at 0.5, title "no foil printing" (shipped). A "No printing recorded" line offers Foil (Q2, settled: keep).
- T4 Save stays Instant (press registry row "Edit copies Save (token)"). The optimistic reopen carries the finish split (`optimistic.finishes` -> `reopenEdited`), so details show the new tally at once. Toast unchanged: "Saved. Treasure ×3." + Undo; Undo restores the finish split. Refusal rolls back count and foil.
- T5 Display reads the card rules. Tile and row (`foil-tally.ts`, `soleFoilFinish`, unchanged): glint alone when every copy is foil, glint + count when some are; film only when every copy of the drawn printing is foil. Details (`faceFilm` -> `heldFoilFinish`, #3871): film over the art whenever ANY held copy of the shown printing is foil, so part foil and all foil both get it, etched when every foil copy is etched. Details: the tally draws beside the count on the In your collection receipt (tokens have no You own field / owned line); tooltip "1 of your 3 copies is foil."
- T6 Unmark sets every hand row of the token to 0, both finishes: foil goes to 0. A later "I have one" marks 1 nonfoil; the old foil is not remembered. Remove lists each finish line to 0.
- T7 Press classes: Foil toggle, count pick, rejoin = Instant (staged, registry row "Edit copies Foil chip, foil split, rejoin"; extend its surface to tokens). Save, Remove = Instant (row "Edit copies Save (token)"; add "carries finish"). Tile open = Waits (unchanged). No Design or Heavy press.
- T8 No new copy strings.

### Questions (settled R1b, 2026-12-11)
- Q1 **Settled: part foil gets the film in details, as cards do.** Hugh's ruling after #3871 shipped the film for part-foil cards (Photosynthetic Physician, 3 copies, 1 foil). Treasure ×3 with 1 foil opens with the film over the art beside `×3 ✦1`. Tile and row keep the grid rule (film only when every copy of the drawn printing is foil), which #3871 left as is.
- Q2 **Settled: keep Foil on a "No printing recorded" line.** The player knows the copy is foil and no printing can say otherwise; the copy counts in `token_hand_counts.foil_quantity`. It draws no film (no printing, no art of its own).
- Q3 **Settled: the toast stays "Saved. Treasure ×3."** A save that only moves the finish says what any save says, as cards already do. Undo restores the finish split.

### Checked beside it
- All foil: film + `×3 ✦`, unchanged.
- No foil: no film, `×3`, unchanged.
- Right after Save (1 foil): the optimistic reopen carries the split, so the film and `✦1` show at once, with the toast.

## Engineering flag: migration needed (yes, per token)

- `token_hand_printings`: add `finish text not null default 'nonfoil'` (check nonfoil|foil|etched) and put it in the primary key.
- `token_hand_counts`: add `foil_quantity integer not null default 0`, check `0 <= foil_quantity <= quantity` (copies with no printing named).
- Additive; every existing row reads nonfoil; no backfill. `token_ownership` / `token_printing_holdings` (upload, precon) stay nonfoil: CSV foil import is out of scope.
- Readers/writers to follow: `loadTokenEditSheetData` (`ownedByFinish`, holdings with finish), `tokenLineOf` (in the diff: printings keyed by finish + token-wide `foil`), `applyTokenLines` + Undo hand rows (finish), `assembleTokenDetail` printings: `finishes` by finish and `hasOwnArt` (in the diff; `faceFilm` reads both, so without them no film draws), held groups carry `foil` (`loadHeldTokenPrintings` reads it from the hand rows); the list's `foilCopies` then comes through `toListCards` / `foilCountsOf`, unmark in `hand.ts` (zero both finishes).

## Out of scope
Scan surfaces, token prices, deck tokens (the deck tile's mark press is unchanged; T6 says what its unmark does to foil), CSV foil import.

## Files
- `proposal.diff` (vs main cac05b76): add-line.tsx, edit-sheet.ts, catalog-read.ts (types), edit.ts (types), edit-copies-sheet.tsx, edit-copies-host.tsx, card-detail-provider.tsx, card-detail-blocks.tsx, and R1b: tokens/detail.ts (printing finishes + hasOwnArt), tokens/deck-printings.ts (held groups carry foil). Not typechecked in the repo; server write path not in the diff.
- Boards `Main/Sheet/Tiles/Details.dc.html` + `canvas.json` (from `scratch-gen/gen.py repo .`), `art/tf-*.webp`.
- `scratch-gen/`: render rig (HOW.md, entry.tsx, specs, make_art.py, build/css/page/shot.mjs, stubs).

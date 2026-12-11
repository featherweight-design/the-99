# Handoff: mark tokens as foil (R1, 2026-12-11)

Status: **R1 approved by Hugh 2026-12-10 ("LGTM")**; Q1-Q3 stand as drawn. Canvas: https://claude.ai/artifact/UcgiWTWahp44wDorWrHMSe (boards Main, Sheet, Tiles, Details).
Rendered from main 007834cf plus `proposal.diff` (UI and types only). Phone 390 and desktop 1300 on every board.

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
- T3 Finishes come from `token_printings.finishes`. No foil printing: chip unavailable at 0.5, title "no foil printing" (shipped). A "No printing recorded" line offers Foil (Q2).
- T4 Save stays Instant (press registry row "Edit copies Save (token)"). The optimistic reopen carries the finish split (`optimistic.finishes` -> `reopenEdited`), so details show the new tally at once. Toast unchanged: "Saved. Treasure ×3." + Undo; Undo restores the finish split. Refusal rolls back count and foil.
- T5 Display reads the card rule (`foil-tally.ts`, `soleFoilFinish`): glint alone when every copy is foil, glint + count when some are; film over the art when every copy of the drawn printing is foil. Details: the tally draws beside the count on the In your collection receipt (tokens have no You own field / owned line); tooltip "1 of your 3 copies is foil."
- T6 Unmark sets every hand row of the token to 0, both finishes: foil goes to 0. A later "I have one" marks 1 nonfoil; the old foil is not remembered. Remove lists each finish line to 0.
- T7 Press classes: Foil toggle, count pick, rejoin = Instant (staged, registry row "Edit copies Foil chip, foil split, rejoin"; extend its surface to tokens). Save, Remove = Instant (row "Edit copies Save (token)"; add "carries finish"). Tile open = Waits (unchanged). No Design or Heavy press.
- T8 No new copy strings.

### Questions (settled as drawn on approval)
- Q1 Part foil on one printing draws glint + count, no film (the cards' G8 rule). The brief's "part-foil stacks show both" is read as mark + count. Film too would change cards as well.
- Q2 Foil on a "No printing recorded" line: keep, or require a printing first?
- Q3 A save that only moves the finish still toasts "Saved. Treasure ×3." Keep?

## Engineering flag: migration needed (yes, per token)

- `token_hand_printings`: add `finish text not null default 'nonfoil'` (check nonfoil|foil|etched) and put it in the primary key.
- `token_hand_counts`: add `foil_quantity integer not null default 0`, check `0 <= foil_quantity <= quantity` (copies with no printing named).
- Additive; every existing row reads nonfoil; no backfill. `token_ownership` / `token_printing_holdings` (upload, precon) stay nonfoil: CSV foil import is out of scope.
- Readers/writers to follow: `loadTokenEditSheetData` (`ownedByFinish`, holdings with finish), `tokenLineOf` (in the diff: printings keyed by finish + token-wide `foil`), `applyTokenLines` + Undo hand rows (finish), `assembleTokenDetail` printings `finishes` record (the list's `foilCopies` then comes through `toListCards` / `foilCountsOf`), unmark in `hand.ts` (zero both finishes).

## Out of scope
Scan surfaces, token prices, deck tokens (the deck tile's mark press is unchanged; T6 says what its unmark does to foil), CSV foil import.

## Files
- `proposal.diff` (vs main 007834cf): add-line.tsx, edit-sheet.ts, catalog-read.ts (types), edit.ts (types), edit-copies-sheet.tsx, edit-copies-host.tsx, card-detail-provider.tsx, card-detail-blocks.tsx. Not typechecked in the repo; server write path not in the diff.
- Boards `Main/Sheet/Tiles/Details.dc.html` + `canvas.json` (from `scratch-gen/gen.py repo .`), `art/tf-*.webp`.
- `scratch-gen/`: render rig (HOW.md, entry.tsx, specs, make_art.py, build/css/page/shot.mjs, stubs).

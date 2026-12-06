# States: note presses and the Edit copies foil split

Frame keys are under `art/` at `-390` (phone) and `-1300` (desktop; notes cropped to the panel, the sheet cropped to its 480 side).

## Notes

| Frame | Call | Scene | What draws |
|---|---|---|---|
| `nm-beat` | N1 | Mark done pressed, reply held, under 600ms | Box filled ✓, text `--fg-faint`, date `done Dec 5`, still in the open list |
| `nm-moved` | N1 | After the beat, reply still held | Row gone from the open list, `▸ Done (3)` closed |
| `nm-movedopen` | N1 | Done open when pressed | Row at the top of Done, `done Dec 5` |
| `nm-reopen` | N2 | Reopen in an open Done, reply held | Row back in the open list at its creation place, `Done (1)` |
| `nm3-markrefused` | N3 · W3 | Mark done refused | Row back in its open place, `Done (2)`, `MutationError` *We couldn’t mark that note done. Try again.* under it |
| `nm3-reopenline` | N3 · W3 | Reopen refused, Done still open | Row back in Done with the line *We couldn’t put that note back. Try again.* under it |
| `nm3-reopenrefused` | N3 · W4 | Reopen refused after the reader closed Done | Row back inside the closed Done; `DeckRefusalToast` title *We couldn’t put that note back. Try again.*, detail *“Swap Sol Ring for the foil once…”* |
| `nm4-delconfirm` | N4 | × (desktop) / ⋯ › Delete (phone) | Floating `DeleteConfirm` pane, 224 wide, hung from the trigger |
| `nm4-delpress` | N4 | Delete pressed, reply held | Pane closed, row gone, no *Deleting…* |
| `nm4-delrefused` | N5 · W3 | Delete refused | Row back in its place with *We couldn’t delete that note. Try again.* under it |

## Edit copies

Ghalta, Primal Hunger: ×3 RIX #130 non-foil and ×1 CMM #286. In `ef4-join`, it's ×3 non-foil and ×1 foil of RIX #130.

| Frame | Call | What draws |
|---|---|---|
| `ef4-ask` | S1 · S7 | `◆ Foil ▾` on the ×3 line, a plain toggle on the ×1 line. The foot is *Remove from collection* · *Save*, side by side |
| `ef4-open` | S1 | Desktop popover / phone sheet *How many are foil?*, rows 1 2 3 |
| `ef4-split` | S2 · S3 · S6 · S7 | ×2 non-foil `−1`; foil ×1 directly under it with the glint and *was RIX · #130 · nonfoil · your 1 copy goes with it*. Band above the foot: *+1 · −1*. Save is on |
| `ef4-join` | S4 | Fold notice, foil line ×2 with the moved-from note, source `−1` |
| `ef4-back` | S5 | Rejoined at ×3, no notes, no band, Save off |

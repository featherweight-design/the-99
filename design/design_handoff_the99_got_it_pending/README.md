# "I got it" pending without dimming

Addendum to `design_handoff_the99_pending_presses/` (R3, approved 2026-12-05). Canvas: https://claude.ai/artifact/95GKQtgYDVzdyrSqjjBiGG. Boards: Main (the rule, close-up, six themes), Deck (Shopping row) and Cart (all-decks cart line), drawn at phone 390 and desktop 1300 for before, waiting, answered and refused. Open any `.dc.html` from disk.

Every frame is rendered from main's own components (base cdb1eba) with `scratch-gen/proposal.diff` applied. The fixtures only set the data; the waiting, answered and refused frames drive the real flow (tag → Add → Esc, then the held `markBought` answers).

## Why

#3766 shipped I got it as Waits with one exception, recorded in its Design review and in `docs/agents/press-registry.md`: while the write is out, the deck row dims to 0.6 (`decklist-row.tsx`) and the buy tag drops to 0.75 and reads `adding…` (`buy-tag.tsx`). The dim broke the pending-presses rule (P2, P5: nothing below full opacity, no label swaps), but it was doing a job: the confirm can close before the answer, and a tag that looked at rest could be pressed again and add the copy twice. This addendum keeps that job and drops the dim.

## The waiting state (G1–G6)

- **G1 The tag holds its open look and draws the busy edge.** From the Add press until the answer, after the confirm closes too: the tag keeps `WASH.open` (the 24% wash it wears while its confirm is up, A7) and draws `BusyEdge` (`ui/pending-mark.tsx`) along the plate's foot. The plate carries `BUSY_HOST`. Full opacity. It takes no press (`aria-busy`, `aria-disabled`, as shipped), and drops its hover and press washes, so it never reads as at rest.
- **G2 The words stay.** The plate keeps `buy · $2.89`; the `adding…` swap in `Tail` goes. The tag's description gains a visually hidden "Adding to your collection." while pending.
- **G3 The row keeps its hover ground** (`--elevated-hover`, the A7 ground) until the answer. No opacity. The name, the ✕ and every other row stay live.
- **G4 Refused after the confirm closed.** The edge stops, the tag is at rest and pressable again, and a `MutationError` goes under the row (error placement W3: the row is back in its place). It replaces the shipped `DeckRefusalToast kind="got-it-away"`. The line clears on the row's next press. A refusal while the confirm is still up stays in it, on its banner (W1), as shipped.
- **G5 The answer**, as shipped: the row leaves into its held slot and the receipt is the deck toast (closed early) or the modal (still open).
- **G6 The cart line** (`cart/cart-line.tsx`, `cart/cart-got-it.tsx`) draws the same tag. Cart rows have no hover ground, so only the tag changes. Its refusal (was the cart's toast) is a line under the whole row: on a phone the row wraps to take it, from `xl` it is the grid's second row spanning every column.

## Proposal diff (`scratch-gen/proposal.diff`)

- `buy-tag.tsx`: `Tail` loses its `pending` prop and the `adding…` swap. `PressableTag` draws `WASH.open` for `pending`, adds `BUSY_HOST` to the plate, renders `<BusyEdge busy={pending}>` and the hidden `gotItCopy.row.pending`, and drops the 0.75 opacity. The A9 `disabled` opacity is left alone (Q1).
- `decklist-row.tsx`: the 0.6 opacity goes; the row's A7 ground holds while `gotIt.pending` has the card; `gotIt.refused` draws a `MutationError` under the row.
- `got-it-context.tsx` / `got-it.tsx`: `refused: ReadonlyMap<oracleId, "stale" | "failed">` replaces the away toast; `open` clears the card's entry.
- `cart-got-it.tsx` / `cart-line.tsx`: the same `refused` map, and the line under the row.
- `i-got-it.ts`: `row.pending` becomes the spoken "Adding to your collection."; new `row.refused(answer)`.

## Copy

See `got-it-pending · copy strings.ts`. Two strings, both for /copy-review. `gotItCopy.away.detail` is no longer drawn.

## Questions

- **Q1** Out of this brief's scope, on the same tag: while an Undo of the card is out (A9 `disabled`), the tag still drops to 0.45. Should it take the G1 look in a follow-up?

## Not changed

The confirm sheet's layout, the deck toast's copy, and every other press.

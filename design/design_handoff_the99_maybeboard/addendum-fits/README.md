# Maybeboard: send from Find a deck for it (addendum, approved R1b 2026-12-19)

Board: `Fits.dc.html` (art in `art/`). Every frame is Find a deck for it's view (`FitsViewDrawing`) from main abf18783, drawn
from a fixture (`scratch-gen/entry.tsx`) in the Kamigawa theme. TODAY frames are main as is. PROPOSED frames are main with
`scratch-gen/proposal.diff` applied, at phone 390 and in the desktop card details pane (500px, the view's `md:left-[320px]`
slot in the 820px dialog). `proposal.diff` is a reference, not code to apply: it wires the press through props only, with
no server action. The fixture's `onMaybe` and `maybeFor` stand in for the real state.

Ask (Hugh, 2026-12-19): from Find a deck for it, send the card to a deck's Maybeboard instead of the 99.
R1b (Hugh's notes on R1): no line under a sent row saying where the card went, because the lit button says it. No
`Open the deck →` after a list send, because the deck's name already links to the deck.

## Calls

- **M1 A third press on each read row: `Send to Maybeboard`.**
  - It is card details' Maybeboard button as shipped (`card-modal-maybe.tsx`): `MaybeMark` at 15 and the same words
    (`maybeCopy.send`).
  - It sits in the row's action group (`read-row.tsx`). On phones it takes its own full-width line under Swap in and Add
    only (`col-span-2`, 44px). On desktop it is third in the row (32px).
  - Its edge is `--border`, quieter than Add only's `--border-strong`, so Swap in still leads.
- **M2 Same select and unselect as the pair** (`RowAct` gains `{ kind: "maybe" }`).
  - Pressed, it lights in card details' lit look (`--accent` edge, an 18% accent wash, `--accent-text`) and reads
    `On the Maybeboard` (`maybeCopy.onBoard`).
  - Swap in and Add only go unavailable (native `disabled`, 0.5).
  - The cut line keeps `CUT {card}` and drops its note. No other line is added.
  - Pressing it again takes the card back off (`unparkCard`), and the row returns to rest.
  - A Swap in or Add only on the row makes it unavailable the same way, as the pair does to each other.
- **M3 Every deck that could take it** (`fits-rows.tsx`).
  - Each row gets the quick-add bar's Maybeboard square just before Add: a ghost `MaybeMark` (16) square, 44px on phones
    and 32px on desktop, `--border` edge, `title` and `aria-label` from `maybeCopy`.
  - Sent, the square lights (same lit look) and Add goes unavailable. No note, and no `Open the deck`.
  - Pressing the lit square takes the card back off.
  - A row whose Add was used (its `noteFor` stamp) draws no square.
- **M4 No copy, no credit, no toast.**
  - The Maybeboard never claims a copy, so both presses show with or without a free copy (the to-buy rows too).
  - The presses are Instant: optimistic, lit within a frame (the Maybeboard's other presses' class).
  - A refusal rolls back and shows the row's own `MutationError` line (W3). Never a toast.
  - Data: a new source `fits` in `MAYBE_SOURCES`, with one migration widening the `source` check constraint (as 0301 did
    for `list`).
- **M5 Already on the deck's Maybeboard.**
  - A candidate deck whose Maybeboard already holds the card opens with its press lit (read row and list square), so the
    card can be taken off from here. This needs the view's read to carry which candidate decks hold it on their
    Maybeboard.
  - On a stale or changed read row (dimmed, `changed !== null`) or a settled one, an unlit press is unavailable, as their
    Swap in and Add only are. A lit one stays pressable so the card can be taken off (the pair's `swapOff && !swapped` rule).

- **M6 The picker too.** `fits-picker.tsx` opens instead of the view for a reader whose `fitsRead` switch is off
  (`card-detail-provider.tsx`, `setFitsFor`). It draws the same `FitsRows`, so its rows take the M3 square as drawn. It has
  no read rows, so M1 and M2 do not apply there.

## Copy

All copy is shipped `maybeCopy` (`src/lib/copy/maybe.ts`): `send`, `sendAria`, `onBoard`, `onBoardAria`. No new string.

## Out of scope

- The landing demo (`demo-step-buy.tsx`, `inert`) draws no Maybeboard press.

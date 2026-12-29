# Find a deck for it: one cut included (addendum, approved R2 2026-12-28)

Board: `One cut.dc.html` (art in `art/`). Every frame is Find a deck for it's view (`FitsViewDrawing`) drawn from a fixture
(`scratch-gen/entry.tsx`) in the Kamigawa theme, at phone 390 and in the desktop card details pane (500px). TODAY frames are main
as it was. The rest are main with `scratch-gen/proposal.diff` applied. The diff is a reference, not code to apply.

Ask (Hugh, 2026-12-28): the paid read should choose its cut as well as Proposed cuts does, without the player paying a credit for
one cut. One credit ranks the decks and includes ONE cut, for the deck the player picks, with more card imagery around the swap.

## Calls

- **C1 The offer shows what it compares.** A strip of the candidate decks' commander art (at most five) heads the offer and the
  running band. The offer says one cut is included.
- **C2 Each listed deck is a card with its commander's art behind its name.** Its presses are `Find a cut` (split, marked
  `included`), Add only and Send to Maybeboard. A line above the list says to choose the deck where it would fit best.
- **C3 Find a cut opens the swap.** The card's art band grows to hold two card places: the outgoing one loads, the incoming one is
  there from the press. The cut's name and reason load as lines. The press keeps its place and reads `Finding…`. When the cut
  arrives, the press becomes `Swap in`.
- **C4 Swapped in.** The outgoing card goes gray with a dashed edge, the incoming one takes the accent ring. The same press undoes.
- **C5 One cut to a read, whichever deck it was for.** The other decks then keep Add only and Send to Maybeboard. A cut that could
  not be found is not used up, and the line says the player can try again now or come back later.
- **C6 A deck with fewer than 100 cards needs no cut.** It draws Add and Send to Maybeboard only.
- **C7 The free list** (`Could take it`) gets each deck's commander art (60 by 44) and never a cut.

## Hugh's notes on R2, all applied

- The failed line says the player can come back to the cut. The older source note under a cut is gone. The line naming which deck
  holds the included cut (frame 8) is gone.
- No copy leaves one word alone on its last line (`docs/agents/last-line.md`).
- Every line can be changed in the copy editor, in every state: the preview screen `findADeck` draws them all.

## Copy

`src/lib/copy/swap-tools.ts` (`fits.read`) is the source; Hugh edits it in the copy editor. No line promises a time.

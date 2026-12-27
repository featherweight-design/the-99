# Deck list without the "auto" tag (approved R2 plus one addition, 2026-12-26)

Hugh asked whether the deck list still needs the "auto" tag on cards the app placed, and then whether it needs the toolbar menu that counts them. Both go. Starting a never-committed deck over moves to Discard on Review, the tool a committed deck already has.

Boards: `Main.dc.html` (deck list), `Phone.dc.html` (phone and tablet), `Landscape.dc.html` (the addition at 1024px), `Review.dc.html` (Discard before v1). Art is in `art/`. Canvas: https://claude.ai/artifact/CX7nPUyVA5f22uFjKMGd32

Every frame is the real page, rendered from main 638626b6 with the By owned grouping on top. `proposal.diff` is a render sketch, not code to apply. It has no tests.

## Calls (approved)

- **A1 Rows and headings** lose the tag and the "N auto" count, in List and Card view.
- **A2 The toolbar menu goes**, with Keep all, Clear all auto and their receipt. Lock cards is the only action left on the toolbar.
- **A3 Discard on a deck with no version.** In the commit sheet's bar beside Cancel, and in the folded bar beside Commit as v1. On a phone Cancel and Discard share one row at equal widths. The question takes the bar's place, inside the sheet, so a typed note survives Keep editing.
- **A4 What it removes:** every card except the commander, locked and hand-added cards too. The player lands on the deck page. It cannot be undone, and the question says so.
- **A5 When it shows:** Review opens once a deck is full, as today, so an unfinished deck that was never committed has no Discard. Committed decks do not change.
- **A6 Update from a list and Review rows** lose the tag, Review's group heading loses its auto count.
- **A7 "short" at 1024px (the addition).** In the All list the marker's word folds to its glyph under 430px of row instead of 480px, so a 1024px window's 432px rows say `short`. Shopping keeps 480px.
- **A8 The basic-land stepper** takes its 44px touch cells back. By owned made them 36px only to line the tag up.
- `deck_cards.auto` stays. Guided build, Undo these and the commit read it.

## Copy

| Where | String |
| --- | --- |
| Question | Discard 99 cards? |
| Consequence | The deck goes back to just its commander. The 99 cards in it are not stored anywhere, so this can’t be undone. |
| Confirm, waiting | Discard 99 cards, Discarding… |
| Way out | Keep editing |
| Removed | "It keeps all N auto cards." (commit), "Clear all auto reverses it" (where cards came from), "Clear all auto" (About, Locked cards) |

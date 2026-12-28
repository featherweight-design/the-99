# Maybeboard: move deck cards to the Maybeboard (addendum, approved R3 2026-12-14)

User feedback: *a quick way to move a card in a deck from the main deck list to the Maybeboard.*

Boards: `Main.dc.html` (calls and close-ups), `List.dc.html`, `Tiles.dc.html`, `Maybeboard.dc.html`, with art in `art/`.
- TODAY frames are the shipped deck page (main 92558d45).
- PROPOSED frames are the same page with `proposal.diff` applied: the live shell (rail, phone header, tab bar), the Zimone deck with Cemetery Prowler and Lotus Cobra locked, phone 390 and desktop 1300.

`proposal.diff` is a reference, not code to apply. It has no render hooks.

This addendum supersedes two pieces of the earlier handoffs:
- the Maybeboard row's *Add to deck* press and its ✕;
- the Maybeboard tile's *Add to deck* foot.

## Calls
- **N1 One end control per row: the ⋮ takes the ✕'s column.**
  - Applies to every deck list row and deck card tile.
  - The ✕ becomes the menu's last row, *Remove from deck*, so the row offers one way to remove a card.
  - At rest the ⋮ is drawn in the ✕'s ink (`--border-dashed`), and in `--fg-body` on row hover. It is drawn at rest on desktop tiles too, where the ✕ only showed on hover.
- **N2 The menu is the deck menu that already ships** (`CardMenu`, new in `src/components/decks/card-menu.tsx`).
  - Desktop uses the deck tile ⋯ panel: `ANCHORED_PANEL_CLASS` with the deck menu's 38px `ITEM` rows.
  - Below 768px it uses `DeckMenuSheet`, headed by the card's name and type line.
  - The rows are *Send to Maybeboard*, then *Remove from deck* in `--danger`.
- **N3 Sent, the row's own spent slot says where the card went:** *{card} on the Maybeboard · Undo*.
  - The row reuses the same `UndoShell` and `UndoTile` slot that the remove uses.
  - Undo reverses the whole move with the move's undo token, so the card goes back into the 99 and off the box.
  - No toast, per the play-test P2 ruling.
- **N4 Card view uses the same ⋮**, in the caption's end column where the ✕ was.
- **N5 Maybeboard rows and tiles get one ⋮** in place of both *Add to deck* and the ✕.
  - Its rows are *Add to deck*, then *Remove from Maybeboard* in red.
  - Tiles lose the Add foot, so they match the deck tiles.
  - The box's spent slots (P3) are unchanged.
- **N6 Lock cards (8.3) behaves as it does today.**
  - A locked card draws its lock in the ⋮'s column, as it did in the ✕'s, so a locked card has no menu. That fits: a locked card cannot leave the deck.
  - In Lock cards mode the column is the lock toggle on every row, exactly as today.
  - Hugh approved keeping the mode and adding no per-card Lock row to the menu.
- **N7 No ⋮ on:**
  - the commander (the empty column, as today);
  - basic lands (their − N + stepper);
  - Shopping rows (the ✕ stays);
  - read-only lists and another reader's deck.

  Card details gets no new button.
- **N8 The press is Instant and optimistic.**
  - The slot reads *on the Maybeboard* in the frame of the press.
  - A refusal brings the row back with the line under it (W3).
  - Call `maybe.out` OUTSIDE `useDeckMutation`'s `run`. Inside the async transition, the box's anticipated state commits only when the server answers, and the slot reads "removed" until then.
  - Add a row to `press-registry.md`.

## Data
- `MAYBE_SOURCES` gains `list`, and one migration widens `deck_maybe_cards_source_check`.
- The send uses the shipped `sendCardOut` action with source `list`.
- `MaybeCard` gains `typeLine` for the sheet head.

## Copy (DRAFT for /copy-review)
- `cardMenuCopy.trigger`: "More for {card}" (aria)
- `cardMenuCopy.send`: "Send to Maybeboard"
- `cardMenuCopy.removeFromDeck`: "Remove from deck"
- `cardMenuCopy.add`: "Add to deck"
- `cardMenuCopy.removeFromBoard`: "Remove from Maybeboard"
- `maybeCopy.undo.sent`: "{card} on the Maybeboard"

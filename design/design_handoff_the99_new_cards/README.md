# Decks for your new cards (approved R3, 2026-12-31)

A free page that shows which decks a player's newly added cards suit. Hugh reviewed two rounds and approved on 2026-12-31 ("Once that's done, you can proceed"), after one last change to the phone line (C8).

Boards: `Main.dc.html` (the page), `Rules.dc.html` (how a card is matched), `Receipt.dc.html` (after saving), `Strip.dc.html` (the line on Collection), `Using.dc.html`, `States.dc.html`, `StatesDesktop.dc.html`. Art is in `art/`. Canvas: https://claude.ai/artifact/EJM7EEDwtECTZjcpkPyWL4

Every frame is the real app's components, rendered with cards and decks from a staging account, on main at f9948204.

## Hugh's rulings

- It is opt-in after adding cards, by scan or by hand. It is never forced.
- Only cards no deck has taken.
- "We don't propose cuts, just find a match and slot them with a deck."
- No model call. It uses the card labels, combos, and play data the app already has.
- The deeper paid look is a separate feature and is not in this handoff.

## Calls (approved)

- **C1 New** is a choice: last time you added, or the last 7, 30, or 90 days. Basic lands and the first upload are left out. It works for cards added before the feature.
- **C2 A card stands out** when it completes a two-card combo with a card in the deck, or when decks with the same commander run it far more often than other decks do. The labels word the reason when they can. A combo that needs a third card does not count.
- **C3 One place each.** A card is listed once, under its best deck. "1 more deck" opens Find a deck.
- **C4 A row** has Add and Maybeboard. A box's foot sends the whole box to the Maybeboard, with Undo.
- **C5 Could lead a deck** lists new commanders with their Fit.
- **C6 Other new cards** holds the rest, each with today's Find a deck button.
- **C7 Receipt.** One button on the screen after saving opens the page on that save's cards.
- **C8 The line on Collection.** One row on phones: the count, "Find decks", then a ✕. Closing it hides it until more cards are added. Under the "In no deck" quick filter the line always shows and has no ✕, so the page can always be reached.
- **C9 Empty and failed states** draw a fan of cards with the middle one missing (`FanMark`).

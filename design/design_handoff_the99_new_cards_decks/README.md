# New cards for your decks — design handoff (approved R4, 2026-12-18)

Boards: the `*.dc.html` files here (art in `art/`); review canvas https://claude.ai/artifact/RkJHdgZXsUtfyTYoUdwpb7
(R4, R3, R2, Main = R1 calls, Home, Set, Deck). Later rounds win where they differ: R4 > R3 > R2 > R1.
Every frame is the shipped page from main with `proposal.diff` applied, on fixture decks (Ashen Banner Parade, Ashling;
Giada's Choir; +22 for R4) and the Avatar: The Last Airbender set (the newest set with art on file; its blank symbol is the
shipped no-icon state). The diff is a reference, not code to apply: lines reading `globalThis.__X` are render hooks and
must not ship.

## The feature
When a set lands, show each player the new cards that fit their decks, on the surfaces that already carry the set:
Home's New set news, the set page, Consider and Suggested changes. Then (R2) let any set be read against any deck.

## Calls (final)

**Fit**
- F1 (N1, D3) A card of a set fits a deck when it is on the deck's commander's EDHREC page, inside the deck's colour
  identity, and not already in the deck. For a set released in the last 30 days, "new cards for your decks" uses the
  EDHREC page's own `newcards` list (its order). Nothing shows for a new set until EDHREC lists it.
- F2 (N7) No new table: set cards from the catalog (`catalog_first_seen` for "new"), fits from the EDHREC pages already
  cached in `edhrec_cache`. Nothing stored per player.

**Home**
- H1 (N2) The New set feed row, when any deck fits: line `286 cards, 8 for 2 of your decks.` (one deck named:
  `6 for Ashen Banner Parade.`), the fan shows the top three fitting cards, main press `Cards for your decks ›` to the set
  page with every deck that has fits picked (`?for=decks`), quiet `See the set ›` beside it (combo row's two-press layout).
  No fit: the row is unchanged.
- H2 (N3) The lead story, when the set is the story: the same two presses (filled + ghost), wrapping at 390.

**Set page**
- S1 (D1, L3) `Deck ▾` on desktop, the Rarity panel's twin: counting trigger (`Deck 0`), multi-select, a row per deck with
  its count under the other filters, zero rows dimmed. Order: picked, then most cards here, then the rest A to Z. Search on
  past 8 decks. Shown whenever the reader has a deck. Replaces R1's For your decks toggle.
- S2 (L1, L2) Phone: the Filters sheet's `DECKS` group is ONE 44px row (Collection's Set row): `Any deck` / the deck's
  name / `N decks` with ›. It opens the shared `SetListSheet` in deck words (`Decks`, `1 of 24 on`, `Search your decks`,
  Done), same order as S1.
- S3 (B1) A picked deck's results are Wishlist's by-deck box (`DeckBox` + `WishlistBoxBand`): band `◆ For {deck} N`,
  aside `Open deck ›` (lands on the deck's Consider), fold chevron; Wishlist's gaps.
- S4 (B2) Inside the box: the cards that could join it, then, under a hairline and the mono caption
  `ALREADY IN THE DECK · N`, the set's cards the deck already plays. A box with only the caption is drawn.
- S5 (D2) One chip per picked deck; stacks with Missing / Owned, colour and rarity; the cost strip prices what is shown.
  URL: `deck=id,id`; `for=decks` = every deck with fits.
- S6 (D6) The sheet's group captions read in mono caps like Collection's (`RARITY · OWNERSHIP · DECKS`).

**Consider**
- C1 (N5) A `New in {set}` shelf first for 30 days after release on a deck with fits (no shelf otherwise): the fitting
  cards in EDHREC order, owned and to-buy together, clause `EDHREC picks for {commander} · here N more days`, folds like
  the others; after the window its cards fall back into the role shelves.
- C2 (D4) The shelf's foot: `Ask Suggested changes about these ›` with `1–2 credits` beside it; opens Suggested changes on
  that deck with the New in chip applied. Nothing is spent until Suggest changes.

**Suggested changes**
- G1 (N6) What we noticed chip `New in {set} · N cards` after the worst role gap while the set is new; a tap adds
  `Consider the new {set} cards: [[a]], [[b]], [[c]] and N more.` (card tags).
- G2 (D5) Every deck gets the chip for 30 days; a deck with no fits reads `New in {set} · the set` and adds
  `Look through the new {set} cards for any that suit this deck.` The run costs what it does today (1–2 credits).

## Answered questions
- Q1 push on release: not in this round. Q2 window: 30 days. Q3 one-deck Home press: the filtered set page, like two decks.
- Q4 set cells keep no deck marker (the In section covers it).

Copy is DRAFT for /copy-review.

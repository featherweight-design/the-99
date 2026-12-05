# Maybeboard — design handoff (approved R3, 2026-12-04)

Boards: the `*.dc.html` files here (art in `art/`); review canvas https://claude.ai/artifact/21jYEcsLb6Hwq38tRBEbWG (Main, Deck-Phone, Deck-Desktop, Moves, Tuning-Phone, Tuning-Desktop, Card-View, Search).
Every frame is the shipped deck page and Tuning tools with `scratch-gen/proposal.diff` applied, rendered on a fixture deck
(Prime Time, Zimone). The diff is a reference, not code to apply: lines reading `(globalThis as any).__X` are render hooks
and must not ship.

## Hugh's rulings (2026-12-04)
- R2: the name is **Maybeboard**. No over-99 line and no overage wording in the receipt (the deck count and deck state at the top already say it). Card view drawn.
- A per-deck parking spot for cards you are considering, outside the 99: not counted by Analysis, the bracket or the buy list.
- It never claims an owned copy.
- Adding a maybe to the 99 moves it off the list. A card cut from the 99 and sent here leaves the 99.
- Cards reach it from search and card details, and from Tuning: a Proposed cut sent here instead of removed, and a
  Suggested change sent here from the Add or the Cut side.

## Calls
- C1 Where: a `DeckBox` at the foot of Your deck › All, after every group and after Tokens, drawn as `TokensGroup` is
  (band, fold, "not in the 99" note). Phone and desktop alike. Not in Shopping, Stats or Notes.
- C2 Nothing in it moves the deck count, Analysis, the bracket, Shopping or the buy list. The ownership dot is a fact
  about the collection, never a claim.
- C3 Fold: `useStoredView("the99:deck-maybe-fold")`, per browser, one choice for every deck, open by default.
- C4 Row: the one-line card row (34 px): `OwnershipDot`, name (opens card details), `CostPips` on the 72 px track,
  `Add to deck` (`Add` below md), the ✕ in the ✕ column (Remove). List view; Card view is C10.
- C5 Empty: the box stays, one line, in the cart's small empty block (dashed edge) with the list's mark (`MaybeMark` 22px) on a soft accent plate.
- C6 At 99 (R2): nothing extra. Add stays live; the box reads as it does under 99 and the receipt is the plain one.
  The deck's count and the deck state at the top already say 100 of 99.
- C7 Proposed cuts: `SendToMaybe` on the row's foot under the evidence chips. Sent: the card leaves the 99 for the list;
  the row answers `Sent` with Undo, as a cut row answers `Cut` (new `sent` verdict).
- C8 Suggested changes v2: the same press on every line, both sides. Addition: to the list, never to the deck. Cut:
  leaves the 99 now. A sent line reads `Sent` in the Pick's place with its own Undo, and counts toward neither picks nor Apply.
- C9 Every move (Add to deck, ✕, three sends) shows the shared deck receipt (`ToastFrame`, deck stack): title, one line,
  Undo reversing the whole move.
  Superseded by `addendum-playtest/README.md` (P2, P3): no Maybeboard move leaves a toast; Add to deck and ✕ leave an in-place
  spent slot with Undo, and C6's "plain receipt" is the same slot.
- C10 Card view (R2): the box follows `DECK_VIEW_KEY` as `TokensGroup` does. Card view draws `MaybeTile`: the deck tile's
  shell, art and caption (dot, name, the ✕ column, hover-revealed on desktop as a deck tile's), and `Add to deck` across the
  tile's foot (the token tile's Shopping foot), in the deck's grid declaration.

- C11 From the search bar (R3): `QuickAddRow` gains a Maybeboard gridcell between the name cell and Add (ghost square,
  `MaybeMark` 16, 44 px phone / 36 md, its own press, never adds). Sent: the mark lights on an accent plate
  (`aria-pressed`), results stay open, receipt `toast.parked`. Add still adds and moves it off. In-deck rows: empty cell.
  Keyboard: name | maybe | add cells (← →).

## Open questions (recommendation first)
- Q1 Card details entry is not drawn (search bar is C11). Rec: the same mark and words in card details' action row.
- Q2 Proposed cuts' lead counts a sent card as a cut ("One cut, zero kept"). Rec: count sends apart.
- Q3 A Suggested changes cut sent before Apply changes the deck under the run, so the bar's "deck stays at 99" reads 98.
  Rec: the bar reads the live count, as after any edit.

## Copy
`copy-strings.ts` (target `src/lib/copy/maybe.ts`) (DRAFT for /copy-review; the table is on the Main board).

# Readiness Review — Find a deck for it: one cut included

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-28
**Related:** addendum to `design/design_handoff_the99_find_a_deck_read/`, approved R2 2026-12-28

## Summary

The addendum can be built as drawn. Every frame is the shipped view with a props-only diff, at phone 390 and the desktop pane, for
each state from the offer to the free list. It needs one column (`fits_reads.included_cut`), one press and one free poll, and each
deck's art and size on `FitDeck`. Nothing needs a Design round.

## Findings

- 🗺️ **Scope** ✅ One paid read, one included cut, no second charge. The free list never gets a cut.
- 🎭 **States** 🟡 Offer, running, choose, finding, found, swapped, failed cut and free list are drawn on both widths. To buy, added,
  thin, failed read, no fit, too many decks, a changed deck and a deck under 100 cards are not; they follow Items 1 to 4.
- 🔌 **Data** 🟡 The cut is stored on the read, so it survives leaving the view (Item 5).
- 🧱 **Codebase fit** ✅ Tokens, `SplitButton` look, `MutationError`, `waiting`, the loading shapes and `ArtLayer` all exist.
- ♿ **Cross-cutting** 🟡 The found cut is announced; both card faces are labelled as going out and coming in (Item 6).
- ⏰ **Drift** ✅ Drawn from the main of 2026-12-28.

## Eng-side clarifications

- Item 1: To buy keeps the shipped words (`Swap in to buy`, `Add only, to buy`) in the same places.
- Item 2: Added lights Add only and makes the other two presses unavailable, as today.
- Item 3: The thin, failed, no-fit and too-many states keep their shipped layout.
- Item 4: A deck that changed since the read is dimmed with its presses off, and Read again is offered, as shipped. Find a cut follows
- Item 5: One cut to a read is enforced on the row, under a lock. A try left behind by a stopped server reads as failed after five
  minutes. Three failed tries rest the press for an hour.
- Item 6: The press is Heavy (`docs/agents/press-registry.md`). A refusal or failure is the row's own `MutationError` line (W3).
- Item 7: The landing demo draws the same view on its stored read, so it takes the new look.

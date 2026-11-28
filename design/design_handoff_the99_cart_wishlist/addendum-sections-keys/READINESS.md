# READINESS: Wishlist sections fold + keys on Collection's grid (addendum)

**Verdict: Green.** Approved by Hugh on 2026-11-28 (R2). Every piece reuses a shipped pattern: the Consider shelf's
fold and its `useStoredKeys` memory, `MarkKey phoneColumns={3}`, and the deck page's hairline keys box. The change is
drawn in code (`scratch-gen/proposal.diff`), so the lane has a working reference for every surface.

For the plan:
- One PR, phone and desktop together. It touches the Wishlist tab, the deck page keys, Consider, top-off, /decks, the
  precon upgrade result, the all-decks cart and Collection.
- No new tokens, motion, dependencies or data reads. Folds are stored per browser under `the99.wishlist.folded`.
- Two new aria strings (`spareCopy.keyRegionAria`, `gotItCopy.row.keyRegionAria`). No visible copy changes.
- Settings' spares section keeps its unboxed key (`boxed={false}`).

Questions Q1 to Q3 were answered as recommended (Hugh, 2026-11-28): Consider's key keeps 3 columns, folds are per
browser, and a card added into a folded box leaves it folded.

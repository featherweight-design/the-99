# Readiness Review — Maybeboard

**Verdict:** 🟢 Green (approved by Hugh R3, 2026-12-04). The 🟡 lines below are build notes, not blockers; Q1 (card details entry) is a follow-up.
**Reviewed:** 2026-12-04

## Notes for the plan
- 🟡 **New data.** A per-deck list (`deck_maybe_cards`: deck_id, oracle_id, added_at, source `search|details|cuts|suggested`),
  never read by Analysis, the bracket, Shopping, the buy list, availability or claims. A card in the 99 is never in the list
  (moving either way is one transaction).
- 🟡 **Moves.** Add to deck = insert into the draft + delete from the list; Send from a Proposed cut or a Suggested changes
  cut = remove from the 99 + insert; Send from an addition = insert only. Each returns what Undo needs to reverse the
  whole move.
- 🟡 **Verdicts.** Proposed cuts and Suggested changes v2 gain a `sent` verdict (drawn with `__sent` hooks). A sent line is
  excluded from picks, Apply and Apply all.
- 🟡 **Entry from card details** is a ruling but not drawn (Q1). Search bar drawn (C11).
- 🟡 **Copy** is DRAFT for /copy-review.
- ✅ Reuses shipped parts only: DeckBox band (Tokens), one-line row pieces, ToastFrame deck stack, OwnershipDot, CostPips.
- ✅ Mobile + desktop parity drawn for every state, List and Card view.
- 🟡 Strip every `(globalThis as any).__X` line from the diff.

## Addendum: play-test fixes (2026-12-05)
🟢 Green, approved by Hugh. See `addendum-playtest/README.md` (P1 mark, P2 no toasts, P3 in-place undo, P4 optimistic). It supersedes C9's receipts.

## Addendum: move deck cards to the Maybeboard (2026-12-14)
🟡 Yellow (audited 2026-12-17, `READINESS_addendum-move.md`; design approved by Hugh R3). See `addendum-move/README.md`: a ⋮ card menu in the ✕'s column on deck and Maybeboard rows and tiles (N1–N5); the lock keeps that column (N6); new source `list` (one migration). It supersedes the box's Add to deck press, its ✕, and the tile's Add foot.

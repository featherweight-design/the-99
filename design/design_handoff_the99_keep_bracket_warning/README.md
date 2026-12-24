# Suggested changes: warn when picks move the bracket you asked to keep

Canvas: https://claude.ai/artifact/5jbYKsJNHRNGE6JdMFHqTN (R1, approved by Hugh on 2026-12-23: "Approved.").
Boards: `Main.dc.html` (the calls, desktop), `Phone.dc.html`. `proposal.diff` is the mock's change, for reference only.

Why: a Keep run now offers a cut that leaves the bracket on its own when a suggested addition makes up for it (PR 4175). Picking that cut with another addition moves the deck, and the bar said nothing.

1. **The results bar** (`suggested-changes-run.tsx`). When the picked set leaves the bracket kept, it takes the missed aim's look: the meta line reads `stays at 99 · bracket 3 → 2 · Battlecruiser`, with the new bracket in its ink, and the line below names the card that moves it. Apply stays on.
2. **The way to stay.** If an open suggested card would hold the bracket, the line names it: "Take Bolas's Citadel as one of your additions to stay at 3". If none would: "Leave Gamble in to stay at 3".
3. **The confirm sheet's lead** says the move: "Bracket 3 → 2 · Battlecruiser, not the 3 you asked to keep."
4. **A line's own bracket flag**, on a Keep run, starts with "On its own," in place of "Applying it".
5. **Nothing is claimed** until the server has read the whole set.
6. **Wording changed after the canvas** (Hugh, 2026-12-23): a bracket is never a bare number in these sentences: "stay at bracket 3", "move to bracket 2".
7. **Item 3 is replaced** (Hugh, 2026-12-23): the confirm says the move in two short lines with a "Change picks" press. See `design_handoff_the99_suggested_changes_phone/`.

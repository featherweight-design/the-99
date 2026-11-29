# READINESS: every key on one style, the remaining surfaces (addendum)

**Verdict: Green.** Approved by Hugh on 2026-11-29 (R1). Every surface reuses #3480's house key (`MarkKey` on
Collection's grid in `KEY_BOX`); nothing is a new control. The change is drawn in code (`scratch-gen/proposal-r1.diff`,
on top of #3480's `proposal.diff`), so the lane has a working reference for every surface.

For the plan:
- One PR, phone and desktop together, after or with #3480's build. It touches the open precon view, a friend's deck,
  Rule 0, the landing demo, a friend's wishlist, deck Shopping, the /decks Stats lineup, Games matchups, and the
  commander page's Synergy and Role coverage.
- It fixes #3480's diff deleting `ShoppingKeyOver` while `stand-in-limit.tsx` still imports it (A6).
- No new tokens, motion, dependencies or data reads. New copy is the key words and region labels listed in README.
- Out of scope, unchanged: the Commander Fit legend, the Fit bar dots, and Deck Stats' money and colors legends
  (chart legends, per the rule).

Questions Q1 to Q3 were answered as recommended (Hugh, 2026-11-29).

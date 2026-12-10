# READINESS: GREEN (approved by Hugh 2026-12-10 8:24 AM MT, R3)

- Phone and desktop parity: one tree, with `order` on phone. Both are drawn at 390 and 1300 on the canvas.
- No new tokens or colours. Every heading, box, menu and mark is a shipped component: `DeckBox`, `DeckBoxBand`, `DeckBoxFoot`, `OrderMenu`, `BracketMark`, `IdentityPips`, and the Results `Bead`. The new copy is in `decksStatsCopy` (`table`, `recency.groups`, `spread.colorsTitle`) and is listed in the diff.
- Pending and dim rules: nothing dims, and no dashed state edges remain.
- Wider effect: `Shell` is shared, so the per-deck Stats tab takes the new box head too (the Desktop board shows the before and after).
- Tests to update: `lineup-view.test.tsx` imports the deleted `identity-mark`, and it also covers folds, Expand all, the Jobs and Worth cards, and the recency caption, all of which are retired. Shell's `role="figure"` and its heading name stay, but the heading level and markup change. Matchups pip tests need updating too.
- Clean-up for engineering: the `decks_stats_open` fold cookie and `foldServer` path, `jobs-card` / `worth-card` once nothing uses them, and `copy.fold` and `recency.caption` strings if any are left.
- Depends on: nothing new on the server. `LineupDeck` already carries build, bracket and value.
- `proposal.diff` is a reference implementation built and run in the render harness (`scratch-gen/`, see HOW.md). It was not typechecked, linted or tested in the repo.

# Notice wording and bracket blurbs: design handoff (R1, approved)

Approved by Hugh 2026-12-18 (10:19 AM CT, "This LGTM"). Canvas: https://claude.ai/artifact/5ecc4jRmydDUgkNkWjJYuq. The boards are copied here (`Main` = Notices, `Pickers`; open the `.dc.html` files from disk) with their frames in `art/`.

These are follow-ups to the Dec 14, 2026 brackets release (handoff `design_handoff_the99_commander_rules_dec26`, shipped in #3906–#3908), prompted by two of Hugh's questions:
- Scrappy Survivors: "is this showing because the Game Changers list changed, or because the deck moved?"
- Yuriko: after Re-analyze, "it's unclear if anything happened".

Every frame is the real component. `Today` is rendered from main; `#3920` is rendered from the implementation branch. Phone frames are 390 wide, and the precon picker is also shown at 1300. See `scratch-gen/HOW.md` for how they were made.

## Calls

- **N1 Label.** A Bracket rules row's direction label reads `changed`, not `moved`, because it labels the rules, not the deck. Game Changer, combo and other rows keep added / removed / moved.
- **N2 Re-read line.** If the deck's reading was already rebuilt under the new rules, the rules row gains a muted line under its text: `This deck's bracket already follows these rules.`
  - "Rebuilt" means the reading's `profileVersion` is at least `RULES_CHANGES[v].rereadAt`. For the Dec 14 rules, `rereadAt` is 6.
  - The quiet rebuild keeps the notice marks, which is why the notice outlives the rebuild.
- **N3 Foot.** If every data notice on the sheet is an applied rules change, the foot reads `Your bracket already follows these rules. Re-analyze to clear this notice.` When the reading is dirty, it reads instead `…Your own edits are waiting: the Re-analyze on the Analysis tab reads them.` If any other notice is present, the foot keeps `Your bracket holds until you re-analyze.`, which is still true for that notice.
- **N4 Emptied sheet.** Once Re-analyze absorbs every entry, the body becomes one status line, `Nothing new since this analysis. Your bracket reads the deck as it is now.`, and the foot (with its Re-analyze) is not drawn.
- **N5 Blurbs.** These pickers now restate the Dec 14 limits:
  - Guided build (`guidedBuildCopy.bracket.blurbs`):
    - Battlecruiser: no two-card combos.
    - Clash: no fast mana and no two-card combos.
    - High-Power: up to six Game Changers, two-card combos allowed.
  - Precon upgrade (`preconUpgradeCopy.bracket.blurbs`):
    - Battlecruiser: no two-card combos.
    - High-Power: up to six Game Changers.
- **N6 Guard.** A CI test (`src/lib/bracket/old-bracket-names.test.ts`) fails on Core, Upgraded or Optimized used as a bracket name in any string or JSX text in `src`. `src/lib/rules-history/` is exempt.

## Answered question

- **Q1** The re-read line goes on the row and the foot both, as drawn (approved with the canvas).

## Non-goals

- No change to when the rules notice is written or cleared. Re-analyze still clears it, through `deck_profiles.rules_version`.
- No change to the 12 decks the backfill left on their old reading. Those keep `holds` until they are re-read or re-analyzed.

## Files

- `proposal.diff`: the implementation, PR #3920 against main.
- `art/c-*.webp` frames (`c-base-*` = Today), `scratch-gen/` (render entry, specs, `gen.py`, HOW.md), `canvas.json` + boards.

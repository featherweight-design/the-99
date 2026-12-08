# READINESS: theme accents, option A (approved 2026-12-08)

Verdict: **Yellow**. Ready to build from `proposal.diff`; check G1–G4 in the build PR.
- Drawn from real components on main in all six themes at 390 and 1300 (Collection and Decks, shell included), today beside A.
- Four files, class strings only; every `SegmentedSwitch` mount follows from one component.
- Open (why Yellow):
  - G1 `SegmentedSwitch` `tone="accent"` segments with their own ink (`--seg-ink`) now sit on the accent wash and ring; check those mounts read.
  - G2 `pressFill` segments still show `--elevated` under the finger before the pick lands; consider the wash there too.
  - G3 Tests that pin the old classes (`nav.test.tsx`, `segmented-switch` and `view-toggle` tests, colour-control) will need the new strings; the diff was not typechecked or tested here (private dependency unreachable), so CI is its first run.
  - G4 Q2 Phyrexia wash strength, per README. The tab bar label contrast gap is closed by A5 (every label 8.88:1 or more, icons 4.38:1 or more).

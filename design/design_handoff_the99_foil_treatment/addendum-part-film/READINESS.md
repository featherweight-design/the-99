# READINESS: foil film on part-foil stacks (R1 approved 2026-12-11)

Verdict: **Green**: one ruling, approved; the build is a one-line swap plus a test.

- Design: the ruling and one rule per surface are written in `README.md` and folded into
  `docs/superpowers/design-tables/foil-treatment.md`. Changed boards drawn at 390 and 1300 with part, all and no foil (Collection grid, rows' hover preview). Deck surfaces do not change, so no new deck boards.
- UI build: `cardArt` takes `heldFoilFinish` (`proposal.diff`, vs main 65845729). No component changes; the CSS film, reduced motion, reduced transparency and forced colors are unchanged.
- Backend: none. No schema change, no new read.
- Copy: none new.
- Press registry: no press added or changed.
- Tokens: the Collection token tile follows this rule once token foil (#3873, Yellow on its migration) is built.
- Probes: `probe:foil-tally` (#3871) can add a Collection grid frame of a part-foil card with the film.

# READINESS: token foil (R1 approved 2026-12-10; R1b 2026-12-11)

Verdict: **Yellow**: design approved and every question settled; backend needs a migration before the UI can ship.

- Design: every new state drawn at 390 and 1300 (entry, sheet split/all/one/no-foil/reopen/remove, tile + row + details none/all/part, after-save). R1 approved; R1b part-foil film in details per Hugh's ruling (matches cards, #3871). Q1–Q3 settled; nothing open.
- UI build: small; reuses AddLine finish chip, editSetFinish, FoilTally, `faceFilm` / `heldFoilFinish` (#3871). Proposal diff covers UI + types + token detail printings (finishes, hasOwnArt), vs main cac05b76.
- Backend: **migration required** (token_hand_printings.finish in key, token_hand_counts.foil_quantity), plus reads/writes listed in README. This is the Yellow.
- Copy: none new.
- Press registry: two existing rows extended (Foil chip/split/rejoin to tokens; token Save carries finish). Probes: extend `probe:edit-foil-split` and `probe:token-edit-optimistic` to a token; `probe:foil-tally` (#3871) to a part-foil token's details film.

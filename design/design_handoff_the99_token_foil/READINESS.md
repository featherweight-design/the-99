# READINESS: token foil (R1 approved 2026-12-10)

Verdict: **Yellow**: design approved; backend needs a migration before the UI can ship.

- Design: every new state drawn at 390 and 1300 (entry, sheet split/all/one/no-foil/reopen/remove, tile + row + details none/all/part, after-save). Approved R1; Q1-Q3 settled as drawn.
- UI build: small; reuses AddLine finish chip, editSetFinish, FoilTally, foil film. Proposal diff covers UI + types.
- Backend: **migration required** (token_hand_printings.finish in key, token_hand_counts.foil_quantity), plus reads/writes listed in README. This is the Yellow.
- Copy: none new.
- Press registry: two existing rows extended (Foil chip/split/rejoin to tokens; token Save carries finish). Probes: extend `probe:edit-foil-split` and `probe:token-edit-optimistic` to a token.

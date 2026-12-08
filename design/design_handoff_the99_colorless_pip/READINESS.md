# READINESS: colorless pip (R1b, approved 2026-12-07)

Verdict: **Yellow**. Ready to build; check G1–G4 in the build PR.
- Every mount inventoried (8) and drawn at 390 and 1300 from real components, with the proposal diff applied.
- Behaviour pinned in one helper (`togglePip`, `identityMatches` in filter-chassis.ts), so mounts cannot disagree.
- P10 (louder selected state) lives in ColourPips alone, so every surface gets it at once; checked in all six themes.
- Press class: Instant (local state + mirrorUrl); no press-registry row covers the pips yet (G4), add one.
- Open (why Yellow): G1 server-side colour pre-filter on Help me choose; G2 Announced posted lists (filterEarly, filterSlots); G3 five-pip tests move to six; the proposal diff was not typechecked here (private dependency unreachable), so CI's typecheck is its first.

# READINESS: Focus rule for small controls

**Verdict: Yellow** (R1 approved by Hugh, 2026-12-10)

- Rule: drawn for every class at 390 and 1300, keyboard and pointer, plus Phyrexia and Ixalan for the dark/light surfaces.
- Proposal covers the three pointer rings found and four ring-on-the-box cases; the guard test fails any new `active:`
  or bare `focus:` ring.
- Yellow because: (1) six more surfaces need the same F4 fix in a sweep (listed in README); F4 has no test, it's a review
  rule. (2) Q1 is open. (3) The proposal was rendered and measured but not typechecked or linted here (the repo's
  install needs a private dependency); run the pre-push gate on the build branch.
- `feed/dismiss.test.tsx` pinned the ✕'s old shadow ring; the proposal updates it to the 32px outline.

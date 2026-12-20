# READINESS: Shopping key, one key

**Verdict: Green** (R1 approved by Hugh 2026-12-20)

- Scope: two components, `shopping-key.tsx` (new optional `rowMarks`, `children`) and the Shopping branch of
  `decklist.tsx`. No data, copy, token or press change; no migration.
- Drawn at 390, 768 and 1300 from main, before and after.
- Edge cases: Shopping key absent → mark key alone (unchanged); I got it off → `markKey` still carries `buy`, the
  Shopping key carries no buy entry, so no duplicate; Cart, Wishlist and every other key untouched.
- Tests to update/add: `shopping-key.test.tsx` (row marks drawn after its items in one group; children drawn when it
  draws nothing); `decklist-held.test.tsx` still finds `shopping-key`.

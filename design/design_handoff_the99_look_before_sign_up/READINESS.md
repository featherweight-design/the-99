# Readiness Review: look around before signing up

**Verdict:** 🟢 Green
**Audited:** 2026-12-30

Built from shipped parts: the join page's link row, the landing and its open sign-up panel. Phone and desktop are drawn. No migration, flag or server write.

## Engineering notes

1. **The code is checked on the server** (`readFlyerJoin`) before the page uses it. A failed read draws the ordinary landing.
2. **The code stays out of analytics and error reports.** Both cut an address at its query (`redactAnalyticsString`, `scrubUrlField`).
3. **Press class.** A plain link, as the public pages' "See how it works" is.

## Design round-trip needed

None.

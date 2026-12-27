# Readiness Review: the landing demo, up to date and ending at game night

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-27
**Depends on:** PR #4273 (landing copy)

## Summary

The handoff can be built from shipped parts: the Analysis tab, the Suggested changes panel, Top off's groups, and the life tracker's panel, spine, sheet, dice and result. There is no query, migration, flag or server write. Phone and desktop are drawn. The points below are engineering detail, settled by a shipped pattern.

## Clarifications

1. **The tracker's parts take two absences.** The spine without Back or What's what, and the result without Back. Everywhere else they draw as before.
2. **Escape** closes what is open over the table first, and the demo only when nothing is.
3. **Narrow groups.** A plan group's three cards shrink together where the box cannot hold them, so none is cut.
4. **Press class.** Every press on the table is Instant: local state, no server call.
5. **Data.** `pnpm demo:export` gains three free merges (`topOffGroups`, `wins`, `suggested`) that read stored rows and never press a tool.
6. **Second round (D10 to D12).** The rows of the stand-ins sheet, the friends' section, the row's press, and the swap receipt are each split into a file that reaches no server action; the sheet and the deck page draw them as before. Two more free merges (`buyWays`, `fits`). Every press is Instant.

## Design round-trip needed

None.

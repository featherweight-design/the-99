# READINESS: one-sided trade confirm (D7 addendum)

**Verdict: Green.** Approved 2026-12-04 (R1). Every surface is a shipped shell (`trade-confirm.tsx`, `trade-rows.tsx`,
`trade-tab.tsx`, the receipt toast); the data already holds per-side marks and per-side `confirmedAt`.

For the plan:
- **Open the confirm on any mark (D1).** `trade-sheet.tsx` opens the confirm only when `markTradedAction` reports
  `completed`; open it on every successful mark. Same on the row's Mark traded.
- **Confirm before Traded (D1, D7).** `trade-confirm.ts` must accept a trade that is `accepted` with the reader's own mark set,
  not only `traded`. The other side's later mark does not touch the reader's `confirmedAt`.
- **Rows (D2, D3).** `trade-rules.ts` `rowState`: `youMarked` waits on you while `!confirmedBy`; the row's line and press follow
  `confirmedBy`. `tradeFolded` stays on `tradedAtOf` (null until both marks, so never folds before Traded).
- **Sheet foot (D4).** `trade-tab.tsx` `youMarked` foot: Update collection + `youMarked(f, false)`, or `youMarked(f, true)`.
- **Rescind (D5).** `rescindTradeQuery` adds `proposer_marked_at is null and recipient_marked_at is null`; `trade-tab.tsx`
  drops the Rescind button from `themMarked`. Update the trades test for the query.
- **Undo (D8)** is the shipped revert of the confirm's entry; it clears the reader's `confirmedAt` and never the mark.
- **Copy.** Two changed keys in README's table.

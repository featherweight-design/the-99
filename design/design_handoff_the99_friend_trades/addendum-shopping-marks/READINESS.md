# READINESS: trade marks in Shopping (addendum)

**Verdict: Yellow.** Approved 2026-12-01 (R2; Q1, Q3, Q4 as recommended). The UI is shipped parts; one new read.

For the plan (`scratch-gen/proposal.diff` is a working sketch of all of it):
- **Live trades per card (C1).** Beside the asks read in `FriendSparesProvider`, read the reader's live trades (`open`,
  `accepted`, as `tradePressQuery` filters) whose friend's side holds one of the page's cards: `TradeMarkLine`
  `{ oracleId, friendPublicId, tradeId, state }`, public ids only. It feeds `RequestsCtx.tradesFor`; the sketch's state is empty.
- **Marks (C1-C3).** `markWhy` / `cardMark(asks, trades)` in `spare-key-item.tsx`; `OtherWaysPress` and `useSpareKeyEntries` read them.
  Update the `cardMark` test for the new precedence (yes beats open).
- **Sheet row (C4).** `TradePress` carries `from` (`TradeFromList`), so the row's link is `tradeHref(friend, tradeId, from)`.
- **By friend (C7)** is not in the sketch.

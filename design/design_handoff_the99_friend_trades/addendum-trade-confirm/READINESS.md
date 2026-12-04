# READINESS: confirm a trade into your collection (addendum)

**Verdict: Yellow.** Approved 2026-12-04 (R1; Q1–Q3 as recommended, Q4 Friends pages only). The UI reuses shipped parts
(trade rows, `SheetGrabber`, the 520px dialog, `ToastFrame` center); the data needs new writes and reads first.

For the plan:
- **Printing and finish (C2, C3).** `trade_cards` hold an oracle id only (`trade-reads.ts`, `TradeCard`). Snapshot each card's
  printing and finish from the giver's spare row when the trade is accepted: a giver who confirms first removes that very row, so
  reading it at confirm time fails. Read it in `src/lib/social/` (cross-user, grant joined on the viewer).
- **The write (C4–C6).** Per-side `confirmed_at` on the trade (proposer / recipient). Confirm and its Undo each run as ONE collection
  write with one History entry (`Trade with Colin`, Q2), like an upload entry; Undo is a revert of that entry from the toast only.
  Removing picks the reader's spare copy of that printing (never a deck's); a given card with no copy left is skipped and reported.
- **Rows (C7–C9).** `loadTradeRows` needs the reader's confirmed state and the Traded date; `waitsOnYou` is true for Traded and
  unconfirmed until the fold (3 days). The fold is a row variant in `trade-rows.tsx`, Friends pages only.
- **Mark traded (C1).** When the press completes the trade, open the confirm sheet on success.
- **Request history (C11).** The Trades tab uses `loadTradeRows`, which drops trades the reader cleared. History needs its own read:
  every trade, cleared or not, paged 30 at a time like the request tabs, drawn without ✕ and never folded.
- **Copy.** New and changed keys in README's table; `tradedLine` and `tradedFoot` change wording for every existing Traded row.

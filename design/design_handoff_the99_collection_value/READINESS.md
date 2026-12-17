# READINESS: GREEN (design approved by Hugh 2026-12-17, R2; data built in PR #3904)

The UI is ready to build, and so is the data under it:

- **History**: PR #3900 (`price_history`) merged 2026-12-17. The history only starts on the day it first runs in production.
- **Daily totals (Q1)**: PR #3904 merged 2026-12-17. It adds `collection_value_days` (one row per account, store and day), the writer after each price run, and the reader `src/lib/collection/value-read.ts`. The reader covers the series with a live today point, `rangeRead` with the prices/cards split, marks, movers and `liveCollectionValue`. The UI wires this to the reader.
- **One figure (Hugh 2026-12-17)**: this value prices each copy at its own printing and finish. The Stats collection card used to price by card at the cheapest copy in stock (`collection-read.ts`, `summarisePrices`). The UI PR moves it to `liveCollectionValue`, so the head, the box and Stats show one number. This replaces this file's earlier note that `summarisePrices` could be reused.
- **Movers (V7)**: `readValueMovers` (PR #3904) reads them for the reader's held printings only.
- **Phone and desktop parity**: one tree, drawn at 1300, 390 and 360.
- **No new tokens or colours.** Shipped pieces only: `DeckBox`, `DeckBoxBand`, `DeckBoxFoot`, `SegmentedSwitch` (compact), the Costs trend drawing, History's row look, and RecencyFoot's link style.
- **Presses**: the range switch is Instant (a client-side slice of data already loaded) and needs a `press-registry.md` row. The chart scrub reaches no server. The head link and the Stats link are navigations.
- **Pending and dim rules**: nothing dims and nothing waits. Today's box arrives with the page.
- **Tests to add**: `offeredRanges`, the early-day branches, the split copy, the head link's absence when `worthCents` is 0 or null, and `CollectionFoot`'s gate.
- **`proposal.diff`** is a reference implementation built and run in the render harness. It was not typechecked, linted or tested in the repo.

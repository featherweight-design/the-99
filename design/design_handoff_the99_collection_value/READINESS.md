# READINESS: YELLOW (design approved by Hugh 2026-12-17, R2; data not yet built)

The UI is ready to build. The data under it is not built yet:

- **Blocked on PR #3900** (`price_history`), which is open. Nothing can read history until it merges, and the history only starts on the day it first runs in production.
- **New table + writer (Q1).** One row per account per store per day: value cents, priced copies, and cards-added/removed cents for that day. It is written by the daily price run after `recordPriceHistory`, in its own transaction, and needs one migration. A store run held back by the never-backwards guard should rewrite the day, as the history does.
- **Today's figure already exists.** `collection-read.ts` computes `valueCents` / `pricedCopies` for the Stats collection card (`summarisePrices`). Reuse it for the head's `worthCents` and the box's last point, so the head, the box and Stats agree.
- **Movers (V7)** need each held printing's price at the range start, which is the newest `price_history` row on or before that day. Read it only for the reader's held printings.
- **Phone and desktop parity**: one tree, drawn at 1300, 390 and 360.
- **No new tokens or colours.** Shipped pieces only: `DeckBox`, `DeckBoxBand`, `DeckBoxFoot`, `SegmentedSwitch` (compact), the Costs trend drawing, History's row look, and RecencyFoot's link style.
- **Presses**: the range switch is Instant (a client-side slice of data already loaded) and needs a `press-registry.md` row. The chart scrub reaches no server. The head link and the Stats link are navigations.
- **Pending and dim rules**: nothing dims and nothing waits. Today's box arrives with the page.
- **Tests to add**: `offeredRanges`, the early-day branches, the split copy, the head link's absence when `worthCents` is 0 or null, and `CollectionFoot`'s gate.
- **`proposal.diff`** is a reference implementation built and run in the render harness. It was not typechecked, linted or tested in the repo.

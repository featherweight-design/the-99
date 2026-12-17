# Collection value over time: design handoff (R2, approved)

Approved by Hugh 2026-12-17 (8:32 AM CT, R2). Canvas: https://claude.ai/artifact/7iG1p91GJkQcN7d1e5J5pg. The boards are copied here (`Main`, `Settled`, `Early` `.dc.html`; open them from disk), along with the frames in `art/`.

What a player's collection is worth now, and how that changed, read from the daily price history (`price_history`, PR #3900, tracking from 2026-12-17). Every frame is the real History tab and Stats card, rendered from main 92558d45 with `proposal.diff` (`scratch-gen/HOW.md`).

## Calls

- **V1 Home.** Collection › History. A Value `DeckBox` comes first, under the tab's heading and lede and above the day boxes. The tab strip and head buttons are unchanged (Hugh 2026-12-08: no room).
- **V2 Desktop head.** The stats line gains `worth $3,533` after the counts, linking to `/collection/history#value`. It is text, not a button. Phones have no stats line, so nothing is added there.
- **V3 Box.** Band "Value", with the reader's store as the aside ("Mana Pool prices"). The figure is in the display face, whole dollars, the way the Stats page writes money.
- **V4 Change.** A mono line in `--success` or `--danger`: `+$277 (+8.5%) in the last 30 days`, or `since Dec 17` for All and early days. Under it is the split: `+$104 from prices · +$172 from cards added or removed`.
- **V5 Line.** Drawn like the admin Costs `Trend`: 2.5px accent polyline, 12% accent wash, mono scale at the top and bottom, dates underneath. The scale is rounded around the values, not drawn from $0. Days History lists get dots: a green ring for cards added, a red ring for cards removed, filled accent for today. A pointer or finger on the line shows a hairline, a filled dot and `Jan 22 · $3,476` at the top right. The page still scrolls vertically (`touch-pan-y`).
- **V6 Range.** A compact `SegmentedSwitch` (radio), offered only for spans the history covers: none for the first 30 days, then 30 days (default) · All, with 90 days and 1 year joining as the history grows.
- **V7 Moved most.** Up to five cards by the size of their move across your copies over the range, in either direction. They use History's `RowLine` look: name; set · ×N · then → now; a mono delta.
- **V8 Foot.** The dot key, plus the Stats collection card's caption reused as is (`decksStatsCopy.collection.caption`).
- **V9 Early days.** On day 1, the figure and one line only. Days 2 to 6 show the short line, the change `since Dec 17`, and `Tracking since Dec 17 · N days so far` in the foot.
- **V10 Edges.** A failed read keeps the band and shows one line. It is a read, so there is no toast. With nothing priced there is no box and no head figure.
- **V11 A day's figure** is the copies held that day × that day's price in the reader's store, at each copy's finish. Basics are not counted. Changing store redraws the line from that store's totals.
- **V12 Decks › Stats.** "Your collection, put to work" gains a Shell foot, `Value over time ›`, drawn like Last played's `See every game ›`. It shows only when something is priced.

## Answered questions (Hugh 2026-12-17)

- **Q1** The price run saves a daily total per account per store: value, priced copies, and the value of cards added or removed that day. The box reads those rows plus today's live figure. This lets 1 year and All reach past History's 90 days, and makes the V4 split a sum.
- **Q2** Yes to the Stats foot link (V12).
- **Q3** Nothing on Home for now. Revisit once there is a month of data.

## Files

- `proposal.diff`, against main 92558d45: `value-box.tsx` (new), `collection-value.ts` copy (new), `history-list.tsx` (`value` prop), `collection-place-head.tsx` (`stats.worthCents`), `collection-card.tsx` + `lineup-view.tsx` (`CollectionFoot`), `decks-stats.ts` (`valueLink`). It is presentational only: no loader, table or action.
- `art/cv-*.webp` frames, `scratch-gen/` render harness (HOW.md), `canvas.json` + boards.

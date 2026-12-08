# Readiness Review · Store choice on set pages

**Verdict:** 🟢 Green
**Audited:** 2026-12-08, self-assessed by account 1 against main 5c2ac11 (Hugh runs the brief audit before build)
**Related:** store choice (`design_handoff_the99_store_choice/`), `cost-strip.tsx`, `set-grid-view.tsx`, `sets/[code]/page.tsx`, #3612 carts

## Data contract
- ✅ Prices already follow the reader's store: `readerStoreForPage` → `loadSetGrid(userId, code, store)`, cache key `["set-grid-3", code, store]`.
- ✅ `STORE_INFO` carries `name`, `figure`, `cart`, `paste`: everything the strip draws. No new reads.
- 🟡 **G1** `sets/[code]/page.tsx` passes `canChange={storePreferenceEnabled(env)}` to `StoreProvider` (one `requestFlags` read, shared with the store read).

## Codebase fit
- 🟡 **G2** `CostStrip`: store line (`CopyLines` + `StoreDoor`) under the figure line, above caveats; new `pasteLines` prop; with `!store.cart` a foot (hairline top, 12px gutter) with `storeCopy.noCart` + `StorePasteRow`. `SetGridView` passes the shown missing cells as `1 Name` lines.
- 🟡 **G3** `setPageCopy.cost.send / sendAria / cartAria / expandAria` take the store name (`copy strings.ts`).
- 🟡 **G4** `setPageCopy.cellPrice.*` say Mana Pool and have no callers (cells use `storeCopy.noStockAria`): remove.
- 🟡 **V5** With `pricedCount === 0` the `noFigure` caveat is not drawn (the store line says it).
- ✅ Shipped parts only: `CopyLines`, `StoreDoor`, `StorePasteRow`, `ExternalLink`, the dashed no stock tag. No new tokens.

## Presses (press-registry rows)
- ✅ Send / Cart, Open paste page: link-outs. Change store: navigation with `PendingReporter`. Fold: shipped.
- 🟡 **G5** Copy the list (set page): Instant. Failure today is `role=status` only; raise the page toast (`SocialToast`, `copy strings.ts`). Same component on the deck strip and the cart.

## Tests
- 🟡 **G6** `cost-strip.test.tsx` asserts Mana Pool in aria names; add per-store cases: store line, door, paste foot, none priced drops the count line.

## Cross-cutting
- ✅ Phone and desktop in one component; the folded row is unchanged (Q1). The spoken toggle name carries the store.

## Non-blocking questions
- None. Q1 to Q3 approved as drawn (README).

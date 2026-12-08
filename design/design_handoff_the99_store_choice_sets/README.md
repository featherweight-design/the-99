# Store choice on set pages · R1 (addendum)

Account 1, 2026-12-08. Status: **R1, approved by Hugh 2026-12-07 ("LGTM").** Q1 to Q3 stand as drawn. Addendum to `design/design_handoff_the99_store_choice/` (brief 3.6,
Vendor chooser). Canvas (Design type): https://claude.ai/artifact/2aN2ReB6wXR45PZYonPrH2 (Main, Stores, Send, NotSold).

**Locked (Hugh, 12-04):** a chosen vendor must show on the set page too.

**Answer to the open question, "does each set page follow the chosen vendor today?"** Prices: yes. `sets/[code]/page.tsx`
reads `readerStoreForPage`, `loadSetGrid(userId, code, store)` prices from that store, and the grid's cache key carries the
store. Naming and buying: no. The strip never says which store, the cells' figures are bare, the `StoreProvider` there is
not given `canChange` (so no Change store link could draw), and for TCGplayer and Card Kingdom `carts` is empty, so the
Send button disappears with nothing in its place. The set index (`/collection/sets`) shows no prices.

## Decisions log

| # | Call | Why |
|---|---|---|
| V1 | The cost strip names the store once, under the figure line, above the caveats: `storeCopy.provenance(store)` (+ `marketNote` for TCGplayer), mono 10 `--fg-locked`. With nothing priced, `provenanceUnpriced`. | The exact strings and function the deck Shopping strip and cart checkout use, so the label reads the same everywhere (brief constraint 4). Cells stay bare (store choice call 3). |
| V2 | Changed in Settings only, through the shipped `StoreDoor` (` · Change store` to `/settings#settings-store`, washed). The page passes `canChange={storePreferenceEnabled(env)}` like the deck pages. | One setting in one place (store choice call 1), same door as the strip and cart (call 2). No new control. |
| V3 | Phone folded row unchanged; the store line is the fold's first line. The toggle's spoken name gains the store (`$81.67 at Card Kingdom. Show the full cost…`, `with the Card Kingdom link`). | A store name does not fit the 44px row at 390 beside figure and count. Q1 asks Hugh. |
| V4 | Mana Pool keeps `Send N to Mana Pool` / `Cart i of n` (#3612), now worded from `StoreInfo`. A store without `cart` gets the Shopping strip's foot inside the strip: `storeCopy.noCart`, then `StorePasteRow` (Copy the list + Open {paste}). Lines = the same filtered missing cells the Send carries. | Store choice call 6 already named the set page's Send as following the store's cart flag; the paste row is the shipped answer for a cart-less store. One count rule (#330). |
| V5 | Not sold: cells keep the dashed `no stock` tag (aria `No price from {store}`); the strip caveat `N have no price from {store} and aren't in this figure`. With nothing priced the figure is `no price`, the store line `no prices from {store} for these`, and the count caveat is dropped. Not-sold cards stay in the copied list. | Shipped silence rules (call 7), store-named. The dropped caveat repeated the store line. Q3 asks Hugh about the list. |

## Presses (press-registry rows to add)

| Press | Surface | Class | Answer |
|---|---|---|---|
| Send N / Cart i of n | `cost-strip.tsx` | link-out | Shipped pressed fill (90%); new tab. |
| Copy the list (set page) | `store-paste-row.tsx` via `cost-strip.tsx` | Instant | `✓ Copied` swap 1.5s, announced. Failure: page toast `Couldn’t copy the list. Try again.` (W4, clipboard). |
| Open Mass Entry / Deck Builder | `store-paste-row.tsx` | link-out | ExternalLink press; new tab. |
| Change store | `store-door.tsx` | navigation | Pressed ink `--fg`; `PendingReporter` escalates at 400ms; Settings washes the Store section. |
| Cost fold (phone) | `cost-strip.tsx` | Instant (shipped) | Opens at the press. |

## Questions (approved as drawn, 2026-12-07)

- **Q1** Folded phone row names no store (V3). OK, or trade the count for the store?
- **Q2** The copy-failure toast is a new string; the deck Shopping strip and cart share Copy the list and would take it too.
- **Q3** Not-sold cards stay in the copied list (V5), or leave them out (copied count then differs from missing count)?

## Gap report (engineering)

- G1 `sets/[code]/page.tsx`: `StoreProvider` lacks `canChange`; pass `storePreferenceEnabled(env)` (reuse the one `requestFlags` read).
- G2 `cost-strip.tsx`: no store line, no `StoreDoor`, no paste foot; add V1/V4 (new `pasteLines` prop from `set-grid-view.tsx`).
- G3 `set-collections.ts` `cost.send / sendAria / cartAria / expandAria` hardcode "Mana Pool"; take the store name.
- G4 `cellPrice.neverStocked / soldOut / noFigure` in `set-collections.ts` still say Mana Pool; check for callers (cells already use `storeCopy.noStockAria`) and remove or store-name them.
- G5 `StorePasteRow` copy failure is screen-reader only (`role=status`); raise the page toast (W4). Applies to the deck strip and cart too.
- G6 Tests: `cost-strip.test.tsx` asserts `Mana Pool` in aria labels; add per-store cases (provenance line, door, paste foot, none-priced drops the count line).
- `scratch-gen/proposal.diff` is the drawn change against main 5c2ac11 (reference, not shipped code).

## Files

| File | What |
|---|---|
| `Main.dc.html` | Calls V1 to V5, presses P1 to P5, Q1 to Q3 |
| `Stores.dc.html` | The set page under Mana Pool, TCGplayer and Card Kingdom at 1300, 390 folded and unfolded |
| `Send.dc.html` | Send (Mana Pool), Copy the list and Copied, the copy failure toast, Change store pressed |
| `NotSold.dc.html` | Some cards not sold (Card Kingdom), none sold (TCGplayer) |
| `copy strings.ts` | Every string the set page draws for the store, new and reused |
| `READINESS.md` | Readiness and the engineering gaps |
| `art/sv-*.webp` | The frames (2x) |
| `scratch-gen/` | Fixture, shot and board scripts, `proposal.diff` (the drawn change). Reference only; never import. |

Open the `.dc.html` files next to `support.js` and `art/`.

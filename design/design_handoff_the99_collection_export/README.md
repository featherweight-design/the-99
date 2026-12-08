# The 99 — collection export (design handoff · R5)

Brief: Hugh, 2026-12-08 ("Design, collection export (cards and tokens)"). Canvas: https://claude.ai/artifact/UQzwJpvk3QXhD1FWF8fvTR
**Status: R5, approved by Hugh 2026-12-08.** R1 (a Settings row) was rejected: "export their collection from their collection." R2 (a download icon on the phone tab strip) was rejected: no room on the Collection tabs, and the mocks weren't the app as it stands. R3 (a row in the Add cards sheet): Hugh asked whether players would find it, and pointed to a ⋯ inside Collection › Cards. R4 (that ⋯ at both widths): on desktop it was too hidden, so desktop gets dedicated Update and Export head buttons and the ⋯ stays on phones. Every new string is DRAFT for `/copy-review`. Extends the deck ⋯ (`deck-card-overflow.tsx`, `deck-menu-sheet.tsx`), the deck Export (`spine-desktop.tsx`, `export-dialog.tsx`), `design_handoff_the99_pending_presses` (Waits), `docs/agents/error-placement.md` (W1) and `design_handoff_the99_token_scan_manage`.

**How it is drawn.** Every frame is the real Collection page rendered from main `52e0ab5` with `proposal.diff` applied: the shipped shell (`NavRail`, `MobileHeader`, `TabBar`), `CollectionPlaceHead`, `CollectionBrowser` (toolbar with the new ⋯, Quick chips, keys, rows on the phone and the art grid on desktop, with the token round's fixture cards and art: 14 cards and 10 tokens), and the shipped empty page (`CardFan`, `EmptyState`, `CollectionEmptyDoors`). The file board renders `exportCsv` as a spreadsheet opens it. Renderer: `scratch-gen/` (HOW.md).

**How other apps do it** (checked 2026-12-08): ManaBox, the Collection tab's ⋯ menu; Moxfield, the Collection page's More; Archidekt, an Export button under the collection's name; Deckbox, the inventory's Tools; Dragon Shield web, an Export button on Inventory. All on the collection, all the whole collection as one CSV.

## Calls

1. **X1 · Desktop: Update · Export · Add cards in the head** (from md). The deck header's Update · Export, "collection" dropped from both labels for room. Update is the shipped Update collection button relabelled (`collectionExportCopy.headUpdate`; `collectionEditCopy.head.update` stays for the phone sheet row); Export is new (ghost, the deck Export's download mark, aria "Export your collection").
2. **X2 · Phone: a ⋯ at the end of the Cards toolbar** (row B, after Filters, Sort and the count; fits at 360). The deck menu sheet (`DeckMenuSheet`, `SHEET_ROW`), head "Your collection" and what it holds, two rows: **Update collection**, **Export collection**. Below md only (`md:hidden`): from md the head's buttons show. `FilterBar` takes a `menu` slot in its compact form. Nothing joins the tab strip; the Add cards sheet is as shipped.
3. **X3 · Both open Export collection**, the deck Export dialog's chrome (560 px modal at md, bottom sheet on the phone), focus back to the press that opened it. The ⋯'s dialog is portalled to the body (the toolbar is a sticky z-2 layer under the tab bar). Counts, the file's columns, a line on Type, one press: **Download CSV**. Opened from the phone ⋯ with a filter or search on, it adds "Your filters don't change the file. It holds your whole collection."
4. **X4 · Download CSV is a Waits press.** Busy edge at once, label kept, nothing dims or locks; a second press is ignored (`aria-busy`). Past 2 s: "A big collection takes a few seconds."
5. **X5 · Saved / refused.** The browser's own download takes the file; the dialog answers "Saved the-99-collection-{date}.csv to your downloads." A refusal is a `MutationError` under the press, in the dialog (W1); the next press clears it.
6. **X6 · One file, cards and tokens together**, a `Type` column on every row; no cards-only or tokens-only choice.
7. **X7 · Empty collection: no door.** No head buttons and no toolbar, as shipped; the empty page's Upload a file is its door.
8. **X8 · The count is the one the app shows.** A hand-edited token count exports over the upload's, unmarked; re-uploading leaves the hand layer standing.

## The file

One row per holding, cards then tokens, each by name. Headers are ones `parseCollectionCsv` already reads, so the file uploads back unchanged; `Type` is new and ignored by the upload. Column order is engineering's call.

| Column | Holds |
|---|---|
| Type | Card or Token |
| Name | As Cards shows it |
| Set code | Capitals, as printed (Q3) |
| Collector number | As stored (31, 12a, ★) |
| Quantity | The count Cards shows (X8) |
| Foil | normal / foil / etched (the upload's words); tokens always normal |
| Condition | Only when the upload had one |
| Scryfall ID | The printing; required on every token row (G3) |

Not in the file: wishlist, proxies, decks, History, prices, spares. UTF-8 with a byte-order mark (Excel reads accents), CRLF line ends, RFC 4180 quoting (names with commas).

## Gaps for engineering

- **G1 · The route.** `GET /api/collection/export` (signed in, rate limited, `Cache-Control: no-store`), answering `text/csv`. The client fetches it and hands the blob to an `<a download>` so the dialog can draw busy, saved and refused; a plain link would lose all three. Measure p95 on staging for an 18k-card account and record the press in `press-registry.md` (Waits; Heavy if p95 > 1 s, which changes no drawing here: X3 already covers the long wait).
- **G2 · Token counts.** The phone ⋯ takes cards and tokens from `CollectionBrowser`'s own rows (tokens ride the list as `kind: "token"`). The desktop head's dialog needs `stats.tokens` (copies, via `heldTokenTotals`) from the layout and `refreshCollectionHeader`.
- **G3 · Token rows need a Scryfall ID.** The upload knows a token only by its printing id (`matchRows`). Rows come from `token_printing_holdings` + `token_hand_printings`; a token-level hand count with no printing breakdown (or a remainder over the printings' sum) names the printing the deck chain would draw (most-held with art, else the catalog's). Without this, a re-upload drops those tokens as unmatched.
- **G4 · Token names.** A double-faced token exports Scryfall's printing name (`Soldier // Eldrazi`), not Mana Pool's product name.
- **G5 · Large files.** Stream the rows rather than build the string in memory if 18k-card measurements say so; the drawing does not change.

- **G6 · Tests and probes.** New testids `collection-export` (head Export), `collection-cards-menu` (the phone ⋯) and `collection-export-phone` (its row). A collection of tokens only: check the page renders `CollectionBrowser` (and so the ⋯) when it holds tokens and no cards.

## Open questions

- **Q1** The ⋯ shows on Cards only, not Sets, Proxies, History or Wishlist. Recommend accept: Cards is the collection itself.
- **Q2** A Copy to clipboard press beside Download, as the deck dialog has? Recommend no.
- **Q3** Set codes in capitals? Recommend yes; the upload reads either case.

## Boards

| File | What |
|---|---|
| `Main.dc.html` | X1–X8, the desktop head, Cards with the phone ⋯, the menu sheet, the export sheet; Q1–Q3 |
| `States.dc.html` | Phone 390: rest, ⋯ pressed, with a search on, Export collection, Download pressed, past 2 s, saved, refused, empty. Desktop 1300: rest, Export pressed, then the same. Phone 360: row B and the ⋯ sheet |
| `File.dc.html` | The file as a spreadsheet opens it, each column, a hand-edited count, what is not in it |

## Files

`README.md`, `READINESS.md`, `proposal.diff` (against main `52e0ab5`: `collection-cards-menu.tsx`, `collection-export-dialog.tsx`, `export-icon.tsx`, `export-csv.ts`, `collection-export.ts` copy, and edits to `collection-place-head.tsx`, `filter-bar.tsx`, `browser.tsx`), the boards (`*.dc.html`, `canvas.json`, `support.js`), `art/` (ex5-* states, ex-file-* file boards) and `scratch-gen/` (the renderer; HOW.md).

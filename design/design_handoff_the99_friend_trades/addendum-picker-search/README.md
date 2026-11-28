# Addendum: the trade picker's search, a steady box, a price on every tile (approved R1, 2026-11-28)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`, #3401). Approved by Hugh on
2026-11-28 with Q1–Q4 as recommended. **Nothing locked is reopened**: the sheet,
the sides, Add, the Wants and Offered chips, the wishlist and key lines and the switch stay as README §2 "Picking" and `Propose.dc.html` draw them.

Boards: `canvas/` (open `Main.dc.html` from disk; `canvas.json` lays them out), previews in `previews/`. Review canvas: https://claude.ai/artifact/FNpN1wjEhiANit3RvsXFrF (private to Hugh).

## The problems

1. **Scale.** The picker is drawn with 6 and 12 spares; real collections list thousands (the audit account has 2,926). Below the switch nothing
   helps you find a card, and `trade-sheet.tsx` renders every line at once.
2. **The box jumps.** An empty side draws its + slot and "Add from X's spares below."; the first pick swaps that for the total, `N cards`, and
   the store line, and Send offer replaces the foot's line. On the R11 renders the switch moves 16px (phone) and 17px (desktop) between S2 and S3;
   more where the store line only appears after a pick. Everything under the box, the switch and the tiles, moves under the thumb.
3. **A blind pick.** A tile's price shows only in its side's total after you add it.

## Calls: search

| # | Call |
|---|---|
| S1 | **Search alone.** The Spares tab's `DeckSearchField` (`size="sheet"`, `narrow`: 44px, 15px magnifier, ✕ only while there is text, accent edge while a query is on), placeholder `sparesSearchCopy.search.placeholderCompact` "Name or type…", and the Spares tab's matcher (`filterSpares`' search: name or type line, word prefix). **No Filters, no Sort** (X1): Filters on a phone opens the Collection sheet, a sheet on the sheet; the 640px desktop sheet sits under the chassis's 1000px wide form, so it would be the compact row there too. Wanted is already the order; color and type read through search ("goblin", "artifact"). |
| S2 | **Under the switch, full width**, phone and desktop, 10px below it. Then the result line (only while a query is on), then the locked lines (wishlist line, key line), then tiles. |
| S3 | **Result line**: `sparesSearchCopy.result(shown, total)` ("38 of 2,926 spares"), mono 11px `--fg-faint`, 10px under the field. Thousands separators there and in the switch counts (`2,926`). |
| S4 | **Wanted first holds inside results.** The wishlist line counts the matches ("One is on Colin's wishlist, listed first."); none among them → "Add from your spares below." |
| S5 | **No results**: `sparesSearchCopy.none.heading(q)` and `.body(friend)` in the picker's empty box; on your side the body is its first sentence only (no "may still have it in a deck"). The field's ✕ is the way back. |
| S6 | **A picked card the query hides stays in the box** (the box is the trade; the query narrows the picker). One mono 11px `--fg-muted` line under the result line: "Not shown here: Ghalta, in the trade above." / "Not shown here: 2 cards in the trade above." (new strings, `tradeCopy.pick.hidden`). To take it out: clear the query, press ✓ In the trade. |
| S7 | **Each side keeps its own query** while the sheet is open (`Compose` gains `query: { them, you }`); both clear when it closes. The field's accessible name names the side: "Search Colin's spares by name or type" / "Search your spares by name or type". (Q1) |
| S8 | **60 tiles, then Show more**: `collectionPlaceCopy.showMore(n)` "Show more (2,866 more)", GhostButton centred 18px under the grid, 60 more per press, per side, reset by a new query. **The switch and field stick** under the sheet's head once the picker's top reaches it (`--surface-raised`, 1px `--border` under, `0 8px 16px -10px rgba(0,0,0,.7)`); a new query scrolls the list so its first row sits under them. (Q2) |

## Calls: the box keeps one height (composing states: draft, askBack, counterDraft, revise)

| # | Call |
|---|---|
| B1 | **Each side draws the same four rows, filled or empty**: the label; one card row exactly the card's height (64×89 phone, 78×109 desktop; the dashed + slot fills it when empty); the figure line, 22px (`$14.50  1 card`; empty: **`$0.00  0 cards`, both in `--fg-faint`**); one reserved mono 11px note line, 16.5px (`2 of 3 priced` when it applies, else blank). "Add from X's spares below." leaves the empty side: the picker's own line and the foot already say it. |
| B2 | **The store line is always drawn**, `min-height` two lines on a phone (33px), one on desktop (16.5px). With no card on either side it reads the store's own line, `storeCopy.provenance(info)` · `lastChecked` ("single-copy prices on Mana Pool · last checked Saturday"), not `provenanceUnpriced` ("for these"). |
| B3 | **The foot holds 44px** (`min-h-[44px]`, ACTION_SIZE's height), so Send offer arrives in place of nothing taller; the line sits centred beside it or alone. |
| B4 | **Past what fits, the card row scrolls sideways** (phone two whole cards and a peek, desktop three) under a 20px fade at the cut edge, instead of wrapping to a second row. Adding a card scrolls the row's end into view. |
| B5 | Result: picking or putting back a card moves nothing below the box (B7, B8: the switch's top is at the same y in all four states). |

## Calls: a price on every tile

| # | Call |
|---|---|
| P1 | **On the card, bottom left**, 6px in from the left and bottom edges, over the collector line and the foot of the text box, clear of the P/T box. Add and the chips row don't move; the tile is no taller. Both sides (Colin's spares and yours). |
| P2 | **The shipped PriceTag look**: IBM Plex Mono 10px/500, tabular figures, `--accent` ink, 1px `--accent-dim` edge, 4px radius, 5px side padding, 17px tall; on art it takes the BuyTag tile plate (`color-mix(in oklab, var(--bg) 92%, transparent)`). |
| P3 | **No price: nothing drawn** (PriceTag's "silence is a state": a dash or $0.00 would claim a figure the feed never gave). The box's "N of M priced" says it once the card is in. |
| P4 | **The figure is the side total's**: `TradePrices.cents[oracleId]`, the reader's store, single copy, `formatCents`. Spoken in Add's name: "Add Ghalta, Primal Hunger, $14.50" / "In the trade: …". |

### The numbers that make it fit

- Plex Mono's advance is 0.6em: 6px a character at 10px. `$14.50` = 36 + 10 padding + 2 edge = **48px**; `$1,234.56`, the widest expected, = **66px**.
- Tiles: phone 390, three across: **115×161** (tag 42% of the width); phone 360: **105×147** (66px tag = 63%); desktop sheet, four across: **141×197** (34%).
- Height: 17px, inset 6px from the bottom: the tag's top sits 23px up a 161px card, inside the bottom 15%, below the text box's last line on most cards, and never reaches the mana cost or the P/T box.

## Decisions (Hugh, 2026-11-28: all as recommended)

- **Q1** Queries are kept per side (S7), not shared and not cleared on switch.
- **Q2** The switch and field stick under the sheet's head while scrolled (S8).
- **Q3** The price sits on the card art (P1); beside Add (X2) is not taken.
- **Q4** Counters (Answer S5, S8) hold their ADDED / TAKEN OUT caption row and the `was $N` line on both sides the same way (drawn for Propose only here).

## Boards

Main · ▶ Prototype (phone; type, switch sides, Add; 27 and 17 cards stand in for 2,926 and 412) · B1 a large list · B2 a query with results ("ally") ·
B3 no results · B4 a picked card the query hides · B5 switching sides with a query on · B6 scrolled deep, sticky, Show more · B7/B8 the box at one
height (both empty, one side, both, several) · B9 the tile price and its numbers · X1 Filters and Sort in the sheet, X2 price beside Add: not taken.

## How the boards were made

`scratch-gen/gen.py <root> --files` writes the canvas (`canvas/` here; without `--files` it points at the review canvas's uploaded blobs), hand-drawn on the default theme's tokens with geometry measured from the R11 renders
(`S2`, `S3t`) and read from `trade-sheet.tsx`, `trade-tab.tsx`, `spares-chassis.tsx`, `cards/price-tag.tsx`. Card art: crops of the R11 renders
and `design_handoff_the99_strategy_focus/art/c-*.jpg`. Prices on the boards are placeholders, not Mana Pool figures. Previews: `prev.py` + `shot.js`.

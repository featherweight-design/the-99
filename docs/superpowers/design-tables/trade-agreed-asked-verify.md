# Verify: trade-agreed-asked (implementation vs property table)

## PASS 1 (rows)

### Chips row container
- Position mt 6px, flex gap 4px, min-w-0: MATCH (trade-sheet.tsx chips div `mt-[6px] flex min-w-0 gap-[4px]`)
- aria-hidden: MATCH
- Order Accepted/Asked then wanted: MATCH (theirChips array)
- Sharing (one fills, two share): MATCH (TileChip flex-1 basis-0; hug flex-none)
- Not presses: MATCH (spans)

### Accepted chip
- TileChip success tone, label chipYours, "✓" 11px shrink-0, color/bg 14%: MATCH (tile-chip.tsx AskChip)
- Shows when committedToReader>0 && free>0: MATCH (trade-sheet askOf: side them, !allPromised, committedToReader>0)
- Height 20px: MISMATCH - design 20px / implementation 22px (tile-chip.tsx TileChip `h-[22px]`, no picker override)
- Padding 0 4px, radius 4px: MATCH (CHIP_SIZE.picker px-[4px], rounded-[4px])
- Gap 4px: MISMATCH - design 4px / implementation 3px (tile-chip.tsx CHIP_SIZE.picker `gap-[3px]`)
- Type Plex Sans 500 11px: MISMATCH (minor) - design 11px / implementation 10.5px below 375px, 11px from 375 (CHIP_SIZE.picker)
- Sizing flex 1 basis 0 min-w-0, label truncates: MATCH

### Asked chip
- TileChip accent, label chipAsked, 6px dot bg currentColor: MATCH (AskedDot)
- Shows when ask === "requested", same read as Spares tab: MATCH (loadAskedOf mirrors rowAsk: first open ask, this friend's holder)
- Height/gap/type: same MISMATCHES as Accepted (22px, 3px gap, 10.5px)
- Free count unchanged, Add live: MATCH

### Wanted chip (hugging)
- Second in row, flex none when beside ask chip: MATCH (hug={ask !== null})
- Wishlist glyph 11x11 fill, stroke 1.8, accent: MATCH (WishGlyph 11)
- Phone word dropped (`hidden md:inline`), desktop keeps word: MATCH
- Phone padding 0 5px, gap 4px, height 20px: MISMATCH - design 5px/4px/20px / implementation px 4px, gap 3px, h 22px (tile-chip.tsx CHIP_SIZE.picker, h-[22px])
- Deck-need glyph 8x8 dashed circle, muted bg 12%: MATCH glyph/tone (DeckDot, CHIP_TONE.muted); padding/height same mismatch as above
- Not wanted: no chip, ask fills: MATCH
- Spares tab reference tile unchanged (half beside count, 22px, 11.5px, 6px): MATCH (size "tile", hug false)

### Add press
- Label "+ Add" + "· N free" mono 400 10.5 faint: MATCH
- Height 32 / md 28, mt 10, radius 7, border 1px border-strong, 12.5px 500, gap 5: MATCH (trade-sheet.tsx press button)
- Stays a press: MATCH
- Spoken with Accepted: tradeCopy.agreedPartAria(name, line.committedToReader) appended via `spoken` + personAttrs: MATCH
- Spoken with Asked: tradeCopy.askedAria(name, asked[oracleId]): MATCH
- Price plate: unchanged, not in diff: MATCH

### In the trade state
- Press styling/aria-pressed/heights unchanged; chips row still draws (askOf independent of picked, allPromised excludes picked): MATCH

### Other states
- Every copy agreed flat label, partial/other's yes no chip: MATCH (allPromised null; committedToReader 0 gives null)

### Keys
- KEY_BOX + MarkKey replaces ul, testids on box (both picker sides, callout wanted-key): MATCH
- Box border hairline var(--border), radius 12, flex-col gap 8, padding 11/14 (md 16): MATCH (mark-key.tsx KEY_BOX)
- phoneColumns=2 grid gap-x 12 gap-y 6; md flex-wrap; mono 10px / md 10.5px; entry gap 5: MATCH
- Wishlist glyph accent 12x12 fill 1.8: MATCH; deck dashed 8x8 faint: MATCH (DeckDot inherits fg-faint via key color)
- Asked entry 6px dot accent, only when drawn: MATCH (anyAsked / callout asks.includes)
- Accepted entry "✓" success 11px: MATCH (line-height 1 not set; negligible)
- Order wishlist, deck, asked, accepted: MATCH
- Your side wants entry: MISMATCH - design 12x12 stroke 2 / implementation SpareGlyph size={13}, strokeWidth 1.8 (trade-sheet.tsx key marks `SpareGlyph size={13}`; spare-key-item.tsx:63-65)
- Your side offered/promised: 12x12 stroke 2 fact/muted: MATCH (OfferedGlyph, LockGlyph; color fg-muted)
- Your side no asked/accepted entries: MATCH
- Spares tab key shows without switch: MATCH (spares-wanted-callout.tsx key renders when marks.length>0 outside the switch block)

### Wanted call-out
- Shell, row gap 11, row padding 11/14 md 10/16, icon tile 30x30 r8, accent/fact tint: MATCH (TodoRow unchanged; shell uses surface-rail/border tokens)
- Trade press text press + chevron, 96x36 / md 132x36, radius 8, border-strong, 600 12.5, gap 5, nowrap: MATCH (TodoRow pressClass)
- One press per call-out, on last row: MATCH (you-want-only row when theyWant empty; else wants-yours row)
- Opens blank new trade: MATCH (open({kind:"new"}))
- Hide when live trade / held: MATCH (`!live && !trades.held`)

### Friend Wishlist tab call-out (C11)
- markTone="fact" on the spare TodoRow: MATCH (friend-wishlist-have.tsx:95). Note: it also applies when only under-threshold spares exist (row glyph fact); the under glyph in the row/key (UnderGlyph) stays fg-faint, MATCH.

### Copy keys
- chipYours = "Accepted", chipAsked, agreedPartAria, askedAria, callout.keyAsked, keyAccepted, sheet.press: MATCH (called with (name, n) args). Tests moved: friend-spares-tab/trade-sheet tests changed.

### C8
- No change; not in diff: MATCH

## PASS 2 (state coverage)
- Accepted + wanted: REACHABLE (committedToReader in FriendSpareLine; askOf; WantedChip hug)
- Accepted, not wanted: REACHABLE
- Asked + wanted: REACHABLE (loadAskedOf -> TradeSheetData.asked -> TabTrades.asked -> TradeSheet; page.tsx loads it)
- Asked, not wanted: REACHABLE
- In the trade: REACHABLE
- Every copy agreed: REACHABLE (unchanged flat label)
- Partly promised on friend's side: REACHABLE
- Someone else's yes: REACHABLE (committedToReader 0)
- Neither: REACHABLE
- Key, Accepted drawn: REACHABLE (anyAccepted; callout via rowAsk)
- Key, Asked drawn: REACHABLE
- Key, neither: REACHABLE (MarkKey null on empty; KEY_BOX empty:hidden)
- Call-out you-want only: REACHABLE
- Call-out both rows: REACHABLE
- Call-out trade live/unanswered: REACHABLE
- Spares tab key no switch: REACHABLE
Note: the loader path (loadTradeSheet via trade-sheet-host) also carries `asked`, so picker opened from deck/shopping hosts gets it.

## GAPS
1. src/components/social/tile-chip.tsx:36 (TileChip) - height - design 20px (picker chips) -> 22px.
2. src/components/social/tile-chip.tsx:17 (CHIP_SIZE.picker) - gap - design 4px -> 3px.
3. src/components/social/tile-chip.tsx:17 (CHIP_SIZE.picker) - font-size - design 11px -> 10.5px below 375px width.
4. src/components/social/tile-chip.tsx:17/36 (hug wanted chip, phone) - padding - design 0 5px (glyph-only, wishlist and deck-need) -> 4px.
5. src/components/social/trade-sheet.tsx (your-side key `wants` entry) and spare-key-item.tsx:63-65 - glyph - design 12x12, stroke 2 -> 13x13, stroke 1.8.

VERDICT: 5 visual gaps, 0 state gaps

## Resolution (before the PR opened)

- Gaps 1 to 3 (picker chip 20px, gap 4px, 11px): resolved from the drawn pattern, no change. W2 (addendum-wanted) says the picker "keeps the picker's chip height and type size", and the picker's shipped chip is 22px, gap 3px, 10.5px below 375 and 11px from 375 (`CHIP` in trade-sheet.tsx before #3503, now `CHIP_SIZE.picker`). The boards draw that chip at 20px; the build keeps the shipped one, as W2 rules.
- Gap 4 (hugging wanted chip, phone padding 0 5px): fixed, `max-md:px-[5px]` on the hugging chip (the word shows from md, at 0 4px).
- Gap 5 (your-side "wants it" key glyph 12x12, stroke 2): fixed, `SpareGlyph size={12} stroke={2}` (SpareGlyph takes `stroke`, default 1.8 for every other use).

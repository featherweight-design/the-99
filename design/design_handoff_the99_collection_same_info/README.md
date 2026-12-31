# Collection tiles and rows: the same information on every sort (approved R4, 2026-12-31)

Hugh asked for Collection's tiles and rows to carry the same information whatever the sort, with the set symbol in its rarity's color instead of the rarity in words, and the price always shown. Approved on 2026-12-31 ("This LGTM").

Boards: `Main.dc.html` (phone tiles, today and proposed), `PhoneRows.dc.html`, `DesktopTiles.dc.html`, `DesktopRows.dc.html`, `Details.dc.html` (date added), `Fold.dc.html` (when markers fold). Art is in `art/`. Canvas: https://claude.ai/artifact/E53HxCdEM7BgwRnF9L4gKS

Every frame is the real `CollectionBrowser`, rendered with sample cards. "Today" is main at 2b1d5997.

## Calls (approved)

- **C1 One set of facts.** A tile or row never changes with the sort. The date and price that joined on their own sorts go.
- **C2 Set symbol.** 14px on tiles and rows, phone and desktop (20px until Hugh asked for smaller on 2026-12-31, next to ManaBox’s 14px), in the rarity colors of the scanner release handoff (`RarityIcon`). The rarity in words goes from the screen and is still spoken.
- **C3 Tiles.** The symbol closes the marks line at the right. Under the name: set code left, price right. The tile is exactly as tall as today.
- **C4 Phone price.** Phone tiles drop the words "foil" and "max" from the price. Both are still spoken, and the foil mark stays. Desktop keeps them.
- **C5 Phone rows.** The symbol is centered above the set code. The price leads the type line.
- **C6 Desktop rows.** From 1024px the price has a column of its own, right-aligned. From 768px to 1023px it leads the type.
- **C7 Tokens.** The symbol draws in the quiet ink. No price.
- **C8 The key** is unchanged. Rarity is not in it.
- **C9 Markers fold sooner.** An in-use marker takes one of the three places, so the extras fold into `+N` one marker sooner on those tiles only.
- **C10 Date added** moves to card details, under the count in "In your collection": "Added Dec 12, 2026", "Last added Aug 26, 2026" with more than one copy (the newest one's date), "Since Sep 2, 2026" where only a "since" day is known.

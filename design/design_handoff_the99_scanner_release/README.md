# Card scanner: steady screen, prices, and Review shelf (approved R1, 2026-12-31)

Hugh asked for one scanner release: the screen stays put while a card is held up, every match shows its price, and Review slides up over the camera instead of leaving it. He approved it on 2026-12-31 ("This LGTM"), after the set symbol was added to the Added panel and drawn larger.

Boards: `Main.dc.html` (phone, today and proposed), `Asking.dc.html`, `Review.dc.html`, `Desktop.dc.html`. Art is in `art/`. Canvas: https://claude.ai/artifact/NR23WcPjy8qLjzrXebYzMo

Every frame is the real `ScannerView` or Add cards sheet, rendered with fixture data. "Today" is main at 89d1365d.

## Calls (approved)

- **R1 One change per card.** The panel appears on a match and stays until the card leaves the frame. This covers every answer: added, Not sure, the printing step, and the token pick. It extends the scanner-steady handoff's S1 to S5.
- **R2 Between cards** the panel is one line in one box, so only its words change. The Auto or Normal explanation shows until a card is on the list.
- **R3 Price.** The matched printing's price at the player's chosen store. No price draws nothing.
- **R4 Printing.** On the Added panel the type line gives way to the printing. A token keeps its type line.
- **R5 Set symbol.** 20px (28px until Hugh asked for smaller symbols on 2026-12-31), beside the printing, in the color of its rarity (below).
- **R6 Review** moves to the top right with its count. The bar at the bottom goes. The Auto and Normal control moves left.
- **R7 The shelf.** Review slides the list up over the camera. It goes back by a swipe down, ✕, or a press on the camera above it. Nothing reloads.
- **R8 The camera rests** while the shelf is open, so no card is added behind it.
- **R9 None of these** opens the shelf at the search field.
- **R10 The list.** Each line has its price, "each" when there is more than one copy. Foil switches it to the foil price. The total counts every copy.
- **R11 Clear** asks first: "Clear 12 copies?" / "They're not saved yet."
- **R12 Printing step.** The price sits beside the card's name and follows the printing selected.
- **R13 Desktop** has no shelf, since the list is already under the webcam. Prices, the total and the steady panel are the same.

## Rarity colors

| Rarity | Color |
| --- | --- |
| Common | `--fg` |
| Uncommon | `#8FB0C6` |
| Rare | `#E3BE55` |
| Mythic | `#F0642D` |
| Special, bonus | `#B98AE0` |
| Not known | `--fg-muted` |

The symbol is masked as `SetIcon` is: Scryfall's symbols carry no fill of their own.

## The Review list's symbol

Each line with a printing has its set symbol, 14px (20px until 2026-12-31), 8px before the printing, in the color of its rarity. Approved on the canvas 2026-12-31, after the rest.

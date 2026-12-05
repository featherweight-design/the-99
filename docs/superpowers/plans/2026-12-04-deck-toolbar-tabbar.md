# Deck toolbar R4, PR A: the switch moves into the tab bar

Handoff: `design/design_handoff_the99_deck_toolbar_width/r4/` (D1, D2, D4 and addendum G1, G2, G3). R4 replaces the width bands of R1/R2 and the R3 pinned-bar round.

## PR boundaries (R4)

- **PR C (merged, #3688):** phone dock scroll-hide.
- **PR A (merged, #3690):** `PinnedDeckWell` takes `DECK_BAR_IDS` and is always in the tab bar; `useToolbarScrolledUnderBar`, `data-toolbar-group`, the width bands and the hairline go; the draft note moves to the list caption (G2); the toolbar row hides with Stats/Notes lacking a line (G1); the stacked switch at 768 is left-aligned (G3). `ClearAutoButton` and `LockModeButton`'s `keepAsking` stay. Probes and tests rewritten.
- **PR B (this one):** the `12 auto` menu (desktop panel, phone sheet), the retired `*Mobile` copy keys, the dead phone fill / `phoneRows` / `order-*` classes.

## Route inventory

| Route | 390px | 767/768/820px | 1024px | 1440px | Shares with |
| ----- | ----- | ------------- | ------ | ------ | ----------- |
| `/decks/<id>` All | ☑ | ☑ | ☑ | ☑ | origin |
| `/decks/<id>` Shopping | ☑ | ☑ | ☑ | ☑ | `PinnedDeckWell` |
| `/decks/<id>` Stats | ☑ | ☑ | ☑ | ☑ | `PinnedDeckWell` |
| `/decks/<id>` Notes | ☑ | ☑ | ☑ | ☑ | `PinnedDeckWell` |

Inventory: `docs/superpowers/inventories/deck-toolbar-tabbar.json`. Behavior: `scripts/probe-deck-locks.mjs` (one line at 1440/1300/1024/820/768; no note in the toolbar) and `scripts/probe-deck-tabs-versions.mjs` (switch in the bar at rest and after scroll).

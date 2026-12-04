# Deck toolbar R4, PR C: phone dock scroll-hide

Handoff: `design/design_handoff_the99_deck_toolbar_width/r4/` (D5, phone scrolling). READINESS: Yellow (G1/G2 are not in this PR).

## PR boundaries (R4)

- **PR C (this one):** the phone Add a card dock steps away on scroll down and returns on the first scroll up. Three source files (builder-shell, builder-tabs, deck-toast-stack).
- **PR A:** the switch moves into the deck tab bar; the scroll-under hook, bands and hairline go; the draft note moves (after G2 is drawn); probes and tests rewritten.
- **PR B:** the `12 auto` menu (desktop panel, phone sheet) and the retired `*Mobile` copy keys.

G1 (toolbar row while Stats or Notes is open) and G2 (where the draft note shows in Shopping, Stats, Notes) are undrawn; neither is built here.

## Route inventory

| Route | 390px | 1300px | Shares with |
| ----- | ----- | ------ | ----------- |
| `/decks/<id>` at rest | ☑ | ☑ | origin |
| `/decks/<id>` scrolled down the list | ☑ | ☑ | `useHiddenOnScrollDown` (builder-tabs.tsx) |

Inventory: `docs/superpowers/inventories/deck-dock-hide.json`. Behavior: `scripts/probe-deck-tabs-versions.mjs` (dock top 770 of 844 away, 703 back; `--deck-foot-h` 0 away, 67 back; desktop dock stays).

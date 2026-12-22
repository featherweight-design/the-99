# Addendum: filter the trade picker by wishlist group (approved R1, 2026-12-22)

An addendum to the approved friend-trades handoff (`design/design_handoff_the99_friend_trades/`), its `addendum-picker-search`,
`addendum-wanted` and `addendum-spares-by-deck`. **Nothing else locked is reopened.** The groups are the boxes the Spares tab
draws for You want (`addendum-spares-by-deck`, D1 to D4).

Canvas: https://claude.ai/artifact/V2eKWK7LXWxfB1E9bWaqNe (Phone, Desktop). Frames: `art/`. Every frame is the shipped trade
sheet rendered from the app's own components and CSS with `scratch-gen/proposal.diff` applied (Amonkhet theme). Which card sits
under which deck is fixture data.

## The ask

Hugh: "Update the Propose a trade UI to filter by wishlist groupings (decks, added by you, etc.)." On R1: "This LGTM, please
proceed."

## Calls (all locked)

| # | Call |
|---|---|
| G1 | **`Wanted ▾` beside the search**, on both sides of the picker, in every mode that draws the picker. It is the app's `FilterPanel`: a sheet on a phone, a popover on a desktop, multi-select, open until closed. It sticks under the sheet's head with the switch and the search. |
| G2 | **The friend's side: the Spares tab's groups.** `Added to your wishlist` first, then `For {deck}` by name. A group with no card is not listed. A card two groups want counts in both. |
| G3 | **Your side: one group.** `On their wishlist`, the cards the friend wants. Their decks, and how a card came to be on their wishlist, are never shown or sent. |
| G4 | **Several groups on is OR.** The search narrows within them. |
| G5 | **On:** the trigger lights and counts the groups (`Wanted 2`). Each group on draws a removable chip under the search, then the result line (`9 of 30 spares`). The "listed first" line is not drawn while a group is on. Counts are cards. |
| G6 | **A picked card the filter hides stays in the trade.** The shipped line says so (`Not shown here: …`, picker search S6). |
| G7 | **Each side keeps its own groups** across the switch, and both clear when the sheet closes, as the searches do (S7). A change returns to the list's top and to its first page (S8). |
| G8 | **Nothing wanted on a side: no control there.** The search takes the row. A failed deck read leaves the hand-added group alone. |
| G9 | **On a desktop the popover stays inside the sheet** and stays open while groups are chosen, though the list under it changes length. |
| G10 | **No match.** A group on and a search that finds nothing draws the shipped empty box with `Keep only search`, the Spares tab's own way out. Not drawn on the canvas. |

## Copy

| Key | Text | Where |
|---|---|---|
| `tradeCopy.pick.onTheirList` (new) | On their wishlist | your side's one row and chip |

Reused as shipped: `sparesSearchCopy.wanted.label` (Wanted), `sparesSearchCopy.wanted.added` (Added to your wishlist),
`wishlistCopy.page.groups.deck` (For {deck}), `sparesSearchCopy.result`, `sparesSearchCopy.none.keepSearch`, `tradeCopy.pick.hidden`,
and `cartPanel`'s words inside the panel.

## Frames

Each at 390 and 1300: `rest`; `open` (panel open, none on); `sel` (panel open, two on); `deck` (one deck on); `two` (two groups on
and a picked card hidden); `yours` (your side, its group on); `scrolled` (from far down the list).

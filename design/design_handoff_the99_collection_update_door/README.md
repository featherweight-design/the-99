# Phone door into Update collection

Design canvas: https://claude.ai/artifact/7PDkj14roQ8q182fFtnaXY. Approved by Hugh 2026-12-04 (R1, Q1 and Q2 as recommended). (boards in this folder; images are in `art/`).
Every frame is the shipped components on main 782e51e with `scratch-gen/proposal.diff` applied, rendered with the
fixtures in `scratch-gen/`. The diff is a reference, not code to apply blindly. Candidates B and C are drawn by
`scratch-gen/entry.tsx` only and are not in the diff.

Boards: `Main.dc.html` (calls, before and after, candidates, desktop), `Phone-390.dc.html`, `Phone-360.dc.html`.

## The problem
#3611 put a bare refresh icon (`collection-update-phone`, aria-label "Update collection") between Wishlist and Add + on
the phone Collection strip. With five tabs, the icon and Add +, the strip is 403 px wide at 390: it scrolls sideways,
the tabs run 42 to 65 px, and at 360 Add + is cut off.

## What ships (recommended: a row in the Add cards sheet)

| # | Where | Change |
|---|---|---|
| U1 | Collection strip, phone | The icon link is removed. Add + takes `ml-auto` and sits alone at the trailing edge. |
| U2 | Add cards sheet, phone | The empty-state upload row (phone only, since 2026-10-09) is the door. With cards in (`totalCards > 0`) it reads **Update collection** (`collectionEditCopy.head.update`): refresh icon 16, accent text, `›`, 52 px tall, full sheet width, `href="/collection/replace"`, `data-testid="collection-update-phone"`. Its accessible name is exactly "Update collection". |
| U3 | `PlaceStrip`, phone | For a filled strip of five or more tabs the phone padding floor drops from 7 px to 2 px a side (`max-md:px-[2px]`); the equal shares space the tabs. Measured: 5 × 63 px at 390, 5 × 57 px at 360, Add + 54 px, no scroll. Tab height 47 px. Commanders (4 tabs) and About (not filled) are unchanged. |
| U4 | No collection / emptied to zero | No trailing control on the strip, as built. The page's Upload a file tile is the door. The sheet opened from the empty page keeps "Have a file? Upload it instead" (`totalCards` is 0: nothing to update). |
| U5 | As built | The row shows while the sheet's list is empty and no search results show; it gives way once a card is on the list. Desktop head unchanged. |

## Candidates (not recommended)
- **B. A line in the page head** beside the updated date. The phone has no head line today, so this adds about 44 px of chrome above every Collection tab.
- **C. A control in the app header.** The shell header is the same on every page; a Collection-only icon there is a new pattern and still a bare icon.

## Calls
- A over B and C: matches the shipped phone pattern (Hugh, 2026-10-09: "the strip has no room for the upload, so it lives here"), adds no chrome, and names the door in words.
- Copy: "Update collection" is locked and reused; no new strings. `uploadLead` / `uploadInstead` stay for zero cards.

## Open questions
- Q1. The door is one press further (Add +, then the row). Recommend accept.
- Q2. The Collection tour's Add cards stop does not mention updating from a file. Recommend leave the tour copy as is.

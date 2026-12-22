# Three small phone fixes: design handoff (approved R1, 2026-12-22)

Board: `Main.dc.html`, art in `art/`. Review canvas https://claude.ai/artifact/SydZVXPcoybGoAa97zdwsM, playable copy
https://claude.ai/artifact/5UkrNkNsQnizBJpGbcjBVu. The frames are the app's own components with sample data at 390 by 844,
on main at f6289cc6.

Brief (Hugh, 2026-12-22): "see if there are other swipe related or mobile specific changes we could make to ensure the
mobile experience is really excellent". Of the ten ideas that came back he picked these three to land before the posters.

## Hugh's rulings
- 2026-12-22 02:50Z: "The three small fixes".
- 2026-12-22 03:02Z, on this board: "LGTM please proceed".

## The rules
- P1 On a phone, a tap on the tab whose page is already open glides that page to its top. A long page jumps most of the way
  first. With reduced motion it jumps.
- P2 At the top already, or from a page under the tab (one deck, a tab of Collection), the tap does what it did before.
  The rail on tablets and desktop is unchanged.
- P3 Every search box turns off autocorrect, auto-capitals and spelling marks, and the keyboard's Enter key reads Search.
- P4 On a touch screen, Search puts the keyboard away. Where Enter picks the top row (a deck's Add a card, Collection's Add
  cards, the signature card, fixing an import line), the key reads Go and the field keeps its focus.
- P5 Coming back to the app redraws Home, Decks and a friend's pages with the latest, keeping the scroll, the filters and any
  typed search. Desktop too. At most once every 10 seconds.
- P6 No redraw while a sheet, dialog or menu is open, while the server can't be reached, or on Decks' Games view (a redraw
  would drop the later pages of a long list).

## Not in this round
A first-run Home does not redraw on return: its checklist owns that page. The seven other ideas are parked.

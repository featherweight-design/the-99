# Swipe shelves closed: design handoff (approved R1, 2026-12-22)

Board: `Main.dc.html`, art in `art/`. Review canvas https://claude.ai/artifact/1uepen7xLf1d7tpT9Wjy9V, playable copy
https://claude.ai/artifact/F4nywZ2JUBnGrVHBvcJJe4. The frames are the app's own components with sample data at 390 by 844,
on main with #4102 and #4106.

Brief (Hugh, 2026-12-22): no Done button on the guided build's role shelf; every shelf on mobile answers a swipe as the
card details do ("If I've reached the top of a scroll and swipe down, the shelf should close"); every shelf has a drag
handle.

## Hugh's rulings
- 2026-12-22 02:28Z: "This looks awesome, nice work! Please proceed with implementation."

## The rule
- W1 Every sheet that rises from the bottom of a phone draws a handle, and the handle works.
- W2 A swipe down that starts on the sheet with nothing under the finger scrolled off its top moves the sheet. It closes
  past 80px or on a flick (0.5px a millisecond over at least 48px). Short of that it springs back in 200ms.
- W3 A swipe that starts part way down a list scrolls it and stops at the top. The next one closes. Up and sideways never
  close.
- W4 Of stacked sheets only the top one moves, and the one behind keeps its scroll.
- W5 Words in a textarea stop the swipe on the sheet, not the handle or the ✕.
- W6 While a write is running, or where the close asks a question first, the sheet springs back.

## Done
- Goes from both role shelves, at every width: the guided build's Ready screen and a deck's Stats tab.
- Stays on the top-off cards, the cards your other drafts want, and combos one card away.

## Shelves that gain a working handle
Folders, Export deck, Export collection, New folder, Link and Unlink a precon, Start from a precon, the life tracker's
sheet (turned to face its seat), the account menu, the Sets list, the set page's filters, the activity feed, Add cards,
Edit copies and their questions, I got it, the two About notes, the admin settings, the copy editor. Every other shelf had
one and gains the swipe.

## Not shelves, unchanged
Card details, the card search layer, tour cards, moments, the release takeover, desktop popovers and dialogs.

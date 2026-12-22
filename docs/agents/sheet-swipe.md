# Sheet swipe: a phone sheet closes on a swipe down from the top

Hugh, 2026-12-22: "If I've reached the top of a scroll and swipe down, the shelf should close. All shelves should have
drag handles." The card details already did this; every other sheet now does.

## The rule (W1–W6)

- **W1** Every sheet that rises from the bottom of a phone draws a handle, and the handle works.
- **W2** A touch that starts anywhere on the sheet and moves down is the sheet's when nothing under the finger is
  scrolled off its top. The sheet follows the finger, and closes past 80px or on a flick. Short of that it springs back.
- **W3** A touch that starts part way down a list scrolls it, and stops at the top. The next one closes. Up and sideways
  are never the sheet's, so a strip of chips still scrolls.
- **W4** Of stacked sheets, only the one under the finger moves.
- **W5** A textarea or an editable field with words in it stops the swipe on the sheet, not the handle or the ✕.
- **W6** A close the sheet would refuse (a write in flight, a "Discard?" to answer) springs back.

A sheet with nothing to finish has no Done: the role sheets pass `done={false}` to `SheetFrame`.

## How to ask for it

`const drag = useSheetDrag(open, onClose)` (`src/components/ui/sheet-drag.ts`), `drag.handle` on a `SheetGrabber`, and
`drag.style` on the panel. The handle's `ref` finds the sheet around it (`role="dialog"`, `role="alertdialog"` or
`data-sheet-panel`) and listens there, so there is nothing else to wire. `Sheet`, `ModalChrome`, `SocialModal` and
`FilterPanel` do it for their callers.

- `leaves: false` while `onClose` may keep the sheet open: it is asked at once, with no slide away first. A sheet with an
  `aria-busy` control on it is treated so already, so a write drawn with `waiting()` needs nothing.
- `turn` for a sheet turned on the screen (the life tracker's seats).
- `data-sheet-panel` on the box where the dialog is a full-screen wrapper around it.
- `data-sheet-nodrag` on a control that takes a downward drag of its own.

A handle hidden by `md:hidden` listens to nothing, so desktop is unchanged. `sheet-grabber.test.ts` fails on a sheet that
rises on a phone without the drag, and `sheet-drag.test.tsx` pins W2 to W6.

Not sheets, and unchanged: card details (its own gesture, `cards/card-sheet-gesture.ts`), the card search layer, tour
cards, moments, the release takeover, and desktop popovers.

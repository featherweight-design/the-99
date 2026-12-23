# Sheet height: a modal or sheet does not resize under the reader

Hugh, 2026-12-21 (design round, `design/design_handoff_the99_steady_sheets/`). Hiding How it works, or going from Strategy
to Bracket, in the guided build moved its title, its steps and its buttons: 792px to 492px in a 1300 by 900 window.

## The rule (S1–S5)

- **S1** If the content can change, the height does not. A sheet with steps, tabs, a search, folds or a loading list
  opens at one height and keeps it until it closes. The middle scrolls.
- **S2** The held height. Desktop: 760px for a sheet 700px wide and up, 640px for a narrower one, never more than 85dvh.
  Phone: the sheet stands 52px below the top. A sheet that already held a height before this rule keeps its own.
- **S3** If the content cannot change, the sheet fits it, from the minimum below up to the same maximum, then scrolls. An error or a note line
  that appears does not make a sheet S1.
- **S4** A short sheet with one small swap (a form that becomes a thank-you) opens at its tallest state and stays there.
- **S5** The title, the steps and the buttons stay put. Spare room goes above the buttons, never under them. The width
  holds too.

A popover or menu that hangs off a button is not a sheet and is out of scope.

## The minimum (M1–M4)

Hugh, 2026-12-22: the partner sheet opened at 205px with one partner in it. "We should likely have a min height across all
modals and shelves, too."

- **M1** No sheet stands under 360px, on phone and desktop. Its own maximum still wins: the minimum is never more than
  three quarters of the visible window, so a keyboard or a short window shrinks it.
- **M2** On phones it covers everything, questions included.
- **M3** On desktop, a small question (two buttons) and New folder (one field) keep their size.
- **M4** Content starts at the top and buttons sit at the bottom. The spare room goes between them.

The shells take it without asking: `ModalChrome`, `SheetFrame`, `SocialModal`, `Sheet` (a caller's own `panelClassName`
too) and `FilterPanel`. A box drawn by hand puts `FLOOR_PHONE` and `FLOOR_DESKTOP` (`ui/held-height.ts`) in its classes. A
small question passes `small` to `ModalChrome`, or leaves out `FLOOR_DESKTOP`, and is listed in the guard. Two things to
check on a short sheet:

1. **Buttons in the body.** `mt-auto` in a column that fills the body (`grow`), or the shell's `foot`.
2. **A body that is one row.** `ModalChrome` stretches its only child; a row takes `grow-0!`.

## How to ask for it

| Shell | Hold a height (S1) |
| --- | --- |
| `ModalChrome` (`decks/receipt-modal.tsx`), `SheetFrame` (`decks/sheet-frame.tsx`) | `hold`. It picks the height from `width` (over a card, 640px inside the over-a-card cap). It wins over `fit`, `cap` and `stand`. Trade and the stand-ins sheet `stand` (85dvh), which also holds while neither `fit` nor `cap` is beside it. |
| `SocialModal` (`social/social-modal.tsx`) | `steady` (its own 86% on the phone and `min(640px,80dvh)` on desktop) |
| `Sheet` (`ui/sheet.tsx`) | `hold`, for the default panel. A caller with its own `panelClassName` puts the height in it. |
| `FilterPanel` (`ui/filter-panel.tsx`) | Nothing to pass: its phone sheet holds when the panel is searchable and fits its rows when it is not. |
| A dialog with its own box | `HELD_WIDE` or `HELD_NARROW` from `ui/held-height.ts`, in place of `md:h-auto` and its max-height, with `HELD_PHONE` where the phone sheet fitted its content |

Then check the two things a held height does not give by itself:

1. **Buttons inside the scrolling body.** Pin them with the shell's `foot`, or `mt-auto` in a column that fills the body.
2. **A list with its own max-height.** It leaves a gap under a short scroller. Let it fill what the sheet leaves
   (`min-h-0 flex-1`), as Choose the last N does.

`src/components/ui/sheet-height.test.ts` names every sheet that holds and fails when one stops. Add a new S1 sheet there. It also reads every
modal box in the app for the minimum.

## A short sheet that swaps one state (S4)

`tallest` on `ModalChrome`, `SheetFrame` and `SocialModal`, or `useTallest` (`ui/tallest.ts`) on a dialog's own box whose
classes read `min-h-[min(max(360px,var(--sheet-min,0px)),<its max-height>)]`. The sheet keeps the greatest height it has reached, so a
form keeps its height when it becomes a thank-you, and a list keeps it when rows leave.

A sheet that opens on a shorter state than one it reaches later passes that state's measured height, `tallest={464}` or
`tallest={[phone, desktop]}`. Measure it in a browser at 1300 by 900 and 390 by 844, and measure again when the tall state's
content changes; too small a number only means the sheet grows once. The number stays inside the sheet's cap.

| Sheet | Opens at |
| --- | --- |
| Add a friend (Friends) | 529 phone, the friend link with its Share button; 464 desktop, the invite QR. Email only has one screen. |
| Friend link | 1130 phone, 950 desktop, so the cap on most windows: the link with Reset's question open |
| Collection export | 390 phone, 374 desktop: the saved line. 437 and 401 when Cards is filtered, which adds a line. |
| Delete account, Check-in, Report a problem, You have this (desktop), Where this copy goes, a pass's cards, a role's cards (on Stats and on a guided build's Ready) | Its first state, which is its tallest |

The shorter state fills the box: its button goes to the bottom (`mt-auto` in a `grow` column).

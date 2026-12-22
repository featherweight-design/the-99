# Steady modals and sheets — design handoff (approved R1, 2026-12-21)

Round 2, a minimum height (2026-12-22): `Minimum.dc.html`, and the section at the foot.

Boards: `Main.dc.html` (the rule, and the guided build sheet before and after) and `Audit.dc.html` (every modal and
sheet, sorted), art in `art/`. Review canvas https://claude.ai/artifact/Czfa2rRkxYiGFp57Rf92Hv. The frames are the
shipped `GuidedSheet` from main 74cd28ca, rendered at 1300 by 900 with fixtures, without and with `proposal.diff`.
`proposal.diff` covers the three guided windows only; the other sheets follow the rule and the audit below.

Brief (Hugh, 2026-12-21): opening "How it works" on step 1 of the guided build makes the modal shrink and grow, which is
awkward. Keep it at a max height, treat all modals and shelves this way, audit them, and have one conforming rule.

## Hugh's rulings
- 2026-12-21 21:08Z: were mobile drawers considered? They are: the audit's Holds column says where each one applies.
- 2026-12-21 21:13Z: "this LGTM. Please proceed to implementation autonomously."

## The rule
- S1 If the content can change, the height does not. A sheet with steps, tabs, a search, folds or a loading list opens
  at one height and keeps it until it closes. The middle scrolls.
- S2 The held height. Desktop: 760px for sheets 700 wide and up, 640px for narrower ones, never more than 85% of the
  window (`min(760px,85dvh)`, `min(640px,85dvh)`). Phone: the sheet stands 52px below the top of the visible window, so
  a keyboard shortens it where the shell already follows the keyboard. A sheet that already holds keeps its own height.
- S3 If the content cannot change, it fits its content, with the same maximum, then scrolls.
- S4 A short sheet with one small swap opens at its tallest state and stays there (Notices' `fitMin`).
- S5 Title, steps and buttons stay put. Spare room goes above the buttons, never under them. The width holds too.

## Hold (18)
| Sheet | File under `src/components` | Where, height |
| --- | --- | --- |
| Guided build | `decks/guided/guided-sheet.tsx` | Desktop, 760 |
| Guided build, running and Ready | `decks/guided/guided-run-view.tsx` | Desktop, 760 |
| Upgrade a precon | `decks/precons/upgrade/upgrade-flow.tsx` | Desktop, 760 |
| Change commander | `decks/change-commander-sheet.tsx` | Desktop, 760 |
| Combos you're close to | `decks/combos-close-sheet.tsx` | Both, 760; stays 900 wide on one combo |
| Choose the last N | `decks/top-off-frame.tsx` | Both, 760 |
| Find a deck for it | `cards/fits-picker.tsx` | Desktop, 640 (inside the over-a-card cap) |
| Friends with a spare | `social/spare-markers.tsx` | Desktop, 640 |
| Commander picker for your signature | `social/signature-picker.tsx` | Desktop, 640 (inside `SocialModal`'s 80dvh) |
| Link a precon to a deck | `decks/precons/precon-link-dialogs.tsx` (the picker, not its confirms) | Both, 640 |
| Change deck (Rule 0) | `rule-zero/change-deck.tsx` | Both, 640 |
| Trade | `social/trade-sheet.tsx` | Both, keeps its composing height once sent and while loading |
| Confirm a traded trade | `social/trade-confirm.tsx` | Both, 640 |
| I got it | `decks/got-it-confirm.tsx` | Both, 640 |
| How to export from other apps | `collection/export-guides.tsx` | Both, 640 |
| Jump to a month | `announcements/jump-sheet.tsx` (the modal, not its popover) | Both, 640 |
| Shopping filters drawer | `decks/cart/cart-filter-sheet.tsx` | Phone |
| Phone pickers with a search | `decks/seat-picker.tsx`, `decks/games-filter-controls.tsx`, `ui/filter-panel.tsx` | Phone |

The guided windows keep their phone height (24px below the top): they already hold there.

## Keep the tallest state (8)
Notices (`decks/notices-body.tsx`, desktop too) · Add a friend and its QR code (`social/add-friend-dialog.tsx`,
`social/invite-sheet.tsx`) · Friend link (`social/friend-link-sheet.tsx`) · Delete account
(`settings/delete-account.tsx`) · Check-in (`feedback/check-in-form.tsx`) · You have this
(`social/friend-wishlist-have.tsx`, desktop) · Where this copy goes (`decks/copy-chooser-dialog.tsx`) · Collection
export (`collection/collection-export-dialog.tsx`)

## Not changing
Already steady: card details, Who's playing, Rule 0 setup, stand-ins, Undo an import, import issues, set list, Add cards,
Edit copies, Updates, life tracker player sheet. Fit their content (S3): the last list on the Audit board. Popovers and
menus that hang off a button are out of scope. No copy, data or press changes.

## Measured on main (guided build sheet, px)
| Window | Strategy | How it works hidden | Bracket | Cards |
| --- | --- | --- | --- | --- |
| 1300 x 900 | 792 | 792 | 492 | 495 |
| 1300 x 1200 | 1056 | 879 | 492 | 495 |
| 1300 x 720 | 634 | 634 | 492 | 495 |
| 390 x 844 | 820 | 820 | 820 | 820 |

With the proposal: 760 on every state at 1300 x 900 and 1300 x 1200, 612 at 1300 x 720. Every other sheet in the audit
was classified by reading its code; each one is measured when it is built.

## Round 2: a minimum height (approved 2026-12-22)

Brief (Hugh, 2026-12-22 01:26Z, on the partner sheet with one partner in it): "This shelf for partners needs to have a min
height. If we didn't, we should likely have a min height across all modals and shelves, too." Approved 01:51Z: "This LGTM,
please proceed". Board: `Minimum.dc.html`.

- M1 No sheet is shorter than 360px, on phone and desktop: the minimum Notices already has. Longer sheets do not change.
  The sheet's own maximum still wins, so a short window or an open keyboard shrinks it.
- M2 On phones it covers everything, questions included.
- M3 On desktop, small questions (two buttons) and New folder (one field) keep their size.
- M4 Content starts at the top and buttons sit at the bottom. The spare room goes between them.

M1 to M4 amend S3: a sheet that fits its content still does, from 360px up. Popovers and menus that hang off a button stay
out of scope, as in S1 to S5.

| Sheet | Phone, px | Desktop, px |
| --- | --- | --- |
| Partners, one in the list (`decks/partner-sheet.tsx`) | 205 to 360 | 199 to 360 |
| Add to a pod, no one left (`social/pod-add-friends.tsx`) | 160 to 360 | 150 to 360 |
| Add to a pod, two friends | 294 to 360 | 276 to 360 |
| Your offer (`home/offer-answer-sheet.tsx`) | 276 to 360 | 237 to 360 |
| Export decklist (`decks/export-dialog.tsx`) | 590, no change | 293 to 360 |
| Change deck, two decks (`rule-zero/change-deck.tsx`) | 254 to 360 | a held 640 |
| Short sort and filter lists (`ui/filter-panel.tsx`) | 279 to 360 | a menu |
| Folders (`decks/shelf-sheet.tsx`) | 322 to 360 | a menu |
| Unlink a precon (`decks/precons/precon-link-dialogs.tsx`) | 281 to 360 | stays 247 |
| Close the table (`rule-zero/close-table.tsx`) | 269 to 360 | stays 166 |
| New folder (`decks/folder-create-dialog.tsx`) | 162 to 360 | stays 160 |
| Admin questions (`admin/confirm-frame.tsx`) | 190 to 360 | stays 177 |

"Today" was measured on main be4e3e56 in Chromium with sample data, phone 390 by 844 and desktop 1300 by 900. The "after"
frames are that same code with the minimum forced on it, not a build. Any short sheet not listed is measured when built.

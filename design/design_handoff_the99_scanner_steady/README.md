# Card scanner: one steady confirmation (approved R1, 2026-12-26)

Hugh reported that after a scan "the confirmation shows only briefly before the scanner recognizes the card again", and that it flickers. One panel now stands from the add until the card is taken away.

Boards: `Main.dc.html` (today and proposed at real speed), `Auto.dc.html` and `Normal.dc.html` (phone), `Desktop.dc.html`. Art is in `art/`. Canvas: https://claude.ai/artifact/8PqC9GNdQoXdvSXnoZK43i

Every frame is the real `ScannerView`, rendered with fixture data. "Today" is main with PR #4275.

## Calls (approved)

- **S1 One panel.** The duplicate panel ("✓ On the list · ×1") shows from the first moment. The 0.8s "{name} is on the list / Next card." panel goes.
- **S2 It stays** while the card is held up. A missed read, lost focus or a hand passing does not change it.
- **S3 It goes** when the card leaves the frame, when another card is read, or when its line is removed from the list. It always shows for at least 0.8s.
- **S4 The outline stays green** while the panel is up.
- **S5 Adding another.** Normal draws "Add another copy" from the start. Auto says to take the card out of the frame first.
- **S6 Tokens** get the same panel for 0.8s with "Next card.", then "Which token is it?" comes back.
- **S7 Desktop, Auto.** The sentence sits under the card so the name keeps its line. Normal keeps its button beside the card.

## Copy

No new strings. `scan.view.added` ("{name} is on the list") is removed.

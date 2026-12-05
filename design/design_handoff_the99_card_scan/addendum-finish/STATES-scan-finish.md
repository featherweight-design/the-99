# States: scan review finish picker (addendum to card scan R1), R4

Phone at 390, desktop sheet at 480 (1300 window). Surface: the shipped Add cards list after Review (L1). The canvas column names the board and frame.

| # | State | Trigger | Shown | Canvas | Must not |
|---|---|---|---|---|---|
| F1 | One copy | a card scanned once | Line lands non-foil, Foil chip off. A foil or etched line draws `FoilMark` after the name | Phone/Desktop · One copy | Guess foil |
| F2 | Two copies, same finish | second scan, same printing and finish | One line ×2 (R3/R4 as shipped) | · Two copies, same finish | Two lines |
| F3 | Foil ▾ | a line of ×2+ | The unlit Foil chip is Sort ▾'s single-choice FilterPanel: popover (desktop) or sheet `How many are foil?` (phone), rows 1 to N. N: whole line. Fewer: that many move to a foil line right under it (or join the foil line on the list). ×1 keeps the toggle | · Two copies, same finish, · Foil ▾ open, · Picked 2 | A new dropdown look; cap the counts; move the new line to the top |
| F4 | No foil guess | any scan | Every copy lands non-foil; the player says which are foil | · One copy | A "might be foil" hint |
| F5 | No foil printing | printing has only non-foil | Shipped chip at 50%, `no foil printing` in title and name. Foil-only printing: chip lit and locked, glint | · No foil printing, foil-only | Hide the chip on some lines and not others |
| F6 | Edit after adding | any chip press before Save | Chips live on every line; ×1 toggles at once; one-line rows keep the glint; a re-chosen printing keeps the finish it has | · A ×1 line toggled, · One-line rows | Reset finish on a printing change when the new printing has it |
| F7 | Change back | Foil on the foil line | Turns off and rejoins the non-foil line | · Foil off on the foil line | An Undo row or toast |
| F8 | Printing step | a line still choosing | No "Foil and how many come next" line; the step alone | · One-line rows | Over-explain |

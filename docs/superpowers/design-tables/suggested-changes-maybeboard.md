# Design property table: the Maybeboard in Suggested changes

Handoff: `design/design_handoff_the99_two_strategies_maybeboard/` (`Maybeboard.dc.html`, README 3 to 5). Two strategies (README 1 and 2) ship apart.

| Element | Property | Phone | Desktop | Built in |
|---|---|---|---|---|
| Form's "reads" line | part, with a card on the Maybeboard | "your Maybeboard (4 cards)", after the overview | same | `tuning-panel.tsx` |
| Form's "reads" line | empty Maybeboard | no part | same | `tuning-panel.tsx` |
| Addition from it | words | "From your Maybeboard", mono 10.5, accent text, on the line under the name | beside the name | `suggested-changes-pick-line.tsx` |
| Addition from it | Maybeboard square | lit: accent border, 18% accent ground, accent glyph, 44px | same, 32px | `suggested-changes-pick-line.tsx` |
| Addition from it | square's press | takes the card off; the words stay (READINESS 2) | same | `suggested-changes-run.tsx` |
| Addition from it | Pick | still offered, never "Sent" (READINESS 3) | same | `suggested-changes-run.tsx` |
| None suggested | line | glyph 14 and one sentence under the lead, muted, 12.5 | same | `suggested-changes-run.tsx` |
| Empty Maybeboard, or an older run | results | no words, no line (READINESS 5) | same | `suggested-changes-run.tsx` |

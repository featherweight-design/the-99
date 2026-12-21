# Guided build · addendum: Ready key cards and role sheets (R1, 2026-12-21)

From Hugh's Thranduil run on production: What's in the 99 had uneven reasons, no card images, a plain-text BUY and a page that jumped as roles opened; the commander text row was the largest block in What we weighed; the bracket icon changed when selected.

Canvas: https://claude.ai/artifact/MkwXPmkX4xBKi2uFtcnrko (the boards here are its exports; art is local).

**Status: R1 reviewed by Hugh, 2026-12-21 ("This looks great, nice work").** He also asked whether a new deck should come with an Overview: no, it stays a separate press.

**Parent:** `addendum-ready-trust/`. This replaces its R3 disclosure and its `buy` text, and changes how R2's read and win conditions rows are written. The rest of it stands. v1 runs are unchanged.

Frames are the shipped `GuidedRunPage` and `GuidedSheet` from main 74cd28ca with `scratch-gen/proposal.diff`, Kamigawa. Reasons, notes and prices are sample data.

## Rulings

| # | Ruling | Board |
|---|---|---|
| K1 | **Key cards**, between What we weighed and What's in the 99. Up to six cards the build added, drawn one role at a time (win condition, payoff, engine, theme, reveal, card draw, protection, then round again), so no role takes the section. Skipped: cards the player kept, cards the game plan already shows, cards with no image or no reason. Each is a 52x72 card image, the role in mono caps (singular), the name, the reason. One column on a phone, two from md. The image and the name open card details. None qualify: the section is not drawn. | Main, Desktop |
| K2 | **A role tile opens a sheet**, `SheetFrame`, as the Stats role counts do (`RoleCardsSheet`): a sheet on a phone, a modal from md. The page under it never changes height. The tile's mark is `›`, not `▾`. | Main, Desktop |
| K3 | **Every row has an image and one reason**, 12 words at most, whichever step added the card. A 40x56 image, name, reason, then the mark. The row opens card details. Lands open the same way, basics as one row with a count; their lead is the shipped basics line. | Main, Desktop |
| K4 | **A buy wears the shipped `BuyTag`** (row variant, with its price). `stays in` keeps its look. | Main, Desktop |
| K5 | **The read row is up to three short lines**, about 10 words each, never one paragraph. The win conditions row names three, then `{n} more`. | Main, Desktop |
| K6 | **A bracket mark never changes form or size on selection**: 26px for every option, in the guided Bracket step and in Upgrade's picker at both widths. | Main |
| K7 | **Built around on the Strategy step takes K5's lines** (Hugh, 2026-12-21): the same dotted short lines as Ready, one per note, under We read {commander} as. Themes are unchanged. A read made before the short lines exist draws its full notes, one per line. | none |

## Data (guided build thread)
- **E1** A short display line per commander note, stored beside the full note, on the read as well as the run (K7). The draft prompt keeps the full one.
- **E2** A reason on every drafted card, top-ups and critic swaps included.
- **E3** `ReadyRole` cards gain `oracleId`, `imageUri` (the owned printing first), `price` (`PriceFact`) and `quantity`.
- **E4** A `lands` entry in roles.
- **E5** Press registry: a role tile is Instant (local sheet).

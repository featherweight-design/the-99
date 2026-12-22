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

## R2: larger images, sentences on the plan's cards, win conditions apart (2026-12-21)

From Hugh on staging: the card images looked digitized, the reasons were too terse, and win conditions should stand apart. R2 replaces K1's image size and role order, K3's reasons and K5's win conditions row. Renders of the real components in `r2/`; sentences are samples.

| # | Ruling | Picture |
|---|---|---|
| K8 | **One sentence of at most 25 words for the cards that carry the plan**: win conditions, payoffs, engines, theme and reveals. Those roles' sheets (win conditions have a section instead, K9) draw a row a card (image, name, sentence, mark), two columns from md. **Every other role opens as an image grid**, three across on a phone and four from md, each with its name and mark and no reason, on an older run too. | sheets-phone, sheets-desktop |
| K9 | **Win conditions have their own section**, right under the game plan, with the accent diamond and an accent edge on each card. It holds the cards with that job, then any other the build named as a win condition. Four are drawn, those with a sentence first; the rest are named on one line, each name opening its card. **No role tile repeats them**: What's in the 99 drops the Win conditions tile and its heading counts the other cards. Key cards then draws from the other four roles and skips these, and What we weighed drops its win conditions row. | ready |
| K10 | **No card image under 72x100.** At 52 wide the rules text turns to noise (Scryfall's small and normal files look the same there, so the file is not the cause). Win conditions, Key cards and the plan roles' rows: 88x123, 100x140 from md. Game plan: 72x100, 96x134 from md. Overview shares the parts, Analysis and Precon alike: backup and Key tips 72x100, desktop Key cards 88x123. | ready, overview-before-after |
| K11 | **The first view says where the overview goes**: one quiet line with Open {deck}, beside it from md and under it on a phone, naming the deck menu's own row. Not drawn when the overview is opened again from that menu. | come-back-line |

Approved by Hugh 2026-12-21 23:34Z, with one note: the role sheets follow the steady sheets rule. A role's sheet fits its cards (S3) and keeps the height it opened at if an image fails (S4, `tallest`).

## R3: how the deck reached its bracket (2026-12-22)

From Hugh: "if I pick Bracket 4, I expect bracket 4." The build aims for the bracket and records what it did (`facts.reach`, #4113), so addendum-ready-trust R2's "{bracket}, as a ceiling" is no longer true. R3 replaces that row's head and line. Renders of the real components in `r3/`; the decks are samples.

| # | Ruling | Picture |
|---|---|---|
| K12 | **The bracket row says how the deck got there.** Head: the bracket by number and name, then every route it took ("4 · High-Power, through extra turns"). Each route's cards follow on their own line, combos first, then extra turns, fast mana and Game Changers. Game Changers that are not a route still close the list. More than two combos end in a count. | bracket-row |
| K13 | **A miss gets a call-out**, right under the facts and above every other note: a box in the warning ink with a "!" ring, a head naming the bracket missed, and a sentence on why. It draws **only when a limit the player set caused the miss** (`heldBy`): only their cards, Buy some's price per card, the budget, or their words. A miss that is the build's own draws no reason. | missed-phone, missed-desktop |
| K14 | **On a miss, Ready shows the bracket the deck plays as**, in the Bracket fact and the row, so it agrees with Analysis. The deck's own goal does not change. The Bracket fact keeps the mark and the name, no numeral (Hugh, 2026-12-20): the mark carries the number. | missed-desktop |

Each reason must be true of the run. `words` is set only when what the player wrote took a route away, and `cap` only when a route exists above the price per card.

Approved by Hugh 2026-12-22 04:04Z. Proposal: branch `design/guided-bracket-reach`.

## Data (guided build thread)
- **E1** A short display line per commander note, stored beside the full note, on the read as well as the run (K7). The draft prompt keeps the full one.
- **E2** A reason on every drafted card, top-ups and critic swaps included.
- **E3** `ReadyRole` cards gain `oracleId`, `imageUri` (the owned printing first), `price` (`PriceFact`) and `quantity`.
- **E4** A `lands` entry in roles.
- **E5** Press registry: a role tile is Instant (local sheet).
- **E6** `facts.reach` gains `plays` (the bracket the finished deck reads as, on any miss), `extraTurns`, `fastMana` and `comboCards` (card names, commanders included). All optional: an older run draws as in STATES.md.

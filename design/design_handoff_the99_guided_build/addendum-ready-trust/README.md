# Guided build · addendum: trust on Ready, themes on Strategy (R1b, 2026-12-21)

Guided build v2 asks from Hugh's review of the B-arm builds: give a discerning player reasons to trust the deck before they open it, without burying them, and read the commander first so one build can carry more than one theme (Dogmeat's equipment AND auras, Yuriko's reveals).

Canvas: https://claude.ai/artifact/DVKFLVqkWm8GzzSCu8yLN1 (boards here are its exports; art is local).

**Status: R1b approved (Hugh, 2026-12-20 8:11 PM CT: "This is great, honestly", one change: our bracket icons on the Ready screen, mark then name only, done in R1b).** Q1 to Q3 taken as recommended. Copy review required before shipping.

**Parent:** `design/design_handoff_the99_guided_build/` (R-Run, P-Picks) and its addenda `addendum-typed-direction/` (D8) and `addendum-words-read/` (D9, whose chip look the Strategy step reuses). Shipped parts only: `GamePlan` (`synopsis-stages`), `FilterChipPill`, `PendingMark`, `StrategyIcon`, `BracketMark`, the shipped strategy option card, the unavailable press.

Every frame is the SHIPPED `GuidedRunDialog` / `GuidedSheet` built from main edead354 with `scratch-gen/proposal.diff` applied, Kamigawa theme, shipped CSS. Fixtures (illustrative, from the B arm): Yuriko, the Tiger's Shadow, bracket 3, Buy some cards, $43.04, words "Lean and fast. Fewer lands, and win off Yuriko's reveals."; Dogmeat, Ever Loyal. Phone 390 (the sheet's empty middle trimmed), desktop 1300 cropped to the 720 dialog.

## Rulings: Ready (v2 runs)

| # | Ruling | Board |
|---|---|---|
| R1 | **The plan comes first.** Under the facts, `How {deck} plays` is the shipped game plan (Early, Mid, Close, each led by its card). The v2 draft already writes the three lines (`DraftChecked.plan`). | Ready |
| R2 | **What we weighed**: up to seven rows, each a 13.5px semibold head and a 12px `--fg-muted` line, in a sunken box under the kicker. Every row is a fact code checked on the finished draft, never the model's say-so: (1) `Built around {commander}’s text` + the read's notes; (2) `{n} lands for this curve` + average mana value and how many reveal cards stayed out of the land maths; (3) `{name}, as a ceiling` (after the mark) + Game Changers used of the max, named, and `No two-card combos.` below bracket 4; (4) money: `{spent} to buy, no card over $12` / `{spent} of your {budget} budget` / `Only cards you own` + spare copies first; (5) `Its win conditions stay in` + names; (6) `Your words held` + hard chips, only with words; (7) `A second look swapped {n} cards`, only when n > 0. Rows lead with an accent check; the bracket row leads with `BracketMark` (22px) instead (R1b). Two columns from md. | Ready |
| R3 | **What's in the 99**: a 15px head, a hint line, then one tile per role (Lands first, then the draft's roles in `DRAFT_ROLES` order, empty roles left out), two across on a phone, four from md, 44/40px tall, count + ▾. A tile is a disclosure (`aria-expanded`): it opens the role's cards in a sunken list, each the card name (13.5 semibold) and the draft's one-line reason (12px muted), tagged `stays in` (protected win con, accent mono) and `buy` (faint mono). One role open at a time; all closed on arrival. Lands opens one line: basics and other lands, set from the curve. | Ready |
| R4 | **Facts.** `Themes` spans two cells: the lead theme's icon, the lead in semibold, the rest `· ` joined in `--fg-body`, truncating. `Sharpened` goes for v2 runs. `Bracket` is `BracketMark` 22px then the bracket's name alone, no numeral (`Clash`; the mark shows the number) (R1b, Hugh, every run, v1 too). `To buy` stays. `You wrote` stays under the facts. | Ready |
| R5 | **v1 runs are unchanged** apart from the bracket mark (R4): no v2 fields, no change. | — |

## Rulings: Strategy step (v2)

| # | Ruling | Board |
|---|---|---|
| S1 | **The step opens on the commander read.** Sub: `We read {commander}’s text and your cards. Keep up to three themes.` A sunken box: head `We read {commander} as` (the D9 C13 head), row label `Themes` (D9 row label), the read's themes as `FilterChipPill`s, already selected, in weight order, each led by its `StrategyIcon` (12px, from the theme's `key`; a null key draws the plain chip). × removes (Instant, local); `Removed: {labels} · Put back` restores all. Help line `The first theme leads. Remove any we got wrong.` | Strategy |
| S2 | **Built around**: the read's notes, not removable. Drawn with three short labels on one line; the read ships notes as up to three full sentences (`commander-read.ts`), so this row is a short list, one sentence a line, same 12.5px `--fg-body`. | Strategy |
| S3 | **Add a theme**: mono caps label, then the shipped strategy option card for each offered strategy not already a chip (icon, label, backing count, blurb, three cards), with `+ Add` (accent text) in place of the radio. Pressing adds it last. Three themes at most: at three the cards are unavailable (native disabled, 0.5) and the label row says `Three themes at most. Remove one to add another.` With no theme left, the Themes row says `Keep at least one theme to build toward.` in `--warning` and Next is unavailable. | Strategy |
| S4 | **Reading** (first read of a commander, cache miss): `PendingMark` + `Reading {commander}’s text…` in the box; Next unavailable until it lands. A failed or absent read falls back to the shipped single-pick radio cards. | Strategy |
| S5 | **Tracker and confirm**: the Strategy cell reads `{lead} +{n}` (truncates like every cell). The lead stays `strategyKey`. The confirm keeps `Build toward {lead}`. | Strategy |

## Answered questions
- **Q1** v2's Ready drops `How it was built`: the draft makes the whole deck, so Foundation/Best fits/Guided no longer describe it. R3 takes its place. (Recommended; approved.)
- **Q2** Card reasons on the deck after Ready (a `Why it's in` line in card details): later round. (Recommended; approved.)
- **Q3** The wait's `Sharpening 12 to 18 cards` and the credit lines' `fewer than 12` need v2 words: the build PR's copy pass. (Recommended; approved.)

## Gaps for engineering (agreed with the guided build v2 thread)
- **E1** The run stores the weighed facts (a `facts` jsonb, in the v2 wiring PR with its migration), all from `DraftChecked` and the V2 report, no extra call: lands {count, avg, reveals, basics}, Game Changers used + bracket max, combo flag, spare-copy count, protected win cons by name, hard word chips held, critic swap count.
- **E2** Ready reads the draft's stored role and reason per card (`DraftCard.role`, `.reason`), grouped by role; `protected` reads `stays in`, a held-copy-rule buy reads `buy`.
- **E3** Commander read (`src/lib/guided/v2/commander-read.ts`, PR #4035): themes `{label, key, cardWord, target, why}`, up to 3, `key` one of the offered strategy keys or null; notes up to 3 sentences. The cached read is keyed on the commanders plus the offered keys. `picks.themes` (ordered) joins the picks; the lead is `strategyKey`.
- **E4** Press registry: theme × / Put back / + Add are Instant (local); role tile open is Instant (local disclosure).

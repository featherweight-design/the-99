# Commander rules, Dec 2026: announcement, rules history page and bracket verdicts (approved 2026-12-14)

Follows Wizards' **Commander Brackets beta update** and **Commander banned and restricted** posts of Dec 14, 2026.
Plan and engineering order: issue #3893 (decisions logged in its comments). Rendered from main 92558d4 plus `proposal.diff`.

Canvases: rules announcement + history https://claude.ai/artifact/2Xe3Momcc7tPiQGqQ9DPrr (R2 approved) and bracket
verdicts https://claude.ai/artifact/GVJxkjyz24wbtYdgPAbuwV (R1 approved). Boards here: Main (rules page R2),
Announcement, Notices, Verdicts, VerdictDecks, BracketsSheet, RulesPageR1 (superseded, kept for the record).

## 1. Telling players (H1, H4, H5)
- **H1** Home's arrivals banner carries one launch line per rules version: diamond mark, *Commander rules changed:*, one
  sentence, *Show me* → `/about/rules`. ✕ or a visit answers it. Shows to **everyone, decks or not** (decided).
- **H4** About index: a row under the creator note in its shape (diamond plate, *Commander rules*, latest change, *See them*).
- **H5** Deck Notices: the *Bracket rules* group (deploy `rules` entries) ends in *What changed →* to the page.

## 2. The rules page, `/about/rules` (R2: P1–P5)
- **P1** *The brackets today*: five tiles, real `BracketMark` 36, name, limits in short lines (`SCALE_NOW`). Foot: *Read from*
  Brackets / Game Changers / Banned list / Combos with source and freshness. Phone: rows, limits joined on one line.
- **P2** Timeline: desktop dated spine (112px column, date + diamond on the band's line). Filled diamond = followed by
  The 99, hollow = before the app read brackets. Phone: no spine; the band's aside carries the date.
- **P3** What moved, drawn (`moved` on each entry): renames (mark, ~~old~~ → **new**), limits that moved (mark, what,
  old → new), card name chips (Joined / Left Game Changers with the GC mark, Unbanned, Still banned). Wizards' bullets keep
  only what the drawing can't say; a post with none drops the column.
- **P4** *N of your decks moved* box on the newest brackets change: art, deck name (links to the deck), range before →
  after in bracket marks; *None of your decks moved.* when empty. **Needs each deck's range before the change** (Q3).
- **P5** *The 99 now* lines take ✓ marks. Entries are hand-written in `src/lib/rules-history/entries.ts` in the PR that
  makes the app follow a post, so the page never claims a rule the app doesn't apply (H3).
- **"In The 99 since"** is the real release day (decided). `2026-12-18` in `entries.ts` is a placeholder: set it in the
  release PR. The banned-list entry's date likewise.

## 3. Bracket verdicts (V1–V6)
- **V1** Fast mana = Wizards' Permanent Fast Mana (12 cards), counted from the deck's Game Changers by name
  (`FAST_MANA_NAMES` in `rules.ts`). Climb's *Your cards* rung: *Fast mana N · M allowed* under Game changers, same bolt
  mark. Findings' Game changers tile: *1 is fast mana* / *N are fast mana*. No sixth tile. Clash 0, High-Power 3.
- **V2** Any two-card combo (loop or win) is past Clash → `[4,5]`. The 3-vs-4 lean (`comboLandsEarly`) and its line retire.
  Finding renamed *Two-card combos*; climb cut says *two-card combo(s)*.
- **V3** High-Power limits: ≤6 GC, ≤3 fast mana, no MLD. Past any → `[5]` alone (new reachable range; `REACHABLE`
  `1,2 · 2 · 3 · 4,5 · 5`). Inside them → *High-Power or Unlimited*. Card note for MLD: *Only Unlimited allows it.*
- **V4** One extra-turn card allowed at Exhibition, Battlecruiser and Clash.
- **V5** All brackets sheet: new names, Fast mana row, Dec 14 source; phone bracket column 118px so *Battlecruiser* fits,
  heads `tracking-normal`. Quotes for **changed** rules (fast mana, MLD, two-card combos) are `null` in the proposal and
  **must be re-quoted word for word from the Dec 14 post before release** (decided). Unchanged rules keep Feb 2025 lines.
- **V6** Not drawn: Decks › Stats rows `1–2 · 2 · 3 · 4–5 · 5` (`figures.ts SLOTS`); copy renames (about-pages 454/988,
  rule-zero 159 lean reasoning, Rule 0 seat lines); Tuning's bracket-name filter catches old and new names.

## 4. Release mechanics (decided)
- Bump `BRACKET_RULES_VERSION` with its `RULES_CHANGES` rows. Re-reading is `slotDeck` over stored profiles: no model or
  Scryfall call, **free to players**. Add a one-time backfill at release so every stored `permits` updates at once (deck list,
  Stats, Rule 0), not only on open.
- Overviews need **no rewrite**: the synopsis prompt never mentions brackets. Past Tuning results keep the names they ran with.
- Declared brackets carry over **by number** (4 → High-Power, 5 → Unlimited), no prompt; the usual check re-asks where an
  answer falls outside the new range.
- Fast mana list lives in `rules.ts`; a change bumps the rules version and adds a history entry. Scryfall exposes only
  `is:gamechanger` today; check a live card object before building and at each Wizards check-in (next Mar 8, 2027) and
  swap to a Scryfall field if one appears.
- Banned list: Griselbrand and Sylvan Primordial unbanned (both GCs). No code: Scryfall's `commander_legal` refresh carries it.

## Open
- **Q3** Range before the change for P4: confirm the analysis history keeps it (the Notices rules entries come from the same
  comparison). Fallback: show only each deck's current reading.
- **Q4** Card chips are names only (recommended for now); art would need an image per name.

## Build
`proposal.diff` applies to main 92558d4 (18 files): rules engine (`rules.ts`, `slot.ts`, `types.ts`, `upgrade.ts`,
`verdict-head.ts`, `sources.ts`), copy (`deck-analysis.ts`, `card-note.ts`), `bracket-climb.tsx`, `findings-block.tsx`,
`all-brackets-sheet.tsx`, `figures.ts`, `tuning/presentation.ts`, and the new `src/lib/rules-history/entries.ts`,
`src/components/about/rules/rules-page.tsx`, `src/app/about/rules/page.tsx` plus About index and Notices edits. It is a
design proposal, not reviewed code: type-check, tests (`slot.test.ts`, `verdict-block.test.tsx`,
`all-brackets-sheet.test.tsx`, `bracket-climb.test.tsx` assert old limits and names) and the Home banner wiring
(`lib/about/banner-line.ts`) are engineering's. Rebuild frames per `scratch-gen/HOW-*.md`.

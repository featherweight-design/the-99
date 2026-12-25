# Strategy focus

A deck's top strategies, and the FOCUS a player picks among them for Suggested changes to aim at. Brief:
`docs/superpowers/design-briefs/2026-10-22-strategy-focus.md`, reshaped by the handoff
`design/design_handoff_the99_strategy_focus/` (one swap engine: no lean-in tool and no paid read). Research:
`boards/strategy-focus-research-2026-10-18.md` (lane 9b), re-test section. Always on: its own switch, `STRATEGY_FOCUS_ENABLED`, and the Analysis tab's it followed, `ANALYSIS_TAB_ENABLED`, are retired (About entry `deck-focus`).

## The score

- **Axes.** The 30 label themes on `card_labels`, plus the type-line axes in `src/lib/strategy/axes.ts`: artifacts,
  enchantments, voltron (Equipment and Auras), vehicles, big creatures (a creature of mana value 6 or more, a named proxy:
  `cards` holds no power), planeswalkers (type line), sagas (subtype) and proliferate (the Scryfall keyword), and up to three creature types (`typal:Elf`). Changelings join each type a deck picks.
- **Per axis:** `copies × ln(lift)`, lift being the deck's nonland share over the CATALOG's (every commander-legal nonland
  game card, one copy each). Under 5 copies (`AXIS_FLOOR`) an axis scores 0, and so does one the deck holds no more of than
  the catalog. Lands and the commanders are never counted.
- **`deckStrategy`** (`score.ts`, pure) returns the top 5 (`TOP_AXES`), never padded; `none` when nothing clears the floor;
  `tooSmall` under `MIN_NONLAND` (30) nonland copies. The `tribal` theme is dropped whenever a creature type scores. Any
  strategy can be the focus, broad ones included: the lean-in tool that withheld them was dropped with the handoff.
- **Never a verdict.** Validated on staging, the score does not tell precons from tuned decks and has no tested
  focused-vs-spread threshold. Nothing returns a grade, a target or a comparison; a figure means something only against
  the same deck's other axes.
- **The commander-average baseline is not used.** It reads near 0 whenever a deck follows its commander's usual plan.
  `measure:strategy` still prints it, apart.

## The reads

- `loadStrategyBaseline` (`load.ts`) reads the catalog with its themes once per catalog generation and keeps only the
  counts, memoised the way `precons/link-read.ts` memoises the precon catalog.
- `loadDeckStrategy(userId, deckId, env)` returns null with the switch off or for a deck that is not the reader's, and reads
  nothing with the switch off. Otherwise a `StrategyRead`: the strategy, the focus (its axis on the working list, scored
  or not, and whether the top five hold it: one that does not is drawn as a sixth row) and `pending`, each drawn
  strategy's `+added` / `−removed` copies since the newest committed version (`pendingChanges`: a card's quantity change,
  toward every strategy it is on). `pending` is null for a deck with no version yet; a precon start's v0 is a version. `toStrategyCard` is the one land and game-card filter, shared by the deck read, the
  catalog baseline and the measure's lists (the commander-average SQL applies the same front-face land test).

## The floor, measured

`pnpm measure:strategy` (read-only, staging) cuts each list of 60+ nonland copies to a random 20, 30 or 40, 40 times per
size, and compares the cut's top axis and top 5 with the whole list's. The rows are read in a fixed order and each
list's cuts are seeded, so a re-run on unchanged data prints the same figures. 2026-10-22, 39 lists: at 20, the median
list kept its top axis 80% of the time (p25 list 55%), top-5 overlap 39%, and 62 of 1,560 cuts read none; at 30, 98%
(73%), 60%, 1 cut none; at 40, 100% (90%), 73%, none. `MIN_NONLAND` is 30: the smallest size at which the median list
reads its own plan.

The commander-average baseline drops lands by the FRONT face, as `isLandFace` does, so a spell-front MDFC counts the
same in the average as in the deck it is compared with.

## The focus

- Stored on `decks.strategy_focus` (null is no focus, "Clear focus") and copied to `deck_versions.strategy_focus` at
  commit, as the bracket declaration is. Values are a label theme, a fixed axis or `typal:<Type>`, or TWO of them joined
  with `|` in the order picked (handoff `design_handoff_the99_two_strategies_maybeboard`). Everything carries that one
  string (`Focus`, `focus-pick.ts`): split it with `focusKeys`, join with `toFocus`, name it with `focusName`, and never
  compare it with a single key. `parseFocus` (`focus.ts`) is the one check; a stored key it no longer names is dropped.
- `setStrategyFocus` (`src/app/decks/strategy-actions.ts`) is the one writer: free, switch-checked, any named strategy
  (not only the top five), and it writes ONLY ON A CHANGE, because the update moves the reader's data stamp.
- Names: `strategyName` (`src/lib/copy/strategy-focus.ts`), a creature type in the plural (`creatureTypePlural`).
- **Text axes** (`src/lib/strategy/text-axes.ts`): Storm, Monarch, Extra turns, Extra combats, -1/-1 counters and Burn are
  FIXED axes (so `FIXED_AXES`, `AXIS_NAMES` and a glyph), read off the front face's rules text, reminder text stripped.
  They ride the type-line machinery, so they cost no model call, move no label prompt or schema and need no migration.
  Measured on staging 2026-11-20 over 32,643 Commander-legal cards: storm 33, monarch 63, extra turns 55 (two cards that
  give an OPPONENT the turn, Eon Frolicker and Emrakul, the Promised End, are excluded), extra combats 46, -1/-1 counters
  about 180 (put or enter with, never remove; persist's reminder is stripped), burn 449 (a number, X or "that much" to
  an opponent or a player; "any target" and damage to creatures alone are removal and stay out, or every red deck reads as burn). Re-measure before widening a
  rule. A mechanic with no regex that holds up (group hug, pillow fort, big mana, politics) waits for the label model run.
- Icons: `StrategyIcon` (`src/components/decks/strategy-icon.tsx`), one line glyph per theme and type-line axis plus
  the spears every creature type shares (`tribal` too) and a dashed fallback for a theme added later. Five are the
  handoff's drawings; the rest are drawn to match (24 grid, 1.6 stroke, round caps). A new theme owes a glyph:
  `strategy-icon.test.tsx` fails until it has one.

## The block on Tuning

`StrategyBlock` (`src/components/decks/strategy-block.tsx`) draws at the head of the Tuning landing (`TuningHub`'s `strategy` render prop), above the Tools head, and only over a
reading; the page reads `loadDeckStrategy` per request, uncached. The ring's geometry
is pure in `strategy-ring.ts` (arcs from 12 o'clock by live count, the focus pulled out, its pending growth split off;
other strategies' changes are said by the legend alone). The shell holds the focus (`useStrategyFocus`, over
`useHeldPick`, the declaration's ordering rules), so Suggested changes can read the same pick (PR 4). Rank colours derive per
theme from `--fg-muted` over `--surface-rail`. Proof: `pnpm probe:strategy-focus`; inventory `strategy-focus.json`.

## Proposed cuts keeps the focus

`readCutsPack` reads which cards carry each pick (`focusCarriers`, the ring's own test), the prompt marks them on their own
lines, and a cut of one is discarded (`focusCard`), as a combo piece's is. The exception is `protectedFocus`: with fewer than
`FOCUS_KEEP_SPARE` other nonland cards per cut named, the focus is most of the deck (a Goblin deck's Goblins), so none is
closed and the prompt prefers other cards; the box's foot states the rule without that exception. `cutsFingerprint` joins the focus only when set. Not on a deck with no focus: its
prompt and hash are what they were.

## Suggested changes aims at the focus

Two picks add to the one-pick prompt, never change it: `RunStrategy.also` and `FocusPack.also` carry the second, the
candidate list takes the two in turn under the same cap (so a second pick adds only its own list of the deck's cards and a few words a line) and says which each card counts
toward, and `strategyChips` writes a chip for each.

With a focus set (and the switch on), a Suggested changes run reads it in `tuningInputs` and the run (`tuning-actions.ts`):

- **The gate.** `tuningFingerprint` joins `focus` only when set, as `locks`, so a deck with none hashes as before and a
  pick or a clear reopens the unchanged-state gate. No `PROMPT_VERSION` bump: with no focus the prompt is byte for byte
  today's (`prompt.test.ts`).
- **The prompt.** `loadRunStrategy` reads the focus and the top strategies off the run's own head; `focusPack` gives the
  model the focus, its count with its denominator and its cards, the top strategies, and the nonland cards on none of
  them. Two rules: lean the additions toward the focus, and prefer cuts from the off-plan cards (only when there are
  any). It is never told the count to state: the chips carry it.
- **The chips**, written by the app AFTER validation (`strategyChips`): an addition on the focus leads with
  `focus · Tokens 11 → 12`, before and after that ONE addition, never chained; a nonland cut on none of the top
  strategies nor the focus leads with `list · on none of the top N`. The model is never offered the `focus` kind and the
  validator drops it from the model (`citationHolds`).
- **The receipt.** The run's `validation_report.focus` records what it aimed at; the panel's `ReadFrom` names it from
  PR 4b. Still one credit, one call.
- **The eval.** `pnpm eval:tuning-focus --spend` (paid, $3 cap on `ledger-strategy-focus.jsonl`, staging read-only; dry without `--spend`) runs the same
  decks with no focus and with their Nth strategy as the focus, and prints additions on the focus, off-plan cuts and
  cost per run.

## The focus steers Top picks (engine plan A4, 2026-11-20)

With a focus set, the Add panel's Top picks shelf ranks the commander's stored EDHREC theme page for it (`commander_theme_support`, filled by the monthly index build) in place of the commander page (orchestrator ruling 1).

- **The mapping.** `focusThemeSlugs` (`src/lib/strategy/edhrec-themes.ts`) maps a focus key to EDHREC slugs. It's hand-kept, because our vocabulary isn't EDHREC's. A creature type maps to its plural. A slug the commander has no tag for is ignored. A key that maps to nothing keeps the commander page.
- **What it changes.** Only the shelf's order and which unowned cards reach it. Each tile's figure stays the commander page's, because that is what its copy says.
- **When it doesn't apply.** Single commanders only (pairs aren't themed). With no stored page, as before the first theme build, the shelf is today's.
- **A failed read.** The shelf falls back to the commander page and flags the payload (`buildFellBack`), and the deck page serves it without caching it.
- **Why never by default.** A theme page is read only for a build the player chose. Atraxa's most-played tag ranks worse than its commander page (docs/agents/commander-index.md).

## From AGENTS.md (moved 2026-10-28)

The rule-form bullets `AGENTS.md` carried for this area until 2026-10-28, verbatim. Where they and the text above differ in wording, both are current.

- **Strategy focus** (always on, `ANALYSIS_TAB_ENABLED` retired; handoff `design_handoff_the99_strategy_focus`). `deckStrategy` (`src/lib/strategy/score.ts`, pure) DESCRIBES a deck's top 5 axes, the label themes plus the type-line axes in `axes.ts`, each `copies × ln(lift)` against the CATALOG, floor 5 copies; it NEVER returns a verdict (the score does not tell precons from tuned decks). `tooSmall` under `MIN_NONLAND` (30, measured). A deck's FOCUS (`decks.strategy_focus`, copied to the version at commit) is any strategy `parseStrategyKey` names, or two (`parseFocus`), written only by `setStrategyFocus` (free, only on a change); `loadDeckStrategy` returns it with each drawn strategy's `+N`/`−N` since the newest committed version. A Suggested changes run with a focus is shown up to 20 on-focus cards it could add (`loadFocusCandidates`, `src/lib/strategy/candidates.ts`: the commander's list and the profile's staples bucket, ranked by card facts and NEVER by ownership, the run's limits filtering; on an owned-only run they join the owned shortlist through `planFocusCandidates`), and the rule names each role two or more short. Proof: `pnpm eval:tuning-focus --spend --arms focus`. `pnpm measure:strategy` (read-only, staging) prints the peaks against both baselines, the ring and the floor's stability.

# Guided build polish (Thranduil notes) — design handoff (approved R1b, 2026-12-20)

Boards: the `*.dc.html` files here (art in `art/`); review canvas https://claude.ai/artifact/C98fcNQtbfjRcmvZmuWYqy
(R1b, Main, Sheet, Deck, Ready). Every frame is the shipped component from main 4374c0cf with `proposal.diff` applied,
rendered on fixtures (Thranduil, the Elvenking; Elves, bracket 4, Buy within a budget $200). Figures are illustrative.
The diff is a reference for the UI and the copy; it carries no server work (the Ready screen reads `built` and `plan`
off the run as fixture fields).

Brief (Hugh, 2026-12-20, from his Thranduil guided build): strategy icons for Elves and Graveyard, full-width budget
field, no "Building…" on the press, radios hard to see before selection, unclear pool options; on the deck, misaligned
foot, unclear Seed/Top-off, drop "all X still here", and an overview of the build before the deck.

## Hugh's rulings
- R1 2026-12-20 (10:03 AM CT): the wrapped foot line still starts with a dot (drop it); the 1st top-off's copy is wrong
  on an auto-filled deck (the player didn't choose those cards); make the Ready overview more visual.
- R1b 2026-12-20 (10:15 AM CT): "How X plays" uses the deck's name, not the strategy (`How Thranduil plays`). Otherwise
  LGTM, proceed with implementation. Q1 and Q2 take their recommendations.

## The picks sheet (R1, stands)
- S1 Every strategy the sheet offers draws its icon. Guided and Upgrade keys are EDHREC slugs (`detect.ts`), which
  `glyphOf` did not know: `SLUG_GLYPHS` maps each to the existing glyph that reads the same, a bare creature-type word
  draws the typal spears, and **Graveyard** gets one new glyph (the graveyard-hate stone without its strike). An
  Overview plan (free text) keeps the dashed fallback.
- S2 The budget field fills the row's width.
- S3 The confirm press follows the pending pattern (K2): `waiting()` (aria-busy + aria-disabled, busy edge, never native
  `disabled`) and `SteadyLabel` swapping to `Building…`. Native `disabled` stays only for "nothing picked".
- S4 Radios match Help me choose: 1.5px `--fg-faint` ring, option edge `--border-strong`. Same in Upgrade's pick steps.
- S5 Pool copy: sub `All three start from your cards. A card already in another deck counts as a buy.`; Only cards I
  own `Buys nothing. Basics fill what your cards can't.`; Buy some `Buys what's missing, up to $12 a card. They land in
  Shopping.`; Buy within a budget `Buys what's missing, up to $12 a card and a total you set. They land in Shopping.`

## The deck: foot and ledger
- F1 (R1b, replaces R1 D1's "a wrapped line starts with its dot") The foot's items centre on one line, and a segment
  that wraps drops its dot. If dropping the dot would let it fit back on the line above, a zero-height break keeps it
  below, so the dot never decides the wrap (`useLineStartDots`, `todo-foot.tsx`). The dot between two items on one
  line stays.
- D2 Each ledger line leads with one figure that counts down (`46 cards`); the `N placed, N still here · N removed
  since` recount is gone. A line with nothing left keeps `undone` / `all N now yours`.
- T1 (R1b, replaces R1 D3 "Auto fill") Lines name where the cards came from:
  - **Foundation** (the seed): `the roles and the mana base, from your cards first, N to buy.`
  - **Best fits** (the top-off the create writes, the synergy residual): `what EDHREC decks for this commander play
    most, N to buy.` It has Show these and Undo these.
  - **Guided** (new, R1 D4): `swapped in by the guided build, toward {strategy}. N to buy.` Show these, and Undo these,
    which puts the cut cards back (Q1).
  - **Nth top-off**: only a pass the player picks in Choose the last N; keeps `you chose them from the last N.`
    Player top-offs number among themselves (the first is `1st top-off` even after Best fits).
  - The desktop label column widens to 84px to fit `Best fits`.

## Ready (the run's last screen)
- T2 (R1b, replaces R1 R1/R2's rows) **How it was built**: one segmented bar (Foundation `--border-strong`, Best fits
  `--fg-faint`, Guided `--accent`, open slots dashed) with a key: bold head (`58 for the roles and the mana base`, `27
  best fits for the commander`, `14 swapped in toward Elves`, `N slots still open`) and a mono line naming the source and
  `· N to buy`. Three key columns from md, a list on the phone. A part with 0 cards is left out.
- **How Thranduil plays** (deck name, Hugh R1b): the strategy icon in a medallion, the title, `The game plan this build
  aimed at. Analyze the deck for the full Overview.`, then the Overview's own `GamePlan` (Early, Mid, Close, each led by
  its first `[[card]]`'s art; stages side by side from md). Hidden when the run has no plan.

## Build notes (engineering, from the canvas E-calls)
- B1 Migration: `fill_passes.kind` check gains `'guided'`; new nullable `origin` (`'create' | 'player'`) and
  `guided_build_id` (uuid, references `guided_builds`, on delete set null). The create writes `origin='create'` on its
  seed and residual top-off (both create paths, incl. the retry); Choose the last N writes `'player'`. Backfill: a
  top_off written within 2 minutes of its deck's seed is `'create'`, every other top_off `'player'`.
- B2 The guided run's adds land as auto rows, recorded as one `'guided'` pass (openSlots 0, `guided_build_id`) in
  `finishGuided`'s transaction, so the ledger, Show these and Clear all auto cover them.
- B3 Undo these on a guided pass removes its live adds as a top-off's undo does, then restores each removed add's
  paired cut (from the run's pairs) when that card is not in the deck, as an auto row. The deck's size holds.
- B4 The guided line's strategy comes from its run (`guided_builds.strategy_label`).
- B5 `plan`: the guided prompt (only guided; Upgrade's prompt unchanged) asks for three short stages (early, mid,
  close; each at most 30 words, naming cards as `[[Name]]`). The reply schema takes `plan` optional and nullable; a
  missing or malformed plan never fails the run. Stored on `guided_builds.plan` (jsonb, migration). At read, marks
  resolve against the deck's cards after the swaps (name, oracle id, art); a mark that does not resolve reads as plain
  words. About 150 output tokens on the call the run already makes; no new call, no credit change.
- B6 `built` is read with the run from the deck's fill passes (live + kept per pass, buys = unowned copies) and the
  open slots (99 minus the deck's cards).
- Deferred: R1 E3 (pass the guided budget to the create's fill) overlaps the guided build analysis thread's budget
  findings and goes with that work.

## Non-goals
- No change to Choose the last N itself, Upgrade's result screen, or the Analysis Overview.
- No About label.

## Files
- `R1b.dc.html` (the approved round), `Main.dc.html` (R1 calls; R1b supersedes D1, D3, R1, R2 there), `Sheet.dc.html`,
  `Deck.dc.html`, `Ready.dc.html` (R1 frames); `art/gp-*.webp`.
- `proposal.diff`: reference UI + copy (vs main 4374c0cf).
- `scratch-gen/`: how the frames were made (`HOW.md`, entries, specs, `gen.py`).

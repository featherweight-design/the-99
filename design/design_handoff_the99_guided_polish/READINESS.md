# Readiness Review — Guided build polish (Thranduil notes)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-20
**Related ticket(s):** canvas https://claude.ai/artifact/C98fcNQtbfjRcmvZmuWYqy, approved by Hugh 2026-12-20 (R1, R1b; Q1 and Q2 take their recommendations)
**Plan PR target:** build branch `feat/guided-polish`

## Summary

The handoff is buildable as drawn. Its README is a tight spec (S1–S5, F1, D2, T1, T2, B1–B6) with Hugh's rulings dated,
every changed surface drawn at phone 390 and desktop 1300, and a reference `proposal.diff` that still applies cleanly to
current main (8d40c125; the only commits since its base 4374c0cf are another handoff's `design/` files). Every token it
uses exists in `src/app/globals.css`, and it reuses shipped pieces (`GamePlan`, `StrategyIcon`, `waiting()`, `SteadyLabel`,
the ledger's `LedgerLine`). What is not drawn or not settled is eng-side and is resolved from the handoff's own patterns:
how player top-offs are numbered after the create's `top_off #1`, the backfill rule, which buy count `built` reports,
`tokens` falling to the spears in the reference glyph map, guided adds moving from `auto: false` to auto rows, and the
plan's wire shape for `GamePlan`. Next: a doc PR with this file, then a plan PR on `feat/guided-polish` that records each
clarification below as a decision. Backend work (B1 migration, B2–B6) may start now.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is explicit: the picks sheet (S1–S5, with Upgrade's `pick-steps.tsx` sharing S1 and S4), the deck's foot and
  ledger (F1, D2, T1), and the Ready screen (T2), plus the server work B1–B6. Non-goals are stated (Choose the last N,
  Upgrade's result screen, the Analysis Overview, no About label).
- [✅] Deferred work is named: R1 E3 (the guided budget passed to the create's fill) goes with the guided build analysis
  thread.
- [✅] Open questions Q1 (Undo these restores the cuts) and Q2 (the plan comes from the run's own call) are closed by R1b.
- [🟡] Overlap with `design_handoff_the99_new_deck_build_options` (approved the same day): it opens the same `GuidedSheet` from
  `CreatePicker` unchanged, so S3–S5 land in both doors. No conflict, but the two build branches touch `guided-sheet.tsx`;
  whichever merges second rebases.

### 🎭 State coverage

- [✅] Phone and desktop are drawn for every changed surface: sheet (strategy, cards, budget, pressed), foot, ledger (fresh,
  after 2 removed plus a player top-off), and Ready (`gp-r1b-*`, `gp-prop-*`).
- [✅] The pressed state (S3: busy edge plus `Building…`, full fill, held width) is drawn; native `disabled` stays only for
  "nothing picked".
- [✅] Ledger end states are specified: a line with nothing left keeps `undone` / `all N now yours`; the no-buy variants exist
  in the diff (`bestFitsLineNoBuy`, `guidedLineNoBuy`).
- [🟡] Not drawn, but specified in words: the Ready bar's dashed "open slots" part (every frame is a full 99), a part with 0
  cards left out, and `How X plays` hidden when the run has no plan. Build from the diff's `Built` and `PART_INK`.
- [🟡] Not drawn: Ready when the `built` read fails (hide the section, as `heldBuys` null hides H6), a `short` (refunded)
  run's Ready (same sections), a refused guided `Undo these` (the existing pass-undo `MutationError` line, W3), and a long
  deck name in `How {deckName} plays` (wraps; no truncation drawn).

### 🔌 Data contract

- [🟡] B1: `fill_passes` has no `origin` or `guided_build_id`, and `fill_passes_kind_check` allows only `('seed','top_off')`
  (`src/db/schema.ts` ~1338). The migration is new, and `recordFillPass` (`src/lib/decks/fill-passes.ts`) must take
  `origin` at all three call sites in `src/app/decks/actions.ts` (create ~340/346, the retry ~668/672, Choose the last N ~963).
- [🟡] Player top-off numbering: ordinals are allocated per (deck, kind) and the unique key is `(deck_id, kind, ordinal)`, so a
  player's first top-off is ordinal 2 after Best fits. The reference `fillPassLabel` prints `pass.ordinal` and would read
  `2nd top-off`, but the frame `gp-r1b-ledrm-390` and T1 require `1st top-off`. See clarifications.
- [🟡] B2: `applyGuidedPairsIn` (`src/lib/guided/apply.ts`) inserts adds with `auto: false` and returns only a count. It
  must return the applied `{cutId, addId}` pairs (it skips some) so `finishGuided` (`src/lib/guided/store.ts`) can record
  exactly the adds that landed, as auto rows.
- [🟡] B3: `undoFillPass` (`actions.ts` ~1060) has no guided branch. It needs one that restores each removed add's paired
  cut from `guided_builds.pairs`, under the same deck lock.
- [🟡] B5: `upgradeReplySchema` and `SHAPE` (`src/lib/precons/upgrade/prompt.ts`) are shared with Upgrade, and `runUpgrade`
  (`engine.ts`) returns pairs only. `plan` needs a guided-only schema and shape, and must ride out of the engine's
  report to `finishGuided`. There is a new `guided_builds.plan` jsonb column. The 150 tokens fit easily under
  `UPGRADE_MAX_TOKENS` (5,000).
- [🟡] B6: `GuidedState` and `readGuidedState` carry neither `built` nor `plan`. The diff reads them with casts on the
  client. `readGuidedStateAction` is polled while a run is out (`use-guided-run.ts`), so the extra reads must run only
  for a finished run.
- [🟡] Buy count: the ledger's `passBuyCount` counts `owned === false` only. Under the held-copy rule, a held copy is a
  buy, and the Ready screen already names held buys (H6). The Ready key's `· N to buy` and the ledger line must use one
  rule. See clarifications.
- [✅] `GamePlan` takes `CheckedSynopsis` (`primer.strategy`, `cards` keyed by `normalizeName`) plus `FindingArt`. The run's
  plan can be adapted to it without changing the component.

### 🧱 Codebase fit

- [✅] Every token used exists (`--elevated`, `--fg-faint`, `--border-strong`, `--accent-text`, `--surface-sunken`, `--fg-locked`,
  `--surface-raised`). The pending press uses `waiting()` (`ui/pending-mark.tsx`) and `SteadyLabel`, as K2 requires.
- [✅] The copy lives in `src/lib/copy/guided-build.ts` and `src/lib/copy/top-off.ts`. The wording goes to `copy-review`, not
  Design: `copy.confirm.pressing` currently reads `Build toward …`, and S3 wants `Building…`.
- [🟡] `glyphOf` in the reference: `SLUG_GLYPHS` omits `tokens`, a `detect.ts` MATCHERS slug with no `STRATEGY_GLYPHS`
  entry. The `/^[a-z]{4,}$/` fallback would then draw the creature-type spears for Tokens. This contradicts S1 ("each
  maps to the existing glyph that reads the same").
- [🟡] The reference `useLineStartDots` runs a `useLayoutEffect` with no dependency list, so it re-creates the
  `ResizeObserver` on every render. Give the effect deps, or a single observer, plus re-placement when segments change.
- [✅] `design/` stays reference only. The diff is reimplemented under `src/`, never imported.

### ♿ Cross-cutting

- [✅] The bar is `aria-hidden`, and the key list carries the figures as text. The medallion icon is `aria-hidden`. The
  waiting press announces through `aria-busy` and the waiting word.
- [🟡] `How {deckName} plays` and `How it was built` are spans in the diff. Make them headings (h3 under the dialog's h2) so
  the Ready dialog keeps its outline.
- [🟡] The press registry has a row for the Guided build (Heavy) and one for pass Undo (row 79, "Deck write buttons that
  wait"). The guided `Undo these` is a new instance of that Waits press and must be cited there. S3 changes how the
  guided confirm waits, so its row gets the `waiting()` plus `Building…` note and a held-reply probe.
- [🟡] Analytics: none stated. Recommend no new event, except that the existing pass-undo telemetry (if any) carries
  `kind: 'guided'`.
- [✅] Performance: the plan adds about 150 output tokens to a call the run already makes. There is no new call and no
  credit change. The `built` read is one fill-pass summary per finished run.

### ⏰ Drift from reality

- [✅] The diff applies cleanly to current main (8d40c125). Every file, component and function it names exists as named
  (`fillPassLabel`, `lineSentence`, `passBuyCount`, `GamePlan`, `glyphOf`, `applyGuidedPairsIn`, `finishGuided`,
  `readGuidedState`, `undoFillPass`, `recordFillPass`).
- [✅] There is no schema change to `fill_passes` or `guided_builds` since the frames. The latest migration is 0310, and the
  new ones follow it.
- [🟡] The R1b board's E6 still says `How Elves plays` and "the run stores `built`". The README supersedes both (the
  deck's name; B6 reads `built` from fill passes at read time). The README wins.

### 📝 Decision log

- [✅] Hugh's rulings R1 and R1b are dated with times. Superseded calls are marked (F1 replaces D1, T1 replaces D3, T2
  replaces R1/R2), and Q1 and Q2 are resolved.
- [✅] The engineering calls B1–B6 are recorded, with the deferral (E3) named.
- [🟡] The B1 backfill heuristic ("within 2 minutes of its deck's seed") is stated as locked, but a tighter rule is available
  (see clarifications). Record the change in the plan PR.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- Item 1 (top-off numbering): `fillPassLabel` and `topOffCopy.ledger.sheetLabel` number a player top-off as its ordinal minus
  the deck's create-origin top-offs (`origin='create'` passes are never deleted, so the number is stable, keeping the
  "never recomputed" property in `fill-passes.ts`). Keep the `(deck_id, kind, ordinal)` key unchanged. This follows
  frame `gp-r1b-ledrm-390` (`1st top-off` after Best fits).
- Item 2 (backfill): set `origin='create'` on a `top_off` with ordinal 1 whose `created_at` equals its deck's seed's
  `created_at`. Postgres `now()` is the transaction start, and the create and the retry both write seed and residual in one
  transaction. Every other `top_off` is `'player'`. This replaces the 2-minute window, which would mislabel a fast player
  top-off on a pre-split deck. Pin it with a migration test.
- Item 3 (`recordFillPass`): it takes `origin` and an optional `guidedBuildId`. The create (`createDeck` ~340/346) and the retry
  (~668/672) pass `'create'` on both passes, and Choose the last N (~963) passes `'player'`. `FillPassKind` gains
  `'guided'`, and the `age()` tie-break in `summariseFillPasses` ranks guided after seed and before a later top-off.
- Item 4 (B2): `applyGuidedPairsIn` returns the applied pairs, not a count, and inserts adds as `auto: true`. `finishGuided`
  records one `'guided'` pass (openSlots 0, `guided_build_id`) for only those adds, in the same transaction, and records no
  pass when nothing applied. Verify that the auto flag does not change how the guided swaps appear in Review or in Clear
  all auto beyond what B2 intends.
- Item 5 (B3): `undoFillPass` lifts the seed-only guard for `'guided'`. It removes live adds through the existing path, then for
  each removed add re-inserts its pair's `cutId` (from `guided_builds.pairs`, joined by `guided_build_id`) when that card is
  absent. The row is `auto: true` only when the cut is a member of an earlier pass, otherwise `auto: false`, so a player's
  own card is never marked auto. It returns `built` as today.
- Item 6 (B5): a guided-only reply schema (`upgradeReplySchema.extend({ plan: … .nullish() })`) and a guided-only `SHAPE`, with
  `plan` after `swaps`. `buildUpgradePrompt` adds the plan request only when the input is guided. The engine report
  carries `plan` from the first call (a repair asks only for swaps). Validate three strings of 30 words or fewer, else
  null. Upgrade's prompt and schema stay byte-identical (pin with a test).
- Item 7 (B5 read): server-side, resolve `[[Name]]` marks against the deck's cards after the swaps into a `cards` map keyed by
  `normalizeName` (as `markedCards` reads it), with art from the existing card-art loader. An unresolved mark renders as
  plain words. Pass it to `GamePlan` as a minimal `CheckedSynopsis` with `basedOn={() => null}`.
- Item 8 (B6): add `built` and `plan` to `GuidedState`, computed in `readGuidedStateAction` only when the state is `done` or `short`
  (not on each poll while running). Open slots = `deckBodySize(hasPartner)` minus the deck's cards, not a literal 99.
  The key's total follows that body size.
- Item 9 (buy rule): the ledger's `passBuyCount` and Ready's `· N to buy` use one function. Recommended: count a held copy
  (owned, `free <= 0` from this deck) as a buy, per `held-copies.md` H1, applied to the ledger too. Otherwise keep
  `owned === false` on both and say so in the plan.
- Item 10 (S1): `SLUG_GLYPHS` covers every `detect.ts` MATCHERS key, `tokens` included (nearest existing glyph, e.g.
  `doublers`, or the plan names one). Add a test that every MATCHERS slug resolves to neither `typal` nor `fallback`, and
  that an `overview:N` key resolves to `fallback`.
- Item 11 (F1): `useLineStartDots` gets a stable effect (one `ResizeObserver`, re-placement when the segment list changes), and
  its hide-then-break logic gets a test at the drawn phone width.
- Item 12 (a11y): the Ready section titles become headings. The guided `Undo these` takes its accessible name from
  `fillPassLabel` (`Undo these 14, guided`), as the top-off undo does.
- Item 13 (registry): cite press-registry row 79 for the guided `Undo these`, update the Guided build row for S3's
  `waiting()` plus `Building…`, and run the 2 s held-reply probe on the confirm.

## Decisions inherited

- Hugh R1b (2026-12-20): `How {deck name} plays`, never the strategy. Q1: guided `Undo these` puts the cut cards back. Q2: the
  plan comes from the run's own call (no new call, no credit change).
- Hugh R1b F1: no foot line starts with a dot. A zero-height break keeps a wrapped segment below, so a dot never decides
  the wrap.
- T1 labels and sources: Foundation, Best fits (create-origin top-off), Guided, Nth top-off (player passes only, numbered
  among themselves). The desktop label column widens to 84px.
- D2: one figure that counts down. The recount clause is gone, and `undone` / `all N now yours` stay.
- S3 follows the pending pattern K2 (Hugh 2026-12-19). Native `disabled` only for nothing picked.
- S4 radios: a 1.5px `--fg-faint` ring and a `--border-strong` edge, in the guided sheet and Upgrade's pick steps.
- Upgrade's prompt, Upgrade's result screen, Choose the last N and the Analysis Overview are unchanged. No About label.
- The held-copy rule (Hugh 2026-12-19) and the error-placement rule (W1–W4) apply to every new press here.
- Deferred: R1 E3 (guided budget into the create's fill) goes with the guided build analysis work.

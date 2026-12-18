# Readiness Review — Combos not live in the deck (R1)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-18
**Related ticket(s):** handoff PR (this PR)
**Plan PR target:** none; the build PR records gaps as decisions

## Summary

The UI half is ready: every drawn surface (Two-card combos tile, combos sheet with its not-live group, the
line under Needs) is the shipped `FindingsBlock` / `ReceiptModal` / `ComboBody`, `proposal.diff` applies
cleanly to the current tree, uses only existing tokens, and the four readings map onto a small type
(`ComboLive`). The data contract holds: the three need shapes can be checked from data the profile build
already has in hand, and `notable_prerequisites` is already read by `assembledCombosQuery`. What the
handoff does not settle is engineering, not Design: how strict the "tap to produce at least {N}" test is,
which of the measured 265 combos the parser actually covers, combos with two needs, the
`BRACKET_RULES_VERSION` rule, and a set of bracket consumers outside the Analysis tab (Suggested changes
delta, Proposed cuts, precon/guided upgrade hold, Help me choose's fill, deck notices, card details) that
read combos without the new reading. N7 promises some of these follow, and today they would not. None needs
a Design round: each is settled by a call in the handoff or by the nearest drawn pattern. The build PR
records G1–G11 below as decisions.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] Boundary is clear: check three need shapes, leave every other Needs line counting (L1, N2), no player
  override (L2), climb and `slotDeck` unchanged (N3, N8), loading/error unchanged.
- [🟡] The "265 deck-checkable" figure is wider than N2. `scratch-gen/tiers.py` classes any line containing
  "tap to produce" as mana. Re-run on the bulk (`/tmp/sbdata/variants.json.gz`): of the 176 mana combos in
  the 265, about 47 are land lines ("Lands you control can tap to produce at least {6}{R}{R}{R}{R}", "You
  control up to seven lands…"), 22 are "N permanents on the battlefield can collectively…" (any player's),
  and about 8 are "permanents" or odd shapes. N2 covers creatures and nonland permanents only, so those
  read *can't check* and the real checked set is smaller than 265 (G1).
- [🟡] Not stated as non-goals, though they are implied: the 643 helper-only combos (counted today, untouched
  here), combo-awareness marks and the card note ("This completes A + B, a two-card infinite."), which stay
  deck-blind (G7).

### 🎭 State coverage

- [✅] All four readings are drawn: met and can't-check (`cn-rB-1000`), not live with a named subject
  (`cn-rBs-*`), only-not-live tile with figure 0 and "see why" (`cn-A-*`, `cn-rA-*`), mixed tile with "1 not
  live in this deck" (`cn-B-*`). Sure draws nothing new. Today and R1 are shown side by side.
- [✅] Loading, error, empty and signed-out are unchanged: the reading rides the existing profile, and an
  absent `live` (an older profile) draws as today.
- [🟡] Phone parity: the met and can't-check lines, and the top of the three-combo sheet, are drawn at 1000
  only. Same `ComboBody`/`LiveLine` at 390, with the phone padding `cn-rBs-390` shows (G10).
- [🟡] Not drawn: a combo with two checked needs, or one checked need plus an unrecognised line (G4). Also not
  drawn: Suggested changes for a card that makes a combo live (G7). The existing `moves` line is the pattern
  for it.

### 🔌 Data contract

- [✅] `notable_prerequisites` is already selected by `assembledCombosQuery` and carried as
  `ComboRef.notablePrerequisites` (`load.ts` `loadAssembledCombos`). No schema change and no migration
  (N8 holds).
- [✅] **The three shapes can be checked from data the build already has.** `loadDeckProfileFromHead` builds
  `ProfileCardRow`s for every card, commanders included, with `typeLine`, `oracleText`, `keywords`,
  `layout`, `quantity`, then calls `buildDeckProfile(input)` with `input.twoCardCombos` and `input.cards`
  together. So the reading can be a pure pass in `build.ts`, or a new pure module it calls, over
  `(combos, cards)`, and it can be unit-tested without a DB.
  - *Tap to produce mana*: `sourceProduces(card, ["tapsForMana"], identity)` (`src/lib/mana/supply.ts`)
    already reads a card's own "add" abilities off the castable face (`castFaceText`). It skips self-sacrifice
    abilities (`sacrificesItself`), and `makesNoManaSource` covers the rest. Filter rows by type line
    (creature for "Creatures you control…", non-land permanent for "Nonland permanents…", and the subtype
    for "Elves you control…").
  - *Lifelink grant*: a regex over `oracleText` (has/have/gains lifelink, equipped/enchanted/target
    creature…), not counting a card whose only lifelink is its own keyword.
  - *Gain life*: a regex over `oracleText` ("gain(s) … life") plus `keywords` containing Lifelink.
  - Labels are only partly available. `input.labels.byCard` is `JobRowsByCard`
    (`readLabelJobRows`): row keys only (`ramp`), with no `rampKind`. The full `Job[]` holds
    `rampKind: "tapsForMana"` (`SOURCE_KINDS`, `sourceKindsOf`) and the `lifegain` theme, but it comes
    from `readLabels` (`src/lib/labels/read.ts`), which the profile path does not call today. Using it costs
    one more keyed query. Text alone is enough (G3).
- [🟡] Strictness of "at least {N}" and colour requirements is not stated (G2).
- [🟡] `CandidateFacts` (`candidate-facts.ts`) builds `completesCombos` as `ComboRef`s with no reading, and
  holds no "meets a need" fact. It already selects `oracleText` and `typeLine`, so the same pure check can run
  there (G7).
- [✅] **PROFILE_VERSION bump does rebuild cached readings, lazily.** `deck_profiles.profile_version <
  PROFILE_VERSION` on a clean, legal, same-list row is rebuilt quietly on the next `readStoredReading`. Rule
  0 seats report `rebuildable` (`seatReadingIn`). A dirty or changed row shows nothing until the next press.
  The `unstable_cache` key (`profileFingerprint`) carries the version, so it misses on its own. Precon stored
  readings fall back on a version mismatch (`precons/reading-rule.ts`).
- [🟡] **Stored aggregates that go stale** (G6):
  - `deck_profiles.permits` (the header chip, `readStoredPermits`) is rewritten only when the row
    rebuilds. A deck whose Analysis tab is not opened keeps its old High-Power/Unlimited chip.
  - `deck_versions.permits` snapshots are history and correctly stay.
  - Stored synopses do not lapse on a profile bump (`synopsis/read.ts`), so one may still describe the
    not-live combo.
  - Tuning and cuts runs store `profileVersion`, so the bump sets `modelVersionMoved` and reopens the gate on
    every deck with a run. That is expected, as it was for v6.

### 🧱 Codebase fit

- [✅] Tokens drawn: `--fg`, `--fg-muted`, `--fg-body`, `--fg-faint`, `--fg-disabled`, `--accent`,
  `--accent-text`, `--border`, `--surface-rail`. All exist in `src/app/*.css`. Sizes and paddings repeat the
  tile's fast-mana slot and the receipt's existing rows.
- [✅] It reuses the existing components (`FindingItem`, `ReceiptModal`, `ComboBody`, `ManaText`). Copy lives
  in `deckAnalysisCopy` (`findings.notLive`, `openNotLive`, `receipt.notLive*`, `receipt.live`), following
  the copy-file convention. Wording goes to copy-review, not Design.
- [🟡] `COMBO_DETECTION` (`combo-features.ts`) is the provenance string the "How we make these decisions"
  panel shows. `docs/agents/bracket.md` says every classifier is partial "and every surface says so", so its
  methods/basis must name the Needs check (G7).

### ♿ Cross-cutting

- [✅] The check glyph is `aria-hidden`, and the readings are plain text inside the `dd`, so screen readers
  get the sentence. The not-live group has a real `h3`.
- [🟡] With only not-live combos, `openAria(itemCount, …)` should count the pairs or pieces the tile opens
  onto, not read "0". Confirm in the build (G10).
- [✅] Performance: the reading is a pass over at most a few dozen held combos against about 100 rows inside
  an existing build. No new query, unless G3 chooses `readLabels`. The bump causes one rebuild per deck on its
  next read (about 0.6 s median, 2.2 s worst per `deck_versions.permits`' note), spread over time.
- [✅] Analytics: the handoff asks for none. The touched components have no capture calls today.

### ⏰ Drift from reality

- [✅] `proposal.diff` passes `git apply --check` on the branch head (ca4c3fdb). Every file, type and function
  it names exists as named (`FindingsBlock`, `ReceiptModal`/`ComboBody`, `findings()`, `ComboRef`,
  `ProfileBrackets`, `deckAnalysisCopy`).
- [🟡] The stated base `3d3b9810` is not an object in this repo, so the tree it was drawn from can't be
  confirmed beyond the clean apply.
- [🟡] The card details combo sheet (`card-combo-sheet.tsx`, `combo-partners-detail.tsx`) draws `CardCombo`
  from `near-combos.ts`, not a profile `ComboRef`. It can be opened outside any deck. The Main board says it
  "gets these lines too"; N6 says only "wherever a `ComboRef` with a reading reaches it". As built, none
  reaches it (G9).
- [🟡] `BRACKET_RULES_VERSION` (`bracket/rules-version.ts`) says to bump it when "the combo rule the verdict
  applies" changes. This change is that, and the handoff does not mention it (G5).

### 📝 Decision log

- [✅] Locked (L1–L3) and calls (N1–N8) are recorded with owner and date, and the approval is quoted.
- [✅] What is not drawn is listed, with the call to follow for each.
- [🟡] N7's "Suggested changes / Proposed cuts read the same profile" is stated as a consequence. It is new
  work in `bracketDelta`, cuts and the upgrade hold (G7).

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- **G1 — Parser coverage.** Check only the N2 subjects: "Creatures / Nonland permanents / Elves you control
  can tap to produce…", "You control a creature / permanent that can tap to produce…", "You have a way to give
  X lifelink", "You have a way to gain life". Lands-only, "permanents on the battlefield collectively", "enough
  mana to cast" and attachment-qualified lines read *can't check*. Re-measure the checked count on the bulk
  and record it beside the 265.
- **G2 — What "met" means.** Count it as met when at least one card of the stated subject taps for mana, and
  ignore amount and colour. That is the generous direction, so it never wrongly drops a bracket, and it
  matches the drawn copy ("This deck has no creatures that tap for mana"). The combo's own pieces count unless
  the line says "other", "excluding X" or "except X". Commanders count.
- **G3 — Where the check reads.** A pure function over `ProfileCardRow` (`typeLine`, `oracleText`,
  `keywords`, `layout`), called from `buildDeckProfile`. Reuse `sourceProduces(…, ["tapsForMana"], identity)`
  for mana. Use oracle-text and keyword tests for lifelink and life gain. Don't add a `readLabels` read unless
  the text test measures short. The loader stays thin (`twoCardCombos` = counted only, `notLiveCombos` = the
  rest).
- **G4 — Several needs on one combo.** 15 of the 265 carry both gain-life and lifelink. Precedence: any checked
  need *missing* makes it not live, even beside an unrecognised line, because the need is necessary. Otherwise
  any unrecognised line makes it *can't check*; otherwise all checked needs met makes it *met*. `ComboLive`
  either carries a list of needs or the first missing or met one; draw one `LiveLine` per checked need, stacked.
- **G5 — Bracket rules version.** Bump `BRACKET_RULES_VERSION` to 3 with a `RULES_CHANGES[3]` row and
  `rereadAt` set to the new `PROFILE_VERSION`. That writes one player-visible `rules` notice, whose words go to
  copy-review. Otherwise record why not.
- **G6 — Stale stored aggregates.** Accept the lazy rebuild for documents. Decide on `deck_profiles.permits`
  (the header chip): either accept that it holds until the next read, which matches ruling 4 ("holds over an
  edit"), or run a one-time rebuild script in the shape of `db:backfill:rules-moves`. Synopses may keep
  describing a not-live combo until regenerated. Accept, or note it.
- **G7 — Consumers outside the Analysis tab** (N7 and beyond):
  - `bracketDelta`: a candidate completing a combo whose need is missing is `inert`, not `moves`. A candidate
    that meets a missing need and so moves the range is `moves` on `twoCardCombos` with that combo as the
    receipt, using the existing moves line. Its words go to copy-review.
  - `CandidateFacts` gains the reading.
  - Tuning cuts `bracketFlags`: the combo flag covers the pieces only. Decide whether the sole need-meeter of a
    counted combo is flagged.
  - `holdOffenders` (precon upgrade and guided): an add that makes a box combo live is not caught today, so the
    upgrade would ship over its ceiling. Count that add as the offender.
  - Help me choose (`fill-facts.ts` / `permitsOf` / `bracketReach`): it counts combos by `isCountedCombo`
    alone, so it could place a not-live pair as the High-Power raiser. The analysis would then read the deck
    lower, which is the 2026-10-21 Horrors Test defect again. Either run the same reading over the finished
    list, or exclude checkable-need combos as raisers.
  - `COMBO_DETECTION`'s provenance names the Needs check.
  - Combo-awareness marks and the card note stay deck-blind. Record that as a non-goal.
  - Unaffected: rule-zero, synopsis facts, `upgrade.ts` and the climb all read `twoCardCombos` and simply lose
    not-live combos.
- **G8 — Deck notices.** The Combo refresh (`seed.ts` `countedCombos`, `notices/log.ts` `diffCombos`) stays
  deck-independent. A combo-added notice can name a combo that is not live in a deck, and a Spellbook change to
  a counted variant's `notable_prerequisites` writes no entry even though it can flip a reading. Accept, since
  notices already say a re-analyze applies them, or filter on read against the deck's reading.
- **G9 — Card details combo sheet.** No reading reaches `CardCombo`. Opened in a deck's scope with a fresh
  stored reading, look the reading up by `variantId` and pass `live`/`notLive` to `ComboBody`. Otherwise draw
  as today, per N6's "absent reading draws as today". Correct the Main board's claim in the build PR notes.
- **G10 — Phone parity and a11y.** Build the met and can't-check `LiveLine` and the three-combo sheet at 390
  from the same component, with the padding `cn-rBs-390` shows. Make `openAria` count what the tile opens onto
  when the figure is 0. Cover both widths in `probe:routes` and design-review.
- **G11 — Versions.** Bump `PROFILE_VERSION` to 7, with its changelog entry in `version.ts` saying what a v6
  document lacks (`live`, `notLiveCombos`). Keep `notLiveCombos` and `live` optional, as the diff does, so an
  older document still reads.

## Decisions inherited

- Approved by Hugh 2026-12-18.
- L1: check the deck-checkable needs, and leave the blurry ones counting.
- L2: no player override.
- L3: phone and desktop ship together.
- N1: four readings, and only *not live* stops counting.
- N2: three shapes; anything unrecognised counts.
- N3: a not-live combo sets no bracket, and the climb is unchanged.
- N4: the tile figure counts only counted combos, the "N not live" line sits in the fast-mana slot, and with
  only not-live combos the tile reads 0 and "see why".
- N5: in the sheet, counted combos come first, then the "Not live in this deck" group, whose foot reads "not
  counted toward your bracket".
- N6: The 99's reading sits under Needs, below a hairline, with the drawn styles.
- N7: the reading is part of the profile and flips on the next analysis.
- N8: `live` on `ComboRef`, `notLiveCombos` on `DeckProfile.brackets`, a `PROFILE_VERSION` bump, `slotDeck`
  unchanged, no migration.

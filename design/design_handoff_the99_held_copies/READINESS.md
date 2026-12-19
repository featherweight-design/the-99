# Readiness Review — Held copies: deck names and Pull these

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19
**Related ticket(s):** #3969 (rule, `docs/agents/held-copies.md`), #3970 (code half: builders treat a held copy as a second copy); handoff PR #3971
**Plan PR target:** TBD

## Summary

The handoff can be built. It covers both open items in `held-copies.md`: the bulk pull from one deck ("Open") and H6 on Shopping and the guided Ready screen. R2 is approved, the questions are answered (threshold 3, no confirm, no per-row Pull it on Shopping, one row across many decks), and the copy is tabled. Phone and desktop are drawn for the to-do card, its waiting state, the landed state and the Ready screen. Shopping at three decks has a phone frame in R2 and a desktop frame in R1. Every file the handoff names still exists at HEAD (`abf18783`). Since the base `3eca708`, #3970 changed only `fill-plan.ts`, `held-copy.ts`, `guided/inputs.ts` and `actions.ts`, none of them a UI surface it draws.

What remains is engineering detail: each item below is settled by a repo rule or a shipped pattern.
- **Eligibility.** The handoff groups cards by `hardDecks`. `pullInTx` only pulls a card that is a draft addition on the asking deck, from a senior holder (`pullSources`).
- **Undo.** There is no `pull_releases` "group" in the schema, and `undoPull` is private to `apply-set.ts`.
- **Two drawn states conflict with the pending pattern:** the *Undoing…* label swap and a native-`disabled` Undo.
- **Undrawn states:** the pull's refusal, an undo's refusal, and a press that moves nothing.
- **Press class:** Pull these has no registry row yet.

None of these needs Design. No migration is needed: `heldBuys` and the undo token are both derived at read time or carried by the client. Next step: a plan PR that records the clarifications below as decisions. Backend work (the bulk pull action, the exported undo, `heldBuys` on the read) can start now.

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is clear: P1–P5 (Pull these), L1–L3 (H6 on Shopping and Ready), and a Surfaces list naming every file.
- [✅] Non-goals are stated: no per-row Pull it on Shopping (Q3); no confirm (Q2); never a setting and never automatic (P4/H3); the Elves side is unchanged (P5); at most one pull row.
- [✅] Open questions are logged and answered (Q1 threshold 3 at Hugh's request, Q2, Q3, many decks).
- [🟡] P4 says the row shows "on any deck, whatever built it". The pull it runs (`pullInTx`) only moves a card the asking deck's draft holds as an **addition over its version**: otherwise it skips with `notWaiting`. It also only takes from a senior, sleeved holder (`pullSources` / `releasableClaims`). On a committed deck whose version already lists the held card, or where Elves is the junior claim, those cards cannot be pulled. The row's set must be the pullable set (clarification 1).

### 🎭 State coverage

- [✅] Drawn on the phone (390): the row with one deck; three decks (one row); pressed and waiting; a locked card left behind; landed (toast); after Undo; Shopping with three decks plus the across group; Ready with one deck and with two decks.
- [✅] Drawn on desktop (1300): one deck, three decks, waiting, landed, Ready. Shopping on desktop is R1 (`h1-shop-1300`) and R2 does not change its layout. The undone toast is drawn only on the phone; the toast has one shape on both, so parity follows.
- [🟡] **Pull these refused** is not drawn: a thrown action, a deck-level refusal, or every card skipped (all locked, or a race freed them). `error-placement.md` settles it. The press is on the page and the row is still in place after the refusal, so it is **W3**: one `MutationError` line under the to-do row, in `--warning`. The row is not removed and no toast appears (clarification 4).
- [🟡] **Undo refused** is not drawn, for example when Elves was edited or committed since the pull. `PartnerAddUndoToast` settles it: the toast replaces itself with `DeckRefusalToast` (W4, the page's toast naming the deck). The refusal string goes to copy-review (clarification 6).
- [🟡] **Zero moved** (every card skipped) has no copy for a toast. Do not show *0 pulled from Elves*. Treat it as a refusal under the row, W3 (clarification 4).
- [🟡] **One card left on the spoken-for row** beside a pull row: the copy table has only *{n} more cards are spoken for twice*. Use the shipped named form, `headingOne`/`bodyOne`, when exactly one is left. Only the `more` plural is new. Wording goes to copy-review (clarification 3).
- [✅] Empty: the row is absent below the threshold; that is the shipped state. Loading and signed-out do not apply: the deck page is signed in, and the row derives from data already on the page.
- [✅] The guided Ready line is absent when the run has no held buys. Only `done`/`short` results show it.

### 🔌 Data contract

- [✅] To-do row and Shopping groups. Every card on the deck page carries its full `Availability`: `claims[]` with `commander`, `locked`, `mature`, `senior` (`DeckDetailCard.availability`, `src/lib/decks/read.ts:208`). Its `PriceFact` comes from the reader's store. `hardDecks` and `pullSources` (`src/lib/cards/availability.ts:150,163`) and `pullCandidate` (`src/lib/decks/draft-shape.ts:202`) give the holder, the locked skip and the commander skip on the client, so no new query is needed.
- [🟡] **Bulk pull action.** It builds on `pullInTx` (`src/lib/decks/pull.ts:85`), per card, inside one `db.transaction`.
  - The lock set is the union of `pullClaimants` for every card, plus the asking and source decks, sorted, through `lockDecksInOrder`. This is the same shape as `pullCardFromDeck` (`src/app/decks/actions.ts:1848`) and `applyPicks`.
  - `pullInTx` returns many refusals: `isCommander`, `PULL_REFUSED_LOCKED`, `PULL_REFUSED_PROXIED`, `notWaiting`/`covered` (`skip`), `wouldNotCover`, `claimedElsewhere`, `notSleeved`, `PROXY_READ_FAILED`. P2 names only "locked" and "commander" as skipped silently. Decision in clarification 2.
- [🟡] **"One `pull_releases` group" does not exist in the schema.** `pull_releases` holds one row per `(source_deck_id, oracle_id, asking_deck_id)`, with `copies` and `created_at`. It has no group column, and none is needed (clarification 5).
  - The bulk result returns a per-card undo token. It is the same shape `applyPicks` stores in `undoSnapshot.pull`: `{ oracleId, draft, versionId, release, printing }`.
  - Undo walks the tokens in reverse, in one transaction, all or nothing, like `undoSet`.
  - `undoPull` (`src/lib/tuning/v2/apply-set.ts:368`) is module-private. It moves to `src/lib/decks/` (next to `pull.ts`), and both callers import it.
- [🟡] **Where the undo token lives.** The toast window is the undo's whole life; `PartnerAddUndoToast` stores nothing and loses the undo on reload. So the token can ride the client with **no migration**.
  - `undoSet` does say "never the client's" for its snapshots. This one is still safe to carry, because `undoPull` re-verifies every field that matters under the locks:
    - the source belongs to the reader;
    - `versionId` must equal the source's newest version;
    - `release` must equal the release row's `created_at` exactly;
    - the draft row must be as the pull left it, which pins `quantity` to row+1, or to 1 when the row is gone.
  - A forged token can only restore the reader's own card to its own deck, as the pull left it. The plan records this argument and a test that a mismatched `release` timestamp is refused.
- [🟡] **`heldBuys` needs no DB column.** `GuidedState` (`src/lib/guided/store.ts:146`) carries `pairs` with `addId`/`addCents`. A buy is a pair with `addCents > 0`; a spare copy is $0 under H7.
  - Derive it at read time, in `readGuidedState`, and only for `done`/`short`, so polling a running build pays nothing.
  - Run `loadAvailability(userId, { oracleIds: buyAddIds, excludeDeckId: deckId })`, take `isHeldCopy` (`src/lib/decks/held-copy.ts`), and project `hardDecks`.
  - Result shape: `heldBuys: { count: number; decks: { id, name }[] } | null`. The line reads `heldIn` when `decks.length === 1`, and `heldAcross(count, decks.length)` otherwise. A card held across two decks adds both to the distinct-deck count.
  - Read-time is better than storage here: once the player pulls, the line stops telling them to pull.
  - A failed read degrades to `null` (no line), never a guess.
- [✅] Shopping L1 grouping reads `hardDecks` on the card, already on the page. L2's `markerAria(..., { nameless: false })` already names a single holder (`availabilityCopy.marker.hardIn`, `hardMulti`).

### 🧱 Codebase fit

- [✅] It reuses `TodoRow` and the `SpokenForTwiceRow` family; the toast is `ToastFrame` with `placement="deck"`, `kind="receipt"` (the `PartnerAddUndoToast` shape); the group header is `DecklistGroupHeader` with a `gapClause`; and the Ready line is a body line in `ResultView`. The proposal uses no new tokens: `--avail-over-fg`, `--fg-muted`, `--fg-body`, `--accent-text`, `WARNING_TINT`.
- [🟡] **The to-do card's count is `deckTodo`'s.** `TodoCard` heads its count from `todo.rows`, and its doc says every row kind must come from the rule. The sketch's `extraRows` prop bypasses that. Add a `heldIn` kind to `TodoKind`/`deckTodo` (`src/lib/decks/todo.ts`), a warning (`WARNINGS`), never the next step, ordered just above `spokenForTwice`. The sketch passes a count; feed `heldIn` from `TodoFacts` (clarification 3).
- [🟡] **`TodoRow`'s press has no waiting state.** `press.disabled` is native `disabled` with `disabled:opacity-50`, the *unavailable* look, so the sketch's `disabled: busy` would dim a waiting control. That breaks the pending pattern (K1/K4). Add `press.busy`: `aria-busy` + `aria-disabled`, a click guard, focus kept, and `BusyEdge` (`ui/pending-mark.tsx`) along the press's foot (clarification 7).
- [🟡] **Shopping section keys.** `receiptHome` (`src/components/decks/decklist.tsx:138`) returns the fixed key `"spoken-for"` for a swap receipt's home section. Once the group splits per holder (`spoken-for:<deckId>`, `spoken-for:many`), `receiptHome` must return the same per-holder key under By role, or a cut's receipt has no section to draw in.
  - The sketch's `many:${named.length}` key also makes an **`across 0 decks`** group when a spoken-for card has no named holder (an unnamed claimant). That case stays in a plain `Spoken for` group with the shipped clause.
- [🟡] **L2 scope.** The sketch turns `nameless` off for every Shopping row (`nameless: !inShopping`). L2 asks for the deck name in the tooltip only under By type and By tag, and "rows stay nameless (#354)" under By role, where the group header already names it. Pass the grouping to the row, or gate on it.
- [✅] The copy goes in `availability.ts` (`deckSummary.heldIn`, `headingMore`), `recommendations.ts` (`spokenForInClause`, `spokenForAcrossClause`) and `guided-build.ts` (`result.heldIn`, `heldAcross`). All three files exist with those parent keys.
- [✅] `held-pull-toast.tsx` is in the sketch's base but not in the repo. It is a new file, not drift.

### ♿ Cross-cutting

- [🟡] **Press class.** Pull these is **Waits**. It is not Instant: what moved (the toast's count, after silent skips) and the row's leaving are the server's answer, and an optimistic guess would claim a locked card moved. It follows the shipped Pull control Pull row (`press-registry.md`, Waits).
  - It runs `loadAvailability` and `proxiedOracleIds` once per card, inside one transaction locking every claimant. Twelve cards may push p95 past 1 s on staging, which would make it **Heavy**. Either way the look is the same busy edge (Heavy uses no model or credits).
  - The plan measures p95 on staging and records the row with that figure. It also gets the 2 s held-reply probe, which must fail with the busy state reverted.
  - The toast's **Undo** is a C6 toast action: **Waits**, joining the existing Undo row (clarification 8).
- [🟡] **Undo's waiting look conflicts with the pending pattern.**
  - P3 draws *Undoing…* while the undo runs, copied from `PartnerAddUndoToast`, which also uses native `disabled`.
  - `pending-pattern.md` K2 forbids `Undoing…` label swaps, and C6 says "K1, word kept". K4 forbids native `disabled` on a waiting control.
  - The repo rule wins. Undo keeps its word, draws the busy edge, and takes `aria-busy` + `aria-disabled`. *Undoing…* is spoken only, through a visually hidden line or `aria-label`.
  - Record that P3's drawn *Undoing…* is superseded by K2, and flag the same divergence in `PartnerAddUndoToast` as a follow-up. Do not copy it.
- [🟡] **Focus.** The pressed control leaves with its row when the pull lands. K6 says focus goes to the answered state, so focus moves to the toast's Undo. Native focus would otherwise drop to the body. After Undo, the row comes back on revalidation; focus stays on the toast until it closes. The plan records this as a decision.
- [✅] Accessibility names: the press's `aria-label` is a full sentence (`pressAria(n, deck)`: *Pull 11 cards from Elves*, counting what is pullable); the toast is `role="status"`; a refusal swaps to `role="alert"` (`DeckRefusalToast`).
- [✅] Focus ring: `TodoRow`'s press already follows the `:focus-visible` rule. On the phone the hit area covers the whole row through `after:`, and that stays.
- [🟡] **Telemetry.** None is stated. Use `captureClientError("deck.pull-held", e)` on a thrown press or undo (the shipped pattern) and no new PostHog event. Deck names are the reader's own, not a `ThirdPartyName`, so no `ph-no-capture` is needed.
- [✅] Performance on the page is nil: the row and the Shopping groups derive from `deck.cards` in `useMemo`, beside the existing `commitments` roll-up (`builder-shell.tsx:1194`). The guided read adds one availability query, on terminal runs only.

### ⏰ Drift from reality

- [✅] It was rendered from main `3eca708`. HEAD `abf18783` adds #3970 (fill plan, `held-copy.ts`, guided inputs) and the handoff itself, and touches none of the UI files named.
- [✅] Every named symbol exists as named:
  - `pullInTx`, `pullClaimants`, `lockDecksInOrder`, `pullSources`, `hardDecks`, `undoPullRelease`;
  - `availabilityCopy.marker.hardIn`/`hardMulti`, `deckSummary`;
  - `recommendationsCopy.shopping.spokenForGroupLabel`/`Clause`;
  - `guidedBuildCopy.result`, `PartnerAddUndoToast`, `ToastFrame`, `SpokenForTwiceRow`, `TodoRow`;
  - `builder-shell.tsx` `commitments` (~1194) and the `TodoCard` render (~2020–2126), `decklist.tsx` spoken-for group (~975), `decklist-row.tsx` `markerSentence` (~444).
- [🟡] `held-copies.md` still lists the bulk pull and H6 on Shopping/Ready under "Open", and lists Guided build Buy some as "Breaks H6". The PR that ships them updates those rows. Until then the doc is accurate.

### 📝 Decision log

- [✅] Locked: P1–P5, L1–L3, Q1–Q3 and many decks, with R2 marked approved and R1 marked overridden. Locked cards are never named (R2). The tie-break is the dearer set (R4).
- [✅] The copy table names every string with a sketch key.
- [🟡] "The price is what buying second copies of those cards would cost" does not say which cards. The title counts all of them, locked included. Clarification 1 fixes the set; the price uses `summarisePrices` over the same set.

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

1. **The row's card set.** The plan decides it as follows:
   - A card counts when its only holder (`hardDecks(a).length === 1`) is that deck, and it is either:
     - pullable from there: a draft addition over the asking deck's version, and that deck is in `pullSources`, the same condition under which Review's `PullControl` offers it; or
     - that deck's locked or commander claim: counted in the title, skipped by the press, as R2 draws.
   - Junior-held and non-addition cards never count and stay on the spoken-for row, the R2 fallback pattern.
   - The threshold (3 or more), the top deck (most cards, ties to the higher price), the title count and the price all read this one set.
   - The price is `summarisePrices` (live, not sold out or foil-only, per copy) at the reader's store, the To buy total's own arithmetic, never raw `price.cents`. With no pullable card the row is absent.
2. **Skips.** One transaction, one `pullInTx` per card. Every per-card refusal (`ok: false`, any message) is skipped silently and counted out, extending P2's locked and commander rule to every per-card reason. A thrown error, a deck-level refusal (source not found or not the reader's), or zero moved refuses the whole press, and the transaction rolls back. The toast counts only `ok: true`. The plan pins this with a test using one locked card and one proxied card.
3. **To-do card.** Add a `heldIn` kind to `deckTodo`: a warning, never next, ordered just above `spokenForTwice`, and counted in the head. `HeldInDeckRow` takes the `SpokenForTwiceRow` look. `spokenForTwice` counts only what is left (`overCommitted − heldIn`) and uses `headingMore(n)` while a pull row is shown. With one card left it uses the shipped named `headingOne`/`bodyOne`; with none left it is absent. *1 more cards* goes to copy-review.
4. **Where a Pull these refusal shows.** W3: a `MutationError` line under the to-do row, in the row's own place, while the press returns to rest and stays pressable (K6). This covers a thrown error, a deck-level refusal and zero moved. No toast.
5. **Undo storage.** No migration and no group column. The action returns per-card tokens `{ oracleId, draft, versionId, release, printing }`, which the toast holds for its lifetime, as `PartnerAddUndoToast` does. `undoPull` moves from `apply-set.ts` to `src/lib/decks/` (exported, with both callers on it). The bulk undo locks the same party set, walks the tokens in reverse, and is all or nothing like `undoSet`. The server re-verifies each token under the locks, per the argument under Data contract.
6. **Undo refused.** The toast replaces itself with `DeckRefusalToast` (W4), naming the deck. The pattern is `PartnerAddUndoToast`'s `refused` phase; the string goes to copy-review.
7. **Waiting press.** Add `press.busy` to `TodoRow`: `aria-busy` + `aria-disabled` and a click guard, no native `disabled`, no dim, and `BusyEdge` on the press. Native `disabled` stays for unavailable only.
8. **Press registry.** One new row, "To-do card Pull these", `todo-card.tsx` / `builder-shell.tsx`: Waits, or Heavy if staging p95 is over 1 s (it runs per-card availability and proxy reads under many deck locks), with the measured p95 and the 2 s held-reply probe. Its Undo joins the existing Undo (C6) Waits row. Undo keeps its word plus the busy edge (K2), which supersedes P3's drawn *Undoing…*.
9. **Focus.** On landing, focus moves to the toast's Undo (K6). The row is gone, so nothing else can hold it.
10. **Shopping keys.** The per-holder group keys are `spoken-for:<deckId>` and `spoken-for:many`, the latter last and counted by distinct holders. `receiptHome` returns the per-holder key under By role. A card with no named holder stays in a plain `Spoken for` group with the shipped clause, never *across 0 decks*. Within the holder groups, the order is most cards first.
11. **L2 scope.** The deck name in the marker tooltip shows under By type and By tag only, gated on the grouping. Rows under By role stay nameless (#354).
12. **`heldBuys`.** Derive it at read time in `readGuidedState` for `done`/`short` (buy pairs, `addCents > 0`, `isHeldCopy` from the deck's vantage, distinct `hardDecks`); it needs no column. `heldBuys: { count, decks } | null`, with `null` on a failed read. The line goes under the facts and above the `short` line when both show.
13. **Revalidation.** The action calls `revalidateClaims` for the asking deck, the source and every claimant, as `pullCardFromDeck` does, so the row leaves and any next holder at 3 or more takes its place on the same page, not "the next visit" (R4's wording is looser than the behaviour).
14. **Telemetry.** `captureClientError` on a thrown press or undo; no new analytics event.

## Decisions inherited

- H3: nothing is pulled without the player's press. Pull these is never a setting, never automatic and never pre-selected (P4).
- Q2: no confirm. The press acts, and Undo is on the toast.
- Q1/R3: a row only when one other deck holds 3 or more; under that, nothing new.
- R4: one row at most, for the deck holding the most (ties to the higher price). Other holders stay on the spoken-for row and in the named Shopping groups.
- R2: locked cards and the source's commander are never named. They are skipped silently, the toast counts what moved, and a skipped card falls back to the spoken-for row.
- P5: Elves' side is unchanged. Pulled cards show as the shipped *Going out* lines in its draft. A pull edits the source's draft and cuts no version (Hugh, 2026-09-27).
- Q3: no per-row Pull it on Shopping for now.
- L1: Shopping By role splits Spoken for by holder, with *across N decks* last. Rows stay nameless (#354).
- H6: names come from `availabilityCopy.marker.hardIn`/`hardMulti`, lists only, never boxes or sleeves.
- Repo rules that win over the drawn shape: pending pattern K1/K2/K4 (no *Undoing…* swap, no native `disabled` while waiting); error placement W3/W4; every press classed in `press-registry.md`; mobile and desktop in the same PR; design-review before `gh pr create`; the copy table goes through copy-review.

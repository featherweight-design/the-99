# Readiness Review — Built commanders in search

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-21
**Related ticket(s):** none; Hugh's report and approval of R2, 2026-12-21
**Plan PR target:** TBD

## Summary

The handoff can be built on today's main. The approved calls (B1–B6, amended by C1–C4) say exactly what changes. Every surface it names still exists as named: none of the touched source files has changed since `f840f2a`, and only `docs/agents/press-registry.md` has moved (one unrelated row). Every helper the proposal calls exists today (`loadOwnedHiddenNameMatches`, `loadHiddenSlugs`, `assignDiscoverySlugs`, `escapeLike`, `commanderDetailHref`, `ZERO_SECONDARY`, `GhostButton`, `PendingReporter`, `planeCopy.excluded.hiddenCtaNamed`). The data the calls need is real. A built commander comes from `decks.commander_oracle_id` / `partner_oracle_id`, the same rule `notBuiltBy` uses. The slugs come from `assignDiscoverySlugs` over the built set. `firstRun` means "no deck at all" (`listRecentDecks(userId, 1)`), so `!firstRun` is a sound reason for For you to ask the server.

Four things the handoff does not draw are settled by its own patterns, so they are eng-side clarifications, not a Design round:

- the commander page for a built commander
- the aside above a live list with several page links
- a held state that mixes built with other causes
- the press-registry row

The plan PR records each one as a decision, then UI work proceeds.

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ The boundary is clear. Two list surfaces (Discover, For you) and the held zero state, its aside and its foot. Also the `/commanders/[slug]` resolver for built commanders, and the copy keys added and removed. README › Surfaces lists every file.
- ✅ The calls are numbered and approved (B1–B6, C1–C4). R2's C-calls say which B-calls they amend (B3, B6).
- 🟡 No non-goals are written down. Implied non-goals: the commander page itself changes no further (no "you have a deck" line, no Open deck link); an unowned built commander on For you stays Discover's to report (B5, said); no new filter or lane. No open questions are logged. The plan PR should state these non-goals.

### 🎭 State coverage

- ✅ Discover, one built match: phone (`b1-prop-disc-390`) and desktop (`b1-prop-disc-1300`, `b2-disc-1300` with the foot under the press).
- ✅ Discover, several matches: two Ghaltas at 390 and 1300 (`b2-disc2-*`), and five matches capped at 3 presses plus the `pagesMore` foot at 390 (`b2-disc5-390`).
- ✅ For you, an owned built commander: 390 (`b1-prop-ownb-390`) and 1300 (`b2-ownb-1300`). The unowned built case is drawn unchanged (`b1-prop-own-390`).
- ✅ Today's state is drawn beside each change (`b1-base-*`).
- 🟡 Not drawn: the commander page for a built commander (B4). It is described as "unranked, like a hidden one", and the hidden page is the shipped pattern to follow.
- 🟡 Not drawn: the aside above a live list naming up to 3 page links (C4). It is the existing `ExcludedMatchAside`, with one `CORRECTION` link per page.
- 🟡 Not drawn: several matches on For you, the C3 cap at 1300, and several hidden matches (C4). All go through the same `HeldPagePresses` and `heldFoot`, so the Discover frames cover them.
- 🟡 Not drawn: mixed causes (built plus colour, floor or hidden). The README says they use the existing `heldHeadingMany`; the presses offered are only the built matches' pages (`pagesOf(built)`).
- ✅ Loading and error states are unchanged. The lookup's failure and past-cap null draw the list's own search state, as they do today. A built match with no slug draws no press (the hidden pattern). Signed-out does not apply: Commanders is a signed-in route.

### 🔌 Data contract

- ✅ Built matches: `loadBuiltNameMatches` reads `cards` joined to the reader's `decks`, on either half of a pair (`notBuiltBy`'s rule). Ownership is an `exists` on `collection_items`. It is capped at 200 like the hidden lookup.
- ✅ Slugs: `loadBuiltSlugRows` assigns slugs over the whole built set, so the action and the resolver agree. The resolver order is stored scores → built → owned ranking → discovery. The `found.built` flag keeps a built commander off the `free` re-rank in `page.tsx`.
- ✅ Every drawn state comes from a real field: `report.cause === "built"`, `report.pages` (`{name, slug}[]`), `report.slug`, `report.aside`, `pagesMore(n)`.
- 🟡 The commander page scores a built commander "against everything owned" (B4). The plan should confirm the hidden page's code path delivers this unchanged for a built oracle id (the resolver returns `rank: null, hidden: false, built: true`). It should also pin it with the proposal's `resolve-slug.test.ts` and `page-env.test.ts`.
- 🟡 Built slugs are assigned only within the built set, and the built step resolves before the owned ranking and discovery. Two different oracle ids with the same name, one built and one ranked, would produce the same slug, and the built one would win. This is rare (names are near-unique per oracle id), but the plan should say whether that is accepted.

### 🧱 Codebase fit

- ✅ It reuses the shipped primitives: `ZeroState` (gains one optional `foot` slot), `PrimaryButton` / `GhostButton` with `href` (both carry `PendingTrack`), `ZERO_PRIMARY` / `ZERO_SECONDARY`, `ExcludedMatchAside`'s `CORRECTION` link with `PendingReporter`, and `commanderDetailHref`.
- ✅ Tokens: only existing `var(--fg-faint)` / `var(--fg-muted)` and the zero state's existing `gap-[9px]` rhythm. No new colour, size or font.
- ✅ Copy goes in `src/lib/copy/commanders-plane.ts`. New keys: `heldBuiltHeading`, `heldBuilt`, `heldBuiltHeadingMany`, `heldBuiltMany`, `pagesMore`, `builtAlso`, `builtMore`. `heldScope`, `scope`, `scopeAlso` and `scopeCta` are removed, and their only readers are in `excluded-report.ts`, which the proposal rewrites. `control.scope` is kept for mixed causes. Any wording change goes to copy-review, not Design.
- 🟡 Discover's `ownedHref` is still read by other states (lines 829 and 967 today), so it stays. Only the built held state stops using it.

### ♿ Cross-cutting

- ✅ Accessibility: every press is a real link with a distinct accessible name (`Open {name}`), and the foot is plain text. Focus rings come from the shipped button primitives (`:focus-visible` only, per `focus-rule.md`).
- 🟡 Press registry: the README says "no new press-registry class". That is true, but the held state's page presses have no row in `docs/agents/press-registry.md` today. The repo rule says a UI PR that adds or changes a press cites its row, and this one adds `Open {name}`. The plan PR adds a row: class Waits, a navigation with `PendingTrack` / `PendingReporter`, no Server Action. It follows the "Open deck ›" and "Start a deck →" rows. No 2 s held-reply probe is needed, because the press makes no Server Action call.
- 🟡 Performance: For you now asks `findOwnedExcludedMatches` on every settled query of 2 or more characters for any reader with a deck (`!firstRun`). Today it asks only for readers with hides, so this affects nearly every returning player. The call is now two capped reads plus the slug read, where Discover already pays the same. The plan should note this and confirm the For you search doesn't visibly wait on the lookup when the list already has rows.
- ✅ Analytics: none expected and none named. The existing `captureClientError("commanders.hidden-lookup")` covers lookup failures, though the plan may want a clearer tag name now that the lookup also covers built matches.

### ⏰ Drift from reality

- ✅ The base `f840f2a` is an ancestor of HEAD (`452e883d`). `git diff f840f2a HEAD` over `src/app/commanders`, `src/components/commanders`, `src/components/ui/zero-state.tsx`, `src/lib/commanders`, `src/lib/discovery` and `commanders-plane.ts` is empty. The only change is one press-registry row, unrelated.
- ✅ Every file, function and constant the README names exists as named. `src/lib/commanders/built-matches.ts` is new, as stated.
- ✅ The frames were rendered from the real screen at 390 and 1300 on that base, so the visuals match the code.

### 📝 Decision log

- ✅ The decisions are recorded with their reasons: B1–B6, C1–C4, Hugh's R1 notes, and the approval ("This LGTM", 2026-12-21).
- ✅ Everything in the README is marked approved, and nothing is marked tentative. `proposal.diff` is stated to be "the build, less the review fixes".

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

- Item 1: The commander page for a built commander draws exactly as a hidden one does: no rank line, scored against everything owned, canonical mode even when `?avail=free` is asked. It adds no deck link or other new element (follows B4 and the shipped hidden page).
- Item 2: The aside above a live list names one `Open {name}` correction link per page, up to `HELD_PAGES_SHOWN` (3). With one page it keeps `Open its page` (follows C4 and the shipped `ExcludedMatchAside` link).
- Item 3: Mixed causes (built beside colour, floor or hidden) use `search.heldHeadingMany` and `search.heldMany(built.length, control.scope)`. The presses offered are only the built matches' pages, under the same ≤3 cap and foot. On For you, a hidden match beside a built one gets no press of its own (follows B6 and the existing outermost-cause rule in `classifyMatches`).
- Item 4: Add a press-registry row for the held state's page presses (`Open its page`, `Open {name}`, aside links): Waits, navigation, no Server Action, so no held-reply probe (follows the "Open deck ›" and "Start a deck →" rows).
- Item 5: Note that For you now asks the server on every settled query for any reader with a deck, and confirm the visible list never waits on that answer when it already has rows (follows Discover's existing lookup).
- Item 6: Accept, or guard, the rare case where a built and a ranked commander share a name and so a slug: the built one resolves first (follows `assignDiscoverySlugs`' per-set dedupe).
- Item 7: State the non-goals in the plan: no change to the commander page beyond B4, and no change to For you's report for an unowned built commander (B5).

## Decisions inherited

- B1: a built match's heading is `{name} is here. You built a deck around it`, never "A filter is holding it back" (a deck isn't a filter).
- B2: the body is `heldBuilt`; several built matches use `heldBuiltMany`.
- B3: the press opens `/commanders/{slug}` with `avail=all`, labelled `Open its page`. "Switch to your commanders" is removed, along with `heldScope`, `scope`, `scopeAlso` and `scopeCta`.
- B4: the commander page opens for a built commander, unranked. The resolver order is stored scores → built → owned ranking → discovery. `free` mode draws canonically for a built commander.
- B5: For you reports owned built commanders (after the first run). An unowned built one stays Discover's to report.
- B6: several built matches use `heldBuiltHeadingMany`, and mixed causes use `heldHeadingMany`.
- C1: the count or foot line sits under the presses at every width, in every held state (colour, floor, hidden, built), through `ZeroState`'s new `foot`.
- C2: several built or hidden matches get one outline (`GhostButton`) press each, stacked, labelled `Open {name}`. A single match keeps one solid `Open its page`.
- C3: at most 3 presses. Past that, the foot reads `pagesMore(n)` in place of the count.
- C4: the same rules apply to hidden commanders and to the aside above a live list.
- Repo rules that still apply: no tests run locally (CI only); the design-review skill runs before `gh pr create`; mobile and desktop parity ship in the same PR; the press-registry row is cited in the UI PR.

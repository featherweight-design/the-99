# Readiness Review — Notice wording and bracket blurbs

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-18 (cold read, fresh subagent)
**Related ticket(s):** #3920 (follow-up to the Dec 14 brackets release, #3906–#3908; handoff `design_handoff_the99_commander_rules_dec26`)
**Plan PR target:** PR #3920 (implementation already built; `proposal.diff`)

## Summary

The handoff is small, explicit and approved (Hugh, 2026-12-18). Every call, N1 to N6, names its exact string, its condition and where it lives in the code. The frames come from the real `NoticesBody`, `BracketStep` and `GuidedSheet`, rendered from both main and the PR branch.

The data contract holds against main:
- `deck_profiles.profile_version` is already read in `loadDeckNotices`'s snapshot.
- `detail.rulesVersion` is stored as `"2"` and parses correctly.
- The quiet rebuild keeps the reading's marks.
- `BRACKET_RULES_VERSION` 2 and `PROFILE_VERSION` 6 shipped together in #3906, so `rereadAt: 6` is correct.
- The new blurbs match `rules.ts`.

A few smaller cases are not drawn:
- desktop Notices;
- dirty plus applied;
- applied plus a legality notice;
- an empty-sheet guard for a never-analyzed or stale reading.

The design table also goes stale. The handoff's own patterns settle all of these, so none needs a Design round-trip. PR #3920 records each as a decision (below).

## Per-dimension findings

### 🗺️ Scope clarity

- [✅] The boundary is six numbered calls, each tied to a copy key or component.
- [✅] The non-goals are stated: when the notice is written or cleared doesn't change, and the 12 backfill decks that weren't re-read are left alone.
- [✅] Q1 is answered and approved.

### 🎭 State coverage

- [✅] Notices at phone width in four states: applied, pending, mixed with a Game Changer notice, and emptied after Re-analyze. Both pickers are drawn at 390, and the precon picker also at 1300.
- [🟡] No desktop Notices frame, and no 1300 frame for the guided picker (clarification 1).
- [🟡] The dirty-plus-applied foot isn't drawn. Its wording is in README N3, and its layout is the existing `toTab` foot.
- [🟡] Applied rules plus a legality notice isn't drawn (clarification 2).
- [🟡] The empty-sheet line keys on `groups.length === 0` alone (clarification 3).
- [✅] The busy and failed foot states are unchanged. A failure still wins over `applied`.

### 🔌 Data contract

- [✅] `applied` is computed server-side from columns that are already read. No schema or endpoint change.
- [✅] The rebuild premise holds:
  - A v5 reading's quiet rebuild keeps `rulesVersion`.
  - A press writes `BRACKET_RULES_VERSION`.
  - Dirty, illegal or changed-list v5 rows stay at v5, so they keep `holds`.
- [✅] The new `rules-version.test.ts` case keeps `rereadAt` from ever naming a profile version that hasn't shipped.
- [✅] N4 is reachable: the shell's `peekNotices` re-reads with the reading, and the open sheet takes `groups: []`.
- [🟡] There is no unit test for the `applied` derivation or the `rulesVersion` parse (clarification 5).

### 🧱 Codebase fit

- [✅] All copy is in the copy modules, with a JSDoc on each new key. Only existing tokens and sizes are used, and the existing `DataRow` and `Foot`.
- [✅] The N6 guard is an AST walk over strings, templates and JSX text. Comments, regex literals, tests and `rules-history/` are skipped.
- [🟡] `docs/superpowers/design-tables/deck-notices-sheet.md` goes stale (clarification 4).

### ♿ Cross-cutting

- [✅] The empty line is `role="status"`, so the result of Re-analyze is announced.
- [✅] The applied line is plain text read in order. No new controls.
- [✅] Performance cost is one in-memory loop. No new query.
- [🟡] Analytics: none stated, and none assumed.

### ⏰ Drift from reality

- [✅] Designed against current main on 2026-12-18. Every file, export and copy key the handoff names exists.
- [🟡] Older handoffs (guided build, precon upgrade) still quote the old blurbs. They are reference material, not shipped. Don't restore from them.

### 📝 Decision log

- [✅] N1 to N6 are stated as decisions, with the questions that prompted them. Q1 and the approval are recorded.
- [✅] The precon Clash blurb is deliberately unchanged.
- [🟡] The board says N3 holds "if any other notice stands"; the README says "every data notice". The README is the more precise of the two and is followed (clarification 2).

## Gaps requiring a Design round-trip (Orange/Red only)

None.

## Eng-side clarifications (Yellow only)

1. **Desktop parity.** At md+, the Notices sheet and the guided picker follow their existing desktop layout, and no new geometry is added. PR #3920 attaches desktop shots of the applied, mixed and empty states for design-review.
2. **Applied plus a legality notice.** Resolved in #3920 by copy review: a re-analyze never clears a legality entry, so `foot.applied` ("Re-analyze to clear this notice.") would promise too much. Only a sheet whose every notice is an applied rules change takes it, as the board's N3 says ("if any other notice stands, the foot keeps holds"). With a legality notice, the foot keeps `holds` beside its `check.note`, and the row still carries the re-read line.
3. **Empty-sheet guard.** Draw `sheet.empty` only when `analyzedAt` is set and `!readingStale`. Otherwise the body has no line. The foot is hidden whenever `groups` is empty.
4. **Design table.** Update `deck-notices-sheet.md` in PR #3920:
   - the rules direction becomes `sheet.ruleDir`;
   - add rows for `sheet.ruleApplied`, `sheet.foot.applied`, `sheet.foot.appliedDirty` and the empty line, with their states.
5. **Derivation test.** Unit-test `applied` and the `rulesVersion` parse:
   - `profileVersion` below, at and above `rereadAt`;
   - a missing `rulesVersion`;
   - a version with no `rereadAt`;
   - the stored string `"2"`.
6. **Wording.** The new strings and the five blurbs go through `/copy-review` with the PR's shots.

## Decisions inherited

- N1: a Bracket rules row is labelled `changed`. Other rows keep added, removed and moved.
- N2: "rebuilt" means `profileVersion >= RULES_CHANGES[v].rereadAt`, and `rereadAt` is 6 for the Dec 14 rules. The line goes on the row, and the foot says the same (Q1).
- N3: when every data notice is an applied rules change, the foot uses `foot.applied`, or `foot.appliedDirty` when the reading is dirty. Otherwise it uses `holds` or `dirty`.
- N4: once Re-analyze absorbs everything, the sheet shows one status line and no foot.
- N5: the guided picker gets the Battlecruiser, Clash and High-Power blurbs. The precon picker gets Battlecruiser and High-Power; its Clash blurb is unchanged.
- N6: the CI test fails on Core, Upgraded or Optimized used as a bracket name in `src`. `rules-history/` is exempt.
- Approved by Hugh 2026-12-18 ("This LGTM"). Canvas https://claude.ai/artifact/5ecc4jRmydDUgkNkWjJYuq.

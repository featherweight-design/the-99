# Readiness Review — Wizards posts: one notification per post, rules on top (R3)

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-17 (cold read, fresh subagent, readiness-review skill)
**Related ticket(s):** #3894 (#3893 out of scope, #3897 for Q2/Q4)
**Plan PR target:** the build PR that fixes #3894 (no separate plan PR: push-only, no UI)

## Summary

Push-only change the code carries today. `toPushItem` already gives each post item its title, excerpt, https hero and
`/out/wizards/<id>` href (P4 needs no new read). The rules flag (P2) is computed from the title, no column or migration.
`collapse` has a never-collapse arm the post kinds can join (P1); `planDevice` needs a rank step (P3/P5). `sw.js` logic
is unchanged. Seven eng-side clarifications below; nothing needs Design.

## Per-dimension findings

### 🗺️ Scope clarity
- [✅] Boundary: `message.ts`, `plan.ts`, `classify.ts`, `copy/push.ts`, `docs/agents/push.md`. Non-goals and Q1–Q4 logged.

### 🎭 State coverage
- [✅] No in-app surface: loading/empty/signed-out and phone/desktop parity do not apply. Live and morning release both covered.
- [✅] Fallbacks exist: no summary → "Read it on Wizards."; non-https hero → no image; no out route → dropped.
- [🟡] Mixed runs (posts with other kinds; live with released) and rules-titled decklist/Secret Lair posts not drawn (items 1–3).

### 🔌 Data contract
- [✅] Title, summary, hero on the item (`to-push-item.ts`). Tag `<kind>:<key>` (`secret-lair:post:<id>`) never collides with the sale tag (`secret-lair:sale:<id>`).
- [🟡] Rank is not on `PushMessage`: carried beside the message in `planDevice`, never in `payloadFor`.

### 🧱 Codebase fit
- [✅] Per-key tags follow `spare-request:`, `trade:`, `spare-share:`, `rule_zero_seat:`.
- [🟡] `pushCopy.many.post` goes unused (item 6).

### ♿ Cross-cutting
- [✅] OS notification; no player text, no prompt, no flag reads change.
- [🟡] More pushes per run: bounded by `PER_DEVICE` (50) and the 10 s send timeout. Shade order is best effort (item 7).

### ⏰ Drift from reality
- [✅] Every file and behaviour named exists as described; the cause fits the code.
- [🟡] Tests and docs pin today's per-kind tag and "N new posts": `message.test.ts` post cases, `docs/agents/push.md` tag/collapse lines, `sw.js` header comment. Change in the same PR.

### 📝 Decision log
- [✅] R3 locked (Hugh, 2026-12-14); R1/R2 superseded; Q1–Q4 tentative with drawn answers.
- [🟡] Flag storage left to engineering (item 3).

## Eng-side clarifications (Yellow only)

1. **Order across kinds in one run.** Non-post sends keep oldest-first; post sends (non-sale) go after them, ordered by (rank, then oldest), so the top-ranked post is the last shown. Follows P3.
2. **Live and release posts in one run.** One rank order for both (P5 follows P3).
3. **Rank table.** Other news 0 < Secret Lair 1 < Commander decklists 2 < rules 3; the rules flag outranks the kind. Flag = exported pure `isRulesTitle(title)` in `classify.ts`, computed at push-build time (no column): Bracket(s), Game Changer(s), Banned and/& Restricted, B&R, Commander Format Panel, case-insensitive, word bounded. A false positive only reorders.
4. **Sale-time push** keeps today's path (own key tag, oldest-first among non-post sends), outside post ranking (P1).
5. **Trailing-date cut (P4, new).** Cut a final ` <dash> <Month> <D>, <YYYY>` (en/em dash or hyphen, spaced) from the push title only; never to empty. Home unchanged.
6. **`many.post`** removed with its test.
7. **Shade order is best effort.** Sends are sequential but the push service may reorder; no `timestamp` added (not asked for).

## Decisions inherited

- R3: one notification per post, live and released, tagged `<kind>:<key>`, never collapsed. No Settings tick, no migration.
- Send order: other news, Secret Lair, Commander decklists, rules last. Every post stays.
- Words: title (date cut), summary or "Read it on Wizards.", https hero, tap → `/out/wizards/<id>`.
- Sale-time push unchanged. Q1–Q4 stand as drawn. Out of scope: #3893.

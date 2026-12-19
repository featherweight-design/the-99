# Readiness Review — Cohesion pass: news, buying and first run (R1)

**Verdict:** 🟡 Yellow (one 🟠 item scoped to Q3, the sign-up arrival press: that change alone waits for Design)
**Audited:** 2026-12-19 (cold read, against `origin/main` bf85ab7d)
**Related ticket(s):** pre-launch plan steps 5+6 (Hugh, 2026-12-19); canvas approved 2026-12-19, Q1–Q3 at the recommendations
**Plan PR target:** TBD (three build PRs as the README names them: news + buying; first run + auth; K8)

## Summary

A restyle onto shipped parts with no new data, routes or tokens: every name the diffs import exists on main today
(`FLOW_TITLE`, `BARE_HEAD`, `DeckBox`/`DeckBoxBand`/`DeckBoxFoot`/`splitBand`, `FieldsFailed`, `ZeroState`/`ZERO_SECONDARY`,
`GhostButton`/`PRIMARY`, `BusyEdge`/`BUSY_HOST`/`waiting`) except `MutationError`, which moved to `ui/` after the diffs
were cut. Every surface is drawn at 1300 and 390 (the iPhone install sheet is phone-only by nature; the K8 rule board is a
diagram). The four reference diffs are close to current source: `proposal-auth.diff` applies cleanly; `news`, `first` and
`k8` each conflict in a few hunks, all traced to #3972/#3974 or to rig-only edits, and all resolvable mechanically (below).
The low-sun email hexes match `[data-theme="amonkhet"]` in `globals.css` exactly. One decision does not match the code:
**Q3** describes the sign-up arrival as "Continue with Google reads Checking your invitation…", but on main the arrival
is the `checking` screen's single press, whose action is `land()` and whose only other word is "Try again". There is no
Google press on that screen, so "keeps Continue with Google" cannot be built as written, and no frame draws the arrival
(the Auth board's Q3 frame, `SG`, is the R2 Google-pressed state on the make screen, which A1 already covers). Build
everything else now. Leave the arrival as shipped (it is already on pending-pattern's "still swapping" list) until
Design answers Q3.

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ The boundary is explicit: the areas, the sibling round ("Cohesion pass on deck, play and friends"), and what was left alone on purpose (jump sheet, archive skeleton rows, feed kind chips, launch loader, install header slot) are listed on Main.
- ✅ Out-of-scope items are handed on by name (Make a new QR / Start the deck accent fills, deck Apply's "Applying…", landing `enoughV2`, the copy-editor tray's `pointer-events-none`).
- ✅ Each surface's ownership is clear: `choose-results-view.tsx` hunk dropped at build (sibling round); Q1's builder rows built by the sibling round; `invite-qr.tsx` touched by both rounds, and the second to merge rebases.
- 🟡 Three build PRs are named but not ordered. K8 rewrites `pending-pattern.md` K8, and first run + auth must rewrite the same doc's "Still swapping" paragraph. Whichever PR lands second rebases that doc.

### 🎭 State coverage

- ✅ News: archive months, the empty month, the failed read (N5, foot box), Show older foot, feed sheet, What's new offer failure. Precons: list and no results. Upgrade: entry idle and running, pick, wait, failed, result, deck band. Landing: waiting, error, loader. Install sheet, emails (code, invite, launch), auth waits, K8 O1–O4 cases. Each drawn BEFORE/AFTER at both widths.
- 🟡 Archive, two undrawn edges the diff produces. (a) The first read loading: the skeleton sits in a `DeckBox` with no band, and its own `border-top` draws a hairline at the box's top. (b) A kind with no posts and no anchor (`idle`, `next === null`, no groups) draws an empty `DeckBox`. Main draws an empty bordered `BOX` there today, so this is not new. Plan: drop the skeleton's top rule when it is the box's first child, and draw no box when there is nothing to put in it.
- 🟠 Q3, the sign-up arrival's waiting press: not drawn, and the handoff's description of it does not match the code (see Gaps).
- ✅ Signed-out: landing, install sheet, auth and emails are the signed-out surfaces, all drawn.

### 🔌 Data contract

- ✅ No new fields, endpoints or schema. Every state is driven by an existing value: `entry.status`, `view.kind === "wait"`, `applied`, `undoing`, `busy`, `line`, `card.change`/`card.gone`, `locked`, `live`, `dim`/`empty`, `read === "reading"`.
- ✅ The archive's month band takes "Month YYYY · N" from `monthLabel` + `c.monthCount(n)` (`· N`), which `splitBand` splits on its last " · " as drawn.
- 🟡 E3 changes the launch mail's credits line, both html and text twin, in `src/lib/copy/emails.ts:125,128`. The README calls it "the landing's" line, but the landing's own is `landing.ts:242` `twiceV2` ("nearly every tool at least twice before you spend a thing"), so the two are not verbatim. This is wording, so it goes to `copy-review`, not Design.

### 🧱 Codebase fit

- ✅ Tokens only. The one fixed hex left is the live QR plate `#F4F5F8`, as shipped. The expired plate's `#8E929E` goes. Email hexes are the amonkhet tokens, verified: `--elevated #29241F`, `--accent #CF8745`, `--fg-body #C0B8A6`, `--fg-muted #A59C89`; `INK`, `LINE` and `TEXT` are unchanged and equal `--bg`, `--border-strong` and `--fg`.
- ✅ The waiting looks follow K1–K4. A busy button draws `BusyEdge` or the global `aria-busy` strip, and `globals.css:1158` skips the strip when a `[data-busy-edge]` child is present, so nothing is drawn twice. Every swap becomes the #3974 spoken-name pattern (`aria-label="Word, Waiting…"`). The sign-up Make and Google presses keep their click guard, because `make()` and `withGoogle()` return on `locked`.
- 🟡 **Build blocker if copied as is:** four `MutationError` imports point at `decks/mutation-error`, which no longer exists. The component is now `src/components/ui/mutation-error.tsx`, and these imports fail typecheck. Sites: `proposal-news.diff:487` (`wait-view.tsx`, becomes `../../../ui/mutation-error`), `:530` (`feed-offer.tsx`), `:553` (`whats-new.tsx`) and `proposal-first.diff:185` (`launch-panel.tsx`). The last three become `../ui/mutation-error`.
- 🟡 U6 puts the failed run as a `MutationError` line inside the upgrade dialog. error-placement R2 would give a form-level failure in a modal the confirm banner. U6 is the approved call: build it as drawn and note it in error-placement's "Already following" list.
- 🟡 M4: the upgrade entry and the deck band press are `aria-busy` without `aria-disabled` and stay pressable, because pressing them opens the wait. K4 asks for both attributes. This is a recorded exception, so name it in `pending-pattern.md`.

### ♿ Cross-cutting

- ✅ Focus: no new ring code. Buttons take the global `:focus-visible` ring. The waiting presses stay focusable (F7, M4).
- ✅ Spoken state: every waiting word moves to the accessible name. The expired QR slot keeps `role="img"` with `q.expiredAria`. The launch field's message keeps its `id` (`${id}-msg`) on the wrapper, so `aria-describedby` still resolves.
- ✅ Analytics and privacy: no capture changes. The landing input keeps `ph-no-capture`. No email carries an identity field.
- 🟡 Press registry: the upgrade presses have no row (`docs/agents/press-registry.md` has none for the run, the wait press, the entry or the band's Undo), and U4/U5 change their pending looks. The news + buying PR adds the rows: run = Heavy (credits + model call), Undo = Waits. Row 72 still describes "Sending code…" on the auth links, and row 74 the copy-editor Submit swap. The first-run PR updates both. Each press change needs the held-reply (2 s) probe.
- 🟡 Contrast of the K8 inks is not measured on the boards: `--fg-muted` struck names, and the `--border-dashed` edge on grey art. `--fg-muted` is already ≥5.2:1 in every theme (pending-pattern table), so no new risk is expected. Check the dashed edge on `--surface-sunken` in Kaldheim during design-review.

### ⏰ Drift from reality

- 🟡 The diffs are four commits behind (86d3a404 / c7f1976a → bf85ab7d). `git apply --check` on today's tree:
  - `proposal-auth.diff`: applies cleanly.
  - `proposal-news.diff`: rejects `wait-view.tsx:57`, `feed-offer.tsx:98` and `whats-new.tsx:470,494`. #3972 already moved those lines from `--danger` to `--warning`; replace them with `MutationError` as the diff intends.
  - `proposal-first.diff`: rejects `launch-panel.tsx` and its test. #3974 removed `SteadyLabel` and added `aria-label={busy ? \`${c.press}, ${c.sending}\` : undefined}`. Keep main's spoken name and main's test (name = "Tell me…, Sending…"), and add only `PRIMARY`, `BUSY_HOST`, `BusyEdge`, the warning field edge and the `MutationError` line. Do not take the diff's test hunk, which expects the bare `c.press` name.
  - `proposal-k8.diff`: rejects `pending-pattern.md:50`, because main's K8 no longer names `commanders/pending.ts`. It also rejects `trade-tab.tsx:103`, because the diff's context carries the rig-only `export` on `Card` and `SideList` (main: `function Card` :104, `function SideList` :183). Apply those hunks by hand, without the exports.
- 🟡 The K8 rewrite's "Stays" bullet says "`commanders/pending.ts` is the one waiting dim left, and retires with `PENDING_OPACITY`". That is stale: the file is gone, and main's doc records `PENDING_OPACITY` as retired on 2026-12-19. Drop the sentence. O4 names Help me choose, whose hunk is dropped here, so mark O4 as built by the sibling round. Until it lands, `choose-results-view.tsx` still dims, and `choose-results.test.tsx:149-163` stays as is in this round.
- ✅ Every file, component and route the handoff names exists as named. The test lines the README cites all exist on main: `archive-view.test.tsx:111`, `findings-block.test.tsx:302`, `friend-landing.test.tsx:101`, `invite-sheet.test.tsx:464`, `sign-up-flow.test.tsx:122`. So do the probe lines: `probe-invites-join.mts:118`, `probe-copy-editor.mjs:1005`.

### 📝 Decision log

- ✅ Calls N1–N5, P1/P3, U1–U8, L1–L3, I1–I2, A1, E1–E3 and O1–O4 + Stays are each stated once. Meaning changes M1–M4 and answers Q1–Q3 are recorded, with Hugh's approval time.
- 🟡 M2 says the email pictures are "regenerated" but not to what. `scripts/gen-email-images.mts:9,127,128` and `src/components/email/invite-hand-image.tsx:22` hard-code brass `#C9A24B`. The boards' AFTER emails show the old images, because the rig did not regenerate them. Plan: under E1, brass becomes `ACCENT` `#CF8745` in both generators.
- 🟡 M2's Clerk step comes in two parts. `docs/clerk-email-templates/production/*` must be regenerated in the same PR, or `clerk-mail.test.ts` ("is what is committed") fails. Re-pasting the templates in Clerk is an owner step: schedule it after the PR merges, and name it in the PR.

## Gaps requiring a Design round-trip (Orange/Red only)

- **Q3, the sign-up arrival press (scoped 🟠; only this change waits).** The README and the Main board say "before anything is pressed, Continue with Google reads 'Checking your invitation…', disabled", and Q3 answers that it "keeps Continue with Google with the busy edge". On main, the arrival is the `checking` screen (`src/components/sign-up/sign-up-flow.tsx:311-320`), and it has no Google press. It draws one `press()` button that runs `land()`, reads `copy.checking` while `locked`, and reads `joinCopy.retry` ("Try again") after a failure. Before the check ends it has no word at rest. The Google press reads `copy.checking` only after it is pressed (R2), and A1 already covers that case (frame `SG`). Question for Design: while the invitation is first checked, what does the arrival draw? (a) The press in its waiting look with "Try again" spoken as "Try again, Checking your invitation…"; (b) no press until the check fails, with a status line instead; (c) something else. Until Design answers, the arrival stays as shipped. It is already named on pending-pattern's "still swapping" list, so leaving it is no regression. `sign-up-flow.test.tsx:122` stays as is.

## Eng-side clarifications (Yellow only)

- Item 1: Reconcile the four diffs with main as listed under Drift (#3972 warning lines, #3974 launch-panel spoken name, the K8 doc conflict, and the trade-tab rig-only exports). Never reapply the "Sending…" swap or the bare-name test.
- Item 2: Fix the `MutationError` import paths to `src/components/ui/mutation-error.tsx` (four sites above).
- Item 3: Edit the K8 doc rewrite: drop the stale `commanders/pending.ts` / `PENDING_OPACITY` sentence, and mark O4 (Help me choose) as owned by the sibling round. Remove `invite-qr.tsx`'s `ALLOWED` entry in `scripts/check-stray-dims.mjs` in the same PR as its slot.
- Item 4: Docs that follow A1, in the first run + auth PR. Take the copy-editor tray Submit and the auth flows (except the Q3 arrival) off pending-pattern's "still swapping" paragraph. Update press-registry rows 72 and 74. Update `probe-invites-join.mts:118` and `probe-copy-editor.mjs:1005`.
- Item 5: Add press-registry rows for the precon upgrade presses. Record M4 (busy but pressable) as a named exception to K4, and U6 (the line, not the banner) in error-placement's lists.
- Item 6: Archive edges. Drop the loading skeleton's top hairline when it opens its box. Draw no `DeckBox` when there are no groups and nothing to load. Both follow N2's box and N5's foot.
- Item 7: Emails. Brass becomes `#CF8745` in `gen-email-images.mts` and `invite-hand-image.tsx`. Run `pnpm gen:email-images` and `pnpm gen:clerk-templates`, and commit `public/email/*` and `docs/clerk-email-templates/production/*`. Rename `BRASS` → `ACCENT` at its three importers (`clerk-mail.ts`, `launch-mail.ts`, `clerk-mail.test.ts`). The Clerk dashboard re-paste is the owner's step, after merge.
- Item 8: Send E3's wording to `copy-review`. The landing's own line is `twiceV2` ("nearly every tool … spend a thing").
- Item 9: Cosmetic changes re-take any About capture that shows a changed screen (`pnpm capture:about`). No label is owed.

## Decisions inherited

- Approved by Hugh 2026-12-19 8:02 AM CT; Q1 yes (O1 on builder surfaces, built by the sibling round); Q2 keep (landing field in warning ink, auth fields keep their approved red, error-placement R3's auth exemption); Q3 yes in principle, pending the gap above.
- K8 is O1 out of a list (grey art, dashed `--border-dashed` edge, struck name in `--fg-muted`, reason at full strength), O2 expired (the QR is an empty dashed slot with no code (M1); the friend card is grey and dashed), O3 nothing there (`--fg-muted` ink, no strike, dash or opacity), O4 waiting is not out. The Stays list keeps its dims.
- A1: a waiting control keeps its word, and the waiting word goes only in the spoken name (#3974). Countdowns, Reset password and Try again keep their words. Continue with Google no longer dims while it checks.
- E1: the emails take the low-sun palette with a bone button and dark ink, and Georgia stays for headings. E2: kickers at 0.06em; the sign-in code keeps its wide spacing.
- U4/U5/M4: while a run is out, the upgrade entry shows its live status, draws the busy edge and stays pressable (it opens the wait). The wait press keeps its bone look. The deck band's Undo never dims.
- `design/` stays reference only: nothing is imported from `scratch-gen/` or `rig/`, and no rig-only edits ship (the `SideList`/`Card` exports, the `HydratedImg` `__EAGER` flag).
- Three build PRs. Each UI PR passes design-review with phone and desktop parity, and cites its press-registry rows.

# Cohesion pass: news, buying and first run · R1 (approved 2026-12-19)

Hugh's pre-launch plan, steps 5 and 6 (2026-12-19): one cohesion round over the areas due a look in the news, buying and
first-run flows (Announcements and What's new, Upcoming precons, Precon upgrade, the public landing, the app loader and
install sheet, emails), drawn in the shape of the Nov 30 collection refresh, plus the one design call the pending
pattern left open: how content that is OUT looks (K8). Deck building, playing and friends are a sibling round
(“Cohesion pass on deck, play and friends”). The sign-in, sign-up, join and copy-editor label swaps (A1) were added at
the pattern sweep's ask. Approved by Hugh 2026-12-19 8:02 AM CT, Q1–Q3 at the recommendations.

Canvas: https://claude.ai/artifact/5b6DYQd77SnccNcVK1u9NX

## How to read the boards
Every frame is the SHIPPED component server-rendered with the shipped CSS. BEFORE is main as it was (86d3a404; Auth at
c7f1976a); AFTER is main with the `scratch-gen/proposal-*.diff` applied in source, so anything not named on a board is
exactly as shipped. Each surface is drawn at 1300 and 390. Open a `.dc.html` from disk (it loads `support.js`);
`python3 scratch-gen/gen.py .` regenerates them from `art/`. `Main.dc.html` holds the calls, what changes meaning
(M1–M4) and the answered questions.

## News and buying (`proposal-news.diff`)
- **N1** Announcements title = `FLOW_TITLE` (22/28 bold). **N2** one `DeckBox` per month, sticky ◆ `DeckBoxBand`
  “December 2026 · 3”, posts on hairlines; “6 of 15 · Show older” in the last box's `DeckBoxFoot`.
  **N3** What's new day labels and the feed sheet count at 0.06em. **N4** offer errors = `MutationError` (What's new,
  feed offer). **N5** the archive's failed read = the shared failed line with Try again.
- **P1** Precons title = `FLOW_TITLE`. **P3** no results = `ZeroState` with a ghost Clear the search.
- **U1** upgrade's main press = `PRIMARY` (bone), unavailable dims to 0.5. **U2** Back / Try another strategy =
  `GhostButton`. **U3** Upgrade this precon / deck = the hairline ghost button (no accent wash). **U4** while a run is out
  the entry keeps its live status and draws the busy edge; it stays pressable (opens the wait). **U5** the wait press
  keeps its bone look + busy edge; the deck's Undo never dims. **U6** failure = `MutationError`. **U7** dialog title
  18/19 bold (= SocialModal), phone gutter 16, shared modal scrim. **U8** labels at 0.06em; result run title = BARE_HEAD.

## First run (`proposal-first.diff`, `proposal-auth.diff`)
- **L1** landing labels at 0.06em (wordmark keeps its lockup). **L2** phone gutter 16. **L3** Tell me at launch: bone
  primary, keeps its word, busy edge, refusal = `MutationError` + warning field edge. (#3974 already removed the
  “Sending…” swap on main: reconcile, don't reapply.)
- **I1** iPhone install sheet eyebrow 11px regular 0.06em, gutter 16. **I2** route `LoadingScreen` title 21/24 (notice
  size), gutter 16.
- **A1** sign-in, sign-up, join and the copy editor tray keep their words while they wait (busy edge; waiting word in
  the spoken name, the #3974 launch-panel approach). Continue with Google no longer dims while it checks. Countdowns,
  Reset password and Try again stay. **Q3** (settled at readiness): the frame Q3 drew is Continue with Google
  pressed on the make screen, which A1 already covers. The arrival (`screen === "checking"`, one press running `land()`)
  has no word of its own before the check ends, so it stays as shipped for now (still on pending-pattern's swapping list).
- **E1** email palette = Low Sun tokens (accent #CF8745, box #29241F, muted #C0B8A6, fine #A59C89), bone button with
  dark ink; Georgia stays for headings. **E2** kickers 0.06em; the sign-in code keeps its wide spacing. **E3** launch
  mail credits line = the landing's “nearly every writing tool at least twice before you pay anything”.

## Content that is out · K8 (`proposal-k8.diff`)
- **O1** out of a list (trade card taken out or gone, picker card promised): never see-through; art grey inside a
  dashed edge, name struck in `--fg-muted`; the reason stays full strength. **Q1 yes**: “already in this deck” search
  rows and applied suggestions take O1 too (built by the deck/play/friends round, which owns those files).
- **O2** expired: the invite QR becomes an empty dashed slot holding EXPIRED; an expired friend card grey + dashed.
- **O3** nothing there (zero finding, used-up welcome lot): `--fg-muted` ink, no strike, no dash, no opacity.
- **O4** waiting is not out (Help me choose re-read = busy edge). `choose-results-view.tsx` belongs to the sibling
  round: drop that hunk at build.
- **Stays**: ownership art dims, tracker seat dims (#3795), bracket neighbours, decorative illustrations.
- `docs/agents/pending-pattern.md` K8 is rewritten as O1–O4 + Stays in the diff.

## What changes meaning
M1 the expired QR shows no code. M2 email pictures (mark tile, invite hand `#C9A24B`, launch fan) are regenerated
(`pnpm gen:email-images`, `components/email/invite-hand-image.tsx`) and Clerk templates regenerated
(`scripts/gen-clerk-templates.mts`) and re-pasted in Clerk. M3 the launch mail credits line (E3). M4 upgrade's wait
press and entry stay focusable while busy.

## Answered questions
Q1 yes (O1 on builder surfaces, sibling round). Q2 keep: the landing field errors in warning ink; auth fields keep red.
Q3 yes for Continue with Google pressed (A1); the arrival screen stays as shipped (see First run).

## Build notes
- Three build PRs: news + buying; first run + auth; K8. `MutationError` imports from `src/components/ui/mutation-error.tsx` (the diffs predate the move). News, first and k8 diffs conflict in a few hunks after #3972/#3974; READINESS.md lists each.
- Tests to update: archive-view.test (month head textContent), findings-block.test 302, friend-landing.test 101
  (assert no opacity), invite-sheet.test 464 title; launch-panel, clerk-mail, join-flow,
  sign-in-flow, sso-callback and sign-up-flow tests are updated in the diffs.
- Probe scripts: `scripts/probe-invites-join.mts:118` (`joinCopy.sendingCode`) and `scripts/probe-copy-editor.mjs:1005`
  (“Opening pull request…”) follow A1.
- `invite-qr.tsx` is touched by both rounds (they: Make a new QR busy edge; this: the expired slot); second to merge rebases.
- Out of scope, passed on: Make a new QR and Start the deck accent-filled, deck Apply's “Applying…”, the landing's
  desktop credits line `enoughV2`, the copy editor tray's `pointer-events-none`.

## Source
`scratch-gen/proposal-{news,first,k8}.diff` against main 86d3a404 and `proposal-auth.diff` against c7f1976a. They are a
reference for the build, not code to apply blindly; rig-only edits (SideList/Card exports, HydratedImg `__EAGER`) are
not in them. `scratch-gen/HOW.md` and `RIG.md` are the render recipe; fixtures in `scratch-gen/rig/<area>/r-*.tsx`.

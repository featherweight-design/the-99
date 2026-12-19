# Readiness Review — Cohesion pass: deck, play and friends

**Verdict:** 🟡 Yellow
**Audited:** 2026-12-19
**Related ticket(s):** pattern sweeps #3972, #3974; sibling cohesion round #3976–#3984
**Plan PR target:** TBD

## Summary

This round brings existing surfaces back in line with patterns that already ship: pending K1–K8, error placement W1–W4, the focus rule, `ZeroState`, `FLOW_TITLE` and 16px gutters. It also has one rule change, K2 (waiting words on slow presses). Every call names a surface that exists at HEAD (a8927349), and every helper it leans on exists: `SteadyLabel`, `MutationError`, `ZeroState`, `FLOW_TITLE`, `BusyEdge`/`BUSY_HOST`, `waiting()`, `FindingMark` and `ui/delete-confirm`. The one new file is `social/sheet-line.tsx`. Nothing needs a new API field. `proposal.diff` still applies to HEAD except for one file (`landing/launch-panel.tsx`). Its art predates #3977 and #3984 on two surfaces, and it leaves out the doc edits the handoff calls for. Those are build-side clarifications, so UI work may start once the plan PR records the items below.

## Per-dimension findings

### 🗺️ Scope clarity

- ✅ Areas are listed, "Nothing is redesigned" is stated, the sibling round is named, and sign-up is explicitly left as #3978 shipped it.
- ✅ The "Not drawn, built to the same rule" section scopes the undrawn work: Delete, friend landings, registry rows, the held-copies exception and the K8/O leftovers.
- ✅ Q1–Q4 are logged and answered. A2 is withdrawn.

### 🎭 State coverage

- ✅ Each call draws its waiting, refused, empty or failed state as Today | After.
- 🟡 Parity is uneven in the art. Some frames are phone only: Ask, partner fail, stale, Show more, Undo, sending, making a link, /join busy and the choose pending card. Others are desktop only: wishlist, the Games filter fail and pending, print fail and row fail. Every one is a responsive component that already ships at both widths, so the other width follows the same rule (see clarification 6).
- ✅ The A1 and S1 states that are code only explain why no frame is drawn.

### 🔌 Data contract

- ✅ No schema or endpoint change. Every state comes from client state that exists today: pending flags, refusal results, `free <= 0` and filter results.
- ✅ S5 changes only the copy constant `suggestedChangesV2Cost`. Pricing is unchanged: a run is still 1 credit, or 2 above 10, in `credits.ts`.

### 🧱 Codebase fit

- ✅ Uses the shipped tokens (`--warning`, `--border-dashed`, `--fg-muted`) and the shipped helpers named above. No new colour, size or font.
- 🟡 I8: the sketch only adds `aria-busy` to Make a new QR. It does not draw `BusyEdge` or add `BUSY_HOST` to `FILLED_PRESS`, and it does not set `aria-disabled` together with busy in the K1 way (clarification 3).
- 🟡 W3's launch panel: the sketch is against the old accent fill. HEAD now draws `PRIMARY` + `BusyEdge` (#3977), so only the `SteadyLabel` swap carries over (clarification 2).

### ♿ Cross-cutting

- ✅ Waiting stays `aria-busy` + `aria-disabled`, focusable, at full ink. Refusal lines use `MutationError` (role alert). A4 follows focus-rule F1 and F3.
- 🟡 With waiting words drawn, the spoken `aria-label` suffix (`"Send, Sending…"`) has to go wherever the label already shows the word. Otherwise it is announced twice. The sketch drops it on most surfaces, and the build applies the same everywhere (clarification 5).
- ✅ S4 removes `inert` from the Ask listbox. The pressed row keeps its guard against a second press, so there is no double navigation.
- ✅ No analytics change. No performance change (H2, S3 and G1 remove a dim and add no work).

### ⏰ Drift from reality

- 🟡 `git apply --check proposal.diff` at HEAD fails only on `src/components/landing/launch-panel.tsx` (#3977 reworked the button). `src/components/social/invite-qr.tsx` drifted too (#3984 K8: an expired code is now an empty dashed slot), but the I8 hunk still applies. The R2 "Make a new QR" frame shows the old grey plate, so build I8 over HEAD's slot.
- 🟡 `proposal.diff` has no doc edits at all. The K2 rewrite, the AGENTS.md line, the press-registry rewording and the held-copies exception (W4, Q1) must be written in the build (clarification 1).
- 🟡 The README names press-registry rows "65, 73 and 74". Those were line numbers at 56cd8f8b. At HEAD the rows sit at lines 68, 77 and 78 ("Friend landing and link presses…", "Field sweep: DeleteConfirm Delete…", "Check-in and report Send…") (clarification 4).
- ✅ The K8/O items the handoff takes on are still open at HEAD as `pending-pattern.md` lists them: choose-results-view `opacity-50` (O4), the search-layer dim (O1) and table-seat `opacity-50` (O3).

### 📝 Decision log

- ✅ Every call is numbered and marked approved (R2 wins over R1). Rulings are dated: Hugh's 2026-12-19 waiting-words ruling, the 2026-12-12 row width, and Q1–Q4.
- ✅ The diff is labelled a sketch: tests partly updated, nothing run, not typechecked.

## Gaps requiring a Design round-trip (Orange/Red only)

- None.

## Eng-side clarifications (Yellow only)

- Item 1: The build PR writes the docs the diff leaves out. That means K2 rewritten to W1/W2, plus the K2 paragraph's "swap taken off" history (line 79), and the matching AGENTS.md line. It also rewords the three press-registry rows, adds the held-copies deck-search exception (nameless "none free" in deck search, overriding the H6/line-42 "names its deck" wording there only), and strikes O1, O3 and O4 from "Not yet following it" as each ships.
- Item 2: On the launch panel, the build keeps HEAD's `PRIMARY` + `BusyEdge` button from #3977 and adds only the `SteadyLabel` Sending… swap. The handoff's accent-fill art is superseded.
- Item 3: I8 Make a new QR gets the full K1 treatment: `waiting(making)` (aria-busy + aria-disabled), `BUSY_HOST` + `BusyEdge`, and no accent-strong. It is built over #3984's expired slot, not the drawn grey plate.
- Item 4: Registry rows are cited by press name, not line number.
- Item 5: Every surface that gains a drawn waiting word drops its spoken `"<word>, <waiting>"` aria-label, following the sketch's email-preview, launch-panel and check-in pattern. `SteadyLabel` holds the width.
- Item 6: A surface drawn at one width only takes the same treatment at the other, in the same PR. `probe:routes` sheets at phone and desktop are the proof.
- Item 7: S5, G3's new empty line and the waiting words (*Changing…*, *Reading…*, *Sending code…*, *Confirming…*, *Continuing…*, *Deleting…*, *Updating…*) go through copy-review. They are not a Design question.
- Item 8: Every changed press cites its press-registry row. The 2 s held-reply probe has to fail with each W1 swap reverted.

## Decisions inherited

- K2 rewrite (Hugh, 2026-12-19): slow presses (writes, sends, creates) swap to a waiting word at a held width and keep the busy edge. Navigations, list reads and quick adds stay edge only.
- Error placement W1–W4 (Hugh, 2026-12-05), with `MutationError` in `--warning`. In the Add a friend sheet the line sits under the press that failed (Q4). A line drops its own "Try again." tail when a Try again press sits beside it (Q3).
- Deck search's held rows stay nameless, *none free* (Q1; Hugh's 2026-12-12 row-width ruling). A2 is withdrawn.
- One label style in the card details sheet: mono 10px, caps, .14em (Q2). The rest of the app is not swept in this round.
- Unavailable controls dim to 0.5 and the dashed edge is retired (I4). The reason line stays at full ink.
- Sign-up keeps #3978's `SteadyLabel` waiting words, unchanged.
- `design/` is reference only. Nothing is imported from it or copied out of it.

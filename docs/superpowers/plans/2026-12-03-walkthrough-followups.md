# Walkthrough follow-ups: plan

Fourteen small fixes from Hugh's 2026-12-01 walkthrough, drawn in `design/design_handoff_the99_walkthrough_followups/` (#3603, approved by Hugh 2026-12-02, READINESS Yellow) plus the 8.5 provenance sheet in `design/design_handoff_the99_provenance_sheet/` (#3614, approved 2026-12-03, READINESS Yellow). Lane a6, orchestrator `the-99-orchestrator`. Hugh wants all of it built before the Dec 5-6 poster trial.

No backend, route, migration, model call, feature switch or About entry. Every change is presentational or reuses an existing action. None is a risky PR in the `pr-review` sense (no DB, auth, payments, API route or security), so each gets a Claude review, not `/code-review medium`. Every one is a UI PR: `## Design review` table with no red rows, contact sheet at phone and desktop, and a ui-probe that fails with the fix reverted.

## Rules that apply to every group

- **The diff is a reference, not code.** `scratch-gen/proposal.diff` is the shipped components with the changes applied. Strip every `(globalThis as any).__X` line: those pin states for the renders and must not ship. Never import from `design/` or copy its assets. Rebuild in the app's own components and tokens.
- **Later board wins:** R2 (`R2.dc.html`, `R2b.dc.html`) over R1, and R4 (`R3.dc.html`, the "C ✓" row) over both for 8.4.
- **Copy** in the handoffs is DRAFT: every new string goes through `/copy-review` and lives in `src/lib/copy/`. No em-dashes, US English.
- **A small ambiguity** (a state drawn on one surface and implied on another) is resolved from the nearest drawn pattern and recorded as a 🔸 row. A real gap stops that piece and goes to the orchestrator.
- **Phone and desktop ship in the same PR.**
- **Out of scope here, for the orchestrator:** 8.4 "moments vanish too fast" (that is 12.10), 8.5 "Back from Card flow goes Home" and "analysis loading state", and the Mana Pool vendor chooser (3.6's question, after the posters).

## Groups

Sizes are the handoff diff's changed lines for the source files; tests add roughly half again. Every group is at most about 10 files and 400 lines, well inside the 20 file / 800 line bar.

| Group | Items | Source files | Diff lines | Risk |
|---|---|---|---|---|
| G-A | 8.1 sticky deck tabs, 8.9 Versions tiles | `components/decks/builder-shell.tsx`, `builder-tabs.tsx`, `version-diff.tsx` | ~120 | Medium |
| G-B | 8.4 Price limit, stand-ins icon | `components/decks/price-strip.tsx`, `stand-in-limit.tsx`, `shopping-key.tsx`, `components/social/spare-markers.tsx`, `lib/copy/price.ts` | ~95 | Medium |
| G-C | 8.6 Cuts and Tuning states | `components/decks/cuts-free-count.tsx`, `cuts-view.tsx`, `cuts-panel.tsx`, `tool-done.tsx` (new), `tuning-hub.tsx`, `lib/copy/tuning-hub.ts`, `lib/copy/deck-cuts.ts` | ~145 | Medium |
| G-D | 8.5 Analysis boxes, Overview and bracket modals | `components/decks/analysis-empty.tsx`, `analysis-panel.tsx`, `analysis-ring.tsx`, `lean-line.tsx`, `verdict-block.tsx`, `synopsis-body.tsx`, `synopsis-overview.tsx` | ~100 | Medium |
| G-E | 8.5 provenance sheet ("How we make these decisions") | `components/decks/provenance-panel.tsx`, `lib/copy/deck-analysis.ts` | ~180 | Low-medium |
| G-F | 8.10 Export one column, 8.11 Change commander | `components/decks/export-dialog.tsx`, `change-commander-sheet.tsx`, `lib/copy/change-commander.ts` | ~110 | Medium |
| G-G | 8.14 buy-chip answer in the modal | `components/decks/got-it-receipt.tsx`, `got-it.tsx`, `components/collection/edit-toast-frame.tsx`, `lib/copy/i-got-it.ts` | ~85 | Medium |
| G-H | 3.6 Set page, 3.10 add-cards review bin and Undo | `components/sets/cost-strip.tsx`, `set-cell.tsx`, `set-grid-view.tsx`, `components/collection/add-cards-sheet.tsx`, `add-line.tsx` | ~85 | Low-medium |
| G-I | 11.2 Settings Spares, 11.12 Credits sheet, 12.7 404 | `components/settings/spares-section.tsx`, `components/credits/what-uses-credits-sheet.tsx` (new), `components/ui/credits-text.tsx`, `components/shell/not-found-view.tsx` | ~125 | Low |
| G-J | 3.7 Proxies line and tile views, deck chips | `components/decks/proxy-list-view.tsx` and its toggle | ~195 | Medium |

### Parallel safety and dependencies

- All groups touch disjoint source files except **G-E after G-D**: both read `lib/copy/deck-analysis.ts` and the verdict block's findings rows. G-E starts after G-D merges.
- G-B is the only group that touches `components/social/spare-markers.tsx`; G-I touches `settings/spares-section.tsx` but not the markers, so the two do not collide.
- `ToolDone` (new, G-C) is also what the handoff says Suggested changes' Done reuses; both live in G-C. G-G's receipt is a different component.
- One open PR per lane, no stacked PRs. Any group may run in any order apart from G-E.

### Per group

**G-A: deck tabs sticky (8.1) and Versions tiles (8.9).**
Deck tabs and the All / Shopping / Stats / Notes row stick under the page head. Phone: slides out of view on scroll down, returns on the first scroll up, always shown in the top 120px. Desktop stays pinned. Versions gets the deck page's list / tile toggle; In and Out are separate bordered boxes with a tinted head in their tone; tiles stack In over Out; the add-a-card bar does not render on Versions.
Yellow notes: respect `motion-reduce`; do not fight the deck page's existing sticky offsets or its `mirrorUrl` writes (the address bar goes through `mirrorUrl`, never `history.replaceState`). Probe: scroll the phone down and up and measure the bar's position at each step; press the toggle on Versions.

**G-B: Price limit (8.4) and stand-ins icon.**
The To buy middle cell is **Price limit**: the limit is the cell's figure, a pressable box (`$10 ✎`) with `default · 2 cards over` as its note line. Pressed, the `$` field with Save / cancel (and `reset to $10` on a deck with its own figure) replaces the figure in place; the line under the box is gone when the box draws. Phone: To buy is one column (Total, Price limit, Last checked). The stand-ins icon is redrawn centred (`StandInGlyph`, reused by the key sample in `shopping-key.tsx`).
Yellow notes: `StandInLimit` gains an in-cell mode and the line under the To buy box draws only when the box does not. `priceCopy.strip.box.over`, `overValue` and `changeMark` go, and tests that read them are updated. Calls made (Hugh): option C of three, count on the default line. Copy for `/copy-review`: `Price limit`, `none over` / `1 card over` / `N cards over`, aria `Change the price limit, now $10`. Probe: press the box, the field replaces the figure without the box growing; measure the icon's centre against its press.

**G-C: Cuts and Tuning states (8.6).**
Counting your cards has its own state; the free count and the credit offer split; Cut stops at the limit; the help text points at the Analysis tab; Suggested changes' needs-a-reading line links to Analysis. Shared `ToolDone` box; Proposed cuts shows it at the foot of the list, under the last row; Suggested changes' Done reuses it. Other tools unchanged (Hugh).
Copy for `/copy-review`: "Works from the deck's analysis. Cut the deck to 99, then press Analyze on the Analysis tab." Probe: the counting state renders for the loading phase; Cut is held at the limit.

**G-D: Analysis boxes and modals (8.5).**
Overview and bracket boxes top-align on desktop and their labels gain contrast. While writing, the box keeps its idle height and the ring and text centre in it. Overview modal: commander art header, and section headings (Primer, Key cards, Weaknesses...) take the deck box's ◆ heading. Bracket modal: "See the combo" is a full-width accent row under the pieces with both cards.
Probe: top edges of the two boxes equal at desktop widths; the ring's centre sits in the box's centre while writing.

**G-E: provenance sheet (8.5, #3614).**
The shipped lead becomes the outline: heads and group intros, each input a box with the finding mark, label and method tags; FROM and MIGHT MISS kickers; the exact count's misses in a dashed well; figures in mono ink; links stay and leave the app; a closing footer band; a taller sheet that scrolls inside its cap. Unchanged: `ModalChrome`, width 560, the phone bottom sheet and drag, both opener tones.
Strip the render hooks in `provenance-panel.diff` (`use-deck-profile.ts`, `synopsis-state.ts`, `use-opening-gate.ts`, every `(globalThis as any).__X`). Build the figures from marked spans in the copy (template parts), not a regex over prose. No new data or numbers, no color, check or warning mark on the figures (mana-balance no-verdicts rule). Copy for `/copy-review`: `provenance.leadHead`, `leadExact`, `leadWorked`, `leadTutors` (wording unchanged), new `fromKicker` "From" and `missesKicker` "Might miss", and the lead's last sentence is cut. Starts after G-D.

**G-F: Export (8.10) and Change commander (8.11).**
Export is one column and Shopping leaves Export (Hugh). Change commander keeps the current modal chrome; "48 of 62 are in its decks" opens a card grid (4 columns on the phone, 6 on desktop), each card opening card details; the grid holds two rows and a peek of the third and scrolls inside itself with a bottom fade.
Yellow note: the grid scrolls inside the modal, so it is keyboard-focusable and `overscroll-contain`. Probe: the grid's scroll height exceeds its client height, it takes focus, the fade shows.

**G-G: buy-chip answer (8.14).**
The answer stays in the modal Add was pressed in, with card art and Done; there is no vanishing toast. `GotItReceipt` gains `placement="modal"` and an `art` prop. Failed state: no board draws it, so it follows the nearest drawn pattern (🔸 row). Copy for `/copy-review`: "Sol Ring is in your collection" and its detail line.

**G-H: Set page (3.6) and add-cards review (3.10).**
"$X to finish" folds open with motion; unowned cards at .5 opacity; phone chips in an equal two-column grid. In the add-cards review the ✕ becomes a bin and a removed card leaves an Undo row in its place until the next add or Save. The vendor chooser for 3.6's question is not in this PR.

**G-I: Settings Spares (11.2), Credits sheet (11.12), 404 (12.7).**
Settings › Spares: kept-back rows in one compact box, and the mark key only when a kept row carries a mark. "What uses credits?" opens a sheet (the landing page's With credits list, then the free list), on the Analysis note and the Credits page head alike, reusing the landing page's content instead of linking to About. 404: a fan of three lost-themed cards behind the numeral.
Check before building: the Analysis note's hook for 11.12 lives in `credits-text.tsx` only; if it also needs a G-D file, that one line rides G-D's PR.

**G-J: Proxies (3.7).**
Line view with card thumbs and a tile view, the same toggle as the deck page's, remembered. Decks show as chips: Commander first in the accent, up to two deck chips, then "+N" (named on hover). Card details already lists every deck. Chips kept as drawn (Hugh). The largest group; it reuses the deck page's toggle component rather than drawing a second one.

## Order

The orchestrator hands the groups to lanes. Lane a6 takes G-B first (Hugh flagged it), then G-I, then G-J.

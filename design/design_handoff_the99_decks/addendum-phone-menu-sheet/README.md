# Addendum: the deck ⋯ menu on a phone (R1b, 2026-11-28)

An addendum to the shipped Decks handoff (`design/design_handoff_the99_decks/`). **Approved by Hugh 2026-11-28**
(the sheet, then the R1b three-group order). Q4 (desktop order) is still open; see READINESS.md. **Nothing else in the handoff is reopened**:
the desktop and tablet dropdown (`deck-card-overflow.tsx`, 186px, `useAnchoredPanel`) stays as shipped, row for row.

Canvas: https://claude.ai/artifact/3cQKKxxp8fWCkNFfm43pgJ (Main, ▶ Prototype, P0–P6, S1–S3, X1–X2, M).

## The problem

"Cart on your wishlist" (#3433) added **Keep off my wishlist** to the tile's ⋯ menu. On a 390px phone the menu's rows measure
416px and the panel is held to the room below its trigger (384px here), so **See it among your decks** sits under the panel's
edge with nothing to say the panel scrolls. Delete reads as the last row. The menu will keep gaining rows.

## The pick: below 768px the ⋯ opens a bottom sheet

Option 3 of the brief. Same rows, same copy, same conditions; regrouped so Delete comes last (R1b, Hugh asked whether to reorder). Options 1 (fade cue) and 2 (rare rows behind "More")
are drawn on X1 and X2 for comparison and not taken: 1 keeps rows hidden in a small scroller whose room depends on scroll
position; 2 needs a new row and copy, hides two settings a step deeper, and the next row reopens it.

## Calls

| # | Call |
|---|---|
| C1 | **Switch at 768px** with `useIsDesktop()`, as `account-menu.tsx` switches its popover and its sheet (S8). ≥768 renders today's dropdown unchanged. |
| C2 | **The box is the Account sheet's**: `--surface`, 1px `--border-strong` top, 20px top radius, 20px padding, foot `26px + env(safe-area-inset-bottom)`, 40×4 `--border-strong` grabber 20px above the head. Scrim `color-mix(in oklab, var(--bg) 72%, transparent)` at z-45 so it covers the tab bar. **Portalled to `document.body`**: the tile's `relative z-10` wrapper is a stacking context and would leave the tab bar on top. Build it on `ui/sheet.tsx` (`portal`, drag, visual-viewport framing) with `panelClassName` set to this box. |
| C3 | **Head names the deck**: deck name 16px/600 `--fg` (truncates), commander name 12px mono `--fg-faint` under it, `--border` hairline under the head, 16px below the text. No ✕ (Q1). |
| C4 | **Rows, in three groups (R1b)**: same conditions and copy. *Actions*: Update from a list (tile, `built > 0`), Rename, Move · {shelf}, Export, See it among your decks (`onAmong`). *Who sees it*: Hidden from friends (or `HiddenByRule`), Keep off my wishlist (`wishlist` present). *Then* Delete, alone and last. Groups part with 6px, a 1px `--border-strong` rule (`role="separator"`), 6px; inside a group, `--border` hairlines (none above a group's first row). A group with no rows (sync off and friends switch off) drops with its rule. Deck page header (`placement="header"`): Move \| Hidden from friends, Keep off my wishlist \| Delete. 50px min height, 15px/20px `--fg`, 6px side inset inside the 20px padding, Delete `--danger`, 20px checkboxes at the row's right end. Long labels truncate; accessible names are today's. Why: Delete under See it among your decks read as mid-menu (Stats was appended after the shipped rows); the two checkbox rows are settings, not actions; Move sits by Rename (both change the deck), Export by See it among your decks (both look outward). |
| C5 | **Cap and scroll**: the sheet is at most 78% of the visible window (`--vv-h`, as `ui/sheet.tsx` caps). Grabber and head stay; the rows are the scroll container. The cap **snaps down so the last visible row is cut half-way**, and a 26px fade (`--surface` 0 → 88%) sits over the foot of the scroller while more is below; once scrolled to the end it moves to the top edge. In capped mode the foot padding is `12px + safe area` so the cut sits on the scroller, not on empty padding. Today's 8 rows don't reach the cap at 390×844 (570px) or 360×740 (539px); the Settings-rule block with Commit (P3, S3) does. |
| C6 | **Steps stay in the sheet**: Move, Delete and Rename replace the rows. Head becomes a 44px ‹ ("Back to actions") plus the step title (`Move to`, `Delete “{name}”?`, `Rename`) with the deck name under it in mono. ‹ and Back return to the rows with focus on the row that opened the step (today's `wantsDeleteRowFocus`, extended to Move and Rename). Delete's buttons are side by side, 48px, full width; `DELETE_CONFIRM_WIDTH` does not apply on a phone. Rename: field 48px at 16px (no iOS zoom), Cancel and Save 48px; the sheet rides above the keyboard (visual-viewport framing). |
| C7 | **Motion**: open is the phone sheet's rise, 320ms (`--motion-duration`) on `--motion-ease`; the scrim fades in over the same 320ms (`anim-backdrop-in`). Close is instant, no exit, as every phone sheet. Reduced motion: neither moves. A step change inside the sheet swaps in place, with no motion. |
| C8 | **Ways out**: tap the scrim; Back; Escape; drag the grabber/head down past 80px. Back holds one history entry (`useBackDismiss` through `useDialogA11y`), so it closes the sheet and never leaves /decks; inside a step Back steps to the rows first (`onBackStep`), and a second Back closes. The scrim swallows the tap: it never opens the tile or a tab underneath. Rows that act (Hidden from friends, Keep off my wishlist, See it among your decks) act and close, as today. Export keeps the sheet up while it reads, then the export dialog replaces it. While `busy` (Export reading, Delete in flight) none of the ways out close it. |
| C9 | **Accessibility**: `role="dialog"`, `aria-modal="true"`, `aria-labelledby` the deck name. Focus moves to the first row on open and returns to the tile's ⋯ on close. Page inert and scroll-locked. The ⋯ keeps `aria-expanded` and `aria-controls`. |
| C10 | **Copy**: none visible. One string for screen readers: the step head's ‹, "Back to actions". |

## Open questions (drawn as recommended)

- **Q1** ✕ in the head? Drawn without (the Account sheet has none; four ways out).
- **Q2** The deck page header's ⋯ (`placement="header"`)? Recommended: same sheet below 768px, since it is the same component.
- **Q4** The new order on desktop too? The brief keeps desktop as drawn, so it is drawn for phone only. Recommended: same order and group rules in the dropdown, so a row sits in the same place on both screens.
- **Q3** Tablets ≥768 keep the dropdown per "desktop stays as drawn"; a short landscape tablet could hit the cap. Leave, revisit if seen.

## Boards

P0 today (reference) · P1/P2 390×844 with and without the wishlist row · P3/P3b tallest, capped, scrolled to end · P4 Move ·
P5 Delete · P6 Rename with keyboard · S1/S2/S3 360×740 · X1/X2 options not taken · M motion and dismissal · ▶ prototype.

## How the boards were made

`scratch-gen/gen.py <root>` writes the canvas (`canvas/` here; its images are canvas blob urls, so open `previews/` for PNGs) (hand-drawn on the default theme's tokens; card art from
`design_handoff_the99_decks/addendum-touch-sizes/art/{ashling,giada}.jpg`, uploaded to the canvas as blobs).

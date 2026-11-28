# Design Property Table — Deck ⋯ menu, phone sheet (decks addendum-phone-menu-sheet)

Source: `design/design_handoff_the99_decks/addendum-phone-menu-sheet/` (README calls C1–C10, scratch-gen/gen.py mock values, READINESS.md). Q1–Q3 as recommended; Q4 answered YES (desktop dropdown takes the R1b order and grouping). Mock hex values (default theme) appear only where the README names no CSS var; the CSS var is the contract. `—` = design explicitly absent / not applicable.

## 1. Switch and mounting (C1, C2)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Surface | bottom sheet (C1) | dropdown unchanged: `deck-card-overflow.tsx`, 186px wide, `useAnchoredPanel` |
| Switch | `useIsDesktop()` at 768px, as `account-menu.tsx` | same hook; ≥768 keeps dropdown (Q3: tablets keep dropdown) |
| Built on | `ui/sheet.tsx` (`portal`, drag, visual-viewport framing), `panelClassName` set to the box below | — |
| Mount | portalled to `document.body` (tile's `relative z-10` wrapper is a stacking context) | — (anchored panel as shipped) |
| Deck page header ⋯ (`placement="header"`, Q2) | same sheet below 768px | dropdown as shipped, with Q4 order |

## 2. Scrim (C2, C7)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Background | `color-mix(in oklab, var(--bg) 72%, transparent)` (mock: rgba(20,17,14,.72)) | — |
| z-index | 45 (covers the tab bar) | — |
| Coverage | full viewport (inset 0) | — |
| Tap | swallowed: closes sheet, never opens tile or tab beneath | — |
| Open animation | `anim-backdrop-in`, 320ms | — |
| Close | instant, no exit | — |
| Reduced motion | no fade | — |

## 3. Sheet box (C2, C5)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Background | `--surface` | — |
| Top border | 1px `--border-strong` | — |
| Radius | 20px top corners, 0 bottom | — |
| Padding top / left / right | 20px / 20px / 20px | — |
| Padding bottom (uncapped) | 26px + `env(safe-area-inset-bottom)` | — |
| Padding bottom (capped) | 12px + `env(safe-area-inset-bottom)` | — |
| Width | window width (full) | — |
| Position | anchored to bottom edge | — |
| Shadow (mock) | 0 -20px 50px rgba(0,0,0,.5) | — |
| Layout | flex column: grabber, head, rows scroller | — |
| Max height | 78% of visible window (`--vv-h`, as `ui/sheet.tsx`) | — |
| Cap snap | height snaps down so last visible row is cut half-way | — |
| Grabber and head when capped | stay fixed; rows are the scroll container | — |
| Rows scroller top padding (mock) | 4px | — |
| Reference heights | 8 rows uncapped: 596px at 390×844 (README also cites 570px for today's 8 rows without group gaps), 565px at 360×740 (539px); neither hits cap | — |
| Open animation | phone sheet's rise (`anim-sheet-in`), 320ms `--motion-duration`, `--motion-ease` | — |
| Close | instant, no exit | — |
| Reduced motion | no rise | — |
| Step change | swaps in place, no motion | — |
| Keyboard (Rename) | sheet rides above keyboard (visual-viewport framing) | — |

## 4. Grabber (C2)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Size | 40×4 | — |
| Color | `--border-strong` | — |
| Radius (mock) | 2px | — |
| Placement | centered; 20px above the head (margin-bottom 20px) | — |
| aria | decorative (`aria-hidden`, mock) | — |
| Drag target | grabber and head; down past 80px closes, less snaps back | — |

## 5. Head, rows view (C3)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Content | deck name; commander name beneath | — (dropdown has no head) |
| Deck name font | 16px / 20px line (mock) / 600, `--font-sans` family (mock IBM Plex Sans) | — |
| Deck name color | `--fg` | — |
| Deck name overflow | truncates (single line, ellipsis) | — |
| Deck name element | has the id referenced by `aria-labelledby` | — |
| Commander line font | 12px / 16px line (mock) / 400, mono (`--font-mono`) | — |
| Commander color | `--fg-faint` | — |
| Commander gap above | 2px (mock) | — |
| Commander overflow | truncates (mock nowrap, ellipsis) | — |
| Head inset | 6px side (mock padding 0 6px, inside 20px sheet padding) | — |
| Head bottom padding | 16px below the text | — |
| Head bottom border | 1px `--border` hairline | — |
| Close ✕ | — (Q1: none; four ways out) | — |

## 6. Rows view: order and grouping (C4 / R1b, Q4)

Same conditions and copy as shipped; only order and grouping change. Same order on desktop (Q4).

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Group 1, Actions, order | 1 Update from a list (tile placement, `built > 0`); 2 Rename; 3 Move · {shelf}; 4 Export; 5 See it among your decks (`onAmong`) | same order and group rules |
| Group 2, Who sees it | Hidden from friends (or `HiddenByRule` block); Keep off my wishlist (only when `wishlist` present) | same |
| Group 3 | Delete, alone and last | same |
| Group separator | 6px space, 1px `--border-strong` rule (`role="separator"`), 6px space | same grouping rule; dropdown geometry as shipped (separator spacing not specified for dropdown) |
| Empty group | a group with no rows drops with its rule (sync off and friends switch off removes group 2) | same |
| Within-group dividers | 1px `--border` hairlines; none above a group's first row | dropdown row dividers as shipped |
| Deck page header (`placement="header"`) groups | Move \| Hidden from friends, Keep off my wishlist \| Delete | same grouping |
| Hidden state rows (mock, Settings-rule block) | "why" block, Commit (accent link row), Show drafts to friends (in Settings, 58px min) sit in group 2 with Keep off my wishlist after them | same position |
| Rationale | Delete last; checkbox rows are settings; Move by Rename, Export by See it among your decks | — |

## 7. Rows (C4)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Min height | 50px | shipped dropdown rows (186px panel) |
| Font | 15px / 20px line / 400, sans | shipped |
| Color | `--fg` | shipped |
| Delete color | `--danger` | shipped |
| Padding left/right | 6px side inset (inside sheet's 20px) | shipped |
| Padding top/bottom | — (height via min-height, flex centered) | shipped |
| Gap between label and trailing control | 12px (mock) | shipped |
| Layout | full-width flex row, label left, align center | shipped |
| Checkboxes (Hidden from friends, Keep off my wishlist) | 20px, at the row's right end; role checkbox with `aria-checked` | shipped (18px in today's mock) |
| Checkbox visuals (mock) | 1.5px border, 5px radius; on: `--accent` fill with dark check; off: transparent with dashed-tone border | shipped |
| Label overflow | long labels truncate | shipped |
| Accessible names | today's (e.g. Move row keeps its "Move {name}. Currently filed under {shelf}." name) | shipped |
| Update from a list | link row | shipped |
| Commit row (mock) | `--accent`, weight 500, trailing ›  | shipped |
| Show drafts to friends row (mock) | min-height 58px, padding 9px 6px, small mono 11px "In Settings ›" below | shipped |
| HiddenByRule "why" block (mock) | padding 12px 6px 13px; 15px/20px `--fg` title; 13px/1.45 muted sub-copy, 3px gap above | shipped |
| Acting rows | Hidden from friends, Keep off my wishlist, See it among your decks: act and close | as today |
| Export | sheet stays up while reading (busy), then export dialog replaces it | as today |

## 8. Scroll fades (C5)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Foot fade | 26px tall over foot of scroller; gradient `--surface` 0 → 88% opacity (top to bottom); shown while more is below | — |
| End state | fade moves to top edge once scrolled to the end (mock 28px, `--surface` to 0) | — |
| Pointer events | none (mock) | — |
| When active | only in capped mode (rows exceed cap, e.g. Settings-rule block with Commit, boards P3/S3) | — |

## 9. Steps: Move, Delete, Rename (C6)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Head layout | 44×44 ‹ button + step title; deck name under title in mono | — (shipped panes) |
| ‹ button | 44×44, aria-label "Back to actions" (C10) | — |
| ‹ offset (mock) | margin -10px 0 -10px -12px; gap 6px to title; flex none | — |
| Step title font | 16px / 20px line / 600, `--fg` | — |
| Deck name under title | 12px / 16px line, mono, `--fg-faint`, 2px gap above, truncates | — |
| Head bottom | 16px padding, 1px `--border` hairline (same as rows head) | — |
| Step titles (keys) | Move: "Move to"; Delete: "Delete “{name}”?"; Rename: "Rename" | — |
| Return | ‹ and Back return to rows; focus lands on the row that opened the step (`wantsDeleteRowFocus` extended to Move and Rename) | — |
| Width | window width; `DELETE_CONFIRM_WIDTH` does not apply | `DELETE_CONFIRM_WIDTH` as shipped |

### Move step

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Rows | shelf list (current marked), then New folder… row | shipped |
| Row min height | 50px | shipped |
| Row font | 15px / 20px / 400 `--fg` | shipped |
| Row padding | 0 6px; 12px gap | shipped |
| Dividers | `--border` hairline between rows | shipped |
| Current marker | 14px radio dot, `--accent` fill/border (mock); others `--border-strong`-tone outline | shipped |
| New folder row | same 14px leading spacer so label aligns | shipped |
| Accessible names | shelf name, ", current" suffix on current | shipped |

### Delete step

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Body text | 14px / 1.5, body-tone color (`--fg-muted`, mock #C0B8A6), padding-top 8px, 6px side | shipped |
| Buttons | side by side, full width, 48px tall, 10px gap, 20px above | shipped |
| Keep it (cancel) | 1px `--border-strong`, 10px radius, 15px/500 `--fg` | shipped |
| Delete deck (confirm) | `--danger` fill, 10px radius, 15px/500 white | shipped |
| Busy | Delete in flight blocks every way out | as today |

### Rename step

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Label | 11px / 1 mono, uppercase, 0.12em tracking, `--fg-faint` | shipped |
| Field | 48px tall, 16px font (no iOS zoom), 10px radius, 1px `--accent` border (focused), `--bg` fill, 0 14px padding, 8px above | shipped |
| Buttons | Cancel and Save, 48px, side by side, 10px gap, 14px above | shipped |
| Cancel | 1px `--border-strong`, 15px/500 `--fg` | shipped |
| Save | `--accent` fill, 15px/500, `--bg` text | shipped |
| Keyboard | sheet rides above keyboard | — |

## 10. Dismissal (C8)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Scrim tap | closes; focus to ⋯ | click-outside as shipped |
| Back (gesture, button, browser) | closes the sheet via one history entry (`useBackDismiss` through `useDialogA11y`), never leaves /decks | as shipped |
| Back inside a step | steps to rows first (`onBackStep`); second Back closes | — |
| Escape | closes from any step; focus to ⋯ | as shipped |
| Drag grabber/head down | past 80px closes; less snaps back | — |
| ‹ | returns to rows, focus on opening row | — |
| Busy (Export reading, Delete in flight) | scrim, Back, Escape, drag do nothing until settled | as today |

## 11. Accessibility (C6, C9, C10)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Role | `role="dialog"`, `aria-modal="true"` | shipped |
| Label | `aria-labelledby` = deck name element (step title element in steps, mock id shared) | shipped |
| Initial focus | first row on open | shipped |
| Focus on close | returns to the tile's ⋯ | shipped |
| Page behind | inert and scroll-locked | — |
| ⋯ trigger | keeps `aria-expanded` and `aria-controls` | same |
| Step ‹ | "Back to actions" (only new SR string) | — |
| Visible copy | none new | none new |

## 12. Motion (C7)

| Property | Phone (<768) | Desktop (≥768) |
|---|---|---|
| Sheet open | rise, 320ms, `--motion-duration` / `--motion-ease` (mock cubic-bezier(0.45,0,0.55,1)) | none (dropdown has no motion) |
| Scrim open | fade-in 320ms (`anim-backdrop-in`) | — |
| Close | instant | instant |
| Step swap | in place, no motion | — |
| Reduced motion | neither moves | — |

## 13. State Coverage

| State | Trigger | Phone | Desktop |
|---|---|---|---|
| Closed | default | ⋯ with `aria-expanded=false` | same |
| Rows view, all rows (P1/S1) | wishlist sync on, built > 0, friends on | three groups, 10 slots with 2 separators | same order, dropdown |
| No wishlist row (P2/S2) | wishlist sync off | group 2 holds Hidden from friends only | same |
| Group dropped | friends switch and sync both off | group 2 and its rule drop | same |
| No Update row | `built == 0` or header placement | row absent | same |
| Hidden by rule (HiddenByRule) | Settings rule hides the deck | replaces Hidden from friends; why block, Commit, Show drafts to friends | same |
| Capped list (P3/S3) | rows exceed 78% of `--vv-h` | cut half-way row, foot fade, foot padding 12px + safe area | — |
| Scrolled to end (P3b) | scroller at bottom | fade on top edge | — |
| Move step (P4) | Move row pressed | ‹ head "Move to", shelf list | shipped |
| Delete step (P5) | Delete row pressed | ‹ head, 48px Keep it / Delete deck | shipped |
| Rename step (P6) | Rename row pressed | ‹ head, field + Cancel/Save, keyboard framing | shipped |
| Busy: Export reading | Export pressed | sheet stays; no ways out close it; then export dialog replaces | as today |
| Busy: Delete in flight | Delete confirmed | no ways out close it | as today |
| Acting row | Hidden from friends, Keep off my wishlist, See it among your decks | acts and closes | as today |
| Deck page header (Q2) | `placement="header"` <768 | same sheet, rows Move \| Hidden, Keep off \| Delete | dropdown, same grouping |
| Back in step | Back pressed in a step | to rows; second Back closes | — |
| Reduced motion | `prefers-reduced-motion` | no rise, no fade | — |
| Error toasts | — | not specified by the handoff | — |
| Empty/loading states | — | not specified | — |
| Tablet short landscape (Q3) | ≥768, short window | — | dropdown may hit cap; left as is, revisit if seen |

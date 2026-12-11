# Focus rule: pointer press against keyboard focus

Hugh, 2026-12-11 (design round, `design/design_handoff_the99_focus_rule/`). Pressing a small control with a finger or a
mouse left a large accent ring on it (card details' combo lines, #3869; the deck name under a combo partner). Keyboard
focus keeps its ring: that is an accessibility rule.

## The rule (F1–F7)

- **F1** A pointer press draws no ring, on any control. Only `:focus-visible` draws one. Never write a ring on `active:`
  or on a bare `focus:`. `src/components/ui/focus-rule.test.ts` (scans `src/components` and `src/app`; added with the build, `design_handoff_the99_focus_rule/proposal.diff`) fails one.
- **F2** Text fields are the one exception: a tap or click shows the field's own focus look (`AFFIX_FOCUS`: accent
  border + 3px accent halo at 16%), because typing follows. Browsers match `:focus-visible` on every field focus.
- **F3** One ring: 2px solid `--accent`, 2px off the control's drawn edge, following its radius (`globals.css`
  `:focus-visible`). Inside (−2px) only where an ancestor clips it, and only on a dark fill.
- **F4** The ring goes on what is drawn, never on the hit area. A hit past the drawn shape is a pseudo-element
  (`TOUCH_HIT`, `TOUCH_HIT_INLINE`, an `after:`), not padding, min-height or negative margins on the ringed element.
  When the focused element is larger than what it draws, the ring moves to the drawn shape: `group-focus-visible` on
  a chip's pill, `has-[…:focus-visible]` on a tile (it clips its art), a 32px square on a glyph.
- **F5** Focus set by script rings only after a keyboard press (a sheet handing focus back, the next ✕ after a hide):
  the feed ✕'s `data-ring` marker (`feed/dismiss.tsx`). A plain `el.focus()` after a tap draws none in Chromium.
- **F6** Accent on bone is 1.58–3.38:1 (under 3:1 in five themes), so the ring never sits on a bone fill or on card
  art: it stays outside, on the dark ground (3.89–9.42:1).
- **F7** Waiting and unavailable are unchanged (`pending-pattern.md`): a waiting control is focusable and rings at full
  accent beside its busy edge; an unavailable one is native `disabled`, takes no focus and draws no ring.

## By control class

| Class | After a pointer press | Keyboard focus |
| --- | --- | --- |
| Small text button or link | none | ring hugging the words, 2px off, radius 3; hit by pseudo-element |
| Icon button (no drawn box) | none | 32px square centred on the glyph, radius 8 (−6px offset in a 44px box, 0 in a 32px one) |
| Icon button (bordered) | none | its border, 2px off |
| Chip | none | the drawn pill, 2px off, fully rounded |
| Segment | none | the segment, 2px off; 2px inside a scrolling well |
| Row | none | the row, 2px off, radius 6 (desktop rows keep 8) |
| Tile | none | the tile's edge, 2px off, its radius; drawn by the tile |
| Button (bone, ghost) | none | 2px off; on bone, a dark 2px gap |
| Text field | the field look (F2) | the field look |

## Exceptions

E1 text fields (F2). E2 a friend's Spares tile stays ringed while its sheet is open (an open marker, not focus).
E3 the filter panel's search field draws a 2px outline, not the halo (focus never leaves it). E4 segments in a scrolling
well ring inside.

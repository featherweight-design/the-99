# Handoff: two-cost cards draw one row per face (R1, 2026-12-21)

Status: **approved by Hugh 2026-12-21 ("This LGTM.")**. Canvas: https://claude.ai/artifact/CpdcREqKedrNyEEELvDYF6
(boards Phone, Desktop). Every frame is rendered from main plus `scratch-gen/proposal.diff`, at phone 360 (Kamigawa
theme) and desktop 1300, with real Scryfall art.

## Why

Hugh's phone report: Purging Stormbrood // Absorb Essence put both costs (`{4}{B} // {1}{W}`, about 265px) on a line of
their own under the two-line name, where every other card draws its cost top right. The card head's flex row wraps the
cost below whenever name plus cost overflow the column, and a split cost almost always does.

## Decision log

### Locked (Hugh)
- L1 "One row per face" (decision card, 2026-12-21).
- L2 One-face cards keep today's rule (2026-12-21): a long one-face name stays on one line and its cost drops under the
  type line. A one-row grid for every card was drawn (board "One-face long names", not part of this handoff) and
  set aside: splitting the name reads worse and saves no height.

### Calls
- R1 A card whose printed name AND cost both split on ` // ` into exactly two (split, adventure, omen, prepare, modal
  double-faced) draws each face's name with that face's cost at the row's right (`faceRowsOf`).
- R2 The second row starts with a muted ` // ` (`--fg-muted`), same display type and size as the name. A long face name
  wraps inside its own row; its cost stays on the row's first line.
- R3 Nothing else moves: type line, set line, price and the rest of the sheet are unchanged. A face with no cost keeps
  its row with no pips. Transform cards (one cost) and every one-face card are untouched.
- R4 Both widths: phone 24px regular, desktop 29px bold, close-button reserve kept. Screen readers hear the full name
  once (costs `aria-hidden` inside the heading), then the full cost once (`spokenFullManaCost`, sr-only).

## Build notes
- Only `src/components/cards/card-modal-sheet.tsx` changes. `data-testid="modal-mana-cost"` moves to the first row's
  cost when face rows draw.
- Tests: `faceRowsOf` (split, MDFC land back face, transform with one cost, plain card, no cost); the sheet draws two
  rows for a split card and one heading whose accessible name is the full printed name.

## Files
- `Main.dc.html`, `Desktop.dc.html`, `canvas.json`, `support.js`, `art/`: the approved boards.
- `scratch-gen/`: `gen.py` (boards), `entry.tsx` + `specs_sc.json` (render rig), `proposal.diff`.

## Addendum R2: public card and commander pages (2026-12-21)

Approved by Hugh 2026-12-21 ("This LGTM."), board Public pages. Rendered from main with `scratch-gen/entry-pub.tsx`
(`specs_pub.json`) and `scratch-gen/proposal-public.diff`, at phone 390 and desktop 1300.

- P1 Same rule as card details: on `/card/...` and `/commander/...` a two-cost card draws the front face's cost beside
  the name (h1) and the back face's cost beside the `// back face` line. The cost line under the name goes away.
- P2 The head keeps its shape: name 24px bold, back face 16px muted with its `//`; only the costs move. A land-back
  modal double-faced card draws no cost on the back row.
- P3 One-cost cards are unchanged; a one-face cost wider than five symbols still drops under the name (`costWraps`).
- Build: `faceRowsOf` moves to `src/lib/cards/face-rows.ts` (pure, shared); `PublicHead` takes `faceCosts`, filled by
  `faceCostsOf(faces, manaCost, layout, draw)` in `page-shell.tsx`; each face's `ManaCost` speaks its own half.

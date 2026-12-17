# Design Property Table — Per-deck card tags

Source: `design/design_handoff_the99_card_tags/` (README R1–R3 approved 2026-12-17, READINESS 🟡 Yellow,
`proposal.diff`, boards Main / Tag / ByTag / Groups / Cards / Across / Many, `art/`).
Breakpoint: **Mobile** = phone, below 768px (`md`), the `DeckMenuSheet` path; **Desktop** = 768px and up, the anchored
panel path (`useIsDesktop`). Frames drawn at phone 390 (plus 360 for the switch) and desktop 1300.
Values are from `proposal.diff` (the prototype the boards were rendered from). Where the diff names an existing
primitive and does not restate its classes (`ITEM`/`MENU_ITEM`, `SHEET_ROW` of `deck-menu-sheet`, `ANCHORED_PANEL_CLASS`,
`Checkbox`, `TextField`, `PrimaryButton`, `ToastFrame`, `DecklistGroupHeader`, `SegmentedSwitch`), the row records the
primitive by name: its values are whatever that primitive draws, not new values.
Copy is enumerated as structure (`deckTagsCopy.<key>` in the new copy file, args), never as wording to match.
READINESS notes the copy file's name is itself a `/copy-review` item (should not read as a sibling of `card-tags.ts`).

---

## Component: CardMenu (card ⋮ menu, extended from #3905)

### Menu container (root menu, no step open)

| Property            | Mobile                                                               | Desktop                                                                        |
| ------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| surface             | `DeckMenuSheet`, `mode="menu"`, `step={null}`                        | anchored panel, `ANCHORED_PANEL_CLASS`, `useAnchoredPanel`                     |
| width               | — (sheet)                                                            | 206px (`WIDTH`)                                                                |
| sheet head          | `deckName` = card name, `commanderName` = card type line             | —                                                                              |
| position            | —                                                                    | `absolute right-0 top-full`; when placed: `position: fixed`, `top/left` from `at`, `marginTop: 0`, `maxHeight: at.maxHeight` |
| margin-top          | —                                                                    | 6px (`mt-[6px]`), 4px at `sm:` (READINESS: #3905 now `mt-[4px]`; keep #3905's) |
| display             | —                                                                    | flex, `flex-direction: column`                                                 |
| rows wrapper        | rows directly in sheet                                               | `min-h-0 overflow-y-auto`                                                      |
| row order           | Tags (first), Send to Maybeboard, Remove from deck (danger)          | same                                                                           |
| close on            | sheet `onClose`                                                      | pointerdown outside panel+trigger, Escape (Escape returns focus to ⋮, #3905)   |

### Tags row (first row of the card ⋮)

| Property          | Mobile                                               | Desktop                                                     |
| ----------------- | ---------------------------------------------------- | ----------------------------------------------------------- |
| row class         | `SHEET_ROW` (deck-menu-sheet) `cursor-pointer bg-transparent` | `ITEM` (#3905: `MENU_ITEM`) `first:border-t-0 cursor-pointer bg-transparent` |
| color             | `var(--fg)`                                          | `var(--fg)`                                                 |
| label             | `deckTagsCopy.menuRow`                               | same                                                        |
| label span        | `min-w-0 flex-1 truncate`                            | same                                                        |
| position in menu  | first                                                | first                                                       |
| behaviour         | opens the Tags step (`step`), does not close menu   | same                                                        |

### Tags row — hint

| Property        | Mobile                                                                 | Desktop               |
| --------------- | ---------------------------------------------------------------------- | --------------------- |
| renders when    | card carries ≥1 tag; absent when 0                                     | same                  |
| content         | 1 tag → the tag; n>1 → `${first} +${n-1}` (first in the order given)   | same                  |
| font-family     | `var(--font-mono)` (`font-mono`)                                       | same                  |
| font-size       | 12px                                                                   | 11px                  |
| color           | `var(--fg-faint)`                                                      | `var(--fg-faint)`     |
| max-width       | 50%                                                                    | 50%                   |
| flex            | `flex-none`, `truncate`                                                | same                  |

### Tags row — › step chevron

| Property     | Mobile               | Desktop              |
| ------------ | -------------------- | -------------------- |
| renders when | item has `step`      | same                 |
| glyph        | `›` (text)           | same                 |
| aria-hidden  | true                 | true                 |
| margin-left  | 6px                  | 6px                  |
| color        | `var(--fg-faint)`    | `var(--fg-faint)`    |
| flex         | `flex-none`          | `flex-none`          |

### Panel / sheet while a step is open

| Property     | Mobile                                                                                  | Desktop                                                         |
| ------------ | --------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| width        | —                                                                                       | 248px (`STEP_WIDTH`); width change re-places the anchored panel |
| content      | `step.render(true, close)`                                                              | `step.render(false, close)` replaces the rows                    |
| sheet step   | `step={{ title, onBack }}` (‹ back), `mode={stepKey}`; back returns to the menu rows     | — (no back control drawn)                                       |
| sheet head   | card name kept under the step title (`deckName` slot)                                   | —                                                               |
| placement    | sheet caps at its height and scrolls as one (Y4)                                        | hangs below ⋮ when it fits, flips above when above has more room, capped to that side's room, re-measured on scroll/resize (Y1) |

### ⋮ trigger — `place="head"` (tag group head) — see TagGroupMenu

---

## Component: TagsMode (the Tags step)

### Step root

| Property       | Mobile                                     | Desktop     |
| -------------- | ------------------------------------------ | ----------- |
| display        | flex, column                               | same        |
| min-height     | 0                                          | 0           |
| click          | `stopPropagation` (press never reaches the row) | same   |

### Step title / kicker

| Property        | Mobile                                                   | Desktop                          |
| --------------- | -------------------------------------------------------- | -------------------------------- |
| element         | sheet step title (‹ Tags), card name under it (sheet head) | `<p>` kicker inside the panel  |
| copy key        | `deckTagsCopy.heading` (step `title`)                    | `deckTagsCopy.heading`           |
| margin          | —                                                        | 0                                |
| flex            | —                                                        | `shrink-0` (stays at top, outside scroll, Y2) |
| padding-top     | —                                                        | 10px                             |
| padding-bottom  | —                                                        | 6px                              |
| padding-x       | —                                                        | 13px                             |
| font-family     | —                                                        | `var(--font-mono)`               |
| font-size       | —                                                        | 10px                             |
| letter-spacing  | —                                                        | 0.14em                           |
| text-transform  | —                                                        | uppercase                        |
| color           | —                                                        | `var(--fg-faint)`                |

### Scroll list (this deck's tags + other decks' tags)

| Property          | Mobile                       | Desktop                                         |
| ----------------- | ---------------------------- | ----------------------------------------------- |
| scroll container  | none of its own (sheet scrolls as one) | own: `overflow-y-auto overscroll-contain` |
| max-height        | —                            | 384px                                           |
| min-height        | —                            | 0                                               |
| contents order    | none-line?, this deck's rows A–Z, From your other decks heading + rows, no-match line | same |

### Bottom fade (scroll cue)

| Property          | Mobile | Desktop                                                                  |
| ----------------- | ------ | ------------------------------------------------------------------------ |
| renders when      | never  | list overflows (`scrollHeight > clientHeight + 1`, re-checked on resize) |
| height            | —      | 22px                                                                     |
| margin-top        | —      | -22px                                                                    |
| background        | —      | `linear-gradient(to bottom, transparent, var(--surface))` (`--surface`, not `--surface-rail`: the panel's ground; READINESS) |
| position / z      | —      | relative, z-index 1                                                      |
| pointer-events    | —      | none                                                                     |
| aria-hidden       | —      | true                                                                     |
| flex              | —      | `flex-none`                                                              |

### Tag row (this deck's tags)

| Property          | Mobile                                                   | Desktop                                                       |
| ----------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| element           | `<label>` wrapping checkbox                              | same                                                          |
| display           | flex, `align-items: center`                              | same                                                          |
| width             | 100%                                                     | 100%                                                          |
| min-height        | 50px                                                     | 38px; 44px on `pointer: coarse`                               |
| gap               | 12px                                                     | 9px                                                           |
| padding-x         | 6px                                                      | 13px                                                          |
| border-top        | 1px solid `var(--border)`; first row none (`first:border-t-0`) | 1px solid `var(--elevated)`                             |
| border-x / bottom | 0                                                        | 0                                                             |
| background        | transparent                                              | transparent; hover `var(--elevated)`                          |
| font-family       | `var(--font-sans)`                                       | `var(--font-sans)`                                            |
| font-size         | 15px                                                     | 13px                                                          |
| line-height       | 20px                                                     | —                                                             |
| color             | `var(--fg)`                                              | `var(--fg)`                                                   |
| text-align        | left                                                     | left                                                          |
| cursor            | pointer                                                  | pointer                                                       |
| sort              | A–Z (`localeCompare`)                                    | same                                                          |

#### Tag row — checkbox

| Property      | Mobile                                                       | Desktop  |
| ------------- | ------------------------------------------------------------ | -------- |
| component     | `Checkbox` (square tick, ui/checkbox)                        | same     |
| checked       | card carries the tag                                         | same     |
| onChange      | toggle (Instant: lit in the frame of the press)              | same     |
| aria-label    | `deckTagsCopy.optionAria(tag, checked, n)`                   | same     |

#### Tag row — name

| Property | Mobile                     | Desktop |
| -------- | -------------------------- | ------- |
| class    | `min-w-0 flex-1 truncate`  | same    |
| text     | the tag (player text)      | same    |

#### Tag row — count

| Property    | Mobile             | Desktop            |
| ----------- | ------------------ | ------------------ |
| content     | `n` (cards in this deck carrying the tag) | same |
| font-family | `var(--font-mono)` | `var(--font-mono)` |
| font-size   | 12px               | 11px               |
| color       | `var(--fg-faint)`  | `var(--fg-faint)`  |
| flex        | `flex-none`        | `flex-none`        |

### "From your other decks" section heading

| Property        | Mobile                                     | Desktop                                     |
| --------------- | ------------------------------------------ | ------------------------------------------- |
| renders when    | ≥1 other-deck tag (after filtering)        | same                                        |
| copy key        | `deckTagsCopy.elsewhereHeading`            | same                                        |
| margin          | 0                                          | 0                                           |
| border-top      | 1px solid `var(--border)`                  | 1px solid `var(--elevated)`                 |
| border-x/bottom | 0                                          | 0                                           |
| padding-x       | 6px                                        | 13px                                        |
| padding-top     | 16px                                       | 10px                                        |
| padding-bottom  | 6px                                        | 6px                                         |
| font-family     | `var(--font-mono)`                         | `var(--font-mono)`                          |
| font-size       | 11px                                       | 10px                                        |
| letter-spacing  | 0.12em                                     | 0.14em                                      |
| text-transform  | uppercase                                  | uppercase                                   |
| color           | `var(--fg-faint)`                          | `var(--fg-faint)`                           |

### Other-deck tag row

| Property      | Mobile                                                             | Desktop                    |
| ------------- | ------------------------------------------------------------------ | -------------------------- |
| row class     | same as Tag row (sheet row)                                        | same as Tag row (panel row)|
| checkbox      | `Checkbox`, `checked={false}`, onChange = create(tag) (Instant)    | same                       |
| aria-label    | `${tag}, ${deckTagsCopy.elsewhereCount(decks)}`                    | same                       |
| name          | `min-w-0 flex-1 truncate`                                          | same                       |
| count copy    | `deckTagsCopy.elsewhereCount(decks)`                               | same                       |
| count font    | `var(--font-mono)`, 12px, `var(--fg-faint)`, `flex-none`           | `var(--font-mono)`, 11px, `var(--fg-faint)`, `flex-none` |
| excludes      | tags already in this deck (case-blind)                             | same                       |
| sort          | deck count desc, then name A–Z                                     | same                       |
| after tick    | tag moves up into this deck's list with count 1, ticked; keeps its spelling | same              |

### Empty line ("no tags anywhere")

| Property     | Mobile                                                   | Desktop                                   |
| ------------ | -------------------------------------------------------- | ----------------------------------------- |
| renders when | this deck has no tags AND no other-deck tags             | same                                      |
| copy key     | `deckTagsCopy.none`                                      | same                                      |
| position     | top of list, above New tag…                              | same                                      |
| margin       | 0                                                        | 0                                         |
| padding      | 12px 6px (`px-[6px] py-[12px]`)                          | 0 13px 8px (`px-[13px] pb-[8px]`)         |
| font-family  | `var(--font-sans)`                                       | `var(--font-sans)`                        |
| font-size    | 14px                                                     | 12.5px                                    |
| color        | `var(--fg-muted)`                                        | `var(--fg-muted)`                         |

### No-match line

| Property     | Mobile                                                              | Desktop                         |
| ------------ | ------------------------------------------------------------------- | ------------------------------- |
| renders when | field open, trimmed text non-empty, no hits in either list          | same                            |
| copy key     | `deckTagsCopy.noMatch`                                              | same                            |
| margin       | 0                                                                   | 0                               |
| padding      | 10px 6px                                                            | 8px 13px                        |
| font-family  | `var(--font-sans)`                                                  | `var(--font-sans)`              |
| font-size    | 14px                                                                | 12.5px                          |
| color        | `var(--fg-muted)`                                                   | `var(--fg-muted)`               |

### Narrowing (typing in New tag…)

| Property    | Mobile                                                                                   | Desktop                                  |
| ----------- | ---------------------------------------------------------------------------------------- | ---------------------------------------- |
| query       | field value, trimmed, lowercased; only while field is open                               | same                                     |
| match rule  | any whitespace-split word of the tag starts with q, or whole tag starts with q           | same                                     |
| applies to  | both lists (this deck, other decks)                                                      | same; panel shrinks to the matches (Many 5) |

### Foot wrapper (New tag… row / field)

| Property | Mobile                             | Desktop                                               |
| -------- | ---------------------------------- | ----------------------------------------------------- |
| place    | last, in the sheet's single scroll | `flex-none`, pinned at panel foot outside scroll (Y3) |

### New tag… row (closed)

| Property     | Mobile                                   | Desktop                     |
| ------------ | ---------------------------------------- | --------------------------- |
| element      | `<button type="button">`                 | same                        |
| row class    | sheet row (as Tag row)                   | panel row (as Tag row)      |
| copy key     | `deckTagsCopy.newRow`                    | same                        |
| press        | becomes the field in place, field focused | same                       |

#### New tag… row — "+" glyph

| Property    | Mobile             | Desktop            |
| ----------- | ------------------ | ------------------ |
| glyph       | `+` (text)         | same               |
| aria-hidden | true               | true               |
| width       | 18px               | 18px               |
| text-align  | center             | center             |
| color       | `var(--fg-muted)`  | `var(--fg-muted)`  |
| flex        | `flex-none`        | `flex-none`        |

### New tag field form (open)

| Property        | Mobile                          | Desktop                        |
| --------------- | ------------------------------- | ------------------------------ |
| element         | `<form>` (Enter submits)        | same                           |
| display         | flex, `align-items: center`     | same                           |
| gap             | 8px                             | 8px                            |
| border-top      | 1px solid `var(--border)`       | 1px solid `var(--elevated)`    |
| border-x/bottom | 0                               | 0                              |
| padding-x       | 6px                             | 10px                           |
| padding-y       | 10px                            | 8px                            |
| Escape          | closes field, clears text, `stopPropagation` (panel stays open) | same |
| submit          | trims; empty does nothing; creates on this card (case-blind reuse), clears, closes field | same |

#### New tag field — TextField

| Property      | Mobile                         | Desktop                                                  |
| ------------- | ------------------------------ | -------------------------------------------------------- |
| component     | `TextField`                    | same                                                     |
| aria-label    | `deckTagsCopy.newField`        | same                                                     |
| placeholder   | `deckTagsCopy.newField`        | same                                                     |
| maxLength     | `deckTagsCopy.max` (24)        | same                                                     |
| height        | 48px                           | —                                                        |
| padding       | 0 14px                         | 6px 10px                                                 |
| border-radius | 10px                           | 6px                                                      |
| font-size     | 16px                           | 16px; 13px on `pointer: fine`                            |
| font-family   | `var(--font-sans)`             | `var(--font-sans)`                                       |
| background    | `var(--bg)`                    | `var(--bg)`                                              |
| flex          | `min-w-0 flex-1`               | `min-w-0 flex-1`                                         |
| autofocus     | on open                        | on open                                                  |

#### New tag field — Add button

| Property      | Mobile                              | Desktop                    |
| ------------- | ----------------------------------- | -------------------------- |
| component     | `PrimaryButton type="submit"`       | same                       |
| copy key      | `deckTagsCopy.newAdd`               | same                       |
| disabled      | trimmed value empty (native disabled, 0.5 per pending rule) | same |
| height        | 48px                                | —                          |
| padding       | 0 18px                              | 6px 12px                   |
| border-radius | 10px                                | 6px                        |
| font-size     | 15px                                | 13px                       |
| font-weight   | 500 (`font-medium`)                 | —                          |
| flex          | `flex-none`                         | `flex-none`                |

### Refusal line under a tag row (W1) — not drawn

| Property     | Mobile                                                      | Desktop |
| ------------ | ----------------------------------------------------------- | ------- |
| renders when | a tick / other-deck tick is refused; tick rolls back        | same    |
| place        | line under that row, in the sheet                           | line under that row, in the panel |
| look         | `MutationError` line, `var(--warning)` (error-placement.md) | same    |
| copy key     | `deckTagsCopy.refused`                                      | same    |

---

## Component: GroupToggle — grouping switch (third segment)

### Segments

| Property       | Mobile (<400px)                                                     | Mobile (400–767px) / Desktop        |
| -------------- | ------------------------------------------------------------------- | ----------------------------------- |
| component      | `SegmentedSwitch`, existing                                         | same                                |
| segments       | type, role, tag (tag third)                                         | same                                |
| visible label  | `DECK_GROUPING_SHORT[g]` (`min-[400px]:hidden` span)                | `DECK_GROUPING_LABELS[g]` (`hidden min-[400px]:inline`) |
| ariaLabel      | `DECK_GROUPING_LABELS[g]` (full name always spoken)                 | same                                |
| switch name    | `DECK_GROUPING_ARIA` (unchanged)                                    | same                                |
| layout at 360  | switch and sort share one line                                      | —                                   |
| persistence    | `localStorage` `DECK_GROUPING_KEY`, `isDeckGrouping` accepts `"tag"` | same                               |

---

## Component: Decklist — By tag groups

### Group order and membership

| Property          | Mobile                                                                 | Desktop |
| ----------------- | ---------------------------------------------------------------------- | ------- |
| groups            | one per tag, A–Z (`localeCompare`), then No tag last                   | same    |
| membership        | card appears under every tag it carries                                | same    |
| cards in group    | sorted by current `compareCards` (else `byName`)                       | same    |
| group key/label   | tag; No tag = `deckTagsCopy.untagged` (READINESS cl. 9: identify by sentinel key, not label) | same |
| head count        | cards in that group                                                    | same    |
| head component    | `DecklistGroup` → `DecklistGroupHeader` (diamond, existing)            | same    |
| row / tile chip   | none: rows and tiles draw no tag chip (T9)                             | same    |
| card view         | same groups, same ⋮ row on tiles (`place="caption"`)                   | same    |

### No tag group fold

| Property      | Mobile                                                                        | Desktop |
| ------------- | ----------------------------------------------------------------------------- | ------- |
| fold present  | only when any tag exists in the deck                                          | same    |
| default       | folded (`untaggedOpen=false`)                                                 | same    |
| no tags yet   | no fold, group open (whole list)                                              | same    |
| toggle        | `DecklistGroupHeader` `toggle` (the Stats cards' head fold), `headingId` `${panelId}-head` | same |
| panel id      | `deck-untagged`; body wrapper `<div id>`                                      | same    |
| folded        | rows (and footer) not rendered                                                | same    |
| head ⋮        | none                                                                          | none    |

### Empty line (By tag, no tags in deck)

| Property     | Mobile                                                         | Desktop |
| ------------ | -------------------------------------------------------------- | ------- |
| renders when | grouping=tag AND deck has no tags AND ≥1 group                 | same    |
| place        | under the toolbar, above the open No tag group                 | same    |
| copy key     | `deckTagsCopy.emptyLine`                                       | same    |
| margin       | 0 0 4px 0 (`m-0 mb-[4px]`)                                     | same    |
| font-family  | `var(--font-mono)`                                             | same    |
| font-size    | 11px                                                           | 11px    |
| color        | `var(--fg-faint)`                                              | same    |

### Group head ⋮ slot (`DecklistGroupHeader` `menu`)

| Property     | Mobile                                                     | Desktop |
| ------------ | ---------------------------------------------------------- | ------- |
| renders when | grouping=tag and group is a tag (not No tag); every width  | same    |
| place        | end of head row                                            | same    |
| margin-left  | `auto`; 10px when a `note` is present                      | same    |
| display      | flex, `align-items: center`, `flex-none`                   | same    |

### Shopping under By tag

| Property  | Mobile                                                                              | Desktop |
| --------- | ----------------------------------------------------------------------------------- | ------- |
| sections  | by tag (A–Z) then No tag, no gap clauses (as By type); a card under each of its tags | same   |
| totals    | from rows, unchanged                                                                | same    |
| No tag    | folds as on All (READINESS cl. 8)                                                   | same    |

---

## Component: TagGroupMenu (tag group head ⋮)

### Trigger (`CardMenu place="head"`)

| Property      | Mobile                                                              | Desktop |
| ------------- | ------------------------------------------------------------------- | ------- |
| glyph         | `Dots` (the card ⋮'s three vertical dots)                           | same    |
| width         | 26px                                                                | 26px    |
| height        | 26px                                                                | 26px    |
| hit area      | `TOUCH_HIT`                                                         | same    |
| border-radius | 6px                                                                 | 6px     |
| background    | transparent; open `var(--elevated)`                                 | same    |
| color         | `var(--fg-muted)`; hover `var(--fg)`; open `var(--fg)`              | same    |
| border        | none                                                                | none    |
| padding       | 0                                                                   | 0       |
| layout        | flex, center/center, `flex-none`, `self-stretch`                    | same    |
| aria-label    | `deckTagsCopy.groupMenu(tag)`                                       | same    |
| aria-expanded | open state; `aria-controls` panel id while open                     | same    |
| focus ring    | #3905's 32px `:focus-visible` square, 2px `--accent` (F3; READINESS) | same   |

### Menu

| Property    | Mobile                                                                                      | Desktop                         |
| ----------- | ------------------------------------------------------------------------------------------- | ------------------------------- |
| surface     | `DeckMenuSheet`                                                                             | anchored panel, 206px           |
| sheet head  | name = tag; second line = count line `Tag · N cards` (inline literal in diff; READINESS: move to copy file, `/copy-review`) | — |
| rows        | Rename tag (step, ›), Delete tag (danger)                                                   | same                            |
| Rename row  | copy key `deckTagsCopy.rename`; color `var(--fg)`; `›` as above                             | same                            |
| Delete row  | copy key `deckTagsCopy.remove`; color `var(--danger)`                                       | same                            |
| Delete      | Instant: tag off every card, group gone, menu closes, toast shows                           | same                            |

### Rename tag step

| Property        | Mobile                                                       | Desktop                                      |
| --------------- | ------------------------------------------------------------ | -------------------------------------------- |
| step title      | `deckTagsCopy.rename` (sheet ‹ title)                        | — (panel at 248px)                           |
| form display    | flex column                                                  | flex column                                  |
| form gap        | —                                                            | 8px                                          |
| form padding    | 8px 6px 0 (`px-[6px] pt-[8px]`)                              | 12px                                         |
| submit          | trimmed non-empty → rename; closes                           | same                                         |

#### Rename — field label

| Property       | Mobile                          | Desktop                          |
| -------------- | ------------------------------- | -------------------------------- |
| renders        | yes (`<label>`)                 | no (aria-label only)             |
| copy key       | `deckTagsCopy.renameField`      | —                                |
| display        | block                           | —                                |
| font-family    | `var(--font-mono)`              | —                                |
| font-size      | 11px                            | —                                |
| line-height    | 1                               | —                                |
| letter-spacing | 0.12em                          | —                                |
| text-transform | uppercase                       | —                                |
| color          | `var(--fg-faint)`               | —                                |

#### Rename — TextField

| Property      | Mobile                          | Desktop                                  |
| ------------- | ------------------------------- | ---------------------------------------- |
| aria-label    | `deckTagsCopy.renameField`      | same                                     |
| initial value | the tag                         | same                                     |
| maxLength     | `deckTagsCopy.max` (24)         | same                                     |
| autofocus     | yes                             | yes                                      |
| margin-top    | 8px                             | —                                        |
| width         | 100%                            | 100%                                     |
| height        | 48px                            | —                                        |
| padding       | 0 14px                          | 7px 10px                                 |
| border-radius | 10px                            | 6px                                      |
| font-size     | 16px                            | 16px; 13px on `pointer: fine`            |
| font-family   | `var(--font-sans)`              | `var(--font-sans)`                       |
| background    | `var(--bg)`                     | `var(--bg)`                              |

#### Rename — button row

| Property    | Mobile                      | Desktop                  |
| ----------- | --------------------------- | ------------------------ |
| display     | flex                        | flex                     |
| gap         | 10px                        | 8px                      |
| margin-top  | 14px                        | — (form gap 8px)         |
| order       | Cancel, Save                | Save, Cancel             |

#### Rename — Save

| Property      | Mobile                         | Desktop                     |
| ------------- | ------------------------------ | --------------------------- |
| component     | `PrimaryButton type="submit"`  | same                        |
| copy key      | `deckTagsCopy.save`            | same                        |
| disabled      | trimmed empty                  | same                        |
| flex          | 1                              | 1                           |
| height        | 48px                           | —                           |
| padding-y     | —                              | 7px                         |
| border-radius | 10px                           | 6px                         |
| font-size     | 15px                           | 13px                        |
| font-weight   | 500                            | —                           |

#### Rename — Cancel

| Property      | Mobile                                    | Desktop                                   |
| ------------- | ----------------------------------------- | ----------------------------------------- |
| element       | `<button type="button">`, closes          | same                                      |
| copy key      | `deckTagsCopy.cancel`                     | same                                      |
| flex          | 1                                         | none (intrinsic)                          |
| height        | 48px                                      | —                                         |
| padding       | —                                         | 7px 12px                                  |
| border        | 1px solid `var(--border-strong)`          | 1px `var(--border-strong)`                |
| border-radius | 10px                                      | 6px                                       |
| background    | transparent                               | transparent                               |
| font-family   | `var(--font-sans)`                        | `var(--font-sans)`                        |
| font-size     | 15px                                      | 13px                                      |
| font-weight   | 500                                       | —                                         |
| color         | `var(--fg)`                               | `var(--fg-muted)`                         |
| cursor        | pointer                                   | pointer                                   |

---

## Component: Delete tag toast (W4)

| Property        | Mobile                                                                                   | Desktop |
| --------------- | ---------------------------------------------------------------------------------------- | ------- |
| frame           | `ToastFrame`, `placement="deck"`, `kind="receipt"`, `role="status"`, `useToastClock` (holds on hover/focus) | same |
| stack           | the deck toast stack (`DeckRefusalToast` / `DECK_TOAST_CLAIM`), not a new root (READINESS) | same  |
| title copy key  | `deckTagsCopy.removed(tag, n)` (n = cards that carried it)                                | same    |
| focus           | lands on Undo after Delete (READINESS, `useLandOnUndo` pattern)                           | same    |

### Undo button

| Property              | Mobile                     | Desktop |
| --------------------- | -------------------------- | ------- |
| copy key              | `deckTagsCopy.undo`        | same    |
| min-height            | 44px                       | 44px    |
| padding-x             | 12px                       | 12px    |
| border                | 0                          | 0       |
| background            | transparent                | same    |
| font-size             | 13.5px                     | 13.5px  |
| font-weight           | 600                        | 600     |
| color                 | `var(--accent-text)`       | same    |
| text-decoration       | underline, offset 2px      | same    |
| press                 | restores exactly the deleted rows (cards still in deck); dismisses | same |

---

## State Coverage — Per-deck card tags

| State | Triggering condition | Component rendered | Key props required |
| --- | --- | --- | --- |
| Card ⋮, card untagged | card ⋮ open, `tagsOf(oracleId)=[]` | CardMenu, Tags row with no hint, › | `step`, `label=menuRow` |
| Card ⋮, card tagged | `tagsOf(oracleId).length ≥ 1` | Tags row hint: tag, or `first +N` | `hint` |
| Tags step open (desktop) | Tags row pressed, ≥768px | panel 248px, TAGS kicker, rows, New tag… | `STEP_WIDTH`, `all`, `elsewhere` |
| Tags step open (phone) | Tags row pressed, <768px | DeckMenuSheet step ‹ Tags, card name under | `step.title`, `onBackStep` |
| No tags anywhere (T8) | deck `all=[]` AND `elsewhere=[]` | `none` line above New tag… | `deckTagsCopy.none` |
| Tags only elsewhere (X4) | deck `all=[]`, `elsewhere.length>0` | step opens straight on From your other decks section (no `none` line) | `elsewhere` |
| Both lists | `all.length>0` and filtered `elsewhere.length>0` | this deck A–Z, heading, other decks by deck count | `elsewhere[].decks` |
| Tick (Instant) | checkbox press | tick lit in-frame; list behind regroups (By type/role) | `toggle` |
| Other-deck tick (X2) | press on other-deck row | tag moves into deck list, count 1, ticked | `create(oracleId, tag)` |
| New tag field open | New tag… pressed | inline form, field focused, Add disabled while empty | `adding` |
| Typing narrows (X3) | field open, trimmed q non-empty | both lists filtered by word start | `q` |
| No match | q non-empty, no hits in either list | `noMatch` line; Add still creates | `deckTagsCopy.noMatch` |
| Tag created | Enter/Add with text | tag on card, ticked, sorted A–Z; case-blind reuse (stax=Stax; this deck first, then other decks) | `create` |
| Many tags (Y2) | list scrollHeight > 384px | list scrolls in 384px cap, bottom fade; kicker top, New tag… pinned foot | `scrollable` |
| Panel near page foot (Y1) | below has less room than above | panel flips above ⋮, capped | `useAnchoredPanel` |
| Short window (Y1) | window height small (720) | panel capped to room below | `at.maxHeight` |
| Many tags phone (Y4) | <768px, many tags | sheet capped, scrolls as one, New tag… last, no fade | `sheet` |
| Tick refused (W1) | toggle/other-deck write refused, panel/sheet open | tick rolls back, line under that row in panel/sheet | `deckTagsCopy.refused` |
| Tick refused after close | refused after panel/sheet closed | W3 under the card's row, else W4 toast | — |
| Create refused (W2) | create refused | words back in field, line under the field | `deckTagsCopy.refused` (copy for each → `/copy-review`) |
| Rename refused (W2/W4) | rename refused | form open: line under field; closed: W4 toast | — (copy → `/copy-review`) |
| Rename empty (W2) | rename to empty | refused at field; Save disabled | — |
| Rename collision | rename matches another tag case-blind | merges into that tag's spelling; case-only change allowed (READINESS cl. 4) | — |
| Delete refused (W4) | delete refused | toast naming the tag; group returns | copy naming tag → `/copy-review` |
| Undo refused | undo refused | said in the same toast (R6); built: Undo is Instant, the receipt goes at the press and a refusal is the deck stack's alert in its place, naming the tag (🔸 `token-held-toast.tsx` refused phase) | — |
| Grouping By tag | `grouping="tag"` (stored `the99:deck-grouping`) | groups A–Z, No tag last | `groupByTag`, `tagsOf` |
| By tag, switch <400px | viewport <400px | segments Type · Role · Tag; aria full names | `DECK_GROUPING_SHORT`, `ariaLabel` |
| By tag, no tags yet (T8) | grouping=tag, deck `all=[]` | `emptyLine` under toolbar, whole list as open No tag, no fold | `anyTag=false` |
| By tag, No tag folded | grouping=tag, `anyTag`, `untaggedOpen=false` | No tag head with toggle, rows hidden | `fold` |
| By tag, No tag opened | toggle pressed | rows shown | `fold.open=true` |
| Card in several tags | card carries ≥2 tags | card row under each tag group; Prev/Next deduped (first occurrence) | `orderedIds` |
| Tag group ⋮ open | head ⋮ pressed | menu: Rename tag ›, Delete tag (danger); phone sheet head tag + count line | `label=groupMenu(tag)`, `place="head"` |
| Rename tag step | Rename tag pressed | field + Save/Cancel (phone: label, 48px, Cancel·Save; desktop: Save·Cancel) | `renameField`, `max` |
| Tag deleted | Delete tag pressed | group gone; toast `removed(tag,n)` · Undo | `n`, undo |
| Undo | Undo pressed | the deleted rows return (cards still in deck) | — |
| Held grouping while step open | grouping=tag and a card's ⋮ open; a tick would move the row | list behind holds its By tag grouping; regroups when panel/sheet closes (READINESS cl. 1, to show Hugh) | — |
| Card view By tag | view=card, grouping=tag | same groups; tile ⋮ (`place="caption"`) with Tags row | `tagsItem` |
| Shopping By tag | filter=shopping, grouping=tag | sections per tag + No tag, no gap clauses; swap receipt under cut card's first tag A–Z else No tag | `receiptHome` tag case |
| Locked card | card locked | no ⋮ (lock stands there); sits in No tag. Q1 tentative: lock press opens a Tags-only menu, only if Hugh confirms | `locked` |
| Multi-copy stack | `card.quantity > 1` | no ⋮; cannot be tagged; sits in No tag | — |
| Basic on stepper | `stepperOn` | no ⋮; sits in No tag | — |
| Commander | commander slot | no ⋮, never tagged | — |
| Suggested changes reads stored `"tag"` | `the99:deck-grouping="tag"` on Suggested changes | own validator: reads as By type; keeps two segments (READINESS cl. 3) | validator `"type"|"role"` |
| Friend reading deck (Q3) | friend deck route | no tags shown (R1) | — |
| Escape in field | Escape while New tag field open | field closes, text cleared, panel stays | — |
| Escape in panel | Escape with panel open | panel closes, focus returns to ⋮ (#3905) | — |
| Entering step (desktop) focus | Tags row pressed | focus to first tick or kicker (READINESS) | — |

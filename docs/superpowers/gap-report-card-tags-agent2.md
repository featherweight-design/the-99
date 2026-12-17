# Gap report — Per-deck card tags (design-review Agent 2, Verify)

Table: `docs/superpowers/design-tables/card-tags.md` · Handoff: `design/design_handoff_the99_card_tags/` (READINESS 🟡)
Implementation: worktree `feat/card-tags`, uncommitted. Copy wording is not checked (→ `/copy-review`); `deckTagsCopy` = `deckCardTagsCopy`.

## Pass 1 — Visual properties

### CardMenu — menu container (root)
- surface (sheet `DeckMenuSheet mode="menu" step={null}` / panel `ANCHORED_PANEL_CLASS` + `useAnchoredPanel`) ✅ MATCH (card-menu.tsx:155-183)
- width 206 (`WIDTH`) ✅ · sheet head deckName=name, commanderName=typeLine ✅
- position absolute right-0 top-full; fixed top/left/marginTop 0/maxHeight from `at` ✅
- margin-top: `mt-[4px]` ✅ MATCH (READINESS: keep #3905's 4px)
- display flex column ✅ · rows wrapper `min-h-0 overflow-y-auto` / rows direct in sheet ✅
- row order Tags, Send, Remove (danger) ✅ (decklist-row.tsx:675, deck-card-tile.tsx:645)
- close on: sheet onClose; pointerdown outside, Escape → focus to ⋮ ✅ (card-menu.tsx:80-97)

### Tags row
- row class SHEET_ROW `cursor-pointer bg-transparent` / `MENU_ITEM first:border-t-0 cursor-pointer bg-transparent` ✅
- color `--fg` ✅ · label `menuRow` ✅ · label span `min-w-0 flex-1 truncate` ✅ · first ✅ · opens step, menu stays ✅ (pick, :98-105)

### Tags row — hint
- renders when ≥1 tag ✅ · font-mono ✅ · 12px / 11px ✅ · `--fg-faint` ✅ · max-w 50% ✅ · flex-none truncate ✅
- content: ❌ MISMATCH — design: n>1 → `first +N`, first **in the order the tags were given** / implementation: the provider sorts every card's tags A–Z (`toMap`/`setOn` → `sorted`, deck-card-tags-context.tsx:63-69,79-82) and the read orders by `lower(tag)`, so "first" is the alphabetical first (deck-card-tags-step.tsx:190). Key `hint(first, more)` used correctly.

### Tags row — › chevron
- renders with `step`, `›`, aria-hidden, ml 6px, `--fg-faint`, flex-none ✅ (card-menu.tsx:121)

### Panel / sheet while a step is open
- width 248 (`STEP_WIDTH`), re-placed on width change (`useAnchoredPanel` deps include width) ✅
- content `step.render(true|false, close)` replaces rows ✅
- sheet step `{title, onBack}`, `mode={stepKey}`, back → rows (`onBackStep`) ✅
- sheet head card name under step title (`deckName` slot) ✅
- placement: sheet caps/scrolls as one; panel flips/caps/re-measures (`useAnchoredPanel`) ✅

### TagsMode — step root / kicker
- flex column, min-h 0, click stopPropagation ✅ (step.tsx:85)
- kicker: phone = sheet step title `heading`; desktop `<p>` `m-0 shrink-0 px-13 pt-10 pb-6 font-mono 10px tracking-0.14em uppercase --fg-faint`, key `heading` ✅

### Scroll list / bottom fade
- own scroll `min-h-0 max-h-[384px] overflow-y-auto overscroll-contain` desktop, none on sheet ✅
- contents order none-line, this deck, heading + elsewhere, no-match ✅
- fade: renders when `scrollHeight > clientHeight + 1` (ResizeObserver), never on sheet; 22px, -mt 22px, gradient transparent → `--surface`, relative z-1, pointer-events-none, aria-hidden, flex-none ✅

### Tag row (this deck)
- Desktop (ROW): label, flex center, w-full, min-h 38/44 coarse, gap 9, px 13, border-t `--elevated`, border-x/b 0, transparent/hover `--elevated`, sans 13, `--fg`, left, pointer ✅
- Mobile (SHEET_ROW): min-h 50, gap 12, px 6, 15px/20px, `--fg`, left, pointer ✅
- Mobile border-top: ❌ MISMATCH — design: 1px `--border` between rows, first row none (`first:border-t-0` on sibling rows) / implementation: each `<label>` is wrapped in its own `<div key>` (for the refusal line), so every label is a `:first-child` and `first:border-t-0` strips the hairline from **every** sheet tag row (deck-card-tags-step.tsx:98-99). Desktop unaffected (ROW has no `first:`).
- sort A–Z (`localeCompare`) ✅
- checkbox `Checkbox`, checked = carries tag, onChange toggle, aria `optionAria(tag, checked, n)` ✅
- name `min-w-0 flex-1 truncate` ✅ · count `n`, mono 12/11, `--fg-faint`, flex-none ✅

### "From your other decks" heading
- renders when ≥1 filtered, key `elsewhereHeading`, m 0, border-t `--border`/`--elevated`, px 6/13, pt 16/10, pb 6, mono 11/10, tracking 0.12/0.14em, uppercase, `--fg-faint` ✅ (step.tsx:112-114)

### Other-deck tag row
- row class same as Tag row ✅ (same `<div>` wrap → same mobile border-top ❌ as above, step.tsx:116-117; counted once in the gap list)
- checkbox `checked={false}`, onChange `create(tag)` ✅ · aria-label: key `elsewhereAria(tag, decks)` (wording → /copy-review; args match) ✅
- name / count copy `elsewhereCount(decks)` / count font ✅
- excludes case-blind (context.tsx:134-137) ✅ · sort deck count desc then name (server order, card-tags.ts:51) ✅ · after tick moves up, count 1, spelling kept (`canonicalTag`) ✅

### Empty line / No-match line / Narrowing
- none: renders when `all=[]` and `elsewhere=[]`, key `none`, top of list, m 0, `px-6 py-12 14px` / `px-13 pb-8 12.5px`, sans, `--fg-muted` ✅
- noMatch: renders field open + trimmed non-empty + no hits, key `noMatch`, `px-6 py-10 14px` / `px-13 py-8 12.5px`, sans, `--fg-muted` ✅
- narrowing: trimmed lowercase, only while open, word-start or whole-start, both lists ✅ (`tagMatches`, step.tsx:28-33)

### Foot / New tag… / field
- foot last in sheet / `flex-none` pinned desktop ✅
- New tag… row: `<button type="button">`, row class, key `newRow`, press → field focused ✅; "+" glyph aria-hidden, w 18, center, `--fg-muted`, flex-none ✅
- form: flex center, gap 8, border-t `--border`/`--elevated`, px 6/10, py 10/8 ✅; Escape closes, clears, stops propagation ✅; submit trims, empty does nothing (Add disabled), case-blind reuse, clears, closes ✅
- TextField: aria-label/placeholder `newField`, maxLength `max`, h 48 / —, padding 0 14 / 6 10, radius 10/6, 16px / 16→13 fine, sans, `--bg`, `min-w-0 flex-1`, autofocus on open ✅
- Add: `PrimaryButton type="submit"`, key `newAdd`, native disabled on trimmed empty, h 48 / —, px 18 / 6 12, radius 10/6, 15/13, font-medium phone, flex-none ✅

### Refusal line (W1)
- renders when refused with step open, line under that row in sheet/panel, `MutationError`, key `refused` (fallback) ✅ (step.tsx:71-74, context.tsx:208-212)

### GroupToggle
- `SegmentedSwitch`, type/role/tag ✅ · short `DECK_GROUPING_SHORT` `min-[400px]:hidden` / full `hidden min-[400px]:inline` ✅ · `ariaLabel` = full ✅ · switch name `DECK_GROUPING_ARIA` unchanged ✅ · persistence key + `isDeckGrouping` accepts "tag" ✅ · 360 layout: short labels in place (not rendered here; probe owns) ✅

### Decklist — By tag
- groups A–Z then No tag last; card under every tag; sorted by `compareCards` else byName ✅ (grouping.ts groupByTag)
- key sentinel `UNTAGGED_GROUP`, label `untagged` ✅ (known departure) · head count ✅ · `DecklistGroup` → `DecklistGroupHeader` diamond ✅ · no row/tile chip ✅ · card view same groups + tile ⋮ ✅
- No tag fold: only when any tag, default folded, no tags → open no fold, header `toggle` + `headingId ${panelId}-head`, panel id `deck-untagged` body `<div id>`, folded hides rows + footer, no head ⋮ ✅ (decklist.tsx:1369-1376, decklist-group.tsx)
- empty line: grouping=tag && !anyTag && groups>0, under toolbar, key `emptyLine`, `m-0 mb-[4px] font-mono 11px --fg-faint` ✅
- head ⋮ slot: tag groups only, end of row, `ml-auto` / `ml-[10px]` with note, `flex flex-none items-center` ✅
- Shopping: sections by tag A–Z then No tag, no gap clauses, card under each tag, totals unchanged ✅
- Shopping No tag: ❌ MISMATCH — design: No tag folds as on All (READINESS cl. 8) / implementation: shopping sections render `DecklistGroupHeader` with no `toggle` and always draw their rows (decklist.tsx:1194-1206).

### TagGroupMenu
- trigger `CardMenu place="head"`: Dots, 26×26, TOUCH_HIT, radius 6, transparent / open `--elevated`, `--fg-muted` hover/open `--fg`, border none, p 0, flex center flex-none self-stretch, aria-label `groupMenu(tag)`, aria-expanded/controls, 32px focus-visible square 2px `--accent` offset 2 ✅ (card-menu.tsx:129-153)
- menu: sheet / panel 206 ✅; sheet head tag + `groupTypeLine(n)` ✅ (known departure); rows Rename (step ›) `rename` `--fg`, Delete `remove` `--danger` ✅; Delete Instant, closes, toast ✅
- Rename step: title `rename`; form flex column, gap — / 8, padding `px-6 pt-8` / 12; submit trimmed non-empty → rename, closes ✅
- field label: phone `<label>` `renameField` block mono 11 leading-none tracking 0.12em uppercase `--fg-faint`; desktop none ✅
- TextField: aria `renameField`, initial tag, maxLength `max`, autofocus, mt 8 phone, w-full, h 48, padding 0 14 / 7 10, radius 10/6, 16 / 16→13, sans, `--bg` ✅
- button row: flex, gap 10/8, mt 14 phone, order Cancel·Save / Save·Cancel ✅
- Save: `PrimaryButton type="submit"`, `save`, disabled trimmed empty, flex-1, h 48 / py 7, radius 10/6, 15/13, 500 phone ✅
- Cancel: button closes, `cancel`, flex-1 / intrinsic, h 48 / 7 12, 1px `--border-strong`, radius 10/6, transparent, sans, 15/13, 500 phone, `--fg` / `--fg-muted`, pointer ✅

### Delete tag toast
- `ToastFrame placement="deck" kind="receipt" role="status"`, `useToastClock` hold on hover/focus ✅
- stack: provider-mounted deck toast (known departure) ✅ · title `removed(tag, n)` ✅ · focus lands on Undo when the ⋮ has gone ✅
- Undo: `undo`, min-h 44, px 12, border 0, transparent, 13.5, 600, `--accent-text`, underline offset 2, restores + dismisses ✅

## Pass 2 — State reachability

| State | Result |
| --- | --- |
| Card ⋮ untagged | ✅ REACHABLE (hint undefined, › from `step`) |
| Card ⋮ tagged | ✅ REACHABLE (hint shown; order is A–Z, see visual gap 1) |
| Tags step open desktop | ✅ REACHABLE |
| Tags step open phone | ✅ REACHABLE |
| No tags anywhere (T8) | ✅ REACHABLE |
| Tags only elsewhere (X4) | ✅ REACHABLE |
| Both lists | ✅ REACHABLE |
| Tick (Instant) | ✅ REACHABLE (op laid on in the press frame) |
| Other-deck tick (X2) | ✅ REACHABLE |
| New tag field open | ✅ REACHABLE |
| Typing narrows (X3) | ✅ REACHABLE |
| No match | ✅ REACHABLE |
| Tag created | ✅ REACHABLE (`canonicalTag` case-blind, here then elsewhere) |
| Many tags (Y2) | ✅ REACHABLE |
| Panel near page foot (Y1) | ✅ REACHABLE |
| Short window (Y1) | ✅ REACHABLE |
| Many tags phone (Y4) | ✅ REACHABLE |
| Tick refused (W1) | ✅ REACHABLE (rolls back, line under the row while held) |
| Tick refused after close | ⚠️ PARTIALLY — always the W4 toast; the W3 line under the card's row is never drawn (context.tsx:208-212) |
| Create refused (W2) | ⚠️ PARTIALLY — `add()` clears and closes the field at the press, so a refusal draws the line under the closed New tag… row with the words gone; design: words back in the field, line under the field (step.tsx:75-81, context.tsx:219-229) |
| Rename refused (W2/W4) | ✅ REACHABLE (Save closes the form, so the refusal is always the W4 toast; open-form line covers the empty case) |
| Rename empty (W2) | ✅ REACHABLE |
| Rename collision | ✅ REACHABLE (merge; case-only change allowed) |
| Delete refused (W4) | ✅ REACHABLE (op dropped → group returns, `deleteRefused(tag)` toast) |
| Undo refused | ⚠️ PARTIALLY — Undo removes the receipt at the press and a refusal opens a separate `DeckRefusalToast`; design (R6, READINESS cl. 5): said in the same toast (context.tsx:261-269, 283-292) |
| Grouping By tag | ✅ REACHABLE |
| By tag, switch <400px | ✅ REACHABLE |
| By tag, no tags yet (T8) | ✅ REACHABLE |
| By tag, No tag folded | ✅ REACHABLE |
| By tag, No tag opened | ✅ REACHABLE |
| Card in several tags | ✅ REACHABLE (orderedIds and shoppingOrderedIds deduped) |
| Tag group ⋮ open | ✅ REACHABLE |
| Rename tag step | ✅ REACHABLE |
| Tag deleted | ✅ REACHABLE |
| Undo | ✅ REACHABLE |
| Held grouping while step open | ✅ REACHABLE (`hold`/`release`, `groupTagsOf`/`groupAll`) |
| Card view By tag | ✅ REACHABLE |
| Shopping By tag | ⚠️ PARTIALLY — sections and `receiptHome` tag case present; No tag does not fold (visual gap 3) |
| Locked card | ✅ REACHABLE (lock slot, no ⋮; Q1 not built, pending Hugh) |
| Multi-copy stack | ✅ REACHABLE (`quantity <= 1` gate) |
| Basic on stepper | ✅ REACHABLE (`!stepperOn`) |
| Commander | ✅ REACHABLE (no ⋮) |
| Suggested changes stored "tag" | ✅ REACHABLE (`isRunGrouping`) |
| Friend reading deck (Q3) | ✅ REACHABLE (friend route has no provider; owner-scoped read) |
| Escape in field | ✅ REACHABLE |
| Escape in panel | ✅ REACHABLE |
| Entering step focus | ✅ REACHABLE (first box, else New tag…; kicker is not focusable) |

## Gap list

### Visual gaps
1. src/components/decks/deck-card-tags-step.tsx:98-99 (and 116-117) — Tag row / Other-deck row (phone sheet) — border-top — design: 1px `--border` hairline between rows, none on the first → implementation: each `<label>` is its own wrapper's first child, so `first:border-t-0` removes every hairline.
2. src/components/decks/deck-card-tags-context.tsx:63-69,79-82 (consumed at deck-card-tags-step.tsx:190) — Tags row hint — content — design: first tag in the order given, then +N → implementation: first tag A–Z.
3. src/components/decks/decklist.tsx:1194-1206 — Shopping under By tag — No tag — design: folds as on All → implementation: no toggle, always open.

### State reachability gaps
1. Tick refused after close — no W3 line under the card's row; always W4 toast — src/components/decks/deck-card-tags-context.tsx:208-212
2. Create refused (W2) — field closed and cleared at the press; words not restored, line under New tag… row rather than the field — src/components/decks/deck-card-tags-step.tsx:75-81
3. Undo refused — said in a new refusal toast, not the same receipt — src/components/decks/deck-card-tags-context.tsx:261-269
4. Shopping By tag — No tag fold missing (same root as visual gap 3) — src/components/decks/decklist.tsx:1194-1206

VERDICT: 3 visual gaps, 4 state gaps

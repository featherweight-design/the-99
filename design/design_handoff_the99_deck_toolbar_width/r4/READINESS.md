# Readiness Review: Deck page toolbar · R4 redesign

**Verdict:** 🟢 Green
**Audited:** 2026-12-04 (Claude, after Hugh approved R4 with its two review notes)
**Related ticket(s):** supersedes the bands of #3660 (R1) and #3678 (R2, built in #3681); answers the R3 pinned-bar ask (#3661 overflow at 768)
**Plan PR target:** none needed: one build PR from `scratch-gen/proposal.diff`

## Summary

The tab switch moves into the deck tab bar for good, Keep all and Clear all auto move behind one `12 auto ▾` menu (the
deck ⋯ menu's panel and sheet), and the draft note joins the caption line. What's left of the toolbar fits one line at
every desktop width. On a phone the Add a card dock also steps away on scroll down. No new copy, data or API.

## Per-dimension findings

### 🗺️ Scope clarity
- ✅ R3's asks are answered: the pinned bar at 768, 640–767 (phone) and 814–880, its height, phone parity.
- ✅ Hugh's review notes (768 stagger, phone height) are drawn on board 15 and approved.
- ⚠️ This retires R1/R2's width rules; the build removes code #3681 just shipped.

### 🎨 Design completeness
- ✅ Desktop 1440, 1300, 1024, 830, 820, 768; scrolled at 1300 and 768; the menu open, Keep all asking, Lock cards
  mode, Shopping; phone 767, 640, 390, the sheet, asking in the sheet, Lock cards, scrolled down and back up.
- ⚠️ Stats and Notes open are not drawn: the toolbar keeps its shipped provenance line there and the switch is in the bar.
- ⚠️ The render has no phone header, so its 79 px is read from code (`--header-h`).

### ✍️ Copy
- ✅ No new or changed strings. Three phone-only strings fall out of use.

### ♿ Accessibility
- ✅ DOM order is visual order at both widths; the trigger is `aria-haspopup="menu"` (desktop) / `"dialog"` (phone)
  with `aria-expanded`; rows keep their current aria-labels; the sheet uses `DeckMenuSheet`'s dialog handling.
- ⚠️ Desktop panel focus handling (first row on open, Escape and outside press close, focus back to the trigger) is not
  in the reference diff; follow `DeckCardOverflow`.
- ⚠️ The switch must keep the tablist/tabpanel wiring the toolbar well had (`DECK_BAR_IDS`).

### 🔧 Build
- ✅ `scratch-gen/proposal.diff` applies cleanly to main 782e51e6.
- ⚠️ Checked by rendering, not by `pnpm typecheck`/`lint`. The build PR runs the usual gate.
- ⚠️ `scripts/probe-deck-locks.mjs` T1/T1b need rewriting for one toolbar line.

## Checks for the build PR
- 1300, 1024, 768: toolbar one line; tab bar one row at 1024, stacked left at 768 (switch under "Your deck").
- 12 auto ▾ opens the panel (desktop) / sheet (phone); Keep all asks inside; Clear leaves its receipt.
- Phone: scroll down leaves only the app tab bar; scroll up brings the header, deck bar and Add a card dock back.

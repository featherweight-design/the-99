# Verify: friend-share-b (design-review Agent 2)

Hex to token map (default dark theme, src/app/globals.css): #14110E=--bg, #EDE6D8=--fg, #C0B8A6=--fg-body, #A59C89=--fg-muted, #948B78=--fg-faint, #CF8745=--accent (--accent-text), #211D18=--surface-raised, #3A3229=--border-strong, #494037=--border-dashed, #6B482A=--accent-dim, #2B241B=--border. All used tokens match.

## Pass 1 (non-MATCH rows only; every other row 1-8, 10-13, 16-22, 24-48, 52-55 is MATCH)

- Row 9 (native input): 🔸 design: absolute, opacity 0, 18x18 / implementation: `sr-only` (1px clip) in the shared Checkbox (src/components/ui/checkbox.tsx:30). Same visual and a11y result; shared-checkbox pattern.
- Row 13 (check glyph line-height 1): 🔸 glyph inherits the label's 1.35 (checkbox.tsx:35); box is flex-centered, no visible difference.
- Row 15 (line wrapper): ❌ design: wrapper div with margin-top -8px always present (empty when no line), so T1 off/no-line row is 36px tall + 2px pad / implementation: nothing rendered when no line (friend-share-box.tsx:79-90), so the row is 44px + 2px and the gap to the tab nav is 8px larger than drawn in T1-off and (no-pod) states.
- Row 23 (E1 strip figure): ❌ design: Spares tab label stays, without a figure / implementation: layout.tsx:66 omits `counts.spares`; friend-strip.tsx:61 then filters the tab out unless it is the current tab. On Decks and Wishlist the Spares tab disappears, so E2 (Ask) and E4 are unreachable from the other tabs. On the Spares tab itself the figure is correctly absent (place-strip.tsx:98).
- Row 46 (friend face image): ❌ design: bg #29241F, no border, object-position 50% 35% / implementation: shared Face (face.tsx:67-70) draws bg --surface-raised (#211D18), a 1px --border-strong border, and FaceArt uses object-cover (center) with ART_CROP_TRIM. Low; shared Face used as-is.
- Row 49 (ask press line-height 1): 🔸 ACTION_SIZE has no leading-none; min-h 44 + centered, no visible change. Everything else matches (44px, r8, px16, 600/13, stretch phone / hug desktop).
- Row 50 (asked press ghost disabled): ❌ design: color #948B78 (--fg-faint), border #3A3229 / implementation: GHOST text is --fg (#EDE6D8) and disabled does not override it (button.tsx:42-45; friend-share-empty.tsx:150 adds no color). Border (--border-strong) and cursor-default match.
- Row 51 (asked press padding): ❌ design: padding 0 14px / implementation: ACTION_SIZE px-[16px] (button.tsx:62); weight 500 and 13px match.

## Pass 2 (State Coverage)

- T1 off, no pod: ✅ REACHABLE (box unticked; no line).
- T1 off, pod covers: ✅
- T2 on: ✅
- T2 on + pod: ✅ (podToo)
- T3 asked: ✅ (only while !shared and theirAskAt set)
- Saving / failed: ⚠️ failure reverts and toasts (✅); saving sets only aria-busy via Checkbox `busy`, with no visible busy treatment (design says "pod card's busy state", rule only).
- Any tab: ✅ box in layout between head and strip.
- E1 strip figure: ❌ see row 23 (tab hidden off the Spares tab).
- E2 not shared: ✅ (FriendSharesDown, fan "down", PRIMARY press, askNote).
- E3 asked: ✅ (held while the ask is under SPARE_SHARE_ASK_DAYS; diamond on face, ghost disabled, askAgain). Visual gaps rows 50-51.
- E3 after 14 days: ✅ back to E2 via `held`.
- E4 shared, nothing spare: ✅ (FriendSharesOpen, dashed fan, no press/foot); strip shows 0 (spares non-null).
- E5 shared with spares: ✅ line under the chassis via friendShareCopy.empty.line (direct, direct+pods, pods-only); mt-12 mono 11 faint.
- Share turned off later: ✅ spares null again, E2.

## Gaps
1. Spares tab vanishes from the strip on Decks and Wishlist while the friend shares nothing (row 23).
2. Asked press: text color --fg instead of --fg-faint, and px-16 instead of px-14 (rows 50-51).
3. No-line box is 8px taller than drawn (row 15).
4. Friend face bg/border/object-position come from the shared Face (row 46).
5. Saving has no visible busy treatment (row 14).

VERDICT: GAPS (1 state-reachability, 3 visual, 1 minor)

## Confirm (Agent 3, after the fixes in 8078d74e9)
1. Row 23 / E1: FIXED. `FriendStrip` takes `sparesUncounted`; the layout sets it live when the friend shares none, so Spares is drawn with no figure on every tab. probe:friend-share's E1 check passes at 390 and 1300 and fails both with the prop forced false.
2. Rows 50-51: FIXED. The asked press is `px-[14px]` with `!text-[color:var(--fg-faint)]`; the sheet's Eli cells show it.
3. Row 15: FIXED. The `-mt-[8px]` wrapper is always drawn, empty with no line.
4. Row 46: 🔸 the shared `Face` (`face.tsx`: "the header's own face and the face friends see stay one drawing"). The fan uses the app's one face drawing, not a fourth variant.
5. Row 14: ✅ the pod card's busy state is the same `Checkbox busy` (pod-card.tsx `busy={sharePending}`), which is what the box passes.

VERDICT: 0 gaps remain.

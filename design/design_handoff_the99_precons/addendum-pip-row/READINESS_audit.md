# Readiness audit: PR #3465 (design/precons-pip-row), against origin/main d89038b7f
Audited 2026-11-28. Read-only; code read via git show origin/main.

## Verdicts
- addendum-pip-row: YELLOW (self-declared Green is too high; it is buildable, but three eng-side decisions are unstated).
- addendum-touch-sizes (2-line supersede note on item 6): GREEN. Covered by the round verdict design/design_handoff_the99_touch_sizes_addendum/READINESS.md:3 (Green, item 6 at line 27), plus the pip-row READINESS which supersedes item 6 for <768. Note-only edit, no new design.

## Verified as stated
- ColourPips exists, src/components/ui/colour-pips.tsx; form "wide"|"sheet" (:44), touchSlots (:70, used :85, :149); sheet = 44px at 10px gap (:34, :79, :85); lit ring 2px accent (:144); unavailable .42 (:143).
- Decks sheet uses form="sheet": src/components/decks/deck-filter-sheet.tsx:239-245. Commanders: src/components/commanders/rack/colour-control.tsx:135-141 (form={wide?"wide":"sheet"}).
- precon-list-view.tsx:209 is `form="wide" ... touchSlots` today, wide = min-width 768 (:93). precon-pick-view.tsx:265 same, no JS breakpoint.
- Arithmetic holds: row = 390 - 16 (page px, :244) - 16 (chassis px-16, filter-chassis.tsx:269) each side = 326; 360 gives 296. Row gap 8 (:277), hairline 1px (:303), sort trigger 44px below md (deck-sort-menu.tsx:51, wideFrom="md" at precon-list-view.tsx:221). 260+61=321 (5 spare); 232+61=293 (3 spare). Correct.
- Canvases (Main, R2-390, R2-360, R2-Desktop) match README: 44/10 at 390, 40/8 at 360, none/some(Blue,Green)/all-on, chips wrap on all-on, desktop unchanged at 22/6. Every state is reachable from real state (colours array; no API field involved; no new copy).
- scratch-gen/ ships nothing: design/ is excluded from tsc (tsconfig.json:17) and eslint (eslint.config.mjs:69), is reference-only, and 672 files under design/ already carry scratch-gen precedent. Never copy it into src/ or public/.

## Findings
1. [Yellow, codebase fit] The narrow step cannot be a `max-[389px]:` class. colour-pips.tsx:157-158 sets width/height as an inline style from `size`, which beats any class. README "For the build" suggests `max-[389px]:` sizes. Plan must decide: drive size through a CSS variable/`!important`, or drop the inline size for classes on both forms. Keep it parameterised (header :12-13). Also update colour-pips.test.tsx (:132 touchSlots test, :56-72 form tests).
2. [Yellow, codebase fit] precon-pick-view.tsx has no JS breakpoint (:261 uses CSS `md:flex-row`) and `form` is a JS prop. The plan must pick `useMinWidth("(min-width: 768px)")` (as precon-list-view.tsx:93 does) or two instances. Do not render two subtrees (responsive-split duplication rule). The pick view also has no drawn board; only README prose covers it (44/10 on its own line fits). Settled by the nearest drawn pattern, so Yellow.
3. [Yellow, state coverage] Desktop board is 1280 only. The 768-999 tablet width (wide chassis, coarse pointer, touchSlots) is claimed unchanged but not drawn. It is the shipped state, so a clarification only. Probe it.
4. [Nit, board captions] R2-390.dc.html:17 reads "hairline 17 + sort 52"; R2-360 reads the same. Real geometry is 8+1+8 = 17 and sort 44, so 61 in total; the captions' 52 is wrong (260+17+52 would exceed 326). README's 61 and the spare figures are right. Docs-only; fix or ignore.
5. [Nit, board fidelity] Boards draw pips as `<img aria-pressed>`; the code is a sprite background with role="switch"/aria-checked (colour-pips.tsx:101-102, :161). Board fixture only; build the real control.
6. [Note] READINESS.md in the addendum is a verdict paragraph, not the seven-dimension format, and not named READINESS_<addendum>.md. Replace it with the standard report from this audit (or keep it and add this file as READINESS_pip-row.md). No analytics/perf/a11y section: no new analytics; a11y unchanged (switch role, 40px pips clear 24px WCAG 2.5.8); no new strings.
7. [Note] scratch-gen/gen.py header says "R1" and "geometry from main 9fc3fdd" while the boards are R2; the README cites 2026-11-28 R2. Cosmetic.

## PR plan
Design PR #3465 (docs only, Vercel-skipped): keep addendum-pip-row/{README,READINESS,canvas,previews,scratch-gen} and addendum-touch-sizes/README.md. Add this report as READINESS_pip-row.md (Yellow), fix the caption nit if desired.

Build: ONE small PR, about 5 files, well under 20 files and 800 lines.
- src/components/ui/colour-pips.tsx: narrow step (40px pips, 8px gap under 390 on the sheet form), size via CSS variable or classes.
- src/components/ui/colour-pips.test.tsx: pin the step.
- src/components/decks/precons/precon-list-view.tsx: form="sheet" when !wide, else form="wide" touchSlots.
- src/components/decks/precons/precon-pick-view.tsx: same, below md.
- optionally precon-list-view.test.tsx and precon-pick-view.test.tsx, plus a docs/probes.md probe at 360/390/768/1300 (row never wraps; sort stays in the row).
UI PR: run design-review and feature-acceptance (route x viewport sheet: /decks/precons and the pick view at 360, 390, 768 and 1300). The design handoff exists and the verdict is Yellow (UI may proceed with the clarifications recorded).

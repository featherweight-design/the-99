R4 (toolbar redesign). Rendered in a scratch tree of main d1c34a30 with render hooks (__AUTOMENU, __ASK, __AWAY, __DRAFT, __PC, __EAGER) plus these changes; proposal.diff here is the clean version against 782e51e6.
proposal.diff: group-toggle.tsx (switch out, AutoMenu, spacer between clusters, bands/hairline gone), clear-auto.tsx (AutoMenu: panel desktop, DeckMenuSheet phone,
question inside), builder-tabs.tsx (row wraps: md:gap-x-[22px], no nowrap), builder-shell.tsx (PinnedDeckWell always on deck view), decklist.tsx (draft note on caption line).
Render hooks: __AUTOMENU opens the menu, __ASK opens the question, __EAGER inlines the sheet.
Render: DATABASE_URL=postgres://x:y@localhost/z node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/tb4.tsx; node dz/css.mjs; TAG=r4 node dz/shoot.cjs R4
Measure: node dz/m4.cjs R4-768:768 ...  Canvas: python3 gen.py (paths /home/user/canvas4), publish_files patch.
R4b: __AWAY render hook (scrolled-down phone); frames R5-*; TAG=r5.

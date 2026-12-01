# Life tracker for everyone R1 (2026-12-01): how the boards were made
Scratch copy of main 7e18634 at /home/user/work (ephemeral): src, public, package.json without @fwd-stack (override @tanstack/query-core 5.108.2),
plain tsconfig (jsx react-jsx, paths @/* and @clerk/nextjs -> dz/clerk-stub.tsx), npm install --ignore-scripts --legacy-peer-deps.
Static-render hooks (scratch only): export HelpContext (help-root.tsx) and CardSearchContext (card-search.tsx); use-min-width server snapshot reads globalThis.__VW.
Proposal: apply proposal.diff (scratch flags: __TRACKER/__HELD on Home, __QUICK on setup/panel/result).
Art: cp design/*/art/{a,c,face,crop}-*.jpg -> out/art; symlink public/mana and public/tracker into out/.
Home + Games (SSR): node dz/css.mjs; DATABASE_URL=postgres://s:s@localhost/s npx tsx --tsconfig tsconfig.json dz/r-home.tsx (and r-games.tsx); node dz/shot.mjs dz/sp-home.json
Play/setup/result (client bundle): node dz/build.mjs (esbuild, stubs in dz/stub, Sentry stubbed); node dz/playshot.mjs dz/sp-play.json
Rerun css.mjs after adding new Tailwind classes. Canvas: https://claude.ai/artifact/TRf3sU4iemoUqQ1UxPLcv6 (boards in ../canvas/project, blob urls inline).
R2: sheet frames via node dz/build-sheet.mjs + node dz/playshot.mjs dz/sp-sheet.json (Home png as bg).
R3 (2026-12-01): diff is now `diff -ruN the-99/src work/src` (includes scratch-only hooks: help-root, card-search, use-min-width, where-credits-work).
Home flags: __TVAR ("card"|"row"|"icon"), __AFTERLEAD (idle entry after LeadSlot). Frames: dz/r-home3.tsx + sp-r3.json (tall shots, crop phone 2800px / desktop 2200px).

# Maybeboard R1-R3 (2026-12-04): how the frames were made
Scratch at /home/user/work (ephemeral): copy of main 781da6f (src, public, package.json minus @fwd-stack devDeps, lockfile,
tsconfig, postcss config); `pnpm install --ignore-scripts --no-frozen-lockfile`; node_modules/postcss -> .pnpm/postcss@8.5.32;
tsconfig.render.json from collection-refresh/scratch-gen. dz/ = design_handoff_the99_walkthrough_followups/scratch-gen
(fx.tsx, deckshell.tsx, page.mjs, css.mjs, shoot.cjs, clerk/nav stubs) plus fxz.tsx (Zimone fixture), mz.tsx (deck boards),
mzt.tsx (Tuning boards). Hooks: `python3 dz/harness.py .` then `python3 dz/hooks2.py .`; proposal.diff applied on top
(it carries the hooks too). Art: art/ (c-*.jpg, a-zimone*.jpg from design/*/art), symlinked as out/art.
Render: `DATABASE_URL=postgres://x:y@localhost/z node_modules/.bin/tsx --tsconfig tsconfig.render.json dz/mz.tsx` (then
mzt.tsx; merge the two frames.json), `node dz/css.mjs`, `TAG=r1 node dz/shoot.cjs [filter]` -> out/shots/r1/*.png (2x).
shoot.cjs logs any HTTP >= 400 (no broken art). Boards: shots -> art/*.webp (desktop 1950 wide), upload to the canvas,
blobs.json, `python3 gen.py canvas ../canvas/project`, publish_files patch. `python3 gen.py repo <dir>` for the handoff.

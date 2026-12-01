Spare sheet decks R1 (2026-12-01). Canvas https://claude.ai/artifact/TCSsKd6t3gjX3JKbLbsVBU
Scratch: copy main (5b96860) src/public/package.json/lockfile/tsconfig to a dir, drop @fwd-stack/* devDeps, `pnpm install --ignore-scripts --no-frozen-lockfile`,
symlink node_modules/postcss -> .pnpm/postcss@*/node_modules/postcss. git init "base"; apply proposal.diff, commit; apply render.diff (render-only: providers seed state from globalThis, art always shown).
dz/ = these files. Art: design/design_handoff_the99_game_history/art/*.jpg + friend_decks/avatar crop-*.jpg as face-*.jpg -> out/art/.
Run: DATABASE_URL=postgres://x:y@localhost/z PFX=a tsx --tsconfig tsconfig.render.json dz/r-ss.tsx ; same PFX=b (today: no deck names, no other-friend facts);
node dz/css.mjs; node dz/shoot.cjs -> out/shots/*.png (2x). jpg q84 into canvas/project/art (c-* = phone crop 0,104,780,1100). Boards hand-written .dc.html.

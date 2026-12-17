# Public deck link R1 (2026-12-17): how the frames were made
Canvas https://claude.ai/artifact/AS4MPhDprNw63rfkVr63FE (slug 4c61e85d-17f2-479a-9c99-553728c9d299), boards Main, Owner, Page.
Rig (/home/user/work, ephemeral): copy this folder in. node_modules: repo package.json minus @fwd-stack/* + esbuild playwright postcss, `npm install --ignore-scripts`.
Chrome /usr/bin/google-chrome. Fonts src/app/fonts/*.woff2 -> out/fonts. Art: fx/art.txt names -> design/**/<name>.jpg -> out/art. Also public/not-found -> out/not-found (404 art).
Trees: base = main 92558d45 (symlink to clone); prop = worktree + proposal.diff.
  Deck page: ENTRY=entry-d.tsx TREE=prop node build.mjs; ENTRY=entry-d.tsx TREE=prop OUT=prop.css SRC=$PWD/prop/src node css.mjs; python3 mk_s.py; node shot.mjs prop specs_s.json
  Public page: ENTRY=entry-p.tsx TREE=prop OUTJS=pub node build.mjs; JS=pub node shot.mjs prop specs_p.json
  OG: ENTRY=entry-o.tsx TREE=prop OUTJS=og node build.mjs; JS=og node shot.mjs prop specs_o.json
FIX.token (deck publicToken), FIX.canShare, FIX.refuse; entry-d fixes crypto.getRandomValues so the minted token is stable.
PNG -> art/p1-*.webp (close crops x1800-2600 y420-1340 @2x), upload_asset, ids -> blobs.json, python3 gen.py canvas ../canvas/project, publish_files patch.

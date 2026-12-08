# Colorless pip R1 (2026-12-08): how the frames were made
Scratch /home/user/work (ephemeral): npm init; npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright; ln -sfn <the-99 main> base; ln -sfn <worktree with proposal.diff> prop; copy this folder's files + stubs/ in.
out/fonts = src/app/fonts/*.woff2; out/mana -> public/mana; out/art = design/*/art/c-{ashling,beorn,cayth,brudiclad,arlinn}.jpg.
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]
specs: <board>-d-<state> (1300, clip around the visible pip group), <board>-p-<state> (390, sheet via Filter* trigger, dialog clip), <board>-p-chip.
Art: out/shots/prop-*.png -> ../art/cp-<id>.webp q86 + sizes.json; zooms crop col-p-* (24,196,664,300) + greyscale.
upload_asset (10 per call) -> blobs.json; python3 gen.py canvas <dir>/project; publish_files patch. Canvas slug 8ed2ad9c-c338-4f65-91f0-972200669cb0.

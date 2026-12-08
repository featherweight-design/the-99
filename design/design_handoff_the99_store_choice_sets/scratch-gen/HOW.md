# Store choice on set pages R1 (2026-12-08): how the frames were made
Scratch /home/user/work (ephemeral): npm init; npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright; ln -sfn <worktree with proposal.diff applied> prop; copy this folder in (stubs/ incl. clerk.tsx, next-dynamic.tsx).
out/fonts = src/app/fonts/*.woff2; out/mana/sprite.svg = public/mana/sprite.svg; out/art/<key>.jpg = card images from design/*/art (cards.json keys; stamped crops dropped).
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]
Crops -> ../art/sv-*.webp (phone full 780w, 2400 tall for mixed/none; desk 2600x1500, mixed 2400, copyfail full), zooms from 1300 shots. upload_asset -> blobs.json; python3 gen.py canvas <dir>/project; node measure.mjs; publish_files patch.
Canvas slug 0cc1a3d1-c088-4f83-b7f6-495b9e015145.

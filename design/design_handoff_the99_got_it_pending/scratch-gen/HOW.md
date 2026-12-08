# How the frames were made (2026-12-08)
Scratch /home/user/work: npm init; npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright; ln -sfn <main clone> base; ln -sfn <clone with proposal.diff applied> prop; copy this folder's files + stubs/ in.
out/fonts = src/app/fonts/*.woff2; out/art = design/design_handoff_the99_card_scan/art/*.jpg.
    for T in base prop; do TREE=$T node build.mjs && TREE=$T OUT=$T.css node css.mjs; done
    node shot.mjs base specs.json "^(wait)-390|cart-wait-390" && node shot.mjs prop specs.json
Waiting/answered/refused specs press the tag, then Add, then Escape (the confirm closes early); `__answer("ok"|"failed")` settles the held markBought.
Wait frames freeze pending-sweep at 1160ms. Crops (css px, 2x): phone full width, y 0-260 (answered 0-844); deck 1300 x 270-1210 y 0-230 (answered full); cart 1300 x 90-1210 y 0-230; zoom = 2x of the 390 tag; themes = 390 row y 38-80.
python3 gen.py repo <this folder> | gen.py canvas <dir>/project (blobs.json from upload_asset).

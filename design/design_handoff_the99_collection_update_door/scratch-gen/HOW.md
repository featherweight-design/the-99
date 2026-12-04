# How the frames were made (2026-12-04)

Scratch at /home/user/work (ephemeral). `npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm`,
then `ln -sf $(npm root -g)/playwright node_modules/playwright`. `base/src` = main's src (782e51e), `prop/src` = base + proposal.diff.
out/fonts = src/app/fonts/*.woff2, out/mana -> public/mana. Copy build/css/page/shot.mjs, stubs/, entry.tsx, specs.json here.

    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs
    node shot.mjs prop specs.json [filter]     # out/shots/prop-<id>.png; strip child widths in out/report-prop.json
    PIL -> art/*.webp (q88); upload_asset to the canvas; urls into blobs.json
    python3 gen.py canvas <dir>/project ; publish_files patch    |  python3 gen.py repo <handoff dir>

entry.tsx renders a static phone header (MobileHeader look), the real CollectionPlaceHead, a stand-in list, and the
real CollectionEmptyDoors; FIX.cand B/C draws the two not-recommended candidates (mock only, not in the diff).

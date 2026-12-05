# How the D8 frames were made (2026-12-05)
Canvas https://claude.ai/artifact/JRPNtZ8mAztRUkQjGry4KD (slug 8d12ff8d-e648-429d-b0db-bfde43f7b1bc), boards Main, Phone, Desktop.
Scratch /home/user/work (ephemeral). npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm;
ln -sf $(npm root -g)/playwright node_modules/playwright. prop/src = main a637d46 src + proposal.diff (patch -p1). out/fonts = src/app/fonts/*.woff2.
Copy build/css/page/shot.mjs, stubs/, entry.tsx, specs.json here.
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]
    PIL png -> art/td-<id>.webp q88; upload_asset to the canvas; urls in blobs.json
    python3 gen.py canvas canvas/project ; publish_files patch    |  python3 gen.py repo <handoff dir>
entry.tsx renders the real GuidedSheet / GuidedRunDialog over a plain backdrop (no card art anywhere, so no broken images).

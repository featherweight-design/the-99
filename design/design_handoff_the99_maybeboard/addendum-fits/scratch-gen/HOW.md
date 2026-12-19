# Send to Maybeboard from Find a deck for it, R1 (2026-12-19)
Canvas https://claude.ai/artifact/Q7wkbiC1NknG39RjGvg3Yc (slug bb3a64cb-a1a0-4621-9e32-324893eb68b9), board Main.
Rig (/home/user/work, ephemeral): npm i react@19.2.4 react-dom@19.2.4 esbuild tailwindcss@4 @tailwindcss/postcss postcss tailwind-merge;
node_modules/playwright -> global; base/src + prop/src = copies of main abf18783 src; prop = base + scratch-gen/proposal.diff
(read-row.tsx, fits-rows.tsx, fits-view-drawing.tsx). out/fonts = src/app/fonts/*.woff2. entry.tsx draws FitsViewDrawing from a fixture (FIX.tree/acts/parked/fold/pw/h).
TREE=X node build.mjs; TREE=X OUT=X.css node css.mjs; THEME=kamigawa node shot.mjs X specs.json '^X'  (JS=base for base).
Shots -> art/*.webp (PIL, sizes = png/2), upload_asset -> blobs.json, python3 gen.py canvas/project, publish_files patch.

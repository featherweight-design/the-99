# Token scan and manage (2026-12-08): how the frames were made
Canvas https://claude.ai/artifact/NC4kNpPWA1rBQog2LJ1rwt (slug ab9b672d-33f2-4aeb-972e-97568035fd03), boards Main, Cards, Edit, Scan, Deck (R2; R1 had Tab, Presses). R2 frames art/tk2-*, blob keys r2-*; entry_r1.tsx / gen_r1.py / specs_r1 are R1. Harness: build.mjs act stub reads globalThis.__act; next-navigation useSearchParams reads FIX.search.
Scratch /home/user/work (ephemeral): npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm;
ln -sf $(npm root -g)/playwright node_modules/playwright. prop/src = main 5c2ac11 src + proposal.diff (patch -p? from diff -ruN the-99/src prop/src).
out/fonts = src/app/fonts/*.woff2; out/art = design_handoff_the99_deck_tokens/art/t-*.jpg + design_handoff_the99_card_scan/art/*.jpg; out/mana -> public/mana.
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]
    PIL png -> ../art/tk-<id>.webp q86 (sizes.json css px); upload_asset; urls in blobs.json
    python3 gen.py canvas ../canvas/project ; publish_files patch project/*
Scryfall (api + cards host) is blocked by the proxy here: only 4 token arts exist; other tokens draw the colour ground.

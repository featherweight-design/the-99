# Scan review finish picker (2026-12-05): how the frames were made
Canvas https://claude.ai/artifact/JUwECWx3qVSpGM3qLXkFyn (slug 8d91dba1-6c94-44df-8843-aa569bdd0b4d), boards Main, Phone, Desktop.
Scratch /home/user/work (ephemeral): npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm;
ln -sf $(npm root -g)/playwright node_modules/playwright. prop = git worktree of main 88e8ab4 + proposal.diff.
out/fonts = src/app/fonts/*.woff2; out/art = design/design_handoff_the99_card_scan/art/*.jpg (served at http://app.local/art).
shot.mjs: desktop auto-clip disabled (specs carry clip 820,0,480,860).
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json [filter]
    PIL png -> art/sf-<state>-<w>.webp q86 (sizes.json css px); upload_asset; urls in blobs.json (same order)
    python3 gen.py canvas ../canvas ; publish_files patch project/*
entry.tsx FIX.state: single same ask diff diffcollapsed nofoil edit back (runs the real setFinish). R2 art sf2-, R3 (dropdown) sf3- for ask askopen diff back diffcollapsed; R4 (FilterPanel dropdown) sf4- for same ask askopen diff back; askopen clicks the Foil: trigger.

# Collection value over time R1 (2026-12-17): how the frames were made
Canvas https://claude.ai/artifact/7iG1p91GJkQcN7d1e5J5pg (slug 36599449-53aa-4653-b32a-0342f5912665), boards Main, Settled, Early.
Rig (/home/user/work, ephemeral) = collection-update-home rig: npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr; ln -s $(npm root -g)/playwright node_modules/playwright; copy build.mjs css.mjs page.mjs shot.mjs stubs/ entry-v.tsx specs_v.json here.
prop -> worktree of main 92558d45 + proposal.diff (git apply). out/fonts = src/app/fonts/*.woff2; out/mana -> public/mana. No card art used (movers are text rows).
  ENTRY=entry-v.tsx TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs_v.json [filter]
TODAY frames = same build with FIX.prop false (the head and History list take the new props optionally). shot.mjs uses /usr/bin/google-chrome and grows the viewport to the page height.
entry-v.tsx: FIX.state rest|all|hover|day1|day5|later|failed|base sets "today" and the seeded series; split computed from JUMPS; FIX.boxOnly renders ValueBox alone (hover, later).
PNG -> ../art/cv-<id>.webp q86 (head crop 180,40,1620,280 of rest-1300); upload_asset; ids in blobs.json; python3 gen.py canvas ../canvas/project; publish_files patch.

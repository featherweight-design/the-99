# Stats loading R1 (2026-12-10): how the frames were made
Canvas https://claude.ai/artifact/Xz4vNqfdZDsy4FPY5uHZCr (slug fae9f87c-98d0-4ea3-a427-f865c1393c2f), boards Main, Timing, States, All-open.
Scratch /home/user/work (ephemeral): npm init; npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr;
ln -sf $(npm root -g)/playwright node_modules/playwright. prop = git worktree of main 5541f80 + proposal.diff (git apply). Copy this folder's files + stubs/ in
(stubs/next-navigation.ts needs unstable_rethrow, useSelectedLayoutSegment, useParams). out/fonts = src/app/fonts/*.woff2; out/mana -> public/mana;
out/art/<deck>.jpg = art crops (32,62,363,304) of design/design_handoff_the99_card_scan/art/{ghalta,zimone,lathliss,killian,sai,rootha}.jpg.
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs-r1.json [filter]
    node measure.mjs   # prints each Stats card's top/height, loaded vs skeleton, at 390/1300 for first visit, all open, all folded (target dtop<=1, dh 0)
entry.tsx FIX.state: loaded (real DecksView on Stats, fixture six decks), today (shipped LoadingScreen decks copy), skel (StatsLoading), fade (skeleton at 0.5 over loaded),
press (DecksView on Tiles, Stats clicked, readLineupStats never resolves -> busy edge). FIX.open = fold memory (localStorage + cookie).
PNG -> ../art/sl-<id>.webp (tall all/skelall halved); upload_asset; blobs.json; python3 gen.py canvas ../canvas/project; publish_files patch.
R2 (2026-12-10, the Stats redesign approved; its thread asked the skeleton to follow): prop2 = worktree of main 5541f80 + /mnt/project-files/decks-stats-page/scratch-gen/proposal.diff
(commit it as a scratch base) + this proposal.diff. TREE=prop2 build/css; node shot.mjs prop2 specs-r2.json; TREE=prop2 node measure2.mjs (all 7 cards, dtop<=1, dh 0).
Art s2-*.webp; gen.py is R2 (boards Main, Timing, All-cards); gen_r1.py + README_r1.md are R1.

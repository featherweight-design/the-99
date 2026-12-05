# Trade from a friend's wishlist R1 (2026-12-05): how the frames were made
Canvas https://claude.ai/artifact/GpKzoMbbbJEmAhR3didM79 (slug 8014be7e-d101-4fb1-a86e-f905f04f3a64), boards Main, Phone, Desktop.
Recipe = scan-finish-picker/scratch-gen (copy build/css/page/shot.mjs + stubs to /home/user/work). npm i react@19.2.4 react-dom@19.2.4 tailwindcss@4 @tailwindcss/postcss postcss esbuild tailwind-merge drizzle-orm uqr; ln -s /opt/node22/lib/node_modules/playwright node_modules/.
prop = worktree of main + proposal.diff (cut on a10b50a, applies on 9ada283); base = main. build.mjs here stubs tradePressesAction/openTradeSheetAction from window.__TRADE_FACTS / __TRADE_SHEET (entry.tsx fixtures, FIX.facts).
out/art = design/design_handoff_the99_friend_decks/art/*.jpg ; out/fonts = src/app/fonts/*.woff2.
    TREE=prop node build.mjs && TREE=prop OUT=prop.css node css.mjs && node shot.mjs prop specs.json
    PIL -> ../art/wt-<state>-<w>.webp q86 (strip crops 0,0,780,520 / 0,0,2600,620 from base+prop wl); upload_asset; urls in blobs.json
    python3 gen.py canvas ../canvas/project ; publish_files patch
